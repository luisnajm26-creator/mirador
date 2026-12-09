/**
 * La pantalla de la PC (prueba): cada cuadro H.264 que llega (ver PANTALLA en shared/protocolo.ts)
 * se abre con VideoDecoder (WebCodecs, con el chip de la tablet) y se dibuja en un lienzo en cuanto
 * sale, sin esperar al siguiente cuadro de la pantalla: lo que importa es el retraso.
 * - Hasta tener un cuadro clave no se decodifica nada (un video H.264 empieza solo desde uno).
 * - Si el decodificador se atrasa, se saltan cuadros hasta el próximo clave (llega uno por segundo)
 *   en vez de acumular retraso.
 * - Sin `description` en la configuración, VideoDecoder espera Annex B, que es como llega.
 */
import { create } from 'zustand'
import { ajustesDePantalla, type AjustesPantalla } from '../../../shared/protocolo'
import { estaPaginando } from '../anim/tiempo'
import { ecoPantalla } from '../conexion/cliente'

interface EstadoPantalla {
  activo: boolean
  /** cuadros dibujados en el último segundo */
  fps: number
  /** lo que llegó en el último segundo, en Mbit/s */
  mbits: number
  /** de la salida del agente hasta dibujarse, en ms (lo mide el agente con el eco) */
  retraso: number | null
  /** cómo se pide la pantalla (se recuerdan en la tablet) */
  ajustes: AjustesPantalla
  /** si la hoja de ajustes está abierta */
  ajustando: boolean
}

const CLAVE_AJUSTES = 'mirador.pantalla'

function ajustesGuardados() {
  try {
    return ajustesDePantalla(JSON.parse(localStorage.getItem(CLAVE_AJUSTES) ?? 'null'))
  } catch {
    return ajustesDePantalla(null)
  }
}

export const usePantalla = create<EstadoPantalla>(() => ({ activo: false, fps: 0, mbits: 0, retraso: null, ajustes: ajustesGuardados(), ajustando: false }))

export function guardarAjustes(ajustes: AjustesPantalla) {
  localStorage.setItem(CLAVE_AJUSTES, JSON.stringify(ajustes))
  usePantalla.setState({ ajustes })
}

let lienzo: HTMLCanvasElement | null = null
let decodificador: VideoDecoder | null = null
let codec = ''
let esperaClave = true
let dibujados = 0
let bytes = 0
let ultimoEco = 0
let reloj: ReturnType<typeof setInterval> | undefined

export function ponerLienzo(c: HTMLCanvasElement | null) {
  lienzo = c
}

/** Prende o apaga la recepción aquí (el pedido a la PC lo manda cliente.ts). */
export function cambiarPantalla(activo: boolean) {
  usePantalla.setState({ activo, fps: 0, mbits: 0, retraso: null })
  cerrarDecodificador()
  clearInterval(reloj)
  if (activo)
    reloj = setInterval(() => {
      usePantalla.setState({ fps: dibujados, mbits: Math.round((bytes * 8) / 1e5) / 10 })
      dibujados = 0
      bytes = 0
    }, 1000)
}

export function recibirRetraso(ms: number) {
  usePantalla.setState({ retraso: ms })
}

function cerrarDecodificador() {
  if (decodificador && decodificador.state !== 'closed') decodificador.close()
  decodificador = null
  codec = ''
  esperaClave = true
}

/** «avc1.PPCCLL» con el perfil, las restricciones y el nivel del SPS (la porción tipo 7). */
function codecDelSps(d: Uint8Array) {
  for (let i = 0; i + 6 < d.length; i++) {
    if (d[i] === 0 && d[i + 1] === 0 && d[i + 2] === 1 && (d[i + 3] & 31) === 7) {
      const hex = (n: number) => n.toString(16).padStart(2, '0')
      return `avc1.${hex(d[i + 4])}${hex(d[i + 5])}${hex(d[i + 6])}`
    }
  }
  return null
}

function dibujar(cuadro: VideoFrame) {
  // mientras se pasa de página no se dibuja (toda la potencia al deslizamiento); el cuadro sí se cierra
  if (lienzo && !estaPaginando()) {
    if (lienzo.width !== cuadro.displayWidth || lienzo.height !== cuadro.displayHeight) {
      lienzo.width = cuadro.displayWidth
      lienzo.height = cuadro.displayHeight
    }
    lienzo.getContext('2d')?.drawImage(cuadro, 0, 0)
  }
  dibujados++
  // cada 2 s, el agente mide cuánto tardó este cuadro desde que salió de él
  const ahora = performance.now()
  if (ahora - ultimoEco > 2000) {
    ultimoEco = ahora
    ecoPantalla(cuadro.timestamp / 1000)
  }
  cuadro.close()
}

export function recibirCuadro(paquete: Uint8Array) {
  if (!usePantalla.getState().activo) return
  const clave = paquete[1] === 1
  const salida = new DataView(paquete.buffer, paquete.byteOffset, paquete.byteLength).getUint32(2)
  const datos = paquete.subarray(6)
  bytes += datos.byteLength

  if (clave) {
    const nuevo = codecDelSps(datos)
    if (nuevo && nuevo !== codec) {
      if (!decodificador || decodificador.state === 'closed')
        decodificador = new VideoDecoder({
          output: dibujar,
          error: e => {
            console.warn('Pantalla:', e.message)
            cerrarDecodificador()
          },
        })
      decodificador.configure({ codec: nuevo, optimizeForLatency: true, hardwareAcceleration: 'prefer-hardware' })
      codec = nuevo
    }
    esperaClave = false
  }
  if (esperaClave || !decodificador || decodificador.state !== 'configured') return
  if (!clave && decodificador.decodeQueueSize > 3) {
    esperaClave = true
    return
  }
  // el momento de salida del agente viaja como «timestamp» (µs) y vuelve en el cuadro decodificado
  decodificador.decode(new EncodedVideoChunk({ type: clave ? 'key' : 'delta', timestamp: salida * 1000, data: datos }))
}
