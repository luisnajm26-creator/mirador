import { usePanel } from '../estado/panel'
import { IconoNucleos } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'

/** Una columna por hilo de la CPU; la columna crece con scaleY (nunca con height). */
export function Nucleos({ orden }: { orden: number }) {
  const nucleos = usePanel(s => s.sistema?.cpu.nucleos)
  const hilos = usePanel(s => s.equipo?.hilos)
  if (!nucleos) return null

  return (
    <Tarjeta area="nucleos" orden={orden}>
      <Etiqueta icono={<IconoNucleos />} texto="Hilos" extra={hilos ? `${hilos} hilos` : undefined} />
      <div className="nucleos">
        {nucleos.map((n, i) => (
          <div className="nucleo" key={i}>
            <span className="nucleo-valor">{Math.round(n)}</span>
            <div className="nucleo-columna">
              <div className="nucleo-relleno" style={{ transform: `scaleY(${Math.max(0.02, n / 100)})` }} />
            </div>
            <span className="nucleo-nombre">{i + 1}</span>
          </div>
        ))}
      </div>
    </Tarjeta>
  )
}
