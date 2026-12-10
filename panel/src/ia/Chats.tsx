/**
 * Los chats de Claude en una hoja: la lista y, al tocar uno, la conversación. Abajo (o arriba de la
 * lista) se le dan órdenes; para dictarlas, el micrófono del teclado.
 * shortcut: el texto se ve tal cual llega (asteriscos y tablas incluidos); dar formato si molesta.
 */
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { MAX_ORDEN, type Chat } from '../../../shared/protocolo'
import { darOrden, pararOrden, pedirChat, pedirChats } from '../conexion/cliente'
import { abrirChats, cerrarChats, useChats, verChat } from '../estado/chats'
import { hace } from '../lib/hace'
import { Hoja } from '../seda/Hoja'

const nombre = (ruta: string) => ruta.split(/[\\/]/).filter(Boolean).pop() ?? ruta

/** Para escribirle a Claude: sigue el chat abierto, o empieza uno en una de las carpetas. */
function Orden({ chat }: { chat?: string }) {
  const o = useChats(s => s.ordenes)
  const [texto, setTexto] = useState('')
  const [carpeta, setCarpeta] = useState('')
  // se borra cuando la PC la toma; si no se pudo, lo escrito se queda
  useEffect(() => {
    if (o?.trabajando) setTexto('')
  }, [o?.trabajando])
  if (!o) return null
  if (!o.carpetas.length)
    return <p className="chat-nota">Para darle órdenes a Claude desde aquí, elige una carpeta en la PC: ícono de Mirador → Editar el deck… → Órdenes a Claude.</p>
  const elegida = o.carpetas.includes(carpeta) ? carpeta : o.carpetas[0]
  const mandar = (e: FormEvent) => {
    e.preventDefault()
    if (texto.trim()) darOrden(texto, chat ? { chat } : { carpeta: elegida })
  }

  return (
    <form className="orden" onSubmit={mandar}>
      {o.error && <p className="orden-error">{o.error}</p>}
      {o.trabajando ? (
        <div className="orden-fila">
          <span className="orden-estado">{o.permiso ? 'Claude espera tu permiso…' : 'Claude está trabajando…'}</span>
          <button type="button" className="orden-boton" onClick={pararOrden}>
            Parar
          </button>
        </div>
      ) : (
        <>
          {!chat && o.carpetas.length > 1 && (
            <div className="orden-carpetas">
              {o.carpetas.map(c => (
                <button type="button" key={c} className={c === elegida ? 'elegida' : ''} aria-pressed={c === elegida} onClick={() => setCarpeta(c)}>
                  {nombre(c)}
                </button>
              ))}
            </div>
          )}
          <div className="orden-fila">
            <textarea
              rows={2}
              maxLength={MAX_ORDEN}
              value={texto}
              onChange={e => setTexto(e.target.value)}
              aria-label="Orden para Claude"
              placeholder={chat ? 'Sigue este chat…' : `Pídele algo nuevo en ${nombre(elegida)}…`}
            />
            <button className="orden-boton enviar" disabled={!texto.trim()}>
              Enviar
            </button>
          </div>
        </>
      )}
    </form>
  )
}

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
function Conversacion({ id, chat }: { id: string; chat: Chat | null | undefined }) {
  // un chat recién pedido tarda un momento en aparecer en el disco
  const empezando = useChats(s => !!s.ordenes?.trabajando && s.ordenes.chat === id)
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
          <p className="chat-nota">{chat === undefined || (chat === null && empezando) ? 'Cargando…' : chat === null ? 'No se encontró ese chat en la PC.' : 'Sin mensajes todavía.'}</p>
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
      <Orden chat={id} />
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
      {id ? (
        <Conversacion key={id} id={id} chat={chat} />
      ) : (
        <>
          <Orden />
          <Lista />
        </>
      )}
    </Hoja>
  )
}
