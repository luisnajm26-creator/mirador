/**
 * Controles rápidos, desde cualquier página: volumen, micrófono, la música, los modos del deck y
 * fijar la página que se está viendo.
 */
import type { BotonVisible } from '../../../shared/protocolo'
import { controlarMusica, controlAudio, tocarBoton } from '../conexion/cliente'
import { useDeck } from '../estado/deck'
import { useMusica } from '../estado/musica'
import { fijarPagina, mostrarControles, useNavegacion } from '../estado/navegacion'
import { Hoja } from '../seda/Hoja'
import {
  IconoAnterior,
  IconoFijar,
  IconoMicrofono,
  IconoMicrofonoApagado,
  IconoModo,
  IconoPausa,
  IconoPlay,
  IconoSiguiente,
  IconoSilencio,
  IconoAltavoz,
  IconoVolumenMas,
  IconoVolumenMenos,
} from '../seda/Iconos'
import type { Pagina } from './Paginador'

const cerrar = () => mostrarControles(false)

export function Controles({ paginas }: { paginas: Pagina[] }) {
  const abierta = useNavegacion(s => s.controles)
  return (
    <Hoja abierta={abierta} titulo="Controles" alCerrar={cerrar}>
      <Contenido />
      <BotonFijar paginas={paginas} />
    </Hoja>
  )
}

/** Siempre sobre la página que se ve: la fija (aunque hubiera otra fijada) o, si ya lo está, la suelta. */
function BotonFijar({ paginas }: { paginas: Pagina[] }) {
  const pagina = useNavegacion(s => s.pagina)
  const id = useNavegacion(s => s.fijada)
  const fijada = paginas.find(p => p.id === id)
  const actual = paginas.find(p => p.id === pagina)
  const aqui = id === pagina
  return (
    <div className="rapidos-fijar">
      <button className="rapido" data-encendido={aqui} aria-pressed={aqui} onClick={() => fijarPagina(aqui ? null : pagina)}>
        <IconoFijar />
        {aqui ? `${actual?.titulo}: fijada` : `Fijar ${actual?.titulo}`}
      </button>
      <span>
        {aqui
          ? 'La tablet no cambia sola de página. Toca para soltarla.'
          : fijada
            ? `Ahora está fijada ${fijada.titulo}. Toca para cambiarla por esta.`
            : 'Para que la tablet no se vaya sola a otra página.'}
      </span>
    </div>
  )
}

/** Los modos del deck, estén en la página del deck que estén. */
export function useModos() {
  const deck = useDeck(s => s.deck)
  return deck?.paginas.flatMap(p => p.botones).filter((b): b is BotonVisible => b?.tipo === 'modo') ?? []
}

/** El error del toque más reciente, entre los botones que digan `esDeAqui`. */
export function useError(esDeAqui: (id: string) => boolean) {
  const resultados = useDeck(s => s.resultados)
  const ultimo = Object.entries(resultados)
    .filter(([id]) => esDeAqui(id))
    .sort((a, b) => b[1].vez - a[1].vez)[0]?.[1]
  return ultimo?.estado === 'error' ? ultimo.error : null
}

export function BotonesMusica() {
  const musica = useMusica(s => s.musica)
  if (!musica.activa) return null
  return (
    <>
      <button className="rapido" disabled={!musica.controles.anterior} onClick={() => controlarMusica('anterior')} aria-label="Anterior">
        <IconoAnterior />
      </button>
      <button className="rapido" disabled={!musica.controles.reproducirPausa} onClick={() => controlarMusica('reproducir-pausa')} aria-label="Reproducir o pausar">
        {musica.estado === 'reproduciendo' ? <IconoPausa /> : <IconoPlay />}
      </button>
      <button className="rapido" disabled={!musica.controles.siguiente} onClick={() => controlarMusica('siguiente')} aria-label="Siguiente">
        <IconoSiguiente />
      </button>
    </>
  )
}

export function BotonesModos() {
  const modo = useDeck(s => s.modo)
  const modos = useModos()
  return (
    <>
      {modos.map(m => (
        <button key={m.id} className="rapido rapido-ancho" data-encendido={modo.activo === m.id} onClick={() => tocarBoton(m.id)}>
          {m.icono ? <img src={m.icono} alt="" /> : <IconoModo />}
          {m.nombre}
        </button>
      ))}
    </>
  )
}

function Contenido() {
  const audio = useDeck(s => s.audio)
  const musica = useMusica(s => s.musica)
  const portada = useMusica(s => s.portada)
  const modos = useModos()
  const microfonoApagado = audio?.microfono?.silenciado ?? false
  const error = useError(id => id.startsWith('audio:') || modos.some(m => m.id === id))

  return (
    <div className="rapidos">
      <div className="rapidos-fila">
        <button className="rapido" onClick={() => controlAudio('bajar')} aria-label="Bajar volumen">
          <IconoVolumenMenos />
        </button>
        <button className="rapido rapido-ancho" data-encendido={audio?.silenciado} onClick={() => controlAudio('silenciar')}>
          {audio?.silenciado ? <IconoSilencio /> : <IconoAltavoz />}
          {audio ? (audio.silenciado ? 'Silenciado' : `${audio.volumen} %`) : 'Volumen'}
        </button>
        <button className="rapido" onClick={() => controlAudio('subir')} aria-label="Subir volumen">
          <IconoVolumenMas />
        </button>
        <button className="rapido rapido-ancho" data-encendido={microfonoApagado} disabled={audio?.microfono === null} onClick={() => controlAudio('microfono')}>
          {microfonoApagado ? <IconoMicrofonoApagado /> : <IconoMicrofono />}
          {audio?.microfono === null ? 'Sin micrófono' : microfonoApagado ? 'Mic apagado' : 'Micrófono'}
        </button>
      </div>

      {musica.activa && (
        <div className="rapidos-fila rapidos-musica">
          {portada && musica.portada === portada.id && <img src={portada.url} alt="" />}
          <span className="rapidos-cancion">
            <b>{musica.titulo}</b>
            <span>{musica.artista}</span>
          </span>
          <BotonesMusica />
        </div>
      )}

      {modos.length > 0 && (
        <div className="rapidos-fila rapidos-modos">
          <BotonesModos />
        </div>
      )}

      {error && <p className="rapidos-error">{error}</p>}
    </div>
  )
}
