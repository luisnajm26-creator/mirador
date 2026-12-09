/**
 * Un botón del deck.
 *
 * Al tocarlo: vibra, se hunde (y al soltar regresa con un pequeño rebote) y manda su id a la PC.
 * Luego muestra cómo le fue con un sello en la esquina: un anillo girando mientras espera, una
 * palomita verde con una onda si salió bien, o un «!» rojo y una sacudida si falló.
 * Los de volumen muestran el nivel; el de silenciar y el del micrófono se quedan «encendidos»
 * (del color del botón) mientras están en silencio.
 */
import { useRef, type CSSProperties } from 'react'
import type { BotonVisible, EstadoAudio } from '../../../shared/protocolo'
import { tocarBoton } from '../conexion/cliente'
import { useDeck } from '../estado/deck'
import { platform } from '../platform'
import {
  IconoApp,
  IconoComando,
  IconoMicrofono,
  IconoMicrofonoApagado,
  IconoPalomita,
  IconoSilencio,
  IconoTeclado,
  IconoVolumenMas,
  IconoVolumenMenos,
  IconoWeb,
  IconoModo,
  IconoClip,
  IconoRepeticion,
  IconoGrabar,
} from '../seda/Iconos'
import { useJuego } from '../estado/juego'

/** El ícono del tipo, cuando el botón no trae imagen propia (también lo usa el editor de la PC). */
export function IconoDelTipo({ boton, audio }: { boton: Pick<BotonVisible, 'tipo' | 'detalle'>; audio: EstadoAudio | null }) {
  switch (boton.tipo) {
    case 'app':
      return <IconoApp />
    case 'web':
      return <IconoWeb />
    case 'atajo':
      return <IconoTeclado />
    case 'comando':
      return <IconoComando />
    case 'microfono':
      return audio?.microfono?.silenciado ? <IconoMicrofonoApagado /> : <IconoMicrofono />
    case 'volumen':
      return boton.detalle === 'subir' ? <IconoVolumenMas /> : boton.detalle === 'bajar' ? <IconoVolumenMenos /> : <IconoSilencio />
    case 'modo':
      return <IconoModo />
    case 'obs':
      return boton.detalle === 'repeticion' ? <IconoRepeticion /> : boton.detalle === 'grabar' ? <IconoGrabar /> : <IconoClip />
  }
}

export function BotonDeck({ boton, orden }: { boton: BotonVisible; orden: number }) {
  const resultado = useDeck(s => s.resultados[boton.id])
  const audio = useDeck(s => s.audio)
  const yo = useRef<HTMLButtonElement>(null)

  const modoActivo = useDeck(s => s.modo.activo)
  const obs = useJuego(s => s.obs)
  const encendido =
    (boton.tipo === 'modo' && modoActivo === boton.id) ||
    (boton.tipo === 'obs' && boton.detalle === 'repeticion' && !!obs?.repeticion) ||
    (boton.tipo === 'obs' && boton.detalle === 'grabar' && !!obs?.grabando) ||
    (boton.tipo === 'microfono' && !!audio?.microfono?.silenciado) || (boton.tipo === 'volumen' && boton.detalle === 'silenciar' && !!audio?.silenciado)
  const nivel = boton.tipo === 'volumen' && boton.detalle !== 'silenciar' && audio ? audio.volumen : null
  const estilo = { '--c': boton.color ?? 'var(--acento)', '--i': orden } as CSSProperties

  // hundirse al apretar (con el dedo puesto) y soltarse con rebote: la clase la pone el puntero
  const apretar = () => yo.current?.classList.add('apretado')
  const soltar = () => yo.current?.classList.remove('apretado')

  return (
    <button
      ref={yo}
      className={`boton-deck ${encendido ? 'encendido' : ''} ${resultado ? `r-${resultado.estado}` : ''}`}
      style={estilo}
      onPointerDown={apretar}
      onPointerUp={soltar}
      onPointerLeave={soltar}
      onPointerCancel={soltar}
      onClick={() => {
        platform.vibrar()
        tocarBoton(boton.id)
      }}
    >
      {/* la clave cambia en cada toque: así la sacudida o la onda se repiten cada vez */}
      <span className="boton-cuerpo" key={resultado?.vez ?? 0}>
        <span className={`boton-icono ${boton.icono ? 'con-imagen' : ''}`}>
          {boton.icono ? <img src={boton.icono} alt="" draggable={false} /> : <IconoDelTipo boton={boton} audio={audio} />}
        </span>
        <span className="boton-nombre">{boton.nombre}</span>
      </span>
      {nivel !== null && (
        <span className="boton-nivel" aria-label={`Volumen ${nivel} %`}>
          <span className="boton-nivel-relleno" style={{ transform: `scaleX(${audio?.silenciado ? 0 : nivel / 100})` }} />
        </span>
      )}
      {nivel !== null && <span className="boton-porcentaje">{audio?.silenciado ? 'silencio' : `${nivel} %`}</span>}
      {resultado?.estado === 'hecho' && <span className="boton-onda" key={`o${resultado.vez}`} />}
      {resultado && (
        <span className={`boton-sello ${resultado.estado}`} key={`s${resultado.vez}`}>
          {resultado.estado === 'hecho' ? <IconoPalomita /> : resultado.estado === 'error' ? '!' : null}
        </span>
      )}
    </button>
  )
}
