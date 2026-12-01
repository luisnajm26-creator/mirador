/**
 * Lo que se ve del sonido: espectro estéreo, espectrograma y sonoridad. Los tres dibujan en
 * canvas cada cuadro con el espectro que llega 60 veces por segundo (estado/musica.ts), sin pasar
 * por React, y solo mientras están a la vista.
 */
import { useEffect, useRef } from 'react'
import { BANDAS } from '../../../shared/protocolo'
import { ahora, estaPaginando } from '../anim/tiempo'
import { espectro } from '../estado/musica'
import { Grafica } from '../seda/Grafica'
import { IconoAltavoz, IconoOnda } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'
import { lectorDeColor, rgb } from './colores'

/** Corre `dibujar` en cada cuadro mientras el canvas se ve; le pasa el contexto, tamaño y tiempo. */
function useLienzo(dibujar: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number, el: HTMLCanvasElement) => void) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const funcion = useRef(dibujar)
  funcion.current = dibujar
  useEffect(() => {
    const canvas = lienzo.current!
    const ctx = canvas.getContext('2d')!
    let cuadro = 0
    let antes = ahora()
    const paso = () => {
      cuadro = requestAnimationFrame(paso)
      const t = ahora()
      // quieto mientras se pasa de página: toda la potencia va al deslizamiento
      if (estaPaginando()) return
      const dpr = devicePixelRatio || 1
      const w = Math.round(canvas.clientWidth * dpr)
      const h = Math.round(canvas.clientHeight * dpr)
      if (!w || !h) return
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      funcion.current(ctx, w, h, t, Math.min(64, t - antes), canvas)
      antes = t
    }
    const observador = new IntersectionObserver(([visto]) => {
      cancelAnimationFrame(cuadro)
      if (visto?.isIntersecting) {
        antes = ahora()
        cuadro = requestAnimationFrame(paso)
      }
    })
    observador.observe(canvas)
    return () => {
      observador.disconnect()
      cancelAnimationFrame(cuadro)
    }
  }, [])
  return lienzo
}

/**
 * Espectro estéreo: el canal izquierdo crece hacia arriba y el derecho hacia abajo, desde una
 * línea al centro. Cada barra sube rápido y baja lento (como los medidores de verdad) y deja
 * una marquita en su punto más alto que cae despacio.
 */
export function Espectro({ orden }: { orden: number }) {
  const estado = useRef({
    l: new Float32Array(BANDAS),
    r: new Float32Array(BANDAS),
    picoL: new Float32Array(BANDAS),
    picoR: new Float32Array(BANDAS),
    color: null as ((t: number) => string) | null,
  })
  const lienzo = useLienzo((ctx, w, h, t, dt, el) => {
    const e = estado.current
    e.color ??= lectorDeColor(el, '--musica')
    const color = e.color(t)
    // si dejaron de llegar cuadros (pausa, sin conexión), todo baja a cero
    const vigente = t - espectro.llegada < 300
    const subir = 1 - Math.exp(-dt / 22)
    const bajar = 1 - Math.exp(-dt / 140)
    const caida = dt * 0.00045
    for (let i = 0; i < BANDAS; i++) {
      for (const [actual, pico, fuente] of [
        [e.l, e.picoL, espectro.izquierda],
        [e.r, e.picoR, espectro.derecha],
      ] as const) {
        const objetivo = vigente ? fuente[i] : 0
        actual[i] += (objetivo - actual[i]) * (objetivo > actual[i] ? subir : bajar)
        pico[i] = Math.max(actual[i], pico[i] - caida)
      }
    }

    ctx.clearRect(0, 0, w, h)
    const medio = h / 2
    const paso = w / BANDAS
    const ancho = Math.max(1, paso * 0.56)
    const alto = medio - 6
    const [cr, cg, cb] = rgb(color)
    const arriba = ctx.createLinearGradient(0, medio - alto, 0, medio)
    arriba.addColorStop(0, `rgba(${cr},${cg},${cb},1)`)
    arriba.addColorStop(1, `rgba(${cr},${cg},${cb},0.35)`)
    const abajo = ctx.createLinearGradient(0, medio, 0, medio + alto)
    abajo.addColorStop(0, `rgba(${cr},${cg},${cb},0.35)`)
    abajo.addColorStop(1, `rgba(${cr},${cg},${cb},0.75)`)

    for (let i = 0; i < BANDAS; i++) {
      const x = i * paso + (paso - ancho) / 2
      const hl = Math.max(1, e.l[i] * alto)
      const hr = Math.max(1, e.r[i] * alto)
      ctx.fillStyle = arriba
      ctx.fillRect(x, medio - hl, ancho, hl)
      ctx.fillStyle = abajo
      ctx.fillRect(x, medio, ancho, hr)
      // las marquitas de los picos
      ctx.fillStyle = `rgba(${cr},${cg},${cb},0.9)`
      ctx.fillRect(x, medio - e.picoL[i] * alto - 3, ancho, 2)
      ctx.fillRect(x, medio + e.picoR[i] * alto + 1, ancho, 2)
    }
    // la línea del centro
    ctx.fillStyle = `rgba(${cr},${cg},${cb},0.25)`
    ctx.fillRect(0, medio - 0.5, w, 1)
  })

  return (
    <Tarjeta area="espectro" orden={orden}>
      <Etiqueta icono={<IconoOnda />} texto="Espectro estéreo" extra="Izq ▲ · Der ▼" />
      <canvas ref={lienzo} className="lienzo" />
    </Tarjeta>
  )
}

/**
 * Espectrograma: cada cuadro de espectro que llega es una columna de colores (graves abajo,
 * agudos arriba, más intenso = más color). El dibujo se corre a la izquierda y la columna nueva
 * entra por la derecha: así se ven los últimos segundos del sonido como una tela.
 */
export function Espectrograma({ orden }: { orden: number }) {
  const estado = useRef({
    color: null as ((t: number) => string) | null,
    color2: null as ((t: number) => string) | null,
    tabla: [] as string[],
    tablaDe: '',
  })
  const lienzo = useLienzo((ctx, w, h, t, _dt, el) => {
    const e = estado.current
    e.color ??= lectorDeColor(el, '--musica')
    e.color2 ??= lectorDeColor(el, '--musica-2')
    const color = e.color(t)
    const color2 = e.color2(t)
    // 64 tonos, armados una vez por color. Con contraste: casi toda la música cae en el mismo
    // rango, así que lo de abajo del 30 % no se pinta y de ahí sube en curva; lo más fuerte
    // se va hacia el segundo color de la portada. Sin esto se veía un bloque sólido.
    if (e.tablaDe !== color + color2) {
      const a = rgb(color)
      const b = rgb(color2)
      e.tabla = Array.from({ length: 64 }, (_, i) => {
        const v = Math.max(0, (i / 63 - 0.3) / 0.7)
        const m = Math.pow(v, 2)
        const c = a.map((x, k) => Math.round(x + (b[k] - x) * m))
        return `rgba(${c[0]},${c[1]},${c[2]},${Math.pow(v, 1.5).toFixed(3)})`
      })
      e.tablaDe = color + color2
    }
    const columnas = espectro.pendientes.splice(0)
    if (columnas.length === 0) return
    const ancho = Math.max(1, Math.round(2 * (devicePixelRatio || 1)))
    const correr = Math.min(w, columnas.length * ancho)
    // corre lo que ya estaba dibujado. Con 'copy' la copia REEMPLAZA lo que había; con el modo
    // normal se pintaba encima y la transparencia se acumulaba hasta quedar un bloque sólido
    ctx.globalCompositeOperation = 'copy'
    ctx.drawImage(ctx.canvas, -correr, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(w - correr, 0, correr, h)
    const alto = h / BANDAS
    columnas.forEach((cuadro, k) => {
      const x = w - correr + k * ancho
      for (let b = 0; b < BANDAS; b++) {
        // mezcla de los dos canales; el color se elige de la tabla (0–63)
        const v = (cuadro[1 + b] + cuadro[1 + BANDAS + b]) / 2
        const i = Math.round((v / 255) * 63)
        if (i < 20) continue // por debajo del 30 %: transparente (ver la tabla)
        ctx.fillStyle = e.tabla[i]
        ctx.fillRect(x, h - (b + 1) * alto, ancho, Math.ceil(alto))
      }
    })
  })

  return (
    <Tarjeta area="espectrograma" orden={orden}>
      <Etiqueta icono={<IconoOnda />} texto="Espectrograma" extra="Graves ↓ · Agudos ↑" />
      <canvas ref={lienzo} className="lienzo lienzo-espectrograma" />
    </Tarjeta>
  )
}

/** Sonoridad: medidores de cada canal (en dB) y la historia de los últimos 30 segundos. */
export function Sonoridad({ orden }: { orden: number }) {
  const medidorL = useRef<HTMLDivElement>(null)
  const medidorR = useRef<HTMLDivElement>(null)
  const texto = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let cuadro = 0
    let antes = ahora()
    const suave = [0, 0]
    let ultimo = ''
    let escrito = 0
    const pintar = () => {
      cuadro = requestAnimationFrame(pintar)
      const t = ahora()
      const dt = Math.min(64, t - antes)
      antes = t
      const vigente = t - espectro.llegada < 300
      ;[0, 1].forEach(c => {
        const objetivo = vigente ? espectro.nivel[c] : 0
        suave[c] += (objetivo - suave[c]) * (1 - Math.exp(-dt / (objetivo > suave[c] ? 30 : 160)))
      })
      if (medidorL.current) medidorL.current.style.transform = `scaleX(${suave[0]})`
      if (medidorR.current) medidorR.current.style.transform = `scaleX(${suave[1]})`
      // el número cambia 4 veces por segundo (más rápido no se alcanza a leer)
      if (t - escrito > 250 && texto.current) {
        escrito = t
        const db = ((suave[0] + suave[1]) / 2) * 60 - 60
        const nuevo = db <= -59 ? '—' : `${Math.round(db)}`
        if (nuevo !== ultimo) texto.current.textContent = ultimo = nuevo
      }
    }
    cuadro = requestAnimationFrame(pintar)
    return () => cancelAnimationFrame(cuadro)
  }, [])

  return (
    <Tarjeta area="sonoridad" orden={orden}>
      <Etiqueta icono={<IconoAltavoz />} texto="Sonoridad" extra="Últimos 30 s" />
      <div className="sonoridad-cabeza">
        <span className="numero numero-medio">
          <span ref={texto}>—</span>
          <span className="unidad">dB</span>
        </span>
        <div className="medidores">
          <div className="medidor">
            <span>I</span>
            <div className="medidor-pista">
              <div className="medidor-relleno" ref={medidorL} />
            </div>
          </div>
          <div className="medidor">
            <span>D</span>
            <div className="medidor-pista">
              <div className="medidor-relleno" ref={medidorR} />
            </div>
          </div>
        </div>
      </div>
      <Grafica alBorde segundos={30} tope={60} etiqueta={() => '0 dB'} lineas={[{ serie: espectro.sonoridad, color: '--musica' }]} />
    </Tarjeta>
  )
}
