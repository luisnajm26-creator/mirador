/**
 * Gráfica de línea dibujada en canvas en cada cuadro: línea con brillo, relleno de color que se
 * desvanece hacia abajo y un punto vivo en el valor actual.
 *
 * Los datos llegan una vez por segundo, pero la línea se desliza sin parar: entre muestra y
 * muestra se corre hacia la izquierda según el tiempo que pasó. Así se ve continua a 120 Hz.
 * Lee el historial directo (sin React), por eso no hace que nada más se vuelva a dibujar, y solo
 * dibuja mientras está a la vista.
 *
 * La escala se ajusta a lo que se ve (con un mínimo, para que el ruido no parezca montaña) y se
 * mueve con un muelle, así nunca salta. Una etiqueta discreta arriba dice hasta cuánto llega.
 */
import { useEffect, useRef } from 'react'
import { Muelle } from '../anim/muelle'
import { ahora, estaCongelado, estaPaginando } from '../anim/tiempo'
import { LARGO, type Serie } from '../estado/historial'

interface Linea {
  serie: Serie
  /** variable de CSS con el color: '--acento' */
  color: string
  /** sin relleno, solo la línea (para la segunda línea de una gráfica doble) */
  soloLinea?: boolean
}

interface Propiedades {
  lineas: Linea[]
  /** cuántos segundos se ven (como mucho LARGO) */
  segundos?: number
  /** escala fija (por ejemplo 100 para porcentajes que se comparan entre sí) */
  tope?: number
  /** escala automática: nunca menos que esto… */
  topeMinimo?: number
  /** …ni más que esto (100 en porcentajes) */
  topeMaximo?: number
  /** cómo se escribe el tope en la etiqueta («50 %», «2.0 MB/s»); sin esto no hay etiqueta */
  etiqueta?: (valor: number) => string
  /** de orilla a orilla de la tarjeta (sin sus márgenes) */
  alBorde?: boolean
  className?: string
}

/** Redondea hacia arriba a un número "bonito" (10, 20, 25, 50, 100…) para la escala. */
function bonito(v: number) {
  const base = 10 ** Math.floor(Math.log10(Math.max(v, 1e-9)))
  for (const m of [1, 2, 2.5, 5, 10]) if (v <= m * base) return m * base
  return 10 * base
}

export function Grafica(props: Propiedades) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const config = useRef(props)
  config.current = props

  useEffect(() => {
    const canvas = lienzo.current!
    const ctx = canvas.getContext('2d')!
    let colores: string[] = []
    let tinta = '#8c919c'
    let anteriorTema = ''
    let colorLeido = -Infinity
    const tope = new Muelle(0, 0, 60, 16)
    let antes = ahora()
    let cuadro = 0

    const dibujar = () => {
      cuadro = requestAnimationFrame(dibujar)
      const t = ahora()
      if (estaCongelado() && t === antes && canvas.width > 0) return
      // a 60 por segundo basta (se desliza despacio), y quieta mientras se pasa de página
      if ((t - antes < 15 && canvas.width > 0) || estaPaginando()) return
      const dt = t - antes
      antes = t
      const { lineas, segundos = 60, tope: topeFijo, topeMinimo = 1, topeMaximo = Infinity, etiqueta } = config.current
      // cuántas muestras caben en esos segundos (casi todas las series van a una por segundo)
      const periodo = lineas[0]?.serie.periodo ?? 1000
      const n = Math.min(LARGO, Math.round((segundos * 1000) / periodo))

      // tamaño real en píxeles de la pantalla (nítido en la tablet)
      const dpr = devicePixelRatio || 1
      const w = Math.round(canvas.clientWidth * dpr)
      const h = Math.round(canvas.clientHeight * dpr)
      if (w === 0 || h === 0) return
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }

      // colores del tema: se vuelven a leer si cambia claro/oscuro, y cada medio segundo (los de la
      // música cambian con la portada); leer estilos en cada cuadro costaría de más
      const tema = matchMedia('(prefers-color-scheme: dark)').matches ? 'noche' : 'perla'
      if (tema !== anteriorTema || colores.length !== lineas.length || t - colorLeido > 500) {
        const estilo = getComputedStyle(canvas)
        colores = lineas.map(l => estilo.getPropertyValue(l.color).trim() || '#3a7afe')
        tinta = estilo.getPropertyValue('--tinta-3').trim() || tinta
        anteriorTema = tema
        colorLeido = t
      }

      // escala
      if (topeFijo) tope.fijar(topeFijo)
      else {
        let max = 0
        for (const { serie } of lineas) for (let i = LARGO - n - 1; i < LARGO; i++) max = Math.max(max, serie.valores[i] ?? 0)
        tope.destino = Math.min(topeMaximo, bonito(Math.max(topeMinimo, max * 1.15)))
        // la primera vez salta directo (si no, arranca con un pico enorme)
        if (tope.valor === 0) tope.fijar(tope.destino)
        tope.avanzar(dt)
      }

      ctx.clearRect(0, 0, w, h)
      const arriba = 22 * dpr // aire para la etiqueta y el brillo
      const abajo = 2 * dpr
      const alto = h - arriba - abajo
      const paso = w / (n - 1)
      const y = (v: number) => h - abajo - (Math.max(0, v) / tope.valor) * alto

      // guías: la mitad y el tope, muy tenues
      ctx.strokeStyle = hacerTransparente(tinta, 0.18)
      ctx.lineWidth = 1 * dpr
      ctx.setLineDash([3 * dpr, 5 * dpr])
      for (const f of [0.5, 1]) {
        const gy = Math.round(h - abajo - f * alto) + 0.5
        ctx.beginPath()
        ctx.moveTo(0, gy)
        ctx.lineTo(w, gy)
        ctx.stroke()
      }
      ctx.setLineDash([])
      if (etiqueta) {
        ctx.fillStyle = tinta
        ctx.font = `700 ${11 * dpr}px 'Nunito Mirador', system-ui, sans-serif`
        ctx.textBaseline = 'bottom'
        ctx.textAlign = 'right'
        ctx.fillText(etiqueta(tope.valor), w - 14 * dpr, h - abajo - alto - 4 * dpr)
      }

      const vivos: { x: number; y: number; color: string }[] = []
      lineas.forEach(({ serie, soloLinea }, k) => {
        if (serie.cuenta < 2) return
        // de 0 (acaba de llegar una muestra) a 1 (ya pasó un segundo)
        const avance = Math.min(1, Math.max(0, (t - serie.llegada) / serie.periodo))
        const desplazamiento = paso * (1 - avance)
        const visibles = Math.min(serie.cuenta, n + 1)
        // la muestra más nueva entra desde fuera del borde derecho: así nunca aparece de golpe
        const x = (desdeElFinal: number) => w + desplazamiento - desdeElFinal * paso
        const color = colores[k]

        ctx.beginPath()
        // curva suave: de punto medio a punto medio, con cada muestra como control
        let px = x(visibles - 1)
        let py = y(serie.valores[LARGO - visibles])
        ctx.moveTo(px, py)
        for (let j = visibles - 2; j >= 0; j--) {
          const nx = x(j)
          const ny = y(serie.valores[LARGO - 1 - j])
          ctx.quadraticCurveTo(px, py, (px + nx) / 2, (py + ny) / 2)
          px = nx
          py = ny
        }
        ctx.lineTo(px, py)
        ctx.lineJoin = 'round'
        ctx.lineCap = 'round'
        // brillo: la misma línea, ancha y transparente, debajo
        ctx.lineWidth = 9 * dpr
        ctx.strokeStyle = hacerTransparente(color, 0.12)
        ctx.stroke()
        ctx.lineWidth = 2.4 * dpr
        ctx.strokeStyle = color
        ctx.stroke()

        // relleno: del color a transparente
        if (!soloLinea) {
          ctx.lineTo(px, h)
          ctx.lineTo(x(visibles - 1), h)
          ctx.closePath()
          const degradado = ctx.createLinearGradient(0, arriba, 0, h)
          degradado.addColorStop(0, hacerTransparente(color, 0.36))
          degradado.addColorStop(1, hacerTransparente(color, 0.02))
          ctx.fillStyle = degradado
          ctx.fill()
        }

        // el punto vivo, un poco antes del borde (pegado a la orilla, la tarjeta lo cortaba):
        // su valor sale de las dos muestras entre las que cae
        const xv = w - 18 * dpr
        const d = (w + desplazamiento - xv) / paso
        const j = Math.floor(d)
        const a = serie.valores[LARGO - 1 - j] ?? 0
        const b = serie.valores[LARGO - 2 - j] ?? a
        vivos.push({ x: xv, y: y(a + (b - a) * (d - j)), color })
      })

      // la orilla izquierda se desvanece: la historia "se pierde" en vez de cortarse
      const orilla = w * 0.14
      const borrar = ctx.createLinearGradient(0, 0, orilla, 0)
      borrar.addColorStop(0, 'rgba(0,0,0,1)')
      borrar.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = borrar
      ctx.fillRect(0, 0, orilla, h)
      ctx.globalCompositeOperation = 'source-over'

      // los puntos vivos van al final, encima de todo, con un halo que late
      const latido = 0.5 + 0.5 * Math.sin(t / 420)
      for (const p of vivos) {
        ctx.fillStyle = hacerTransparente(p.color, 0.14 + 0.12 * latido)
        ctx.beginPath()
        ctx.arc(p.x, p.y, (8 + 3 * latido) * dpr, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = p.color
        ctx.beginPath()
        ctx.arc(p.x, p.y, 4 * dpr, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // Solo se dibuja mientras se ve: la página de al lado (o una tarjeta tapada) no gasta nada.
    // IntersectionObserver también se entera cuando el paginador la saca de la vista con transform.
    const observador = new IntersectionObserver(([visto]) => {
      cancelAnimationFrame(cuadro)
      cuadro = 0
      if (visto?.isIntersecting) {
        antes = ahora()
        cuadro = requestAnimationFrame(dibujar)
      }
    })
    observador.observe(canvas)
    return () => {
      observador.disconnect()
      cancelAnimationFrame(cuadro)
    }
  }, [])

  return <canvas ref={lienzo} className={`grafica ${props.alBorde ? 'al-borde' : ''} ${props.className ?? ''}`} />
}

/** «#3a7afe» → «rgba(58,122,254,0.2)» */
function hacerTransparente(color: string, alfa: number) {
  const hex = color.replace('#', '')
  if (hex.length !== 6) return color
  const n = parseInt(hex, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alfa})`
}
