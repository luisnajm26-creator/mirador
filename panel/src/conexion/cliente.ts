/**
 * Conexión con el agente de la PC.
 *
 * Prueba las direcciones de la plataforma una tras otra y, si se corta, vuelve a intentar
 * sola (cada vez esperando un poco más, hasta 4 s). Mientras no hay agente, los últimos datos
 * se quedan en pantalla. En el navegador de desarrollo, si a los 2,5 s no apareció el agente,
 * se usan datos inventados; en cuanto el agente aparece, se pasa a los reales.
 */
import { ESPECTRO, leerMensaje, PROTOCOLO, type AccionMusica, type AccionNotificacion, type DeAgente, type DePanel, type Sistema } from '../../../shared/protocolo'
import { recibirIconoApp, recibirNotificaciones } from '../estado/avisos'
import { recibirAvisoIA, recibirSesionesIA, recibirUsoIA } from '../estado/ia'
import { historial, vaciarHistorial } from '../estado/historial'
import { recibirEspectro, recibirLetra, recibirMusica, recibirPortada, useMusica } from '../estado/musica'
import { usePanel } from '../estado/panel'
import { forzarSimulador, type Platform } from '../platform'
import { marcarResultado, useDeck } from '../estado/deck'
import { crearSimulador, equipoDePrueba, simularBoton, simularControl, simularNotificacion } from './simulador'
import { BINARIO, crearSesion, TEXTO, type Sesion } from './cifrado'
import { firmar, guardarVinculo, leerVinculo } from './vinculo'

let iniciada = false
/** Pide conectarse ya (por ejemplo, recién vinculada por Wi-Fi); lo pone `iniciarConexion`. */
let alReconectar: (() => void) | null = null
export const reconectarAhora = () => alReconectar?.()
/** Manda un mensaje al agente si hay conexión (lo pone `conectar`). */
let enviarAlAgente: ((m: DePanel) => void) | null = null

/**
 * Un botón de la música. La pantalla responde al instante (sin esperar a la PC): luego llega
 * el estado real y lo corrige si hiciera falta.
 */
export function controlarMusica(accion: AccionMusica, posicion?: number) {
  const { musica } = useMusica.getState()
  if (musica.activa) {
    if (accion === 'reproducir-pausa')
      recibirMusica({ ...musica, posicion: posicionAhora(), estado: musica.estado === 'reproduciendo' ? 'pausa' : 'reproduciendo' })
    if (accion === 'buscar' && posicion !== undefined) recibirMusica({ ...musica, posicion })
  }
  if (usePanel.getState().conexion === 'simulador') simularControl(accion, posicion)
  else enviarAlAgente?.({ tipo: 'musica', accion, posicion })
}

/**
 * Tocaron un botón del deck: se manda solo su id (qué hace lo sabe la PC). Si en 8 s no llega
 * respuesta, se marca como error para que el botón no se quede «enviando» para siempre.
 */
export function tocarBoton(id: string) {
  marcarResultado(id, 'enviando')
  if (usePanel.getState().conexion === 'simulador') return void simularBoton(id)
  if (!enviarAlAgente) return marcarResultado(id, 'error', 'Sin conexión con la PC')
  enviarAlAgente({ tipo: 'deck', id })
  setTimeout(() => {
    if (useDeck.getState().resultados[id]?.estado === 'enviando') marcarResultado(id, 'error', 'La PC no respondió')
  }, 8000)
}

/** Descartar notificaciones o silenciar apps. */
export function accionNotificacion(a: AccionNotificacion) {
  if (usePanel.getState().conexion === 'simulador') return simularNotificacion(a)
  enviarAlAgente?.({ tipo: 'notificacion', ...a })
}

function posicionAhora() {
  const { musica, llegada } = useMusica.getState()
  if (!musica.activa) return 0
  return musica.posicion + (musica.estado === 'reproduciendo' ? (performance.now() - llegada) / 1000 : 0)
}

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

  // las direcciones se vuelven a pedir en cada ronda: el vínculo del Wi-Fi puede llegar después
  let ronda: string[] = []
  let espera = 1000
  let pararSimulador: (() => void) | null = null

  function usarSimulador() {
    if (pararSimulador || usePanel.getState().conexion === 'conectada') return
    vaciarHistorial()
    usePanel.setState({ conexion: 'simulador', equipo: equipoDePrueba, latencia: null })
    pararSimulador = crearSimulador(guardarSistema, recibirMusica, recibirPortada, recibirEspectro, {
      alDeck: deck => useDeck.setState({ deck }),
      alAudio: audio => useDeck.setState({ audio }),
      alResultado: (id, ok, error) => marcarResultado(id, ok ? 'hecho' : 'error', error),
      alNotificaciones: recibirNotificaciones,
      alIA: recibirSesionesIA,
      alUsoIA: recibirUsoIA,
      alAvisoIA: recibirAvisoIA,
      alLetra: recibirLetra,
      alModo: (activo, noMolestar) => useDeck.setState({ modo: { activo, noMolestar } }),
    })
  }

  let reloj: ReturnType<typeof setTimeout> | undefined
  let enCurso = false
  let rondasFallidas = 0

  /** Prueba la siguiente dirección; al terminar la ronda (USB y luego Wi-Fi), espera un poco. */
  function siguiente() {
    enCurso = false
    if (ronda.length > 0) return void (reloj = setTimeout(conectar, 150))
    // cada 3 rondas sin suerte, se busca la PC en la red por si cambió de IP
    if (++rondasFallidas % 3 === 0) void buscarPcPerdida()
    reloj = setTimeout(conectar, espera)
    espera = Math.min(4000, espera * 1.6)
  }

  /** La PC vinculada no responde en sus IPs guardadas: se la busca por su id fijo (UDP). */
  async function buscarPcPerdida() {
    const v = leerVinculo()
    if (!v?.equipoId || !platform.buscarPcs) return
    const pc = (await platform.buscarPcs()).find(p => p.id === v.equipoId)
    if (!pc || v.direcciones.includes(pc.host)) return
    const nuevo = { ...v, direcciones: [pc.host, ...v.direcciones] }
    guardarVinculo(nuevo)
    usePanel.setState({ vinculo: nuevo.direcciones })
    ronda = []
  }

  alReconectar = () => {
    if (enCurso || usePanel.getState().conexion === 'conectada') return
    clearTimeout(reloj)
    espera = 1000
    ronda = []
    conectar()
  }

  function conectar() {
    enCurso = true
    if (ronda.length === 0) ronda = platform.direcciones()
    const url = ronda.shift()!
    // localhost = esta PC (USB con adb reverse, o el navegador); cualquier otra = Wi-Fi
    const local = /^ws:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url)
    const via = local ? platform.via : 'wifi'
    let ws: WebSocket
    try {
      ws = new WebSocket(url)
    } catch {
      siguiente()
      return
    }
    // Por Wi-Fi, después de firmar el reto todo va cifrado (ver cifrado.ts). Las colas mantienen
    // el orden: cifrar y descifrar con WebCrypto es asíncrono y los mensajes no deben cruzarse.
    let sesion: Promise<Sesion> | null = null
    let salida = Promise.resolve()
    let entrada = Promise.resolve()
    const enviar = (m: DePanel) => {
      if (ws.readyState !== WebSocket.OPEN) return
      const texto = JSON.stringify(m)
      if (!sesion) return void ws.send(texto)
      const s = sesion
      salida = salida.then(async () => {
        const paquete = await (await s).cifrar(TEXTO, texto)
        if (ws.readyState === WebSocket.OPEN) ws.send(paquete)
      })
    }
    // el espectro llega en binario: como ArrayBuffer se lee directo, sin convertir
    ws.binaryType = 'arraybuffer'
    // una IP que no responde puede tardar mucho en dar error: a los 3 s se pasa a la siguiente
    const plazo = setTimeout(() => ws.readyState === WebSocket.CONNECTING && ws.close(), 3000)
    const saludar = () => enviar({ tipo: 'hola', protocolo: PROTOCOLO, version: __MIRADOR_VERSION__, dispositivo: platform.nombre })

    ws.onopen = () => {
      clearTimeout(plazo)
      espera = 1000
      rondasFallidas = 0
      ronda = []
      enviarAlAgente = enviar
      // por Wi-Fi el saludo va después de entrar (antes de la firma la PC no escucha nada más)
      if (via !== 'wifi') saludar()
    }

    const recibirBinario = (cuadro: Uint8Array) => {
      if (cuadro[0] === ESPECTRO && usePanel.getState().conexion === 'conectada') recibirEspectro(cuadro)
    }
    ws.onmessage = e => {
      if (sesion) {
        // ya dentro por Wi-Fi: todo llega cifrado (y en binario)
        if (!(e.data instanceof ArrayBuffer)) return
        const paquete = e.data
        const s = sesion
        entrada = entrada.then(async () => {
          const claro = await (await s).descifrar(paquete)
          if (!claro) return
          if (claro.tipo === BINARIO) recibirBinario(claro.datos)
          else {
            const m = leerMensaje<DeAgente>(new TextDecoder().decode(claro.datos))
            if (m) procesar(m)
          }
        })
        return
      }
      if (e.data instanceof ArrayBuffer) return recibirBinario(new Uint8Array(e.data))
      if (typeof e.data !== 'string') return
      const m = leerMensaje<DeAgente>(e.data)
      if (m) procesar(m)
    }

    function procesar(m: DeAgente) {
      switch (m.tipo) {
        case 'hola':
          // datos reales: fuera el simulador y su historial inventado
          if (pararSimulador) {
            pararSimulador()
            pararSimulador = null
            vaciarHistorial()
          }
          usePanel.setState({ conexion: 'conectada', equipo: m.equipo, via })
          if (via === 'wifi') saludar()
          // por el cable, la tablet pide (o renueva) su vínculo para cuando no haya cable
          if (via === 'usb' && platform.tipo === 'android') enviar({ tipo: 'vincular', id: leerVinculo()?.id, dispositivo: platform.nombre })
          break
        case 'reto': {
          // por Wi-Fi: hay que firmar el reto para entrar; desde ahí, todo cifrado con la llave
          // que sale del vínculo y de este reto
          const v = leerVinculo()
          if (!v) break
          void firmar(v, m.reto).then(firma => {
            enviar({ tipo: 'respuesta', id: v.id, firma })
            sesion = crearSesion(v.llave, m.reto)
          })
          break
        }
        case 'vinculo':
          guardarVinculo(m.vinculo)
          usePanel.setState({ vinculo: m.vinculo.direcciones })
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
        case 'musica':
          recibirMusica(m.datos)
          break
        case 'letra':
          recibirLetra(m.letra)
          break
        case 'portada':
          recibirPortada(m.id, `data:${m.mime};base64,${m.datos}`)
          break
        case 'deck':
          useDeck.setState({ deck: m.deck })
          break
        case 'modo':
          useDeck.setState({ modo: { activo: m.activo, noMolestar: m.noMolestar } })
          break
        case 'deckHecho':
          marcarResultado(m.id, m.ok ? 'hecho' : 'error', m.error)
          break
        case 'audio':
          useDeck.setState({ audio: m.estado })
          break
        case 'notificaciones':
          recibirNotificaciones(m.estado)
          break
        case 'iconoApp':
          recibirIconoApp(m.app, m.icono)
          break
        case 'ia':
          recibirSesionesIA(m.sesiones)
          break
        case 'avisoIA':
          recibirAvisoIA(m.aviso)
          break
        case 'usoIA':
          recibirUsoIA(m.uso)
          break
      }
    }

    ws.onclose = () => {
      clearTimeout(plazo)
      if (enviarAlAgente === enviar) enviarAlAgente = null
      if (usePanel.getState().conexion === 'conectada') usePanel.setState({ conexion: 'buscando', latencia: null })
      siguiente()
    }
  }

  if (forzarSimulador) return usarSimulador()
  conectar()
  if (platform.permiteSimulador) setTimeout(usarSimulador, 2500)
}
