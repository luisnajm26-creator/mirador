/**
 * El adorno de la temporada, en el fondo (detrás de las tarjetas): lo que cae y la guirnalda de
 * arriba. Todo se mueve con CSS (transform y opacity), sin JavaScript por cuadro.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import { temporadaDe, type Particula } from './fechas'

/** Gancho de desarrollo: ?fecha=2026-09-15 para ver cómo se ve ese día. */
const fija = new URLSearchParams(location.search).get('fecha')
export const hoy = () => (fija ? new Date(`${fija}T12:00:00`) : new Date())

export function useTemporada() {
  const [actual, setActual] = useState(() => temporadaDe(hoy()))
  // cambia sola al pasar la medianoche; find() devuelve el mismo objeto, así que no redibuja de más
  useEffect(() => {
    const reloj = setInterval(() => setActual(temporadaDe(hoy())), 60_000)
    return () => clearInterval(reloj)
  }, [])
  return actual
}

const FORMAS: Record<Particula, string> = {
  nieve: 'M12 1v22M2.5 6.5l19 11M21.5 6.5l-19 11M12 5l-3-2.5M12 5l3-2.5M12 19l-3 2.5M12 19l3 2.5',
  confeti: 'M7 3h10v18H7z',
  corazon: 'M12 21C5 15.5 2 12 2 8a5 5 0 0 1 10-1.5A5 5 0 0 1 22 8c0 4-3 7.5-10 13z',
  petalo: 'M12 2c6 5 7 12 0 20C5 14 6 7 12 2z',
  estrella: 'M12 1.5l2.6 7.9L22.5 12l-7.9 2.6L12 22.5l-2.6-7.9L1.5 12l7.9-2.6z',
  flor: 'M12 12a4 4 0 1 1 3.8-5.2A4 4 0 1 1 17 13.5 4 4 0 1 1 12 17.5 4 4 0 1 1 7 13.5 4 4 0 1 1 8.2 6.8 4 4 0 0 1 12 12z',
}

const CUANTAS = 16
/** Un número fijo entre 0 y 1 para cada pieza: el mismo en cada dibujo, distinto entre piezas. */
const azar = (i: number, sal: number) => {
  const x = Math.sin(i * 127.1 + sal * 311.7) * 43758.5453
  return x - Math.floor(x)
}

export function Temporada() {
  const t = useTemporada()
  if (!t) return null
  return (
    <div className="temporada" key={t.id}>
      {t.guirnalda && (
        <div className={`guirnalda guirnalda-${t.guirnalda}`}>
          {Array.from({ length: t.guirnalda === 'luces' ? 26 : 18 }, (_, i) => (
            <i key={i} style={{ '--c': t.colores[i % t.colores.length], '--i': i } as CSSProperties} />
          ))}
        </div>
      )}
      {Array.from({ length: CUANTAS }, (_, i) => {
        const dura = 18 + azar(i, 1) * 16
        return (
          <svg
            key={i}
            className={`cae cae-${t.particula}`}
            viewBox="0 0 24 24"
            style={
              {
                left: `${(i + azar(i, 2)) * (100 / CUANTAS)}%`,
                width: 10 + azar(i, 3) * 14,
                '--c': t.particula === 'nieve' ? 'var(--copo)' : t.colores[i % t.colores.length],
                '--dura': `${dura}s`,
                // negativa: al abrir ya van cayendo repartidas, no todas juntas desde arriba
                '--antes': `${-azar(i, 4) * dura}s`,
                '--lado': `${(azar(i, 5) - 0.5) * 160}px`,
                '--giro': `${(azar(i, 6) - 0.5) * 900}deg`,
              } as CSSProperties
            }
          >
            <path d={FORMAS[t.particula]} />
          </svg>
        )
      })}
    </div>
  )
}
