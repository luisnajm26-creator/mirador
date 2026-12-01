import type { CSSProperties } from 'react'
import { useAvisos } from '../estado/avisos'

/** Un color estable por app (el mismo nombre siempre da el mismo tono), para las que no tienen logo. */
function tono(texto: string) {
  let h = 0
  for (const c of texto) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}

/** El logo de la app (si Windows lo dio) o su inicial en un círculo de color. */
export function IconoDeApp(props: { app: string; nombre: string; tam?: number }) {
  const icono = useAvisos(s => s.iconos[props.app])
  const tam = props.tam ?? 40
  if (icono) return <img className="icono-app" src={icono} alt="" style={{ width: tam, height: tam }} draggable={false} />
  const estilo = { width: tam, height: tam, fontSize: tam * 0.45, '--h': tono(props.nombre) } as CSSProperties
  return (
    <span className="icono-app inicial" style={estilo}>
      {props.nombre.charAt(0).toUpperCase()}
    </span>
  )
}
