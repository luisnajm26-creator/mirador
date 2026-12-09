import { mostrarControles } from '../estado/navegacion'
import { usePanel } from '../estado/panel'
import { IconoControles } from '../seda/Iconos'
import { abrirVincular } from '../vincular/Vincular'
import { platform } from '../platform'
import { Isla } from './Isla'

/** La barra de arriba: la marca, la isla, los controles rápidos y el estado de la conexión. */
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
      <Isla />
      <button className="boton-controles" onClick={() => mostrarControles(true)} aria-label="Controles rápidos">
        <IconoControles />
      </button>
      {/* en la tablet, tocarla abre «Vincular por Wi-Fi» (para vincular otra PC o volver a hacerlo) */}
      <button className="conexion" data-estado={conexion} onClick={() => platform.tipo === 'android' && abrirVincular()}>
        <span className="punto" />
        {texto}
      </button>
    </header>
  )
}
