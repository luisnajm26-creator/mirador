import { usePanel } from '../estado/panel'
import { tamano } from '../lib/formato'
import { IconoDisco } from '../seda/Iconos'
import { Barra, Etiqueta, Tarjeta } from '../seda/Tarjeta'

export function Discos({ orden }: { orden: number }) {
  const discos = usePanel(s => s.sistema?.discos)
  if (!discos) return null

  return (
    <Tarjeta area="discos" orden={orden}>
      <Etiqueta icono={<IconoDisco />} texto="Discos" />
      <ul className="discos">
        {discos.map(d => (
          <li key={d.nombre}>
            <div className="disco-fila">
              <b>{d.nombre}</b>
              <span className="detalle">
                {tamano(d.usado)} de {tamano(d.total)}
              </span>
            </div>
            <Barra valor={d.usado / Math.max(1, d.total)} />
          </li>
        ))}
      </ul>
    </Tarjeta>
  )
}
