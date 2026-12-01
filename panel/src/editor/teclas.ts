/**
 * Nombres de teclas para los atajos. Son los que entiende el ayudante (ayudante/Teclas.cs):
 * si agregas uno aquí, agrégalo allá.
 */

/** KeyboardEvent.code → nombre del ayudante. */
const POR_CODIGO: Record<string, string> = {
  Escape: 'esc',
  Tab: 'tab',
  Enter: 'enter',
  NumpadEnter: 'enter',
  Space: 'espacio',
  Backspace: 'retroceso',
  Delete: 'supr',
  Insert: 'insert',
  Home: 'inicio',
  End: 'fin',
  PageUp: 'repag',
  PageDown: 'avpag',
  ArrowLeft: 'izquierda',
  ArrowUp: 'arriba',
  ArrowRight: 'derecha',
  ArrowDown: 'abajo',
  PrintScreen: 'imprpant',
  Pause: 'pausa',
  ContextMenu: 'menu',
  Minus: '-',
  Equal: '=',
  Comma: ',',
  Period: '.',
  AudioVolumeMute: 'silenciar',
  AudioVolumeDown: 'bajarvolumen',
  AudioVolumeUp: 'subirvolumen',
  MediaTrackNext: 'siguiente',
  MediaTrackPrevious: 'anterior',
  MediaStop: 'detener',
  MediaPlayPause: 'reproducir',
}

/** La tecla (sin modificadores) que se apretó, o null si es un modificador o no la conocemos. */
export function teclaDeEvento(e: KeyboardEvent | React.KeyboardEvent): string | null {
  const c = e.code
  if (/^Key[A-Z]$/.test(c)) return c.slice(3).toLowerCase()
  if (/^Digit\d$/.test(c)) return c.slice(5)
  if (/^Numpad\d$/.test(c)) return c.slice(6)
  if (/^F\d{1,2}$/.test(c)) return c.toLowerCase()
  return POR_CODIGO[c] ?? null
}

export const MODIFICADORES = ['ctrl', 'shift', 'alt', 'win'] as const

const ETIQUETAS: Record<string, string> = {
  ctrl: 'Ctrl',
  shift: 'Shift',
  alt: 'Alt',
  win: 'Win',
  esc: 'Esc',
  tab: 'Tab',
  enter: 'Enter',
  espacio: 'Espacio',
  retroceso: '⌫',
  supr: 'Supr',
  insert: 'Insert',
  inicio: 'Inicio',
  fin: 'Fin',
  repag: 'RePág',
  avpag: 'AvPág',
  izquierda: '←',
  arriba: '↑',
  derecha: '→',
  abajo: '↓',
  imprpant: 'ImprPant',
  pausa: 'Pausa',
  menu: 'Menú',
  silenciar: 'Silenciar',
  bajarvolumen: 'Vol −',
  subirvolumen: 'Vol +',
  siguiente: 'Siguiente',
  anterior: 'Anterior',
  detener: 'Detener',
  reproducir: 'Play/Pausa',
}

/** «ctrl» → «Ctrl», «m» → «M», «f5» → «F5» */
export const etiquetaTecla = (t: string) => ETIQUETAS[t] ?? t.toUpperCase()
