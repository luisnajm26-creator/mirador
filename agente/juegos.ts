/**
 * El juego que se está jugando: el ayudante dice cuál (cada 2 s, ver ayudante/Juegos.cs) y aquí se
 * lleva el tiempo. Mientras hay un juego, el ayudante hace ping a internet y cada segundo la tablet
 * recibe el estado (con el ping). El total de cada día por juego se guarda en <datos>/juegos.json
 * (30 días).
 */
import path from 'node:path'
import type { EstadoJuego } from '../shared/protocolo.js'
import { guardarJson, leerJson } from './archivo.js'
import { fechaLocal } from './uso.js'
import type { JuegoDetectado } from './ayudante.js'

const DIAS_GUARDADOS = 30

const hoy = () => fechaLocal(Date.now())

export function iniciarJuegos(
  carpeta: string,
  eventos: {
    cambio: (juego: EstadoJuego | null) => void
    /** al abrirse un juego y al cerrarse (para OBS) */
    empieza: (nombre: string) => void
    termina: (nombre: string) => void
    ping: (activo: boolean) => void
  },
) {
  const archivo = path.join(carpeta, 'juegos.json')
  // primera vez: sin días
  let dias: Record<string, Record<string, number>> =
    leerJson(archivo, d => {
      const leido = d as { dias?: unknown } | null
      return leido && leido.dias && typeof leido.dias === 'object' ? (leido.dias as Record<string, Record<string, number>>) : null
    }) ?? {}
  let sinGuardar = 0
  const guardar = () => {
    const corte = Object.keys(dias).sort().slice(0, -DIAS_GUARDADOS)
    for (const d of corte) delete dias[d]
    try {
      guardarJson(archivo, { dias })
    } catch {}
    sinGuardar = 0
  }

  let actual: (JuegoDetectado & { desde: number }) | null = null
  let ping: number | null = null

  const estado = (): EstadoJuego | null =>
    actual ? { pid: actual.pid, nombre: actual.nombre, proceso: actual.proceso, primerPlano: actual.primerPlano, desde: actual.desde, hoy: dias[hoy()]?.[actual.nombre] ?? 0, ping } : null

  // cada segundo con un juego abierto: suma un segundo (aunque no esté delante: sigue abierto) y avisa
  setInterval(() => {
    if (!actual) return
    const d = (dias[hoy()] ??= {})
    d[actual.nombre] = (d[actual.nombre] ?? 0) + 1
    if (++sinGuardar >= 30) guardar()
    eventos.cambio(estado())
  }, 1000).unref()

  return {
    actual: estado,

    alDetectar(j: JuegoDetectado | null) {
      if (j && actual && j.pid === actual.pid) {
        actual = { ...actual, primerPlano: j.primerPlano }
        eventos.cambio(estado())
        return
      }
      if (actual) {
        const nombre = actual.nombre
        actual = null
        guardar()
        eventos.termina(nombre)
      }
      if (j && typeof j.nombre === 'string' && Number.isInteger(j.pid)) {
        actual = { pid: j.pid, nombre: j.nombre.slice(0, 80), proceso: String(j.proceso).slice(0, 80), primerPlano: !!j.primerPlano, desde: Date.now() }
        eventos.empieza(actual.nombre)
      }
      ping = null
      eventos.ping(!!actual)
      eventos.cambio(estado())
    },

    alPing(ms: number | null) {
      ping = ms
    },

    cerrar: guardar,
  }
}
