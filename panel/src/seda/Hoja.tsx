/**
 * La hoja: un panel grande encima de la página, para ver algo en detalle o ajustar algo sin irse
 * de donde se está. Se cierra con la X, tocando afuera o con Escape.
 */
import { useEffect, type ReactNode } from 'react'
import { usePresencia } from '../lib/presencia'
import { IconoCerrar } from './Iconos'

export function Hoja({ abierta, titulo, alCerrar, children }: { abierta: boolean; titulo: string; alCerrar: () => void; children: ReactNode }) {
  const { montado, saliendo } = usePresencia(abierta, 240)

  useEffect(() => {
    if (!abierta) return
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && alCerrar()
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  }, [abierta, alCerrar])

  if (!montado) return null
  return (
    <div className={`hoja-fondo ${saliendo ? 'saliendo' : ''}`} onClick={alCerrar}>
      <section className="hoja" role="dialog" aria-label={titulo} onClick={e => e.stopPropagation()}>
        <header className="hoja-cabeza">
          <h2>{titulo}</h2>
          <button className="hoja-cerrar" onClick={alCerrar} aria-label="Cerrar">
            <IconoCerrar />
          </button>
        </header>
        {children}
      </section>
    </div>
  )
}
