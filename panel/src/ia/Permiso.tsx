/**
 * Claude pide permiso para algo (en una orden dada desde la tablet). Sale encima de cualquier
 * página; cerrar la hoja es decir que no.
 */
import { useEffect, useRef, useState } from 'react'
import { darPermiso } from '../conexion/cliente'
import { useChats } from '../estado/chats'
import { Hoja } from '../seda/Hoja'

const QUE: Record<string, string> = {
  Bash: 'Correr un comando',
  PowerShell: 'Correr un comando',
  Write: 'Crear o reemplazar un archivo',
  Edit: 'Cambiar un archivo',
  Read: 'Leer un archivo',
  WebFetch: 'Abrir una página de internet',
  WebSearch: 'Buscar en internet',
}

const negar = () => {
  const p = useChats.getState().ordenes?.permiso
  if (p) darPermiso(p.id, false)
}

export function HojaPermiso() {
  const permiso = useChats(s => s.ordenes?.permiso ?? null)
  // el último se queda escrito mientras la hoja se va
  const ultimo = useRef(permiso)
  if (permiso) ultimo.current = permiso
  const p = ultimo.current
  // «Permitir» espera un momento: si llegan dos seguidos, un doble toque no aprueba el segundo sin leerlo
  const [leido, setLeido] = useState('')
  useEffect(() => {
    if (!permiso) return
    const reloj = setTimeout(() => setLeido(permiso.id), 700)
    return () => clearTimeout(reloj)
  }, [permiso?.id])

  return (
    <Hoja abierta={!!permiso} titulo="Claude pide permiso" alCerrar={negar}>
      {p && (
        <>
          <p className="permiso-que">{QUE[p.herramienta] ?? p.herramienta}</p>
          <pre className="permiso-detalle" key={p.id}>
            {p.detalle}
          </pre>
          <div className="permiso-botones">
            <button onClick={() => darPermiso(p.id, false)}>No</button>
            <button className="si" disabled={leido !== p.id} onClick={() => darPermiso(p.id, true)}>
              Permitir
            </button>
          </div>
        </>
      )}
    </Hoja>
  )
}
