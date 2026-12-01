import type { Calor } from '../lib/calor'
import { Cifra } from './Cifra'

/**
 * Un dato chico en píldora: «59 °C», «41 W», «144 FPS». Si trae `calor`, se tiñe
 * (fresco: verde, tibio: ámbar, caliente: rojo). Si el valor es null no se muestra.
 */
export function Dato(props: { valor: number | null | undefined; unidad: string; nombre?: string; calor?: Calor; decimales?: number }) {
  if (props.valor == null) return null
  const texto = props.decimales ? props.valor.toFixed(props.decimales) : String(Math.round(props.valor))
  return (
    <span className="dato" data-calor={props.calor}>
      {props.nombre && <span className="dato-nombre">{props.nombre}</span>}
      <span className="dato-valor">
        <Cifra texto={texto} />
      </span>
      <span className="dato-unidad">{props.unidad}</span>
    </span>
  )
}
