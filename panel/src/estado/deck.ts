/**
 * El deck en la tablet: los botones (sin sus acciones, esas viven en la PC), el estado del audio
 * y cómo le fue al último toque de cada botón (para animar la respuesta).
 */
import { create } from 'zustand'
import type { DeckVisible, EstadoAudio } from '../../../shared/protocolo'

export type Resultado = 'enviando' | 'hecho' | 'error'

interface EstadoDeck {
  deck: DeckVisible | null
  audio: EstadoAudio | null
  /** por id de botón: el último resultado y cuándo (para que la animación se reinicie en cada toque) */
  resultados: Record<string, { estado: Resultado; error?: string; vez: number }>
}

export const useDeck = create<EstadoDeck>(() => ({ deck: null, audio: null, resultados: {} }))

let vez = 0
export function marcarResultado(id: string, estado: Resultado, error?: string) {
  useDeck.setState(s => ({ resultados: { ...s.resultados, [id]: { estado, error, vez: ++vez } } }))
}
