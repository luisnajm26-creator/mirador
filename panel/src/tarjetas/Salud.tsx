import { evaluarSalud, type Lectura } from '../../../shared/salud'
import type { Sistema } from '../../../shared/protocolo'
import { historial, media } from '../estado/historial'
import { useJuego } from '../estado/juego'
import { usePanel } from '../estado/panel'
import { duracion } from '../lib/formato'
import { Cifra } from '../seda/Cifra'
import { Dato } from '../seda/Dato'
import { IconoEscudo } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'

/** El juicio de shared/salud.ts con los promedios de esta tablet y el juego abierto. */
export function useSalud(s: Sistema | null) {
  const jugando = useJuego(x => x.juego?.primerPlano === true)
  if (!s) return null
  const medias = {
    cpu: media(historial.cpu),
    gpu: media(historial.gpu),
    cpuTemp: s.sensores?.cpu.temperatura == null ? null : media(historial.cpuTemperatura),
    gpuTemp: s.sensores?.gpu?.temperatura == null ? null : media(historial.gpuTemperatura),
    puntoCaliente: s.sensores?.gpu?.puntoCaliente == null ? null : media(historial.puntoCaliente),
  }
  return { ...evaluarSalud(s, medias, jugando), jugando }
}

function Fila({ l }: { l: Lectura }) {
  return (
    <li className="termo" data-calor={l.nivel}>
      <span className="termo-nombre">
        {l.nombre} <em>{l.nota}</em>
      </span>
      <span className="termo-valor numero">
        <Cifra texto={String(Math.round(l.grados))} />
        <span className="unidad">°C</span>
      </span>
      <div className="termo-barra">
        <div className="termo-relleno" style={{ transform: `scaleX(${Math.min(1, l.parte)})` }} />
      </div>
    </li>
  )
}

/** Cómo está la PC para lo que está haciendo, y qué hacer si algo no va bien. */
export function Salud({ orden }: { orden: number }) {
  const s = usePanel(st => st.sistema)
  const juego = useJuego(x => x.juego)
  const salud = useSalud(s)
  if (!s || !salud) return null
  const { resumen, lecturas, consejos, jugando } = salud
  const hoy = s.salud
  return (
    <Tarjeta area="salud" orden={orden} className="t-salud">
      <Etiqueta icono={<IconoEscudo />} texto="Salud" extra={jugando ? `Jugando ${juego!.nombre}` : undefined} />
      <h3 className="salud-resumen" data-calor={consejos[0]?.nivel ?? 'fresco'}>
        {resumen}
      </h3>
      <ul className="termos">
        {lecturas.map(l => (
          <Fila key={l.id} l={l} />
        ))}
      </ul>
      {s.sensores && !s.sensores.administrador && (
        <p className="aviso">Para ver también el procesador: en la PC, ícono de Mirador → «Activar todas las temperaturas».</p>
      )}
      <ul className="salud-lista">
        {consejos.map(c => (
          <li key={c.id} className="salud-alerta" data-calor={c.nivel}>
            <b>{c.texto}</b>
            <span>{c.accion}</span>
          </li>
        ))}
        {consejos.length === 0 && (
          <li className="salud-alerta" data-calor="fresco">
            <b>No hay nada que hacer.</b>
            <span>Si algo se calienta o se satura, aquí te digo por qué y cómo arreglarlo.</span>
          </li>
        )}
      </ul>
      <div className="datos salud-datos">
        <Dato nombre="Máx. CPU" valor={hoy?.calor.cpu?.maxima} unidad="°C" />
        <Dato nombre="Máx. GPU" valor={hoy?.calor.gpu?.maxima} unidad="°C" />
        <Dato nombre="Ventilador GPU" valor={s.sensores?.gpu?.ventilador} unidad="rpm" />
        {hoy && (
          <span className="dato">
            <span className="dato-nombre">Uso hoy</span>
            {duracion(hoy.usoHoy)}
          </span>
        )}
        <span className="dato">
          <span className="dato-nombre">Encendida</span>
          {duracion(s.encendida)}
        </span>
      </div>
    </Tarjeta>
  )
}
