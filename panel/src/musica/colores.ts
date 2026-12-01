import { useEffect, useState } from 'react'
import { useMusica } from '../estado/musica'
import { coloresDeMusica } from '../lib/paleta'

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

/** «#3a7afe» → [58, 122, 254] */
export function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.replace(/./g, c => c + c) : h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
