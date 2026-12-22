/**
 * Página IA: qué hacen Claude (y otras IAs) en la PC y cuánto se ha usado.
 * - Sesiones: cada una con su estado (trabajando, te necesita, terminó), lo que pediste, lo que
 *   está haciendo ahora y su lista de pasos.
 * - Uso: tokens de hoy y de los últimos 7 días, por modelo (de los registros de Claude Code).
 * - Límites: los del plan (5 horas y semana), si la línea de estado de Claude Code los manda.
 * - Chats: se pueden leer y, si en la PC se eligió una carpeta, darle órdenes (Chats.tsx).
 * Todo es solo para mirar: desde aquí no se le manda nada a ninguna IA.
 */
import { useEffect, useRef, useState } from 'react'
import type { LimiteIA, SesionIA } from '../../../shared/protocolo'
import { abrirChats, useChats, verChat } from '../estado/chats'
import { useIA } from '../estado/ia'
import { hace } from '../lib/hace'
import { CINCO_HORAS, proyectar, SIETE_DIAS } from '../lib/limites'
import { Cifra } from '../seda/Cifra'
import { IconoIA, IconoMedidor, IconoPalomita, IconoReloj } from '../seda/Iconos'
import { Barra, Etiqueta, Tarjeta } from '../seda/Tarjeta'

export const ESTADOS: Record<SesionIA['estado'], string> = {
  trabajando: 'Trabajando',
  esperando: 'Te necesita',
  listo: 'Terminó',
}

/** «12 s», «3 min», «1 h 5 min». */
function lapso(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} h ${m % 60} min`
}

/** Un tiempo que corre solo (se vuelve a dibujar él, no toda la página). */
function Transcurrido({ desde }: { desde: number }) {
  const [, setVuelta] = useState(0)
  useEffect(() => {
    const reloj = setInterval(() => setVuelta(v => v + 1), 1000)
    return () => clearInterval(reloj)
  }, [])
  return <>{lapso(Date.now() - desde)}</>
}

/**
 * Un texto que cambia seguido («Leyendo…», «Editando…»): el nuevo entra desde abajo y el viejo
 * se va hacia arriba desvaneciéndose, en vez de cambiar de golpe.
 */
function TextoQueCambia({ texto }: { texto: string }) {
  const [textos, setTextos] = useState([{ texto, id: 0 }])
  const siguiente = useRef(1)
  useEffect(() => {
    setTextos(t => (t[t.length - 1].texto === texto ? t : [...t.slice(-1), { texto, id: siguiente.current++ }]))
  }, [texto])
  useEffect(() => {
    if (textos.length < 2) return
    const reloj = setTimeout(() => setTextos(t => t.slice(-1)), 360)
    return () => clearTimeout(reloj)
  }, [textos])
  return (
    <span className="cambia">
      {textos.map((t, i) => (
        <span key={t.id} className={i < textos.length - 1 ? 'cambia-sale' : 'cambia-entra'}>
          {t.texto}
        </span>
      ))}
    </span>
  )
}

function Sesion({ s, orden }: { s: SesionIA; orden: number }) {
  const hechos = s.pasos.filter(p => p.estado === 'hecho').length
  return (
    <article className="sesion" data-estado={s.estado} style={{ '--i': orden } as React.CSSProperties}>
      <header className="sesion-cabeza">
        <span className="sesion-punto" />
        <b className="sesion-nombre">{s.titulo || s.proyecto || s.fuente}</b>
        <span className="sesion-fuente">{s.fuente}</span>
        <span className="sesion-tiempo">
          {ESTADOS[s.estado]} · <Transcurrido desde={s.desde} />
        </span>
        {s.fuente === 'Claude' && (
          <button className="sesion-leer" onClick={() => verChat(s.id)}>
            Leer ›
          </button>
        )}
      </header>

      {s.pedido && <p className="sesion-pedido">«{s.pedido}»</p>}

      {s.estado === 'trabajando' && s.haciendo && (
        <p className="sesion-haciendo">
          <span className="ondas" aria-hidden>
            <i />
            <i />
            <i />
          </span>
          <TextoQueCambia texto={s.haciendo} />
          {s.herramientas > 0 && <span className="sesion-cuenta">{s.herramientas}</span>}
        </p>
      )}

      {s.estado !== 'trabajando' && s.mensaje && <p className="sesion-mensaje">{s.mensaje}</p>}

      {s.pasos.length > 0 && (
        <div className="pasos-ia">
          <div className="pasos-ia-cabeza">
            <span>Pasos</span>
            <span>
              {hechos} de {s.pasos.length}
            </span>
          </div>
          <Barra valor={hechos / s.pasos.length} />
          <ol>
            {s.pasos.map((p, i) => (
              <li key={i} data-estado={p.estado}>
                <span className="paso-marca">
                  <span className="paso-numero">{i + 1}</span>
                  <span className="paso-palomita">
                    <IconoPalomita />
                  </span>
                </span>
                <span className="paso-texto">{p.texto}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </article>
  )
}

function Sesiones() {
  const sesiones = useIA(s => s.sesiones)
  const conectado = useIA(s => s.uso?.conectado)
  const puedeOrdenar = useChats(s => !!s.ordenes?.carpetas.length)
  const trabajando = sesiones.filter(s => s.estado === 'trabajando').length
  return (
    <Tarjeta area="sesiones" orden={0} className="t-sesiones">
      <Etiqueta
        icono={<IconoIA />}
        texto="Sesiones"
        extra={sesiones.length ? `${sesiones.length} abierta${sesiones.length > 1 ? 's' : ''}${trabajando ? ` · ${trabajando} trabajando` : ''}` : undefined}
      />
      {sesiones.length === 0 ? (
        <div className="ia-nada">
          <span className="ia-nada-icono">
            <IconoIA />
          </span>
          <b>Ninguna sesión ahora</b>
          {conectado === false ? (
            <span>
              En la PC: ícono de Mirador → <b>Conectar Claude Code</b>. Las sesiones que abras después se verán aquí.
            </span>
          ) : (
            <span>Cuando le pidas algo a Claude en la PC, aquí verás qué hace y te avisa al terminar.</span>
          )}
        </div>
      ) : (
        <div className="sesiones">
          {sesiones.map((s, i) => (
            <Sesion key={s.id} s={s} orden={i} />
          ))}
        </div>
      )}
      <button className="ia-chats" onClick={abrirChats}>
        {puedeOrdenar ? 'Chats y órdenes' : 'Ver todos los chats'}
      </button>
    </Tarjeta>
  )
}

/** «820», «41 k», «3,6 M» */
function compacto(n: number): { valor: string; unidad: string } {
  const f = (v: number) => new Intl.NumberFormat('es-MX', { maximumFractionDigits: v < 10 ? 1 : 0 }).format(v)
  if (n < 1000) return { valor: String(Math.round(n)), unidad: '' }
  if (n < 1e6) return { valor: f(n / 1e3), unidad: 'k' }
  return { valor: f(n / 1e6), unidad: 'M' }
}

/** «claude-opus-5-5» → «Opus 5.5»; «claude-sonnet-4-5-20250929» → «Sonnet 4.5» */
function nombreModelo(id: string) {
  const partes = id.replace(/^claude-/, '').split('-').filter(p => !/^\d{8}$/.test(p))
  const nombre = partes.filter(p => !/^\d+$/.test(p)).map(p => p[0].toUpperCase() + p.slice(1))
  const version = partes.filter(p => /^\d+$/.test(p)).join('.')
  return [...nombre, version].filter(Boolean).join(' ')
}

const DIAS = ['D', 'L', 'M', 'M', 'J', 'V', 'S']
function letraDia(fecha: string) {
  const [a, m, d] = fecha.split('-').map(Number)
  return DIAS[new Date(a, m - 1, d).getDay()]
}

function Uso() {
  const uso = useIA(s => s.uso)
  if (!uso) {
    return (
      <Tarjeta area="uso" orden={1} className="t-uso">
        <Etiqueta icono={<IconoMedidor />} texto="Uso de Claude" />
        <p className="ia-nota">Esperando los datos de la PC…</p>
      </Tarjeta>
    )
  }
  const hoy = uso.dias[uso.dias.length - 1]?.tokens ?? 0
  const tope = Math.max(1, ...uso.dias.map(d => d.tokens))
  const total = compacto(hoy)
  return (
    <Tarjeta area="uso" orden={1} className="t-uso">
      <Etiqueta icono={<IconoMedidor />} texto="Uso de Claude" extra="Tokens de hoy" />
      <span className="numero numero-grande">
        <Cifra texto={total.valor} />
        <span className="unidad">{total.unidad}</span>
      </span>
      <div className="uso-dias">
        {uso.dias.map((d, i) => (
          <div key={d.fecha} className={`uso-dia ${i === uso.dias.length - 1 ? 'hoy' : ''}`}>
            <div className="uso-barra">
              <div className="uso-relleno" style={{ transform: `scaleY(${d.tokens / tope})` }} />
            </div>
            <span>{letraDia(d.fecha)}</span>
          </div>
        ))}
      </div>
      <div className="datos">
        {uso.hoy.slice(0, 3).map(m => {
          const c = compacto(m.entrada + m.salida)
          return (
            <span key={m.modelo} className="dato">
              {nombreModelo(m.modelo)}
              <b>
                {c.valor}
                {c.unidad}
              </b>
            </span>
          )
        })}
      </div>
    </Tarjeta>
  )
}

const hora = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit' })
const diaYHora = new Intl.DateTimeFormat('es-MX', { weekday: 'short', hour: 'numeric', minute: '2-digit' })

/** «a las 14:20» (hoy) o «el jue., 9:00» */
function cuando(ms: number) {
  const d = new Date(ms)
  return d.toDateString() === new Date().toDateString() ? `a las ${hora.format(d)}` : `el ${diaYHora.format(d)}`
}

/** El color sigue al ritmo, no solo al número: 60 % con la ventana casi terminada está bien; al principio, no. */
function Limite({ nombre, l, ventana }: { nombre: string; l?: LimiteIA; ventana: number }) {
  if (!l) return null
  const p = proyectar(l, ventana)
  const nivel = l.porcentaje >= 90 || p?.seAcaba ? 'alto' : l.porcentaje >= 75 || (p && p.alFinal >= 85) ? 'medio' : 'bajo'
  return (
    <div className="limite" data-nivel={nivel}>
      <div className="limite-fila">
        <b>{nombre}</b>
        <span className="numero numero-medio">
          <Cifra texto={String(Math.round(l.porcentaje))} />
          <span className="unidad">%</span>
        </span>
      </div>
      <Barra valor={l.porcentaje / 100} className="limite-barra" />
      {l.reinicia && (
        <span className="detalle">
          {p?.seAcaba ? <b className="limite-ritmo">A este ritmo se acaba {cuando(p.seAcaba)} · </b> : p && l.porcentaje >= 5 ? `A este ritmo llegas al ${p.alFinal} % · ` : ''}
          Se reinicia {cuando(l.reinicia)}
        </span>
      )}
    </div>
  )
}

function Limites() {
  const uso = useIA(s => s.uso)
  const limites = uso?.limites
  const bloqueo = uso?.bloqueo
  return (
    <Tarjeta area="limites" orden={2} className="t-limites">
      <Etiqueta icono={<IconoReloj />} texto="Límites del plan" />
      {bloqueo && (
        <div className="limite-bloqueo">
          <b>Llegaste al límite{bloqueo.tipo === 'five_hour' ? ' de 5 horas' : bloqueo.tipo === 'seven_day' ? ' de la semana' : ''}</b>
          <span>Vuelve {cuando(bloqueo.hasta)}</span>
        </div>
      )}
      {limites ? (
        <>
          <div className="limites">
            <Limite nombre="5 horas" l={limites.cincoHoras} ventana={CINCO_HORAS} />
            <Limite nombre="Semana" l={limites.sieteDias} ventana={SIETE_DIAS} />
          </div>
          <span className="detalle">{uso?.sinSesion ? 'Claude Code cerró su sesión en la PC. ' : ''}Medido {hace(limites.cuando)}</span>
        </>
      ) : (
        !bloqueo && (
          <p className="ia-nota">
            {uso?.conectado === false ? (
              <>
                Primero conecta Claude Code: en la PC, ícono de Mirador → <b>Conectar Claude Code</b>.
              </>
            ) : uso?.sinSesion ? (
              <>
                Falta un paso, una sola vez: en la PC abre una terminal, escribe <b>claude auth login</b> y entra con tu cuenta. En un par de minutos aparecen aquí y se actualizan solos.
              </>
            ) : (
              <>Preguntándole a Claude Code…</>
            )}
          </p>
        )
      )}
    </Tarjeta>
  )
}

export function PaginaIA() {
  return (
    <div className="rejilla ia">
      <Sesiones />
      <Uso />
      <Limites />
    </div>
  )
}
