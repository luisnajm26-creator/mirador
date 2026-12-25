/**
 * Recibe las lecturas del programa `sensores` (C#) por una tubería con nombre y lo mantiene
 * corriendo.
 *
 * Dos formas de correrlo:
 * - Sin la tarea programada: el agente lo abre como proceso hijo, sin administrador. Así ya hay
 *   GPU (temperatura, carga, VRAM, FPS) sin pedir nada.
 * - Con la tarea «Mirador Sensores» (se activa desde la bandeja, con permiso de administrador una
 *   vez): Windows lo corre con privilegios al iniciar sesión y se suma la CPU.
 *   El agente solo la pone en marcha si no está corriendo.
 *   Si la tarea no manda nada (se trabó, o está desactivada en Windows), el
 *   agente abre también el de sin administrador: mejor la gráfica que nada. Cuando la tarea vuelve,
 *   se cierra.
 */
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { promisify } from 'node:util'
import type { Sensores } from '../shared/protocolo.js'

const ejecutar = promisify(execFile)
const TUBERIA = '\\\\.\\pipe\\mirador-sensores'
const TAREA = 'Mirador Sensores'
/** una lectura más vieja que esto ya no se muestra */
const VIGENCIA_MS = 5000
/** lo que se le da a la tarea para mandar algo antes de abrir el de sin administrador */
const ESPERA_TAREA_MS = 15_000

export type EstadoSensores = 'completos' | 'solo-gpu' | 'sin-datos' | 'sin-compilar'

/** `exe` y `script`: MiradorSensores.exe y tarea-sensores.ps1 (ver `programas` en main.ts). */
export function iniciarSensores(exe: string, script: string, alCambiar: () => void) {
  let ultima: { datos: Sensores; t: number } | null = null
  let estadoAnterior: EstadoSensores | null = null
  let hijo: ChildProcess | null = null
  let tareaActiva = false
  let cerrando = false
  // la última lectura de la tarea (con administrador); al arrancar cuenta como reciente para darle tiempo
  let ultimaTarea = Date.now()
  const tareaResponde = () => Date.now() - ultimaTarea < ESPERA_TAREA_MS

  // --- la tubería: el programa de sensores se conecta y manda una línea JSON por segundo ---
  const servidor = net.createServer(socket => {
    socket.setEncoding('utf8')
    let pendiente = ''
    socket.on('data', (trozo: string) => {
      pendiente += trozo
      if (pendiente.length > 1_000_000) return socket.destroy() // algo raro: no es nuestro programa
      let fin: number
      while ((fin = pendiente.indexOf('\n')) >= 0) {
        const linea = pendiente.slice(0, fin)
        pendiente = pendiente.slice(fin + 1)
        try {
          const datos = JSON.parse(linea) as Sensores
          if (datos && typeof datos === 'object' && 'cpu' in datos) {
            if (datos.administrador) {
              ultimaTarea = Date.now()
              hijo?.kill() // la tarea volvió: el de respaldo sobra
            } else if (tareaActiva && tareaResponde()) continue // los dos a la vez: vale la de la tarea
            ultima = { datos, t: Date.now() }
            revisarEstado()
          }
        } catch {
          // línea incompleta o rota: se ignora
        }
      }
    })
    socket.on('error', () => socket.destroy())
  })
  servidor.on('error', e => console.error('Tubería de sensores:', e))
  servidor.listen(TUBERIA)

  function estado(): EstadoSensores {
    if (!fs.existsSync(exe)) return 'sin-compilar'
    if (!ultima || Date.now() - ultima.t > VIGENCIA_MS) return 'sin-datos'
    return ultima.datos.administrador ? 'completos' : 'solo-gpu'
  }
  function revisarEstado() {
    const ahora = estado()
    if (ahora !== estadoAnterior) {
      estadoAnterior = ahora
      alCambiar()
    }
  }
  const vigilante = setInterval(() => {
    revisarEstado()
    if (tareaActiva && !tareaResponde()) abrirHijo()
  }, 2000)

  /**
   * ¿La copia que corre la tarea (en Program Files, ver tarea-sensores.ps1) es distinta del programa
   * de ahora? Copy-Item conserva la fecha del archivo: si el .dll cambió, la copia es vieja. Una
   * tarea de antes de la copia (corre el .exe de la carpeta de Mirador) también cuenta como vieja.
   */
  function copiaVieja() {
    if (!tareaActiva) return false
    try {
      const actual = fs.statSync(path.join(path.dirname(exe), 'MiradorSensores.dll'))
      const copia = fs.statSync(path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Mirador', 'sensores', 'MiradorSensores.dll'))
      return actual.size !== copia.size || actual.mtimeMs !== copia.mtimeMs
    } catch {
      return fs.existsSync(exe)
    }
  }

  async function existeTarea() {
    try {
      await ejecutar('schtasks', ['/query', '/tn', TAREA], { windowsHide: true })
      return true
    } catch {
      return false
    }
  }

  function abrirHijo() {
    if (hijo || cerrando || (tareaActiva && tareaResponde()) || !fs.existsSync(exe)) return
    // si Windows no lo deja abrir (antivirus), spawn lanza el error aquí mismo o lo avisa con «error»
    const noAbrio = (e: unknown) => {
      hijo = null
      console.error('No se pudo abrir el programa de sensores:', e)
      setTimeout(abrirHijo, 30_000)
    }
    try {
      hijo = spawn(exe, [], { windowsHide: true, stdio: 'ignore' })
    } catch (e) {
      return noAbrio(e)
    }
    const { pid } = hijo
    hijo.on('error', e => pid === undefined && noAbrio(e))
    hijo.on('exit', () => {
      hijo = null
      // si se cayó (no porque lo cerramos), se vuelve a abrir en un rato
      setTimeout(abrirHijo, 5000)
    })
  }

  async function arrancar() {
    tareaActiva = await existeTarea()
    if (tareaActiva) {
      // si ya corre, Windows ignora el pedido (la tarea está como «IgnoreNew»)
      await ejecutar('schtasks', ['/run', '/tn', TAREA], { windowsHide: true }).catch(() => {})
    } else {
      abrirHijo()
    }
    alCambiar()
  }
  void arrancar()

  /** Corre tarea-sensores.ps1 con administrador (Windows muestra su ventana de permiso). */
  async function comoAdministrador(accion: 'activar' | 'desactivar') {
    const argumentos = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', `"${script}"`, '-Accion', accion]
    if (accion === 'activar') argumentos.push('-Exe', `"${exe}"`)
    const lista = argumentos.map(a => `'${a.replace(/'/g, "''")}'`).join(',')
    await ejecutar(
      'powershell.exe',
      ['-NoProfile', '-Command', `Start-Process -FilePath powershell.exe -Verb RunAs -WindowStyle Hidden -Wait -ArgumentList @(${lista})`],
      { windowsHide: true },
    )
  }

  return {
    actuales: (): Sensores | null => (ultima && Date.now() - ultima.t <= VIGENCIA_MS ? ultima.datos : null),
    estado,
    tareaActiva: () => tareaActiva,
    copiaVieja,
    /** Crea la tarea programada (pide permiso de administrador). Devuelve false si se canceló. */
    async activar() {
      try {
        await comoAdministrador('activar')
      } catch {
        return false
      }
      tareaActiva = await existeTarea()
      if (tareaActiva) hijo?.kill() // ahora lo corre la tarea, con administrador
      alCambiar()
      return tareaActiva
    },
    async desactivar() {
      try {
        await comoAdministrador('desactivar')
      } catch {
        return false
      }
      tareaActiva = await existeTarea()
      if (!tareaActiva) abrirHijo()
      alCambiar()
      return !tareaActiva
    },
    cerrar() {
      cerrando = true
      clearInterval(vigilante)
      hijo?.kill()
      servidor.close()
    },
  }
}
