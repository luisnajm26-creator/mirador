/**
 * Datos inventados con la misma forma que los del agente, para diseñar el panel en el
 * navegador sin la PC. Cambian poco a poco (como los reales), no a saltos.
 */
import type { Equipo, Sistema } from '../../../shared/protocolo'

const GB = 1024 ** 3

export const equipoDePrueba: Equipo = {
  nombre: 'PC-DE-PRUEBA',
  sistema: 'Windows 11 Pro',
  cpu: 'AMD Ryzen 5 7600X',
  hilos: 12,
  gpus: ['AMD Radeon RX 5700 XT'],
  ramTotal: 32 * GB,
}

/** Un valor que camina al azar sin salirse de sus límites. */
function caminante(inicial: number, min: number, max: number, paso: number) {
  let v = inicial
  return () => (v = Math.max(min, Math.min(max, v + (Math.random() - 0.5) * paso)))
}

export function crearSimulador(alLlegar: (s: Sistema) => void) {
  const cpu = caminante(24, 3, 96, 14)
  const ram = caminante(0.58, 0.4, 0.9, 0.02)
  const bajada = caminante(1.2e6, 0, 9e6, 1.4e6)
  const subida = caminante(2e5, 0, 2e6, 2.4e5)
  const nucleos = Array.from({ length: equipoDePrueba.hilos }, () => caminante(20, 0, 100, 30))
  const gpu = caminante(35, 0, 99, 18)
  const tempCpu = caminante(58, 42, 86, 3)
  const tempGpu = caminante(55, 40, 84, 2.5)
  const fps = caminante(144, 60, 165, 10)
  let encendida = 3 * 86400 + 4 * 3600 + 17 * 60

  const latido = () => {
    const carga = cpu()
    const cargaGpu = gpu()
    const tGpu = tempGpu()
    alLlegar({
      // los núcleos rondan la carga total
      cpu: { carga, nucleos: nucleos.map(n => Math.max(0, Math.min(100, (n() + carga) / 2))) },
      ram: { usada: ram() * equipoDePrueba.ramTotal, total: equipoDePrueba.ramTotal },
      red: { bajada: bajada(), subida: subida() },
      discos: [
        { nombre: 'C:', usado: 652 * 1e9, total: 999 * 1e9 },
        { nombre: 'D:', usado: 1210 * 1e9, total: 2000 * 1e9 },
      ],
      encendida: encendida++,
      sensores: {
        administrador: true,
        cpu: { temperatura: tempCpu(), potencia: 30 + carga * 0.8 },
        gpu: {
          nombre: 'AMD Radeon RX 5700 XT',
          carga: cargaGpu,
          temperatura: tGpu,
          puntoCaliente: tGpu + 9,
          potencia: 12 + cargaGpu * 1.6,
          memoriaUsada: 2800 + cargaGpu * 30,
          memoriaTotal: 8176,
          ventilador: cargaGpu > 30 ? 900 + cargaGpu * 12 : 0,
          fps: cargaGpu > 40 ? fps() : null,
        },
        ram: { temperatura: 40 },
        discos: [{ nombre: 'KINGSTON SFYRS1000G', temperatura: 49 }],
        ventiladores: [
          { nombre: 'Fan #1', rpm: 460 },
          { nombre: 'Fan #2', rpm: 1240 },
        ],
      },
    })
  }
  latido()
  const reloj = setInterval(latido, 1000)
  return () => clearInterval(reloj)
}
