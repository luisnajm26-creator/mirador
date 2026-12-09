/**
 * El sonido de la PC en la tablet. Llega en paquetes de ~50 ms (ver SONIDO en shared/protocolo.ts)
 * y cada uno se programa con WebAudio justo detrás del anterior, sobre un «colchón» de COLCHON
 * segundos: así un paquete que llega un poco tarde por el Wi-Fi no se oye cortado.
 * - Si el colchón se vacía (un corte largo), se vuelve a juntar antes de seguir sonando, y uno más
 *   grande (hasta COLCHON_MAXIMO): si el panel se atrasa al pasar de página, el corte pasa una vez
 *   y no a cada deslizada. Un poco más de retraso no se nota en la música; los cortes sí.
 * - Si se acumula de más (llegó una ráfaga atrasada), se tiran paquetes: el retraso no crece.
 * shortcut: el reloj de la PC y el de la tablet no van exactamente igual; con horas de uso el colchón
 * se vacía o se llena de vez en cuando (un corte mínimo). Si molesta, ajustar la velocidad poco a poco.
 */
import { create } from 'zustand'
import type { FuenteSonido } from '../../../shared/protocolo'
import { obtener } from '../lib/sonido'

const COLCHON = 0.15
const COLCHON_MAXIMO = 0.35
const MAXIMO = 0.5

const CLAVE_FUENTE = 'mirador.sonidoFuente'
/** activo: si suena aquí; fuente: solo la música o todo (se recuerda en la tablet) */
export const useSonido = create<{ activo: boolean; fuente: FuenteSonido }>(() => ({
  activo: false,
  fuente: localStorage.getItem(CLAVE_FUENTE) === 'todo' ? 'todo' : 'musica',
}))

export function elegirFuente(fuente: FuenteSonido) {
  localStorage.setItem(CLAVE_FUENTE, fuente)
  useSonido.setState({ fuente })
}

let volumen: GainNode | null = null
/** cuándo empieza el próximo paquete, en el reloj del contexto de audio */
let siguiente = 0
let colchon = COLCHON

/** Prende o apaga el sonido en la tablet. Va en el toque del botón: sin toque, la WebView no suena. */
export function cambiarSonido(activo: boolean) {
  const c = obtener()
  if (!c) return
  void c.resume().catch(() => {})
  if (!volumen) {
    volumen = c.createGain()
    volumen.connect(c.destination)
  }
  // entra y sale suave: nada de golpe
  const t = c.currentTime
  volumen.gain.cancelScheduledValues(t)
  volumen.gain.setValueAtTime(volumen.gain.value, t)
  volumen.gain.linearRampToValueAtTime(activo ? 1 : 0, t + 0.2)
  siguiente = 0
  colchon = COLCHON
  useSonido.setState({ activo })
}

export function recibirSonido(paquete: Uint8Array) {
  const c = obtener()
  if (!useSonido.getState().activo || !c || !volumen) return
  const datos = new DataView(paquete.buffer, paquete.byteOffset, paquete.byteLength)
  const frecuencia = datos.getUint32(1, true)
  const cuadros = (paquete.byteLength - 5) >> 2
  // createBuffer acepta de 3000 a 768000 Hz; fuera de eso el paquete viene mal
  if (cuadros === 0 || frecuencia < 3000 || frecuencia > 768000) return

  const ahora = c.currentTime
  if (siguiente < ahora) {
    if (siguiente > 0) colchon = Math.min(COLCHON_MAXIMO, colchon + 0.05) // se vació: no el primer paquete
    siguiente = ahora + colchon
  }
  else if (siguiente - ahora > MAXIMO) return

  // si la frecuencia de la PC no es la de la tablet, WebAudio la convierte al tocar
  const buffer = c.createBuffer(2, cuadros, frecuencia)
  const izquierda = buffer.getChannelData(0)
  const derecha = buffer.getChannelData(1)
  for (let i = 0; i < cuadros; i++) {
    izquierda[i] = datos.getInt16(5 + i * 4, true) / 32768
    derecha[i] = datos.getInt16(7 + i * 4, true) / 32768
  }
  const fuente = c.createBufferSource()
  fuente.buffer = buffer
  fuente.connect(volumen)
  fuente.start(siguiente)
  siguiente += buffer.duration
}
