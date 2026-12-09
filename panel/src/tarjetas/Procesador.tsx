import { historial } from '../estado/historial'
import { usePanel } from '../estado/panel'
import { calor } from '../lib/calor'
import { Cifra } from '../seda/Cifra'
import { Dato } from '../seda/Dato'
import { Grafica } from '../seda/Grafica'
import { IconoChip } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'

/** Carga total de la CPU, temperatura y consumo, una barrita por hilo y dos minutos de historia. */
export function Procesador({ orden }: { orden: number }) {
  const cpu = usePanel(s => s.sistema?.cpu)
  const sensores = usePanel(s => s.sistema?.sensores?.cpu)
  const modelo = usePanel(s => s.equipo?.cpu)
  if (!cpu) return null
  const temperatura = sensores?.temperatura

  return (
    <Tarjeta area="cpu" orden={orden}>
      <Etiqueta icono={<IconoChip />} texto="Procesador" extra={modelo} />
      <div className="fila-numero">
        <span className="numero numero-grande">
          <Cifra texto={String(Math.round(cpu.carga))} />
          <span className="unidad">%</span>
        </span>
        <div className="nucleos-mini" aria-hidden="true">
          {cpu.nucleos.map((n, i) => (
            <i key={i} style={{ transform: `scaleY(${Math.max(0.05, n / 100)})` }} />
          ))}
        </div>
      </div>
      <div className="datos">
        <Dato valor={temperatura} unidad="°C" calor={temperatura != null ? calor('cpu', temperatura) : undefined} />
        <Dato valor={sensores?.potencia} unidad="W" />
      </div>
      {/* carga y temperatura van de 0 a 100 (% y °C): comparten la escala */}
      <div className="leyenda">
        <span style={{ color: 'var(--acento)' }}>Carga %</span>
        {temperatura != null && <span className="color-ambar">Temperatura °C</span>}
      </div>
      <Grafica
        alBorde
        segundos={120}
        tope={100}
        etiqueta={() => '100'}
        lineas={[
          { serie: historial.cpu, color: '--acento' },
          { serie: historial.cpuTemperatura, color: '--ambar', soloLinea: true },
        ]}
      />
    </Tarjeta>
  )
}
