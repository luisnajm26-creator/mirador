/** Íconos de trazo fino para las etiquetas (dibujados aquí, 24×24, color del texto). */
import type { SVGProps } from 'react'

const base: SVGProps<SVGSVGElement> = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
}

export const IconoReloj = () => (
  <svg {...base}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
)

export const IconoChip = () => (
  <svg {...base}>
    <rect x="6" y="6" width="12" height="12" rx="2.5" />
    <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
    <path d="M9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5" />
  </svg>
)

export const IconoMemoria = () => (
  <svg {...base}>
    <rect x="2.5" y="7" width="19" height="10" rx="2" />
    <path d="M6.5 10.5v3M10 10.5v3M13.5 10.5v3M17 10.5v3M5 17v2.5M19 17v2.5" />
  </svg>
)

export const IconoRed = () => (
  <svg {...base}>
    <path d="M7 4v14M3.5 14.5 7 18l3.5-3.5M17 20V6M13.5 9.5 17 6l3.5 3.5" />
  </svg>
)

export const IconoDisco = () => (
  <svg {...base}>
    <ellipse cx="12" cy="6" rx="8" ry="3" />
    <path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
  </svg>
)

export const IconoGpu = () => (
  <svg {...base}>
    <rect x="2.5" y="6" width="19" height="11" rx="2" />
    <circle cx="9" cy="11.5" r="3" />
    <path d="M15 9.5h3.5M15 13.5h3.5M5 17v2.5M9 17v2.5" />
  </svg>
)

export const IconoTermometro = () => (
  <svg {...base}>
    <path d="M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0Z" />
    <path d="M12 17.5v-6" />
  </svg>
)

export const IconoNucleos = () => (
  <svg {...base}>
    <path d="M4 20V10M9 20V4M14 20v-7M19 20V8" />
  </svg>
)
