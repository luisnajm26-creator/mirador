import { usePanel } from '../estado/panel'
import { platform } from '../platform'

/** La barra de arriba: la marca, qué PC es y el estado de la conexión. */
export function Arriba() {
  const conexion = usePanel(s => s.conexion)
  const latencia = usePanel(s => s.latencia)
  const equipo = usePanel(s => s.equipo)
  const via = usePanel(s => s.via)

  const texto =
    conexion === 'conectada'
      ? `${{ usb: 'USB', wifi: 'Wi-Fi', navegador: 'Navegador' }[via ?? platform.via]}${latencia !== null ? ` · ${latencia} ms` : ''}`
      : conexion === 'simulador'
        ? 'Simulador'
        : equipo
          ? 'Reconectando…'
          : 'Buscando tu PC…'

  return (
    <header className="arriba">
      <div className="marca">
        <div className="marca-lente" />
        <span className="marca-nombre">Mirador</span>
        {equipo && (
          <span className="marca-equipo">
            {equipo.nombre} · {equipo.sistema}
          </span>
        )}
      </div>
      <div className="conexion" data-estado={conexion}>
        <span className="punto" />
        {texto}
      </div>
    </header>
  )
}
