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

export const IconoOnda = () => (
  <svg {...base}>
    <path d="M4 10v4M8 6v12M12 9v6M16 4v16M20 10v4" />
  </svg>
)

export const IconoNota = () => (
  <svg {...base}>
    <path d="M9 18V6l11-2v12" />
    <circle cx="6.5" cy="18" r="2.5" />
    <circle cx="17.5" cy="16" r="2.5" />
  </svg>
)

export const IconoAltavoz = () => (
  <svg {...base}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    <path d="M16 9a4.5 4.5 0 0 1 0 6M18.8 6.5a8 8 0 0 1 0 11" />
  </svg>
)

// controles de la música: rellenos (se leen mejor a ese tamaño)
const relleno: SVGProps<SVGSVGElement> = { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true }

export const IconoPlay = () => (
  <svg {...relleno}>
    <path d="M8 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4a1.05 1.05 0 0 0 0-1.8l-10-6.4C8.9 4.3 8 4.8 8 5.6Z" />
  </svg>
)

export const IconoPausa = () => (
  <svg {...relleno}>
    <rect x="6" y="5" width="4.2" height="14" rx="1.4" />
    <rect x="13.8" y="5" width="4.2" height="14" rx="1.4" />
  </svg>
)

export const IconoAnterior = () => (
  <svg {...relleno}>
    <rect x="4.5" y="5.5" width="2.6" height="13" rx="1.2" />
    <path d="M19.5 6.6v10.8c0 .8-.9 1.3-1.6.9l-8.6-5.4a1.05 1.05 0 0 1 0-1.8l8.6-5.4c.7-.4 1.6.1 1.6.9Z" />
  </svg>
)

export const IconoSiguiente = () => (
  <svg {...relleno}>
    <rect x="16.9" y="5.5" width="2.6" height="13" rx="1.2" />
    <path d="M4.5 6.6v10.8c0 .8.9 1.3 1.6.9l8.6-5.4a1.05 1.05 0 0 0 0-1.8L6.1 5.7c-.7-.4-1.6.1-1.6.9Z" />
  </svg>
)

// ---------- deck: un ícono por tipo de botón (cuando el botón no tiene imagen propia) ----------

export const IconoApp = () => (
  <svg {...base}>
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <path d="M3 9h18M7 6.5h.01M10 6.5h.01" />
  </svg>
)

export const IconoWeb = () => (
  <svg {...base}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.6 2.6 3.8 5.7 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.7-3.8-9S9.4 5.6 12 3Z" />
  </svg>
)

export const IconoTeclado = () => (
  <svg {...base}>
    <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
    <path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9" />
  </svg>
)

export const IconoComando = () => (
  <svg {...base}>
    <rect x="2.5" y="4" width="19" height="16" rx="3" />
    <path d="m7 9.5 3 2.5-3 2.5M12.5 15H17" />
  </svg>
)

export const IconoVolumenMas = () => (
  <svg {...base}>
    <path d="M3.5 9.5H7L11.5 5.5v13L7 14.5H3.5z" />
    <path d="M15 12h6M18 9v6" />
  </svg>
)

export const IconoVolumenMenos = () => (
  <svg {...base}>
    <path d="M3.5 9.5H7L11.5 5.5v13L7 14.5H3.5z" />
    <path d="M15 12h6" />
  </svg>
)

export const IconoSilencio = () => (
  <svg {...base}>
    <path d="M3.5 9.5H7L11.5 5.5v13L7 14.5H3.5z" />
    <path d="m15.5 9.5 5 5M20.5 9.5l-5 5" />
  </svg>
)

export const IconoMicrofono = () => (
  <svg {...base}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
  </svg>
)

export const IconoMicrofonoApagado = () => (
  <svg {...base}>
    <path d="M15 9.4V6a3 3 0 0 0-5.7-1.3M9 9v2a3 3 0 0 0 4.6 2.5" />
    <path d="M5.5 11a6.5 6.5 0 0 0 10.6 5M18.5 11a6.4 6.4 0 0 1-.5 2.4M12 17.5V21M8.5 21h7M3.5 3.5l17 17" />
  </svg>
)

export const IconoCampana = () => (
  <svg {...base}>
    <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z" />
    <path d="M10 20a2.2 2.2 0 0 0 4 0" />
  </svg>
)

export const IconoCampanaApagada = () => (
  <svg {...base}>
    <path d="M8.6 4.1A6 6 0 0 1 18 9c0 3 .6 4.9 1.3 6M17 16.5H3.5S6 15 6 9c0-.6.1-1.2.3-1.8" />
    <path d="M10 20a2.2 2.2 0 0 0 4 0M3 3l18 18" />
  </svg>
)

export const IconoCerrar = () => (
  <svg {...base}>
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
)

export const IconoPalomita = () => (
  <svg {...base} strokeWidth={3}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
)

/** Un control de juego. */
export const IconoMando = () => (
  <svg {...base}>
    <path d="M7 7h10a5 5 0 0 1 4.8 6.4l-1 3.3a2.4 2.4 0 0 1-4.1 1l-2.2-2.4h-5l-2.2 2.4a2.4 2.4 0 0 1-4.1-1l-1-3.3A5 5 0 0 1 7 7Z" />
    <path d="M8 10.5v3M6.5 12h3" />
    <circle cx="15.5" cy="11" r="0.6" fill="currentColor" />
    <circle cx="17.5" cy="13" r="0.6" fill="currentColor" />
  </svg>
)

/** Guardar un clip: un fotograma con una marca. */
export const IconoClip = () => (
  <svg {...base}>
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="m10 9.5 5 2.5-5 2.5Z" fill="currentColor" />
  </svg>
)

/** La repetición instantánea: una flecha que da la vuelta. */
export const IconoRepeticion = () => (
  <svg {...base}>
    <path d="M4 12a8 8 0 1 0 2.3-5.6" />
    <path d="M4 4v4h4" />
    <path d="M12 8v4l3 2" />
  </svg>
)

/** Grabar: un punto dentro de un círculo. */
export const IconoGrabar = () => (
  <svg {...base}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="4" fill="currentColor" />
  </svg>
)

/** Un modo: tres perillas de un ecualizador (varias cosas ajustadas de una vez). */
export const IconoModo = () => (
  <svg {...base}>
    <path d="M5 4v16M12 4v16M19 4v16" />
    <circle cx="5" cy="14" r="2.2" fill="currentColor" />
    <circle cx="12" cy="8" r="2.2" fill="currentColor" />
    <circle cx="19" cy="15" r="2.2" fill="currentColor" />
  </svg>
)

/** La letra: renglones y una nota. */
export const IconoLetra = () => (
  <svg {...base}>
    <path d="M4 6h10M4 11h10M4 16h6" />
    <circle cx="17.5" cy="17.5" r="2" />
    <path d="M19.5 17.5V8l2 1" />
  </svg>
)

/** Chispa de cuatro puntas: la sección de IA (dibujo propio, no el logo de ninguna marca). */
export const IconoIA = () => (
  <svg {...base}>
    <path d="M12 3c.6 4.4 2.6 6.4 7 7-4.4.6-6.4 2.6-7 7-.6-4.4-2.6-6.4-7-7 4.4-.6 6.4-2.6 7-7Z" />
    <path d="M19 15.5c.2 1.4.8 2 2.2 2.2-1.4.2-2 .8-2.2 2.2-.2-1.4-.8-2-2.2-2.2 1.4-.2 2-.8 2.2-2.2Z" />
  </svg>
)

export const IconoMedidor = () => (
  <svg {...base}>
    <path d="M4.5 17a8 8 0 1 1 15 0" />
    <path d="m12 13 3.5-4" />
    <circle cx="12" cy="13" r="1.2" />
  </svg>
)

/** Un monitor: la pantalla de la PC en la tablet. */
export const IconoCamara = () => (
  <svg {...base}>
    <path d="M4 7.5h3l1.5-2h7l1.5 2h3a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1Z" />
    <circle cx="12" cy="13" r="3.5" />
  </svg>
)

export const IconoPantalla = () => (
  <svg {...base}>
    <rect x="3" y="4.5" width="18" height="12" rx="2" />
    <path d="M9 20h6M12 16.5V20" />
  </svg>
)

/** Un escudo con palomita: la salud de la PC. */
export const IconoEscudo = () => (
  <svg {...base}>
    <path d="M12 3.5 5 6v5.5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-2.5Z" />
    <path d="m9 12 2.2 2.2L15.5 10" />
  </svg>
)

export const IconoInicio = () => (
  <svg {...base}>
    <path d="m4 11 8-7 8 7v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z" />
    <path d="M10 20.5V14h4v6.5" />
  </svg>
)

/** Los botones del deck: cuatro cuadros. */
export const IconoRejilla = () => (
  <svg {...base}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.8" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" />
  </svg>
)

/** Controles rápidos: dos deslizadores. */
export const IconoControles = () => (
  <svg {...base}>
    <path d="M4 8h9M19 8h1M4 16h1M11 16h9" />
    <circle cx="16" cy="8" r="2.6" />
    <circle cx="8" cy="16" r="2.6" />
  </svg>
)

export const IconoCorazon = () => (
  <svg {...base}>
    <path d="M12 20c-6-4.4-8.5-7.5-8.5-11A4.5 4.5 0 0 1 12 6.8 4.5 4.5 0 0 1 20.5 9c0 3.5-2.5 6.6-8.5 11Z" />
  </svg>
)

/** Una lista de canciones. */
export const IconoLista = () => (
  <svg {...base}>
    <path d="M4 6.5h11M4 11.5h11M4 16.5h6" />
    <circle cx="16" cy="17.5" r="2.2" />
    <path d="M18.2 17.5v-8l2.3 1" />
  </svg>
)

/** Fijar la página: una chinche. */
export const IconoFijar = () => (
  <svg {...base}>
    <path d="M8.5 4h7M9.5 4v5.5L6.5 13v1.5h11V13l-3-3.5V4M12 14.5V20" />
  </svg>
)
