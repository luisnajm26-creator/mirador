/**
 * Conexión con el agente de la PC.
 *
 * Prueba las direcciones de la plataforma una tras otra y, si se corta, vuelve a intentar
 * sola (cada vez esperando un poco más, hasta 4 s). Mientras no hay agente, los últimos datos
 * se quedan en pantalla. En el navegador de desarrollo, si a los 2,5 s no apareció el agente,
 * se usan datos inventados; en cuanto el agente aparece, se pasa a los reales.
 */
import { leerMensaje, PROTOCOLO, type DeAgente, type DePanel, type Sistema } from '../../../shared/protocolo'
import { historial, vaciarHistorial } from '../estado/historial'
import { usePanel } from '../estado/panel'
import { forzarSimulador, type Platform } from '../platform'
import { crearSimulador, equipoDePrueba } from './simulador'

let iniciada = false

function guardarSistema(s: Sistema) {
  historial.cpu.agregar(s.cpu.carga)
  historial.ram.agregar((100 * s.ram.usada) / Math.max(1, s.ram.total))
  historial.bajada.agregar(s.red.bajada)
  historial.subida.agregar(s.red.subida)
  // los sensores pueden faltar (programa de sensores cerrado) o venir a medias (sin administrador):
  // solo se guarda lo que llegó, para no dibujar ceros falsos
  const gpu = s.sensores?.gpu
  if (gpu?.carga != null) historial.gpu.agregar(gpu.carga)
  if (gpu?.temperatura != null) historial.gpuTemperatura.agregar(gpu.temperatura)
  const cpuTemp = s.sensores?.cpu.temperatura
  if (cpuTemp != null) historial.cpuTemperatura.agregar(cpuTemp)
  usePanel.setState({ sistema: s })
}

export function iniciarConexion(platform: Platform) {
  // React en desarrollo monta dos veces los efectos: una sola conexión
  if (iniciada) return
  iniciada = true

  const direcciones = platform.direcciones()
  let intento = 0
  let espera = 1000
  let pararSimulador: (() => void) | null = null

  function usarSimulador() {
    if (pararSimulador || usePanel.getState().conexion === 'conectada') return
    vaciarHistorial()
    usePanel.setState({ conexion: 'simulador', equipo: equipoDePrueba, latencia: null })
    pararSimulador = crearSimulador(guardarSistema)
  }

  function conectar() {
    const url = direcciones[intento++ % direcciones.length]
    let ws: WebSocket
    try {
      ws = new WebSocket(url)
    } catch {
      setTimeout(conectar, espera)
      return
    }
    const enviar = (m: DePanel) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m))

    ws.onopen = () => {
      espera = 1000
      enviar({ tipo: 'hola', protocolo: PROTOCOLO, version: __MIRADOR_VERSION__, dispositivo: platform.nombre })
    }
    ws.onmessage = e => {
      if (typeof e.data !== 'string') return
      const m = leerMensaje<DeAgente>(e.data)
      if (!m) return
      switch (m.tipo) {
        case 'hola':
          // datos reales: fuera el simulador y su historial inventado
          if (pararSimulador) {
            pararSimulador()
            pararSimulador = null
            vaciarHistorial()
          }
          usePanel.setState({ conexion: 'conectada', equipo: m.equipo })
          break
        case 'sistema':
          guardarSistema(m.datos)
          break
        case 'ping':
          enviar({ tipo: 'pong', id: m.id })
          break
        case 'latencia':
          usePanel.setState({ latencia: m.ms })
          break
      }
    }
    ws.onclose = () => {
      if (usePanel.getState().conexion === 'conectada') usePanel.setState({ conexion: 'buscando', latencia: null })
      setTimeout(conectar, espera)
      espera = Math.min(4000, espera * 1.6)
    }
  }

  if (forzarSimulador) return usarSimulador()
  conectar()
  if (platform.permiteSimulador) setTimeout(usarSimulador, 2500)
}
