/**
 * Un aviso en grande: el texto completo, de qué app y a qué hora, y qué hacer con él. Se abre
 * desde la página Avisos, desde Inicio o tocando el aviso emergente.
 */
import { useRef } from 'react'
import type { AccionNotificacion } from '../../../shared/protocolo'
import { accionNotificacion } from '../conexion/cliente'
import { cerrarDetalle, useAvisos } from '../estado/avisos'
import { platform } from '../platform'
import { Hoja } from '../seda/Hoja'
import { IconoCampanaApagada, IconoCerrar } from '../seda/Iconos'
import { IconoDeApp } from './IconoDeApp'

/** Lo que dura la animación de salida (igual que en avisos.css). */
const SALIDA_MS = 320

/**
 * Los avisos se van con su animación y recién después se le avisa a la PC. Si a los 3 s la PC
 * sigue diciendo que existen (no se pudieron borrar), vuelven a aparecer: antes se quedaban
 * ocultos para siempre y parecía que «Borrar todas» había funcionado.
 */
export function descartar(ids: number[], accion: AccionNotificacion) {
  useAvisos.setState(s => ({ saliendo: new Set([...s.saliendo, ...ids]) }))
  setTimeout(() => accionNotificacion(accion), SALIDA_MS)
  setTimeout(() => useAvisos.setState(s => ({ saliendo: new Set([...s.saliendo].filter(id => !ids.includes(id))) })), 3000)
}

const fecha = new Intl.DateTimeFormat('es-MX', { weekday: 'long', hour: 'numeric', minute: '2-digit' })

export function DetalleAviso() {
  const abierto = useAvisos(s => s.detalle)
  // mientras la hoja se va, sigue mostrando lo que tenía
  const ultimo = useRef(abierto)
  if (abierto) ultimo.current = abierto
  const n = ultimo.current

  return (
    <Hoja abierta={!!abierto} titulo={n?.nombre ?? 'Aviso'} alCerrar={cerrarDetalle}>
      {n && (
        <div className="detalle-aviso">
          <div className="detalle-aviso-cabeza">
            <IconoDeApp app={n.app} nombre={n.nombre} tam={52} />
            <span>
              <b>{n.titulo || n.nombre}</b>
              <small>{fecha.format(n.hora)}</small>
            </span>
          </div>
          {n.texto && <p>{n.texto}</p>}
          <div className="rapidos-fila">
            <button
              className="rapido rapido-ancho"
              onClick={() => {
                platform.vibrar()
                cerrarDetalle()
                descartar([n.id], { accion: 'descartar', id: n.id })
              }}
            >
              <IconoCerrar /> Descartar
            </button>
            <button
              className="rapido rapido-ancho"
              onClick={() => {
                cerrarDetalle()
                accionNotificacion({ accion: 'silenciarApp', app: n.app, nombre: n.nombre })
              }}
            >
              <IconoCampanaApagada /> Silenciar la app
            </button>
          </div>
        </div>
      )}
    </Hoja>
  )
}
