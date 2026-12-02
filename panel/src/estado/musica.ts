/**
 * La música: lo que suena (en zustand, para React) y el espectro (fuera de React: llega 60
 * veces por segundo y lo leen los canvas en cada cuadro, sin que React dibuje nada).
 */
import { create } from 'zustand'
import { BANDAS, type Letra, type Musica } from '../../../shared/protocolo'
import { paletaDeImagen, type Paleta } from '../lib/paleta'
import { Serie } from './historial'

interface EstadoMusica {
  musica: Musica
  /** cuándo llegó (performance.now), para avanzar la posición mientras suena */
  llegada: number
  portada: { id: string; url: string } | null
  paleta: Paleta | null
  /** la letra (de lrclib.net, la busca el agente); trae la clave de su canción */
  letra: Letra | null
}

export const useMusica = create<EstadoMusica>(() => ({
  musica: { activa: false },
  llegada: 0,
  portada: null,
  paleta: null,
  letra: null,
}))

export function recibirLetra(letra: Letra) {
  useMusica.setState({ letra })
}

export function recibirMusica(musica: Musica) {
  useMusica.setState({ musica, llegada: performance.now() })
}

/** Una portada nueva: se guarda y se le sacan los colores (para el fondo y el espectro). */
export function recibirPortada(id: string, url: string) {
  if (useMusica.getState().portada?.id === id) return
  const imagen = new Image()
  imagen.onload = () => useMusica.setState({ portada: { id, url }, paleta: paletaDeImagen(imagen) })
  imagen.onerror = () => useMusica.setState({ portada: null, paleta: null })
  imagen.src = url
}

/** En qué segundo va la canción ahora mismo (avanza sola mientras suena). */
export function posicionActual(t = performance.now()) {
  const { musica, llegada } = useMusica.getState()
  if (!musica.activa) return 0
  const p = musica.posicion + (musica.estado === 'reproduciendo' ? (t - llegada) / 1000 : 0)
  return musica.duracion > 0 ? Math.min(musica.duracion, p) : p
}

/** El espectro más reciente. Valores de 0 a 1. */
export const espectro = {
  izquierda: new Float32Array(BANDAS),
  derecha: new Float32Array(BANDAS),
  /** 0 = -60 dB, 1 = 0 dB */
  nivel: [0, 0] as [number, number],
  /** cuándo llegó el último (performance.now) */
  llegada: 0,
  /** los que llegaron desde el último dibujo del espectrograma (cada uno es una columna) */
  pendientes: [] as Uint8Array[],
  /** sonoridad de los últimos 30 s: una muestra cada 250 ms, de 0 (-60 dB) a 60 (0 dB) */
  sonoridad: new Serie(true, 250),
}

let maximo = 0
let reloj: ReturnType<typeof setInterval> | undefined

/** Un cuadro binario del agente (o del simulador): ver ESPECTRO en shared/protocolo.ts. */
export function recibirEspectro(cuadro: Uint8Array) {
  for (let i = 0; i < BANDAS; i++) {
    espectro.izquierda[i] = cuadro[1 + i] / 255
    espectro.derecha[i] = cuadro[1 + BANDAS + i] / 255
  }
  espectro.nivel = [cuadro[1 + 2 * BANDAS] / 255, cuadro[2 + 2 * BANDAS] / 255]
  espectro.llegada = performance.now()
  espectro.pendientes.push(cuadro)
  // si el espectrograma no se está viendo, no se juntan de más
  if (espectro.pendientes.length > 120) espectro.pendientes.splice(0, espectro.pendientes.length - 120)
  maximo = Math.max(maximo, (espectro.nivel[0] + espectro.nivel[1]) / 2)
  // la sonoridad se muestrea cada 250 ms (el pico de ese rato), desde que llega el primer cuadro
  reloj ??= setInterval(() => {
    espectro.sonoridad.agregar(maximo * 60)
    maximo = 0
  }, 250)
}
