/**
 * Página «Pantalla» (prueba): la pantalla de la PC en vivo (el monitor virtual, si está instalado;
 * si no, un espejo del principal) y, arriba, cuántos cuadros por segundo se dibujan, cuánto llega y
 * el retraso. Solo se ve, no se toca.
 * En pantalla completa el video tapa todo, también el paginador (va en un portal en <body>, fuera de
 * él): deslizar no cambia de página. Un toque sale.
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { verPantalla } from '../conexion/cliente'
import { usePanel } from '../estado/panel'
import { IconoPantalla } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'
import { ponerLienzo, usePantalla } from './video'

export function PaginaPantalla() {
  const { activo, fps, mbits, retraso } = usePantalla()
  const via = usePanel(s => s.via)
  const [completa, setCompleta] = useState(false)
  const chico = useRef<HTMLCanvasElement>(null)
  const grande = useRef<HTMLCanvasElement>(null)
  // se dibuja en un solo lienzo: el que se ve
  useEffect(() => {
    ponerLienzo(completa ? grande.current : chico.current)
    return () => ponerLienzo(null)
  }, [completa])
  // si se deja de ver (o se cae la conexión), se sale de pantalla completa
  useEffect(() => {
    if (!activo) setCompleta(false)
  }, [activo])

  const datos = activo ? `${fps} fps · ${mbits} Mbit/s · ${retraso === null ? '…' : `${retraso} ms`}` : 'Prueba'
  return (
    <div className="rejilla pantalla">
      <Tarjeta area="pantalla" orden={0} className="t-pantalla">
        <Etiqueta icono={<IconoPantalla />} texto="Pantalla de la PC" extra={datos} />
        <div className={`pantalla-marco ${activo ? 'activo' : ''}`}>
          <canvas ref={chico} className="pantalla-lienzo" />
          {/* los botones están siempre; aparecen y se van con opacidad */}
          <button className="pantalla-ver" onClick={() => verPantalla(true)} disabled={activo || via === 'navegador'}>
            {via === 'navegador' ? 'Ábrela desde la tablet' : 'Ver la pantalla de la PC'}
          </button>
        </div>
        <div className="pantalla-botones">
          <button className="pantalla-dejar pantalla-ajustes" onClick={() => usePantalla.setState({ ajustando: true })}>
            Ajustes
          </button>
          <button className="pantalla-dejar" onClick={() => setCompleta(true)} disabled={!activo}>
            Pantalla completa
          </button>
          <button className="pantalla-dejar" onClick={() => verPantalla(false)} disabled={!activo}>
            Dejar de ver
          </button>
        </div>
      </Tarjeta>
      {createPortal(
        <div className={`pantalla-completa ${completa ? 'visible' : ''}`} onClick={() => setCompleta(false)}>
          <canvas ref={grande} className="pantalla-lienzo" />
        </div>,
        document.body,
      )}
    </div>
  )
}
