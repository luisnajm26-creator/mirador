/**
 * Las tarjetas de Inicio: cada una resume otra página y tocarla lleva allá. El detalle se queda
 * en su página; aquí solo lo que se entiende de un vistazo.
 */
import { useEffect, useState, type MouseEvent } from 'react'
import { BotonesModos, BotonesMusica, useError, useModos } from '../app/Controles'
import { IconoDeApp } from '../avisos/IconoDeApp'
import { abrirDetalle, useAvisos } from '../estado/avisos'
import { useIA } from '../estado/ia'
import { useJuego } from '../estado/juego'
import { useMusica } from '../estado/musica'
import { usePanel } from '../estado/panel'
import { ESTADOS } from '../ia/PaginaIA'
import { FilaCarga } from '../juego/PaginaJuego'
import { duracion, haceCuanto } from '../lib/formato'
import { IconoCampana, IconoChip, IconoIA, IconoMando, IconoModo, IconoNota } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'
import { useSalud } from './Salud'

/** Para los botones dentro de una tarjeta: que tocarlos no cambie de página. */
const aqui = (e: MouseEvent) => e.stopPropagation()

export function ResumenPC({ orden }: { orden: number }) {
  const s = usePanel(x => x.sistema)
  const salud = useSalud(s)
  if (!s || !salud) return null
  const gpu = s.sensores?.gpu
  // la lista ya viene de lo más grave a lo menos
  const alerta = salud.consejos[0]
  return (
    <Tarjeta area="pc" orden={orden} ir="rendimiento" className="r-pc">
      <Etiqueta icono={<IconoChip />} texto="Tu PC" />
      <FilaCarga nombre="Procesador" carga={s.cpu.carga} temperatura={s.sensores?.cpu.temperatura} pieza="cpu" />
      <FilaCarga nombre="Gráfica" carga={gpu?.carga} temperatura={gpu?.temperatura} pieza="gpu" />
      <FilaCarga nombre="Memoria" carga={(100 * s.ram.usada) / Math.max(1, s.ram.total)} temperatura={s.sensores?.ram.temperatura} pieza="ram" />
      <p className="salud-alerta r-salud" data-calor={alerta?.nivel ?? 'fresco'} key={alerta?.id ?? 'bien'}>
        {alerta?.texto ?? salud.resumen}
      </p>
    </Tarjeta>
  )
}

export function ResumenMusica({ orden }: { orden: number }) {
  const musica = useMusica(s => s.musica)
  const portada = useMusica(s => s.portada)
  return (
    <Tarjeta area="musica" orden={orden} ir="musica" className="r-musica">
      <Etiqueta icono={<IconoNota />} texto="Música" />
      {musica.activa ? (
        <>
          <div className="r-cancion" key={`${musica.titulo}|${musica.artista}`}>
            {portada && musica.portada === portada.id ? (
              <img src={portada.url} alt="" />
            ) : (
              <span className="r-sin-portada">
                <IconoNota />
              </span>
            )}
            <b>{musica.titulo || 'Sin título'}</b>
            <span>{musica.artista}</span>
          </div>
          <div className="rapidos-fila r-botones" onClick={aqui}>
            <BotonesMusica />
          </div>
        </>
      ) : (
        <p className="aviso">No suena nada en la PC.</p>
      )}
    </Tarjeta>
  )
}

export function ResumenAvisos({ orden }: { orden: number }) {
  const lista = useAvisos(s => s.estado?.lista)
  // «hace 3 min» se vuelve a calcular cada 30 s
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 30_000)
    return () => clearInterval(reloj)
  }, [])
  const ultimos = [...(lista ?? [])].sort((a, b) => b.hora - a.hora).slice(0, 3)
  return (
    <Tarjeta area="avisos" orden={orden} ir="avisos">
      <Etiqueta icono={<IconoCampana />} texto="Avisos" extra={lista?.length ? String(lista.length) : undefined} />
      {ultimos.length > 0 ? (
        <ul className="r-lista">
          {ultimos.map(n => (
            <li key={n.id}>
              <button
                className="r-fila"
                onClick={e => {
                  aqui(e)
                  abrirDetalle(n)
                }}
              >
                <IconoDeApp app={n.app} nombre={n.nombre} tam={34} />
                <span className="r-texto">
                  <b>{n.titulo || n.nombre}</b>
                  <span>{n.texto || n.nombre}</span>
                </span>
                <small>{haceCuanto(n.hora, ahora)}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="aviso">Sin notificaciones.</p>
      )}
    </Tarjeta>
  )
}

export function ResumenIA({ orden }: { orden: number }) {
  const sesiones = useIA(s => s.sesiones)
  const limites = useIA(s => s.uso?.limites)
  const partes = [
    limites?.cincoHoras && `5 horas: ${Math.round(limites.cincoHoras.porcentaje)} %`,
    limites?.sieteDias && `semana: ${Math.round(limites.sieteDias.porcentaje)} %`,
  ].filter(Boolean)
  return (
    <Tarjeta area="ia" orden={orden} ir="ia">
      <Etiqueta icono={<IconoIA />} texto="Claude" />
      {sesiones.length > 0 ? (
        <ul className="r-lista">
          {sesiones.slice(0, 3).map(s => (
            <li key={s.id} className="r-fila">
              <i className="r-punto" data-estado={s.estado} />
              <span className="r-texto">
                <b>{s.titulo || s.proyecto || s.fuente}</b>
                <span>
                  {ESTADOS[s.estado]}
                  {s.estado === 'trabajando' && s.haciendo ? ` · ${s.haciendo}` : ''}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="aviso">Ninguna sesión abierta.</p>
      )}
      {partes.length > 0 && <p className="r-limites">Plan usado · {partes.join(' · ')}</p>}
    </Tarjeta>
  )
}

/** Los modos del deck y, si hay un juego abierto, cuál es. */
export function ResumenModos({ orden }: { orden: number }) {
  const juego = useJuego(s => s.juego)
  const icono = useJuego(s => s.icono)
  const fps = useJuego(s => s.cuadros?.fps)
  const modos = useModos()
  const error = useError(id => modos.some(m => m.id === id))
  return (
    <Tarjeta area="modos" orden={orden} ir={juego ? 'juego' : 'deck'} className="r-modos">
      <Etiqueta icono={juego ? <IconoMando /> : <IconoModo />} texto={juego ? 'Jugando' : 'Modos'} />
      {juego && (
        <div className="r-juego" key={juego.pid}>
          {icono && <img src={icono} alt="" />}
          <b>{juego.nombre}</b>
          <span>
            {fps ? `${Math.round(fps)} FPS · ` : ''}
            {duracion((Date.now() - juego.desde) / 1000)}
          </span>
        </div>
      )}
      {modos.length > 0 ? (
        <div className="rapidos-fila rapidos-modos r-botones" onClick={aqui}>
          <BotonesModos />
        </div>
      ) : (
        !juego && <p className="aviso">Crea un modo (gamer, trabajo, película) en la PC: «Editar el deck…».</p>
      )}
      {error && <p className="rapidos-error">{error}</p>}
    </Tarjeta>
  )
}
