import { historial } from '../estado/historial'
import { usePanel } from '../estado/panel'
import { calor } from '../lib/calor'
import { gigas } from '../lib/formato'
import { Cifra } from '../seda/Cifra'
import { Dato } from '../seda/Dato'
import { Grafica } from '../seda/Grafica'
import { IconoMemoria } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'

export function Memoria({ orden }: { orden: number }) {
  const ram = usePanel(s => s.sistema?.ram)
  const temperatura = usePanel(s => s.sistema?.sensores?.ram.temperatura)
  if (!ram) return null
  const porcentaje = (100 * ram.usada) / Math.max(1, ram.total)

  return (
    <Tarjeta area="ram" orden={orden}>
      <Etiqueta icono={<IconoMemoria />} texto="Memoria" extra={`${gigas(ram.total)} GB`} />
      <span className="numero numero-grande espacio-arriba">
        <Cifra texto={String(Math.round(porcentaje))} />
        <span className="unidad">%</span>
      </span>
      <div className="datos">
        <Dato valor={ram.usada / 1024 ** 3} unidad="GB en uso" decimales={1} />
        <Dato valor={temperatura} unidad="°C" calor={temperatura != null ? calor('ram', temperatura) : undefined} />
      </div>
      <Grafica alBorde lineas={[{ serie: historial.ram, color: '--acento' }]} tope={100} etiqueta={v => `${Math.round(v)} %`} />
    </Tarjeta>
  )
}
