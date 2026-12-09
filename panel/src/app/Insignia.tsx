import { useAvisos } from '../estado/avisos'
import { useIA } from '../estado/ia'
import { useJuego } from '../estado/juego'

/** El numerito (o punto) de un ícono del dock: avisos, IAs que te esperan, un juego abierto. */
export function Insignia({ id }: { id: string }) {
  const avisos = useAvisos(s => s.estado?.lista.length ?? 0)
  const esperando = useIA(s => s.sesiones.filter(x => x.estado === 'esperando').length)
  const jugando = useJuego(s => s.juego !== null)
  const n = id === 'avisos' ? avisos : id === 'ia' ? esperando : 0
  const punto = id === 'juego' && jugando
  // siempre está: así entra y sale con una transición
  return <b className={`dock-insignia ${n > 0 || punto ? 'hay' : ''}`}>{n > 99 ? '99+' : n || ''}</b>
}
