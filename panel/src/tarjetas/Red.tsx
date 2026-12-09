import { historial } from '../estado/historial'
import { usePanel } from '../estado/panel'
import { ritmo } from '../lib/formato'
import { Cifra } from '../seda/Cifra'
import { Grafica } from '../seda/Grafica'
import { IconoRed } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'

function Velocidad(props: { bytes: number; nombre: string; clase: string }) {
  const { valor, unidad } = ritmo(props.bytes)
  return (
    <div className="red-dato">
      <div className={`detalle red-nombre ${props.clase}`}>{props.nombre}</div>
      <span className="numero numero-medio">
        <Cifra texto={valor} />
        <span className="unidad">{unidad}</span>
      </span>
    </div>
  )
}

/** Bajada y subida de toda la PC, con sus dos líneas en la gráfica, y el ping a internet. */
export function Red({ orden }: { orden: number }) {
  const red = usePanel(s => s.sistema?.red)
  const ping = usePanel(s => s.sistema?.ping)
  if (!red) return null

  return (
    <Tarjeta area="red" orden={orden}>
      <Etiqueta icono={<IconoRed />} texto="Red" />
      <div className="red-filas">
        <Velocidad bytes={red.bajada} nombre="Bajada" clase="color-acento" />
        <Velocidad bytes={red.subida} nombre="Subida" clase="color-violeta" />
        {ping !== undefined && (
          <div className="red-dato">
            <div className="detalle red-nombre color-verde">Ping</div>
            <span className="numero numero-medio">
              {ping != null ? <Cifra texto={String(ping)} /> : '—'}
              <span className="unidad">ms</span>
            </span>
          </div>
        )}
      </div>
      <Grafica
        alBorde
        segundos={120}
        lineas={[
          { serie: historial.bajada, color: '--acento' },
          { serie: historial.subida, color: '--violeta' },
        ]}
        // al menos 100 KB/s de escala: con la red quieta, el ruido no parece montaña
        topeMinimo={100 * 1024}
        etiqueta={v => {
          const r = ritmo(v)
          return `${r.valor} ${r.unidad}`
        }}
      />
    </Tarjeta>
  )
}
