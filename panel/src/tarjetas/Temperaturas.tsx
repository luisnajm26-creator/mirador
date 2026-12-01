import { usePanel } from '../estado/panel'
import { calor, fraccion, type Pieza } from '../lib/calor'
import { Cifra } from '../seda/Cifra'
import { IconoTermometro } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'

function Fila(props: { nombre: string; grados: number; pieza: Pieza }) {
  const nivel = calor(props.pieza, props.grados)
  const f = fraccion(props.pieza, props.grados)
  return (
    <li className="termo" data-calor={nivel}>
      <span className="termo-nombre">{props.nombre}</span>
      <span className="termo-valor numero">
        <Cifra texto={String(Math.round(props.grados))} />
        <span className="unidad">°C</span>
      </span>
      {/* el degradado ocupa toda la barra: al llenarse se van viendo los colores más calientes */}
      <div className="termo-barra">
        <div className="termo-relleno" style={{ transform: `scaleX(${f})` }} />
      </div>
    </li>
  )
}

/** Todas las temperaturas que se pudieron leer, y los ventiladores que giran. */
export function Temperaturas({ orden }: { orden: number }) {
  const s = usePanel(st => st.sistema?.sensores)
  const hayDatos = usePanel(st => st.sistema !== null)
  if (!hayDatos) return null

  const filas: { nombre: string; grados: number | null | undefined; pieza: Pieza }[] = [
    { nombre: 'Procesador', grados: s?.cpu.temperatura, pieza: 'cpu' },
    { nombre: 'Gráfica', grados: s?.gpu?.temperatura, pieza: 'gpu' },
    { nombre: 'Gráfica · punto caliente', grados: s?.gpu?.puntoCaliente, pieza: 'puntoCaliente' },
    { nombre: 'Memoria RAM', grados: s?.ram.temperatura, pieza: 'ram' },
    ...(s?.discos ?? []).map(d => ({ nombre: d.nombre, grados: d.temperatura, pieza: 'disco' as const })),
  ]
  const visibles = filas.filter((f): f is { nombre: string; grados: number; pieza: Pieza } => f.grados != null)
  // «Fan #2» → «Placa 2»; el de la gráfica va al final
  const ventiladores = (s?.ventiladores ?? []).map(v => ({ nombre: v.nombre.replace(/^Fan #?/i, 'Placa '), rpm: v.rpm }))
  if (s?.gpu?.ventilador != null) ventiladores.push({ nombre: 'Gráfica', rpm: s.gpu.ventilador })

  return (
    <Tarjeta area="temps" orden={orden}>
      <Etiqueta icono={<IconoTermometro />} texto="Temperaturas" />
      <ul className="termos">
        {visibles.map(f => (
          <Fila key={f.nombre} {...f} />
        ))}
      </ul>
      {s && !s.administrador && (
        <p className="aviso">
          Para ver también el procesador, la RAM y los discos: en la PC, ícono de Mirador → «Activar todas las temperaturas».
        </p>
      )}
      {ventiladores.length > 0 && (
        <div className="ventiladores">
          <span className="detalle">Ventiladores</span>
          <span className="ventiladores-lista">
            {ventiladores.map(v => (
              <span key={v.nombre}>
                <b>{v.nombre}</b> {v.rpm > 0 ? `${Math.round(v.rpm)} rpm` : 'parado'}
              </span>
            ))}
          </span>
        </div>
      )}
    </Tarjeta>
  )
}
