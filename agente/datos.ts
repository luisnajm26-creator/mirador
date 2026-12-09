/**
 * Lee los datos del sistema para el panel.
 *
 * Medido en la fase 1 (Windows 11): `systeminformation` abre PowerShell por dentro para varias
 * cosas, y leer la memoria tardaba ~300 ms y la red ~1 s, demasiado para hacerlo cada segundo.
 * Por eso lo que se lee seguido usa lo que trae Node (casi gratis) y `netstat -e` (~40 ms);
 * `systeminformation` queda para lo que se lee una vez (modelo de CPU, GPU, sistema) o cada 30 s
 * (discos). Temperaturas, GPU y ventiladores llegan en la fase 2 con el programa `sensores`.
 */
import { execFile } from 'node:child_process'
import os from 'node:os'
import { promisify } from 'node:util'
import si from 'systeminformation'
import type { Disco, Equipo, Sensores, Sistema } from '../shared/protocolo.js'

const ejecutar = promisify(execFile)

/** Lo que no cambia: se lee una vez al arrancar (tarda ~2 s). */
export async function leerEquipo(): Promise<Equipo> {
  const [cpu, graficos, so] = await Promise.all([si.cpu(), si.graphics(), si.osInfo()])
  return {
    nombre: os.hostname(),
    sistema: so.distro.replace(/^Microsoft\s+/i, ''),
    // «AMD Ryzen 5 7600X 6-Core Processor» → «AMD Ryzen 5 7600X»
    cpu: `${cpu.manufacturer} ${cpu.brand}`.replace(/\s+\d+-Core Processor$/i, '').trim(),
    hilos: os.cpus().length,
    gpus: graficos.controllers.map(c => c.model).filter(Boolean),
    ramTotal: os.totalmem(),
  }
}

const suma = (t: os.CpuInfo['times']) => t.user + t.nice + t.sys + t.idle + t.irq
const limitar = (v: number) => Math.max(0, Math.min(100, v))

/** Crea un lector que recuerda la lectura anterior (la carga y la red se calculan por diferencia). */
export function crearLector() {
  let cpuAnterior = os.cpus().map(c => c.times)
  let redAnterior: { bajada: number; subida: number; t: number } | null = null
  let discos: Disco[] = []
  let discosLeidos = 0

  function leerCpu(): Sistema['cpu'] {
    const ahora = os.cpus().map(c => c.times)
    const nucleos = ahora.map((t, i) => {
      const antes = cpuAnterior[i]
      if (!antes) return 0
      const total = suma(t) - suma(antes)
      const ocioso = t.idle - antes.idle
      return total > 0 ? limitar(100 * (1 - ocioso / total)) : 0
    })
    cpuAnterior = ahora
    const carga = nucleos.reduce((a, b) => a + b, 0) / Math.max(1, nucleos.length)
    return { carga, nucleos }
  }

  async function leerRed(): Promise<Sistema['red']> {
    if (process.platform !== 'win32') return { bajada: 0, subida: 0 }
    try {
      const { stdout } = await ejecutar('netstat', ['-e'], { windowsHide: true, timeout: 3000 })
      // la línea «Bytes   <recibidos>   <enviados>» se llama igual en español e inglés
      const linea = stdout.split(/\r?\n/).find(l => /^\s*Bytes\s/i.test(l))
      const [bajada, subida] = (linea?.match(/\d+/g) ?? []).map(Number)
      if (bajada === undefined || subida === undefined) return { bajada: 0, subida: 0 }
      const t = performance.now()
      const antes = redAnterior
      redAnterior = { bajada, subida, t }
      if (!antes) return { bajada: 0, subida: 0 }
      const seg = (t - antes.t) / 1000
      // los contadores de Windows pueden dar la vuelta: una diferencia negativa no sirve
      const ritmo = (a: number, b: number) => (a >= b && seg > 0 ? (a - b) / seg : 0)
      return { bajada: ritmo(bajada, antes.bajada), subida: ritmo(subida, antes.subida) }
    } catch {
      return { bajada: 0, subida: 0 }
    }
  }

  async function leerDiscos(): Promise<Disco[]> {
    if (Date.now() - discosLeidos < 30_000) return discos
    discosLeidos = Date.now()
    try {
      const lista = await si.fsSize()
      discos = lista.filter(d => d.size > 0).map(d => ({ nombre: d.mount || d.fs, usado: d.used, total: d.size }))
    } catch {
      // se queda con la lectura anterior
    }
    return discos
  }

  // La red y los discos abren otro programa (netstat, PowerShell). Con la PC al 100 % (una
  // compilación, con el antivirus revisando cada archivo nuevo) abrirlo puede tardar segundos, y
  // el envío de cada segundo se quedaba esperando. Ahora se leen aparte (una lectura a la vez) y
  // cada segundo se manda lo último que haya: la red llega con un segundo de atraso, nada más.
  let red: Sistema['red'] = { bajada: 0, subida: 0 }
  let leyendoRed = false
  let leyendoDiscos = false
  function refrescar() {
    if (!leyendoRed) {
      leyendoRed = true
      void leerRed().then(r => (red = r)).finally(() => (leyendoRed = false))
    }
    if (!leyendoDiscos) {
      leyendoDiscos = true
      void leerDiscos().finally(() => (leyendoDiscos = false))
    }
  }

  return {
    /** `sensores`: la última lectura del programa de sensores (C#), o null si no está corriendo. */
    async leer(sensores: Sensores | null): Promise<Sistema> {
      refrescar()
      const discosActuales = discos
      const total = os.totalmem()
      return {
        cpu: leerCpu(),
        // en Windows, freemem() es la memoria «disponible», la misma que muestra el Administrador de tareas
        ram: { usada: total - os.freemem(), total },
        red,
        discos: discosActuales,
        encendida: Math.round(os.uptime()),
        sensores,
      }
    },
  }
}
