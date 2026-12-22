/**
 * Elegir qué suena, en Metrolist: tus listas, lo que hay en cada una y el buscador. Tocar una canción
 * la pone y la lista sigue desde ahí.
 */
import { useState, type FormEvent } from 'react'
import type { Cancion } from '../../../shared/protocolo'
import { buscarCanciones, pedirCanciones, pedirListasMusica, ponerCanciones } from '../conexion/cliente'
import { useDeck } from '../estado/deck'
import { cerrarCanciones, useMetrolist } from '../estado/metrolist'
import { useMusica } from '../estado/musica'
import { Hoja } from '../seda/Hoja'

const minutos = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export function abrirCanciones() {
  useMetrolist.setState({ abierta: true, de: null, titulo: null, error: null })
  pedirListasMusica()
}

/** Revueltas (Fisher–Yates). */
function revolver(lista: Cancion[]) {
  const r = [...lista]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

function Buscador() {
  const [texto, setTexto] = useState('')
  const buscar = (e: FormEvent) => {
    e.preventDefault()
    if (texto.trim()) buscarCanciones(texto.trim())
  }
  return (
    <form className="buscar-cancion" onSubmit={buscar}>
      <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Busca una canción o un artista" aria-label="Buscar canción" enterKeyHint="search" maxLength={200} />
      <button disabled={!texto.trim()}>Buscar</button>
    </form>
  )
}

function Contenido() {
  const { listas, de, titulo, canciones, error } = useMetrolist()
  const sonando = useMusica(s => (s.musica.activa ? s.musica.titulo : null))
  const puesto = useDeck(s => s.resultados['metrolist:poner'])
  const aviso = error ?? (puesto?.estado === 'error' ? puesto.error : null)

  return (
    <>
      <Buscador />
      {de !== null && (
        <div className="canciones-cabeza">
          <button className="chat-volver" onClick={abrirCanciones}>
            ‹ Tus listas
          </button>
          <b>{titulo ?? `«${de}»`}</b>
          {!!canciones?.length && titulo && (
            <button className="canciones-revolver" onClick={() => ponerCanciones(revolver(canciones).map(c => c.id))}>
              Aleatorio
            </button>
          )}
        </div>
      )}
      {aviso && <p className="rapidos-error">{aviso}</p>}
      <div className="canciones">
        {de === null
          ? listas?.map(l => (
              <button key={l.id} className="cancion lista" onClick={() => pedirCanciones(l.id, l.nombre)}>
                <b>{l.nombre}</b>
                <small>{l.canciones} canciones</small>
              </button>
            ))
          : canciones?.map((c, i) => (
              // de una lista, sigue con las de abajo; de una búsqueda, solo esa (Metrolist sigue con parecidas)
              <button key={`${c.id}-${i}`} className={`cancion ${c.titulo === sonando ? 'suena' : ''}`} onClick={() => ponerCanciones(titulo ? canciones.slice(i).map(x => x.id) : [c.id])}>
                <b>{c.titulo}</b>
                <span>{c.artista}</span>
                {c.duracion && <small>{minutos(c.duracion)}</small>}
              </button>
            ))}
        {!aviso && (de === null ? !listas : !canciones) && <p className="chat-nota">Cargando…</p>}
        {!aviso && de === null && listas?.length === 0 && <p className="chat-nota">No tienes listas en Metrolist. Busca una canción arriba.</p>}
        {!aviso && de !== null && canciones?.length === 0 && <p className="chat-nota">No encontré canciones.</p>}
      </div>
    </>
  )
}

export function HojaCanciones() {
  const abierta = useMetrolist(s => s.abierta)
  const estado = useMetrolist(s => s.estado)
  return (
    <Hoja abierta={abierta} titulo="Canciones" alCerrar={cerrarCanciones}>
      {estado.conectado ? (
        <Contenido />
      ) : (
        <div className="chat-nota">
          <p>Para elegir canciones desde aquí hace falta Metrolist en la PC.</p>
          <p>{estado.motivo && estado.motivo !== 'Sin configurar' ? estado.motivo : 'Conéctalo una vez en la PC: ícono de Mirador → Editar el deck… → sección Metrolist.'}</p>
        </div>
      )}
    </Hoja>
  )
}
