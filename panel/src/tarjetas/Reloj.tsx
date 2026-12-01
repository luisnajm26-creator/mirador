import { useEffect, useState } from 'react'
import { usePanel } from '../estado/panel'
import { duracion } from '../lib/formato'
import { Cifra } from '../seda/Cifra'
import { IconoReloj } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'

/** La hora en grande (sus dígitos ruedan al cambiar), la fecha y cuánto lleva encendida la PC. */
export function Reloj({ orden }: { orden: number }) {
  const [fecha, setFecha] = useState(() => new Date())
  const encendida = usePanel(s => s.sistema?.encendida)

  useEffect(() => {
    // se despierta justo al cambiar el segundo, no "cada 1000 ms" (que se va atrasando)
    let reloj: ReturnType<typeof setTimeout>
    const tic = () => {
      setFecha(new Date())
      reloj = setTimeout(tic, 1000 - (Date.now() % 1000) + 5)
    }
    tic()
    return () => clearTimeout(reloj)
  }, [])

  const hora = String(fecha.getHours()).padStart(2, '0')
  const minutos = String(fecha.getMinutes()).padStart(2, '0')
  const dia = fecha.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <Tarjeta area="reloj" orden={orden} className="t-reloj">
      <Etiqueta icono={<IconoReloj />} texto="Hoy" />
      <div className="reloj-dia">{dia.charAt(0).toUpperCase() + dia.slice(1)}</div>
      <div className="numero reloj-hora">
        <Cifra texto={hora} />
        <span className="reloj-dos">:</span>
        <Cifra texto={minutos} />
      </div>
      {/* los segundos: una línea que se llena durante el minuto */}
      <div className="barra reloj-segundos">
        <div
          className="barra-relleno"
          style={{
            transform: `scaleX(${(fecha.getSeconds() + 1) / 60})`,
            // al volver a empezar el minuto, salta (si no, se vería vaciarse hacia atrás)
            transition: fecha.getSeconds() === 0 ? 'none' : undefined,
          }}
        />
      </div>
      {encendida !== undefined && <div className="detalle">PC encendida hace {duracion(encendida)}</div>}
    </Tarjeta>
  )
}
