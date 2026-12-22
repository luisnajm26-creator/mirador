/**
 * La isla de arriba: lo más importante que está pasando en OTRA página (Claude te necesita, el
 * juego, la pantalla, la música). Tocarla lleva allá. Como mucho dos a la vez, y nunca lo de la
 * página que ya se ve.
 */
import { useRef, type ReactNode } from 'react'
import { controlarMusica } from '../conexion/cliente'
import { useIA } from '../estado/ia'
import { useJuego } from '../estado/juego'
import { useMusica } from '../estado/musica'
import { irAPagina, useNavegacion } from '../estado/navegacion'
import { usePresencia } from '../lib/presencia'
import { usePantalla } from '../pantalla/video'
import { IconoIA, IconoMando, IconoNota, IconoPantalla, IconoPausa, IconoPlay } from '../seda/Iconos'

const MAXIMO = 2

export function Isla() {
  const pagina = useNavegacion(s => s.pagina)
  const esperando = useIA(s => s.sesiones.find(x => x.estado === 'esperando'))
  const trabajando = useIA(s => s.sesiones.find(x => x.estado === 'trabajando'))
  const juego = useJuego(s => s.juego)
  const icono = useJuego(s => s.icono)
  const fps = useJuego(s => s.cuadros?.fps)
  const viendo = usePantalla(s => s.activo)
  const musica = useMusica(s => s.musica)
  const portada = useMusica(s => s.portada)
  const sesion = esperando ?? trabajando

  // en orden de importancia: se muestran las primeras que apliquen
  const candidatas = [
    pagina !== 'ia' && esperando && 'ia',
    pagina !== 'juego' && juego && 'juego',
    pagina !== 'pantalla' && viendo && 'pantalla',
    pagina !== 'ia' && !esperando && trabajando && 'ia',
    pagina !== 'musica' && musica.activa && 'musica',
  ].filter(Boolean)
  const visibles = new Set(candidatas.slice(0, MAXIMO))

  return (
    <div className="islas">
      <Pieza visible={visibles.has('ia')}>
        {sesion && (
          <button className="isla-ir" data-alerta={sesion.estado === 'esperando'} onClick={() => irAPagina('ia')}>
            <IconoIA />
            <span>
              <b>{sesion.estado === 'esperando' ? `${sesion.fuente} te necesita` : `${sesion.fuente} trabajando`}</b>
              <small>{sesion.proyecto}</small>
            </span>
          </button>
        )}
      </Pieza>
      <Pieza visible={visibles.has('juego')}>
        {juego && (
          <button className="isla-ir" onClick={() => irAPagina('juego')}>
            {icono ? <img src={icono} alt="" /> : <IconoMando />}
            <span>
              <b>{juego.nombre}</b>
              <small>{fps ? `${Math.round(fps)} FPS` : 'Jugando'}</small>
            </span>
          </button>
        )}
      </Pieza>
      <Pieza visible={visibles.has('pantalla')}>
        <button className="isla-ir" onClick={() => irAPagina('pantalla')}>
          <IconoPantalla />
          <span>
            <b>Pantalla de la PC</b>
            <small>Compartiendo</small>
          </span>
        </button>
      </Pieza>
      <Pieza visible={visibles.has('musica')}>
        {musica.activa && (
          <>
            <button className="isla-ir" onClick={() => irAPagina('musica')}>
              {portada && musica.portada === portada.id ? <img src={portada.url} alt="" /> : <IconoNota />}
              <span>
                <b>{musica.titulo}</b>
                <small>{musica.artista}</small>
              </span>
            </button>
            {musica.controles.reproducirPausa && (
              <button className="isla-boton" onClick={() => controlarMusica('reproducir-pausa')} aria-label="Reproducir o pausar">
                {musica.estado === 'reproduciendo' ? <IconoPausa /> : <IconoPlay />}
              </button>
            )}
          </>
        )}
      </Pieza>
    </div>
  )
}

/** Entra y sale con suavidad; al salir sigue mostrando lo último que tenía. */
function Pieza({ visible, children }: { visible: boolean; children: ReactNode }) {
  const { montado, saliendo } = usePresencia(visible, 220)
  const ultimo = useRef(children)
  if (visible) ultimo.current = children
  if (!montado) return null
  return <div className={`isla ${saliendo ? 'saliendo' : ''}`}>{ultimo.current}</div>
}
