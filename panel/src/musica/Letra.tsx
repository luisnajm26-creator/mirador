/**
 * La letra de la canción, sincronizada: la línea que se canta queda al centro y resaltada; las
 * demás, más tenues. Al tocar una línea, la canción salta ahí (si la app lo permite).
 *
 * Cómo se mueve: todas las líneas van en una columna; cuando cambia la línea actual (cada 2-4 s,
 * no cada cuadro) se mide dónde quedó y la columna entera se corre con `transform` (transición de
 * CSS). La línea actual solo cambia de opacidad y escala. Nada de esto redibuja texto.
 *
 * La letra la busca el agente (lrclib.net) y llega con la clave de su canción: si no es la que
 * suena ahora, todavía no llegó la nueva.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { claveCancion, type Letra as TipoLetra } from '../../../shared/protocolo'
import { controlarMusica } from '../conexion/cliente'
import { posicionActual, useMusica } from '../estado/musica'
import { IconoLetra, IconoNota } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'

/** Un poco antes: la línea aparece justo cuando se empieza a cantar, no un instante después. */
const ADELANTO_S = 0.25

function Sincronizada({ lineas, buscar }: { lineas: TipoLetra['lineas']; buscar: boolean }) {
  const [actual, setActual] = useState(-1)
  const ventana = useRef<HTMLDivElement>(null)
  const columna = useRef<HTMLDivElement>(null)

  // ¿en qué línea va? Diez veces por segundo basta (y cuesta casi nada)
  useEffect(() => {
    const revisar = () => {
      const p = posicionActual() + ADELANTO_S
      let i = -1
      while (i + 1 < lineas.length && lineas[i + 1].t <= p) i++
      setActual(i)
    }
    revisar()
    const reloj = setInterval(revisar, 100)
    return () => clearInterval(reloj)
  }, [lineas])

  // al cambiar de línea: la columna se corre para dejarla al centro (antes de la primera, la primera)
  useLayoutEffect(() => {
    const v = ventana.current
    const c = columna.current
    const linea = c?.children[Math.max(0, actual)] as HTMLElement | undefined
    if (!v || !c || !linea) return
    const centro = linea.offsetTop + linea.offsetHeight / 2
    c.style.transform = `translateY(${Math.round(v.clientHeight / 2 - centro)}px)`
  }, [actual])

  return (
    <div className="letra-ventana" ref={ventana}>
      <div className="letra-columna" ref={columna}>
        {lineas.map((l, i) => (
          <p
            key={i}
            className={`letra-linea ${i === actual ? 'actual' : i < actual ? 'pasada' : ''} ${buscar ? 'se-puede' : ''}`}
            onClick={buscar ? () => controlarMusica('buscar', l.t) : undefined}
          >
            {/* las pausas de la canción vienen como líneas vacías */}
            {l.texto || '♪'}
          </p>
        ))}
      </div>
    </div>
  )
}

const AVISOS: Partial<Record<TipoLetra['estado'], { titulo: string; texto: string }>> = {
  buscando: { titulo: 'Buscando la letra…', texto: 'En lrclib.net' },
  instrumental: { titulo: 'Instrumental', texto: 'Esta canción no tiene letra' },
  'sin-letra': { titulo: 'Sin letra', texto: 'lrclib.net no tiene la letra de esta canción' },
  error: { titulo: 'No se pudo buscar', texto: 'Revisa la conexión a internet de la PC' },
  apagada: { titulo: 'Letras apagadas', texto: 'En la PC: ícono de Mirador → «Buscar letras de las canciones»' },
}

export function Letra({ orden }: { orden: number }) {
  const musica = useMusica(s => s.musica)
  const letra = useMusica(s => s.letra)
  const clave = musica.activa ? claveCancion(musica.titulo, musica.artista) : ''
  // la de otra canción no sirve: la nueva todavía viene en camino
  const deEsta = letra && letra.cancion === clave ? letra : null
  const estado = !musica.activa ? null : (deEsta?.estado ?? 'buscando')
  const aviso = estado ? AVISOS[estado] : null

  return (
    <Tarjeta area="letra" orden={orden} className="t-letra">
      <Etiqueta icono={<IconoLetra />} texto="Letra" extra={estado === 'sincronizada' ? 'Sincronizada' : estado === 'simple' ? 'Sin tiempos' : undefined} />
      {/* la clave de la canción reinicia todo (y su animación de entrada) al cambiar de canción */}
      <div className="letra-cuerpo" key={`${clave}|${estado}`}>
        {estado === 'sincronizada' && deEsta ? (
          <Sincronizada lineas={deEsta.lineas} buscar={musica.activa && musica.controles.buscar} />
        ) : estado === 'simple' && deEsta ? (
          <div className="letra-simple">
            {deEsta.lineas.map((l, i) => (
              <p key={i}>{l.texto || ' '}</p>
            ))}
          </div>
        ) : (
          <div className={`letra-aviso ${estado === 'buscando' ? 'buscando' : ''}`}>
            <span className="letra-aviso-icono">
              <IconoNota />
            </span>
            <b>{aviso?.titulo ?? 'Sin música'}</b>
            <span>{aviso?.texto ?? 'Cuando suene algo, aquí va la letra.'}</span>
          </div>
        )}
      </div>
    </Tarjeta>
  )
}
