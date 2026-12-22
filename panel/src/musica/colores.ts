import { useEffect, useState } from 'react'
import { useJuego } from '../estado/juego'
import { useMusica } from '../estado/musica'
import { coloresDeMusica } from '../lib/paleta'
import { useTemporada } from '../temporada/Temporada'

const oscuro = matchMedia('(prefers-color-scheme: dark)')

/**
 * Los colores de la música (de la portada) como variables de CSS: `--musica` y `--musica-2`.
 * Sin portada, el azul de siempre. Se ponen en la página Música y de ahí los heredan todos.
 */
export function useColoresMusica(): Record<string, string> {
  const paleta = useMusica(s => s.paleta)
  const [noche, setNoche] = useState(oscuro.matches)
  useEffect(() => {
    const cambiar = () => setNoche(oscuro.matches)
    oscuro.addEventListener('change', cambiar)
    return () => oscuro.removeEventListener('change', cambiar)
  }, [])
  if (!paleta) return { '--musica': 'var(--acento)', '--musica-2': 'var(--acento-2)' }
  const c = coloresDeMusica(paleta, noche)
  return { '--musica': c.musica, '--musica-2': c.musica2 }
}

/**
 * Los colores de toda la app: el acento (`--acento`, `--acento-2`: íconos, barras, gráficas,
 * botones) toma los del juego abierto; si no hay, los de la portada mientras hay música; si tampoco,
 * los de la temporada; y si no, queda el azul de siempre. El cambio se funde en CSS (@property en
 * seda.css).
 */
export function useColoresApp(): Record<string, string> {
  const musica = useMusica(s => (s.musica.activa ? s.paleta : null))
  const juego = useJuego(s => s.paleta)
  const temporada = useTemporada()
  const paleta = juego ?? musica
  const [noche, setNoche] = useState(oscuro.matches)
  useEffect(() => {
    const cambiar = () => setNoche(oscuro.matches)
    oscuro.addEventListener('change', cambiar)
    return () => oscuro.removeEventListener('change', cambiar)
  }, [])
  if (!paleta) return temporada ? { '--acento': temporada.acento[noche ? 1 : 0], '--acento-2': temporada.acento2[noche ? 1 : 0] } : {}
  const c = coloresDeMusica(paleta, noche)
  return { '--acento': c.musica, '--acento-2': c.musica2 }
}

/**
 * Para los canvas: lee el color de una variable de CSS de su elemento, pero solo de vez en
 * cuando (leer estilos en cada cuadro cuesta). Devuelve una función que da el color actual.
 */
export function lectorDeColor(el: Element, variable: string, cadaMs = 400) {
  let color = '#3a7afe'
  let leido = -Infinity
  return (t: number) => {
    if (t - leido > cadaMs) {
      leido = t
      color = getComputedStyle(el).getPropertyValue(variable).trim() || color
    }
    return color
  }
}

/**
 * «#3a7afe» o «rgb(58, 122, 254)» → [58, 122, 254]. Los dos formatos: getComputedStyle devuelve
 * rgb() para las variables registradas como <color> (--acento, ver @property en seda.css).
 */
export function rgb(color: string): [number, number, number] {
  const m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(color)
  if (m) return [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3])]
  const h = color.trim().replace('#', '')
  const n = parseInt(h.length === 3 ? h.replace(/./g, c => c + c) : h, 16)
  return Number.isNaN(n) ? [58, 122, 254] : [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
