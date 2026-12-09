/**
 * Qué tan caliente está algo, según su tipo. Los límites son conservadores para cada pieza:
 * un Ryzen 7600X trabaja normal hasta ~85 °C (su máximo es 95), una GPU hasta ~85, su punto
 * caliente hasta ~100, y la RAM y los SSD se calientan mucho menos.
 */
export type Pieza = 'cpu' | 'gpu' | 'puntoCaliente' | 'ram' | 'disco'

const LIMITES: Record<Pieza, { tibio: number; caliente: number; maximo: number }> = {
  cpu: { tibio: 75, caliente: 88, maximo: 95 },
  gpu: { tibio: 75, caliente: 88, maximo: 100 },
  puntoCaliente: { tibio: 85, caliente: 100, maximo: 110 },
  ram: { tibio: 55, caliente: 70, maximo: 85 },
  disco: { tibio: 55, caliente: 70, maximo: 85 },
}

export type Calor = 'fresco' | 'tibio' | 'caliente'

export function calor(pieza: Pieza, grados: number): Calor {
  const l = LIMITES[pieza]
  return grados >= l.caliente ? 'caliente' : grados >= l.tibio ? 'tibio' : 'fresco'
}

/** 0–1: cuánto le falta para su máximo (para el largo de la barra). */
export function fraccion(pieza: Pieza, grados: number) {
  return Math.max(0, Math.min(1, grados / LIMITES[pieza].maximo))
}
