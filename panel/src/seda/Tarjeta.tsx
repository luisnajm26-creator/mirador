import type { CSSProperties, ReactNode } from 'react'
import { irAPagina } from '../estado/navegacion'

/**
 * La pieza básica de Seda. `orden` escalona su entrada (cada tarjeta aparece un poco
 * después que la anterior); `area` es su lugar en la rejilla de la página. Con `ir`, tocarla
 * lleva a esa página.
 */
export function Tarjeta(props: { area: string; orden: number; className?: string; ir?: string; children: ReactNode }) {
  const { ir } = props
  const estilo = { gridArea: props.area, '--i': props.orden } as CSSProperties
  return (
    <section className={`tarjeta ${ir ? 'tarjeta-toca' : ''} ${props.className ?? ''}`} style={estilo} onClick={ir ? () => irAPagina(ir) : undefined}>
      {props.children}
      {/* para el teclado y los lectores de pantalla; su clic sube a la tarjeta */}
      {ir && (
        <button className="tarjeta-ir" aria-label={`Ir a ${ir}`}>
          ›
        </button>
      )}
    </section>
  )
}

/** Etiqueta en mayúsculas con su ícono azul y, a la derecha, un dato extra opcional. */
export function Etiqueta(props: { icono: ReactNode; texto: string; extra?: string }) {
  return (
    <div className="etiqueta">
      {props.icono}
      <span>{props.texto}</span>
      {props.extra && <span className="etiqueta-extra">{props.extra}</span>}
    </div>
  )
}

/** Barra de avance; `valor` de 0 a 1. Se mueve con transform (scaleX), nunca con width. */
export function Barra(props: { valor: number; className?: string }) {
  const v = Math.max(0, Math.min(1, props.valor))
  return (
    <div className={`barra ${props.className ?? ''}`}>
      <div className="barra-relleno" style={{ transform: `scaleX(${v})` }} />
    </div>
  )
}
