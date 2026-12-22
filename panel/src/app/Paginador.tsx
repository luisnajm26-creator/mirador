/**
 * Páginas que se pasan deslizando el dedo (o con las flechas del teclado en la PC).
 *
 * Mientras el dedo arrastra, la página lo sigue tal cual; al soltar, un muelle la lleva a su
 * lugar con la velocidad que traía el dedo. Todo se pinta a mano en cada cuadro (transform de
 * la pista y opacidad de la marca del dock), sin pasar por React: así va parejo a 120 Hz.
 */
import { useEffect, useRef, type ReactNode } from 'react'
import { Muelle } from '../anim/muelle'
import { ahora, marcarPaginando } from '../anim/tiempo'
import { useNavegacion } from '../estado/navegacion'
import { IconoFijar } from '../seda/Iconos'
import { Insignia } from './Insignia'

export interface Pagina {
  id: string
  titulo: string
  icono: ReactNode
  contenido: ReactNode
}

/** Cuánto se resiste el borde (primera y última página) al jalar de más. */
const RESISTENCIA = 0.3

export function Paginador({ paginas }: { paginas: Pagina[] }) {
  const caja = useRef<HTMLDivElement>(null)
  const pista = useRef<HTMLDivElement>(null)
  const dock = useRef<HTMLElement>(null)
  const fijada = useNavegacion(s => s.fijada)
  // abre en la página fijada; sin ninguna, en la primera
  const primera = Math.max(0, paginas.findIndex(p => p.id === fijada))
  const muelle = useRef(new Muelle(primera, primera, 260, 32))
  const animacion = useRef(0)
  const ultima = paginas.length - 1

  function pintar() {
    const m = muelle.current
    const ancho = caja.current?.clientWidth ?? 0
    if (pista.current) pista.current.style.transform = `translate3d(${-m.valor * ancho}px, 0, 0)`
    dock.current?.querySelectorAll('button').forEach((b, i) => {
      b.style.setProperty('--activo', String(Math.max(0, 1 - Math.abs(m.valor - i))))
    })
    // Las páginas a 2 o más de distancia no se dibujan (.lejos: content-visibility). Sus cifras,
    // barras y el vinilo seguían animándose sin verse: con eso, al deslizar el hilo principal se
    // llenaba y el sonido de la PC se cortaba. Las vecinas sí, para que el arrastre no espere.
    for (let i = 0; i < (pista.current?.children.length ?? 0); i++)
      pista.current!.children[i].classList.toggle('lejos', Math.abs(m.valor - i) >= 2)
  }

  function animar() {
    marcarPaginando(true)
    if (animacion.current) return
    let antes = ahora()
    const paso = () => {
      const t = ahora()
      muelle.current.avanzar(t - antes)
      antes = t
      if (muelle.current.quieto()) {
        muelle.current.fijar(muelle.current.destino)
        pintar()
        animacion.current = 0
        marcarPaginando(false)
        return
      }
      pintar()
      animacion.current = requestAnimationFrame(paso)
    }
    animacion.current = requestAnimationFrame(paso)
  }

  function ir(i: number) {
    muelle.current.destino = Math.max(0, Math.min(ultima, i))
    useNavegacion.setState({ pagina: paginas[muelle.current.destino].id })
    animar()
  }

  function detener() {
    cancelAnimationFrame(animacion.current)
    animacion.current = 0
  }

  // pedidos de ir a una página desde otra parte (el aviso emergente, el contador de arriba)
  const pedido = useNavegacion(s => s.pedido)
  useEffect(() => {
    if (!pedido) return
    const i = paginas.findIndex(p => p.id === pedido.id)
    if (i >= 0) ir(i)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido])

  useEffect(() => {
    const el = caja.current!
    let inicio: { x: number; y: number; pagina: number; id: number } | null = null
    let arrastrando = false
    // las últimas posiciones del dedo, para saber con qué velocidad soltó
    let muestras: { t: number; p: number }[] = []

    const bajar = (e: PointerEvent) => {
      if (e.button !== 0) return
      inicio = { x: e.clientX, y: e.clientY, pagina: muelle.current.valor, id: e.pointerId }
      arrastrando = false
      muestras = []
    }
    const mover = (e: PointerEvent) => {
      if (!inicio || e.pointerId !== inicio.id) return
      const dx = e.clientX - inicio.x
      const dy = e.clientY - inicio.y
      if (!arrastrando) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return void (inicio = null) // era vertical
        if (Math.abs(dx) < 10) return
        arrastrando = true
        marcarPaginando(true)
        detener()
        muelle.current.velocidad = 0
        el.setPointerCapture(e.pointerId)
      }
      let p = inicio.pagina - dx / el.clientWidth
      if (p < 0) p *= RESISTENCIA
      if (p > ultima) p = ultima + (p - ultima) * RESISTENCIA
      muelle.current.fijar(p)
      const t = ahora()
      muestras.push({ t, p })
      muestras = muestras.filter(m => t - m.t < 100)
      pintar()
    }
    const soltar = (e: PointerEvent) => {
      if (!inicio || e.pointerId !== inicio.id) return
      const desde = inicio.pagina
      inicio = null
      if (!arrastrando) return
      arrastrando = false
      // velocidad en páginas por milisegundo
      const a = muestras[0]
      const b = muestras[muestras.length - 1]
      const v = a && b && b.t > a.t ? (b.p - a.p) / (b.t - a.t) : 0
      const actual = muelle.current.valor
      // un movimiento rápido pasa de página aunque haya sido corto; nunca más de una
      let destino = Math.round(actual + v * 200)
      destino = Math.max(Math.round(desde) - 1, Math.min(Math.round(desde) + 1, destino))
      muelle.current.velocidad = v * 1000
      ir(destino)
    }
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') ir(Math.round(muelle.current.destino) + 1)
      if (e.key === 'ArrowLeft') ir(Math.round(muelle.current.destino) - 1)
    }
    const alCambiarTamano = () => pintar()

    el.addEventListener('pointerdown', bajar)
    el.addEventListener('pointermove', mover)
    el.addEventListener('pointerup', soltar)
    el.addEventListener('pointercancel', soltar)
    addEventListener('keydown', tecla)
    addEventListener('resize', alCambiarTamano)
    pintar()
    useNavegacion.setState({ pagina: paginas[Math.round(muelle.current.destino)].id })
    return () => {
      detener()
      el.removeEventListener('pointerdown', bajar)
      el.removeEventListener('pointermove', mover)
      el.removeEventListener('pointerup', soltar)
      el.removeEventListener('pointercancel', soltar)
      removeEventListener('keydown', tecla)
      removeEventListener('resize', alCambiarTamano)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ultima])

  return (
    <>
      <div className="paginas" ref={caja}>
        <div className="pista" ref={pista}>
          {paginas.map(p => (
            <div className="pagina" key={p.id} aria-label={p.titulo}>
              {p.contenido}
            </div>
          ))}
        </div>
      </div>
      <nav className="dock" ref={dock}>
        {paginas.map((p, i) => (
          <button key={p.id} aria-label={p.titulo} onClick={() => ir(i)}>
            <span className="dock-icono">{p.icono}</span>
            {/* la marca de «aquí estás»: su opacidad la mueve el paginador, cuadro a cuadro */}
            <span className="dock-activo">{p.icono}</span>
            <Insignia id={p.id} />
            <span className={`dock-fijada ${fijada === p.id ? 'hay' : ''}`}>
              <IconoFijar />
            </span>
          </button>
        ))}
      </nav>
    </>
  )
}
