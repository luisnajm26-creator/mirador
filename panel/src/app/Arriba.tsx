import { useAvisos } from '../estado/avisos'
import { irAPagina } from '../estado/navegacion'
import { usePanel } from '../estado/panel'
import { IconoCampana } from '../seda/Iconos'
import { abrirVincular } from '../vincular/Vincular'
import { platform } from '../platform'

/** La barra de arriba: la marca, qué PC es y el estado de la conexión. */
export function Arriba() {
  const conexion = usePanel(s => s.conexion)
  const latencia = usePanel(s => s.latencia)
  const equipo = usePanel(s => s.equipo)
  const via = usePanel(s => s.via)
  const avisos = useAvisos(s => s.estado?.lista.length ?? 0)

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
      {avisos > 0 && (
        <button className="contador-avisos" onClick={() => irAPagina('avisos')} aria-label={`${avisos} notificaciones`}>
          <IconoCampana />
          {avisos}
        </button>
      )}
      {/* en la tablet, tocarla abre «Vincular por Wi-Fi» (para vincular otra PC o volver a hacerlo) */}
      <button className="conexion" data-estado={conexion} onClick={() => platform.tipo === 'android' && abrirVincular()}>
        <span className="punto" />
        {texto}
      </button>
    </header>
  )
}
