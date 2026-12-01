/**
 * Página Avisos: las notificaciones de la PC agrupadas por app (la más reciente arriba).
 * Descartar una la quita también de Windows; antes se va con una animación (se encoge y se
 * desvanece) y recién después se le avisa a la PC. Silenciar una app la esconde de la tablet
 * (en Windows sigue normal); abajo están las silenciadas para volver a mostrarlas.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import type { Notificacion } from '../../../shared/protocolo'
import { accionNotificacion } from '../conexion/cliente'
import { useAvisos } from '../estado/avisos'
import { haceCuanto } from '../lib/formato'
import { platform } from '../platform'
import { IconoCampana, IconoCampanaApagada, IconoCerrar } from '../seda/Iconos'
import { Etiqueta } from '../seda/Tarjeta'
import { IconoDeApp } from './IconoDeApp'

/** Lo que dura la animación de salida (igual que en avisos.css). */
const SALIDA_MS = 320

export function PaginaAvisos() {
  const estado = useAvisos(s => s.estado)
  const [saliendo, setSaliendo] = useState<Set<number>>(new Set())
  // «hace 3 min» se vuelve a calcular cada 30 s
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 30_000)
    return () => clearInterval(reloj)
  }, [])

  // Las que se dieron por borradas se ocultan con su animación… pero si a los 3 s la PC sigue
  // diciendo que existen (no se pudieron borrar), vuelven a aparecer. Antes se quedaban ocultas
  // para siempre y parecía que «Borrar todas» había funcionado.
  useEffect(() => {
    if (saliendo.size === 0) return
    const reloj = setTimeout(() => {
      const siguen = new Set((useAvisos.getState().estado?.lista ?? []).map(n => n.id))
      setSaliendo(s => new Set([...s].filter(id => !siguen.has(id))))
    }, 3000)
    return () => clearTimeout(reloj)
  }, [saliendo])

  if (!estado) return <div className="avisos-vacio">Esperando las notificaciones de la PC…</div>
  if (!estado.permitido) return <div className="avisos-vacio">Windows no deja leer las notificaciones. Revisa Configuración → Privacidad → Notificaciones.</div>

  const descartar = (n: Notificacion) => {
    platform.vibrar()
    setSaliendo(s => new Set(s).add(n.id))
    setTimeout(() => accionNotificacion({ accion: 'descartar', id: n.id }), SALIDA_MS)
  }

  // agrupadas por app; las apps con la notificación más reciente primero
  const grupos = new Map<string, Notificacion[]>()
  for (const n of [...estado.lista].sort((a, b) => b.hora - a.hora)) grupos.set(n.app, [...(grupos.get(n.app) ?? []), n])

  return (
    <div className="avisos">
      <div className="avisos-cabeza">
        <Etiqueta icono={<IconoCampana />} texto="Notificaciones" extra={estado.lista.length ? `${estado.lista.length}` : undefined} />
        {estado.lista.length > 0 && (
          <button
            className="avisos-borrar"
            onClick={() => {
              platform.vibrar(true)
              setSaliendo(new Set(estado.lista.map(n => n.id)))
              setTimeout(() => accionNotificacion({ accion: 'descartarTodas' }), SALIDA_MS)
            }}
          >
            Borrar todas
          </button>
        )}
      </div>

      {grupos.size === 0 ? (
        <div className="avisos-nada">
          <span className="avisos-nada-icono">
            <IconoCampana />
          </span>
          <b>Sin notificaciones</b>
          <span>Cuando llegue algo a tu PC, aparece aquí.</span>
        </div>
      ) : (
        <div className="avisos-lista">
          {[...grupos].map(([app, lista], i) => (
            <section key={app} className="tarjeta grupo-avisos" style={{ '--i': i } as CSSProperties}>
              <header className="grupo-cabeza">
                <IconoDeApp app={app} nombre={lista[0].nombre} tam={34} />
                <b>{lista[0].nombre}</b>
                <span className="detalle">{lista.length}</span>
                <button
                  className="grupo-silenciar"
                  onClick={() => accionNotificacion({ accion: 'silenciarApp', app, nombre: lista[0].nombre })}
                  title={`No mostrar ${lista[0].nombre} en la tablet`}
                >
                  <IconoCampanaApagada />
                </button>
              </header>
              {lista.map(n => (
                <article key={n.id} className={`aviso ${saliendo.has(n.id) ? 'saliendo' : ''}`}>
                  <div className="aviso-texto">
                    <div className="aviso-titulo">
                      <b>{n.titulo || n.nombre}</b>
                      <span className="aviso-hora">{haceCuanto(n.hora, ahora)}</span>
                    </div>
                    {n.texto && <p>{n.texto}</p>}
                  </div>
                  <button className="aviso-cerrar" onClick={() => descartar(n)} aria-label="Descartar">
                    <IconoCerrar />
                  </button>
                </article>
              ))}
            </section>
          ))}
        </div>
      )}

      {estado.silenciadas.length > 0 && (
        <div className="avisos-silenciadas">
          <span className="detalle">Silenciadas en la tablet:</span>
          {estado.silenciadas.map(s => (
            <button key={s.app} className="chip-app" onClick={() => accionNotificacion({ accion: 'mostrarApp', app: s.app })}>
              <IconoDeApp app={s.app} nombre={s.nombre} tam={20} />
              {s.nombre}
              <span className="chip-app-accion">mostrar</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
