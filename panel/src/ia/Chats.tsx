/**
 * Los chats de Claude en una hoja: la lista y, al tocar uno, la conversación. Solo se leen.
 * shortcut: el texto se ve tal cual llega (asteriscos y tablas incluidos); dar formato si molesta.
 */
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { Chat } from '../../../shared/protocolo'
import { pedirChat, pedirChats } from '../conexion/cliente'
import { abrirChats, cerrarChats, useChats, verChat } from '../estado/chats'
import { hace } from '../lib/hace'
import { Hoja } from '../seda/Hoja'

function Lista() {
  const lista = useChats(s => s.lista)
  if (!lista) return <p className="chat-nota">Cargando…</p>
  if (!lista.length) return <p className="chat-nota">No hay chats de Claude Code en la PC.</p>
  return (
    <div className="chats">
      {lista.map(c => (
        <button key={c.id} className="chats-uno" onClick={() => verChat(c.id)}>
          <b>{c.titulo}</b>
          <span>
            {c.proyecto} · {hace(c.actualizado)}
          </span>
        </button>
      ))}
    </div>
  )
}

/** `chat` undefined: todavía no llega; null: no existe. */
function Conversacion({ chat }: { chat: Chat | null | undefined }) {
  const caja = useRef<HTMLDivElement>(null)
  // se queda al final si ya estaba ahí: si subiste a leer algo, no te mueve
  const alFinal = useRef(true)
  useLayoutEffect(() => {
    if (caja.current && alFinal.current) caja.current.scrollTop = caja.current.scrollHeight
  }, [chat])

  return (
    <>
      <button className="chat-volver" onClick={abrirChats}>
        ‹ Todos los chats
      </button>
      <div
        className="chat"
        ref={caja}
        onScroll={e => {
          const c = e.currentTarget
          alFinal.current = c.scrollHeight - c.scrollTop - c.clientHeight < 60
        }}
      >
        {!chat?.mensajes.length ? (
          <p className="chat-nota">{chat === undefined ? 'Cargando…' : chat === null ? 'No se encontró ese chat en la PC.' : 'Sin mensajes todavía.'}</p>
        ) : (
          chat.mensajes.map((m, i) =>
            m.de === 'accion' ? (
              <p key={i} className="chat-accion">
                {m.texto}
                {m.veces! > 1 && ` · ${m.veces} acciones`}
              </p>
            ) : (
              <div key={i} className={`chat-mensaje ${m.de}`}>
                {m.texto}
              </div>
            ),
          )
        )}
      </div>
    </>
  )
}

export function HojaChats() {
  const abierta = useChats(s => s.abierta)
  const id = useChats(s => s.id)
  const respuesta = useChats(s => s.respuesta)
  const chat = respuesta && respuesta.id === id ? respuesta.chat : undefined

  // mientras esté abierta se vuelve a pedir: un chat en marcha se va llenando solo
  useEffect(() => {
    if (!abierta) return
    const pedir = () => (id ? pedirChat(id) : pedirChats())
    pedir()
    const reloj = setInterval(pedir, 4000)
    return () => clearInterval(reloj)
  }, [abierta, id])

  return (
    <Hoja abierta={abierta} titulo={id ? (chat?.titulo ?? 'Chat') : 'Chats de Claude'} alCerrar={cerrarChats}>
      {id ? <Conversacion key={id} chat={chat} /> : <Lista />}
    </Hoja>
  )
}
