/**
 * El juego abierto en la PC, OBS, y los números de los cuadros.
 *
 * Los tiempos de cuadro venían cada segundo dentro de los sensores (hoy solo los manda el simulador:
 * se quitaron por las pantallas azules, ver CLAUDE.md): de ahí salen los FPS, el tiempo promedio de cuadro, el peor del segundo y el
 * «1 % más lento» (el FPS que tendrías en el 1 % de cuadros más lentos de los últimos ~10 s: dice
 * más de los tirones que el promedio). Sin tiempos, queda el FPS básico de la GPU.
 */
import { create } from 'zustand'
import type { EstadoDiscord, EstadoJuego, EstadoObs, Sistema } from '../../../shared/protocolo'
import { paletaDeImagen, type Paleta } from '../lib/paleta'
import { Serie } from './historial'

export interface Cuadros {
  fps: number
  /** FPS del 1 % de cuadros más lentos; null sin tiempos de cuadro */
  bajo: number | null
  /** ms promedio y el peor del último segundo; null sin tiempos */
  cuadro: number | null
  peor: number | null
  conTiempos: boolean
}

export const useJuego = create<{ juego: EstadoJuego | null; obs: EstadoObs | null; discord: EstadoDiscord | null; cuadros: Cuadros | null; icono: string | null; paleta: Paleta | null }>(() => ({
  juego: null,
  obs: null,
  discord: null,
  cuadros: null,
  icono: null,
  paleta: null,
}))

/** Para las gráficas (fuera de React): un valor por segundo. */
export const seriesJuego = { fps: new Serie(), ping: new Serie(true) }

/** Los últimos cuadros (unos 10 s) para el 1 % más lento. */
let ventana: number[] = []
const MAX_VENTANA = 2400

export function recibirJuego(juego: EstadoJuego | null) {
  const antes = useJuego.getState().juego
  if (antes?.pid !== juego?.pid) {
    ventana = []
    seriesJuego.fps.vaciar()
    seriesJuego.ping.vaciar()
  }
  if (juego?.ping != null) seriesJuego.ping.agregar(juego.ping)
  // otro juego (o ninguno): fuera el ícono y los colores del anterior
  useJuego.setState({ juego, ...(juego ? {} : { cuadros: null }), ...(antes?.pid !== juego?.pid ? { icono: null, paleta: null } : {}) })
}

/** El ícono del juego (llega después que el juego): de él salen los colores de toda la app. */
export function recibirIconoJuego(pid: number, url: string) {
  const imagen = new Image()
  imagen.onload = () => {
    if (useJuego.getState().juego?.pid === pid) useJuego.setState({ icono: url, paleta: paletaDeImagen(imagen) })
  }
  imagen.src = url
}

export function recibirDiscord(discord: EstadoDiscord) {
  useJuego.setState({ discord })
}

export function recibirObs(obs: EstadoObs) {
  useJuego.setState({ obs })
}

/** Cada segundo, con los datos del sistema. */
export function cuadrosDelSistema(s: Sistema) {
  const juego = useJuego.getState().juego
  if (!juego) return
  const c = s.sensores?.cuadros
  if (c && c.pid === juego.pid && c.tiempos.length > 0) {
    const suma = c.tiempos.reduce((a, b) => a + b, 0)
    const promedio = suma / c.tiempos.length
    ventana.push(...c.tiempos)
    if (ventana.length > MAX_VENTANA) ventana = ventana.slice(-MAX_VENTANA)
    // el cuadro del percentil 99 (de los más lentos): 1 % de los cuadros tardó eso o más
    const ordenados = [...ventana].sort((a, b) => b - a)
    const p99 = ordenados[Math.floor(ordenados.length * 0.01)]
    const fps = 1000 / promedio
    seriesJuego.fps.agregar(fps)
    useJuego.setState({ cuadros: { fps, bajo: 1000 / p99, cuadro: promedio, peor: Math.max(...c.tiempos), conTiempos: true } })
    return
  }
  const basico = s.sensores?.gpu?.fps
  if (basico != null && basico > 0) {
    seriesJuego.fps.agregar(basico)
    useJuego.setState({ cuadros: { fps: basico, bajo: null, cuadro: null, peor: null, conTiempos: false } })
  } else useJuego.setState({ cuadros: null })
}
