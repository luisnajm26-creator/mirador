import type { LimiteIA } from '../../../shared/protocolo'

export const CINCO_HORAS = 5 * 3600_000
export const SIETE_DIAS = 7 * 86400_000

/**
 * ¿Alcanza el plan al ritmo de ahora? Compara cuánto se gastó con cuánto tiempo pasó de la ventana.
 * Al principio de la ventana (menos del 10 %) un solo mensaje dispararía el cálculo: null.
 * - `seAcaba`: cuándo se llegaría al 100 % (ms), si es antes de que se reinicie.
 * - `alFinal`: el % al que se llegaría al reiniciarse.
 */
export function proyectar(l: LimiteIA, ventana: number, ahora = Date.now()): { seAcaba: number | null; alFinal: number } | null {
  if (l.reinicia === null) return null
  const inicio = l.reinicia - ventana
  const pasado = (ahora - inicio) / ventana
  if (pasado < 0.1 || pasado > 1) return null
  const alFinal = l.porcentaje / pasado
  return { alFinal: Math.round(alFinal), seAcaba: alFinal > 100 && l.porcentaje < 100 ? inicio + ((ahora - inicio) * 100) / l.porcentaje : null }
}
