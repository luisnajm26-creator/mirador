/**
 * Página Juego: lo que importa mientras juegas, grande y fácil de leer de reojo.
 * - FPS con el 1 % más lento y los tiempos de cuadro (si llegan: hoy solo en el simulador),
 * - el juego, cuánto llevas y cuánto hoy,
 * - OBS: guardar un clip de la repetición instantánea, encenderla, grabar,
 * - carga y temperaturas de CPU y GPU,
 * - ping a internet.
 * El juego lo detecta la PC sola; los botones de OBS mandan solo una acción de la lista.
 */
import { useEffect, useState } from 'react'
import { ACCIONES_OBS, type AccionObs } from '../../../shared/protocolo'
import { accionObs } from '../conexion/cliente'
import { useDeck } from '../estado/deck'
import { seriesJuego, useJuego } from '../estado/juego'
import { usePanel } from '../estado/panel'
import { calor, type Pieza } from '../lib/calor'
import { haceCuanto } from '../lib/formato'
import { platform } from '../platform'
import { Cifra } from '../seda/Cifra'
import { Grafica } from '../seda/Grafica'
import { IconoChip, IconoClip, IconoGrabar, IconoMando, IconoRed, IconoRepeticion } from '../seda/Iconos'
import { Barra, Etiqueta, Tarjeta } from '../seda/Tarjeta'
import { TarjetaDiscord } from './Discord'

/** «47 min», «1 h 52 min» */
function duracion(segundos: number) {
  const m = Math.floor(segundos / 60)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}

/** Se vuelve a dibujar cada `ms` (para los tiempos que corren). */
function useCadaTanto(ms: number) {
  const [, setVuelta] = useState(0)
  useEffect(() => {
    const reloj = setInterval(() => setVuelta(v => v + 1), ms)
    return () => clearInterval(reloj)
  }, [ms])
}

/** Los FPS en una franja: el número, sus detalles y el último minuto. */
function TarjetaFps() {
  const cuadros = useJuego(s => s.cuadros)
  const hayJuego = useJuego(s => !!s.juego)
  return (
    <Tarjeta area="fps" orden={0} className="t-fps">
      <div className="fps-lado">
        <Etiqueta icono={<IconoMando />} texto="Cuadros por segundo" />
        <span className="numero numero-grande">
          {cuadros ? <Cifra texto={String(Math.round(cuadros.fps))} /> : '—'}
          <span className="unidad">FPS</span>
        </span>
      </div>
      {cuadros ? (
        <>
          {cuadros.conTiempos && (
            <div className="datos fps-datos">
              {cuadros.bajo != null && (
                <span className="dato">
                  1 % más lento <b>{Math.round(cuadros.bajo)}</b>
                </span>
              )}
              {cuadros.cuadro != null && (
                <span className="dato">
                  Cuadro <b>{cuadros.cuadro.toFixed(1)} ms</b>
                </span>
              )}
              {cuadros.peor != null && (
                <span className={`dato ${cuadros.peor > 2.5 * (cuadros.cuadro ?? 99) ? 'dato-aviso' : ''}`}>
                  Peor <b>{cuadros.peor.toFixed(1)} ms</b>
                </span>
              )}
            </div>
          )}
          <Grafica segundos={60} topeMinimo={60} lineas={[{ serie: seriesJuego.fps, color: '--acento' }]} etiqueta={v => `${Math.round(v)} FPS`} />
        </>
      ) : (
        <p className="aviso fps-nada">
          {hayJuego
            ? 'La gráfica no informa los FPS de este juego. Suele darlos solo en pantalla completa.'
            : 'Cuando abras un juego en la PC, aquí van sus FPS.'}
        </p>
      )}
    </Tarjeta>
  )
}

function TarjetaJuego() {
  const juego = useJuego(s => s.juego)
  const icono = useJuego(s => s.icono)
  useCadaTanto(15_000)
  return (
    <Tarjeta area="juego" orden={1} className="t-juego">
      <Etiqueta icono={<IconoMando />} texto="Jugando" extra={juego ? (juego.primerPlano ? 'En pantalla' : 'En segundo plano') : undefined} />
      {juego ? (
        <div className="juego-info" key={juego.pid}>
          <div className="juego-titulo">
            {icono && <img className="juego-icono" src={icono} alt="" />}
            <h2 className="juego-nombre">{juego.nombre}</h2>
          </div>
          <span className="juego-tiempo">
            <b>{duracion((Date.now() - juego.desde) / 1000)}</b> esta vez
          </span>
          <span className="juego-hoy">Hoy: {duracion(juego.hoy)}</span>
        </div>
      ) : (
        <div className="juego-nada">
          <b>Nada por ahora</b>
          <span>Mirador lo detecta solo (Steam, Epic, Xbox, GOG… o cualquier juego a pantalla completa).</span>
        </div>
      )}
    </Tarjeta>
  )
}

function TarjetaObs() {
  const obs = useJuego(s => s.obs)
  const resultados = useDeck(s => s.resultados)
  useCadaTanto(30_000)
  const error = ACCIONES_OBS.map(a => resultados[`obs:${a}`]).find(r => r?.estado === 'error')
  const tocar = (a: AccionObs) => {
    platform.vibrar(a === 'guardar')
    accionObs(a)
  }
  const guardando = resultados['obs:guardar']
  return (
    <Tarjeta area="obs" orden={2} className="t-obs">
      <Etiqueta icono={<IconoClip />} texto="OBS" extra={obs?.conectado ? 'Conectado' : undefined} />
      {obs?.conectado ? (
        <>
          <button className={`obs-guardar ${obs.repeticion ? '' : 'apagado'}`} disabled={!obs.repeticion} onClick={() => tocar('guardar')}>
            {/* la clave nueva en cada toque reinicia la onda */}
            <span className="obs-onda" key={guardando?.vez ?? 0} data-estado={guardando?.estado} />
            <IconoClip />
            <span>Guardar clip</span>
          </button>
          <div className="obs-interruptores">
            <button className={`obs-interruptor ${obs.repeticion ? 'encendido' : ''}`} onClick={() => tocar('repeticion')}>
              <IconoRepeticion />
              <span>Repetición</span>
            </button>
            <button className={`obs-interruptor rojo ${obs.grabando ? 'encendido' : ''}`} onClick={() => tocar('grabar')}>
              <IconoGrabar />
              <span>{obs.grabando ? 'Grabando' : 'Grabar'}</span>
            </button>
          </div>
          <span className="obs-pie">{error ? error.error : obs.clip ? `Último clip: ${haceCuanto(obs.clip.cuando)}` : obs.repeticion ? 'Guardando los últimos minutos' : 'La repetición está apagada'}</span>
        </>
      ) : (
        <div className="juego-nada">
          <b>Sin OBS</b>
          <span>{obs?.motivo && obs.motivo !== 'Sin configurar' ? obs.motivo : 'Conéctalo en la PC: Editar el deck… → sección OBS.'}</span>
        </div>
      )}
    </Tarjeta>
  )
}

export function FilaCarga({ nombre, carga, temperatura, pieza }: { nombre: string; carga: number | null | undefined; temperatura: number | null | undefined; pieza: Pieza }) {
  return (
    <div className="carga-fila">
      <div className="carga-cabeza">
        <b>{nombre}</b>
        <span className="carga-valores">
          {carga != null ? `${Math.round(carga)} %` : '—'}
          {temperatura != null && (
            <span className="carga-temp" data-calor={calor(pieza, temperatura)}>
              {Math.round(temperatura)} °C
            </span>
          )}
        </span>
      </div>
      <Barra valor={(carga ?? 0) / 100} />
    </div>
  )
}

function TarjetaCarga() {
  const s = usePanel(x => x.sistema)
  const gpu = s?.sensores?.gpu
  return (
    <Tarjeta area="carga" orden={3} className="t-carga">
      <Etiqueta icono={<IconoChip />} texto="Carga" extra={gpu?.potencia != null ? `GPU ${Math.round(gpu.potencia)} W` : undefined} />
      <FilaCarga nombre="Procesador" carga={s?.cpu.carga} temperatura={s?.sensores?.cpu.temperatura} pieza="cpu" />
      <FilaCarga nombre="Gráfica" carga={gpu?.carga} temperatura={gpu?.temperatura} pieza="gpu" />
      {gpu?.memoriaUsada != null && gpu.memoriaTotal ? (
        <div className="carga-fila">
          <div className="carga-cabeza">
            <b>Memoria de video</b>
            <span className="carga-valores">
              {(gpu.memoriaUsada / 1024).toFixed(1)} / {Math.round(gpu.memoriaTotal / 1024)} GB
            </span>
          </div>
          <Barra valor={gpu.memoriaUsada / gpu.memoriaTotal} />
        </div>
      ) : null}
    </Tarjeta>
  )
}

function TarjetaRed() {
  const ping = useJuego(s => s.juego?.ping)
  const hayJuego = useJuego(s => !!s.juego)
  return (
    <Tarjeta area="red" orden={4} className="t-ping">
      <Etiqueta icono={<IconoRed />} texto="Ping" extra="a internet" />
      {hayJuego ? (
        <>
          <span className={`numero numero-grande ${ping != null && ping > 80 ? 'ping-alto' : ''}`}>
            {ping != null ? <Cifra texto={String(ping)} /> : '—'}
            <span className="unidad">ms</span>
          </span>
          <Grafica alBorde segundos={60} topeMinimo={50} lineas={[{ serie: seriesJuego.ping, color: '--verde' }]} etiqueta={v => `${Math.round(v)} ms`} />
        </>
      ) : (
        <div className="juego-nada">
          <span>Se mide mientras juegas.</span>
        </div>
      )}
    </Tarjeta>
  )
}

export function PaginaJuego() {
  return (
    <div className="rejilla juego">
      <TarjetaFps />
      <TarjetaJuego />
      <TarjetaDiscord />
      <TarjetaObs />
      <TarjetaCarga />
      <TarjetaRed />
    </div>
  )
}
