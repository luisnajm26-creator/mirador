/**
 * El juego abierto en la PC, OBS, Discord y los FPS (los que da la gráfica).
 */
import { create } from 'zustand'
import type { EstadoDiscord, EstadoJuego, EstadoObs, Sistema } from '../../../shared/protocolo'
import { paletaDeImagen, type Paleta } from '../lib/paleta'
import { Serie } from './historial'

export const useJuego = create<{ juego: EstadoJuego | null; obs: EstadoObs | null; discord: EstadoDiscord | null; fps: number | null; icono: string | null; paleta: Paleta | null }>(() => ({
  juego: null,
  obs: null,
  discord: null,
  fps: null,
  icono: null,
  paleta: null,
}))

/** Para las gráficas (fuera de React): un valor por segundo. */
export const seriesJuego = { fps: new Serie(), ping: new Serie(true) }

export function recibirJuego(juego: EstadoJuego | null) {
  const antes = useJuego.getState().juego
  if (antes?.pid !== juego?.pid) {
    seriesJuego.fps.vaciar()
    seriesJuego.ping.vaciar()
  }
  if (juego?.ping != null) seriesJuego.ping.agregar(juego.ping)
  // otro juego (o ninguno): fuera el ícono y los colores del anterior
  useJuego.setState({ juego, ...(juego ? {} : { fps: null }), ...(antes?.pid !== juego?.pid ? { icono: null, paleta: null } : {}) })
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
export function fpsDelSistema(s: Sistema) {
  if (!useJuego.getState().juego) return
  const fps = s.sensores?.gpu?.fps || null
  if (fps) seriesJuego.fps.agregar(fps)
  useJuego.setState({ fps })
}
