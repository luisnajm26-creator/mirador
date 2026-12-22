/**
 * Qué tan caliente está algo, según su tipo (para el color; si es normal para lo que se está haciendo
 * lo dice salud.ts, con los mismos topes): un Ryzen 7600X trabaja normal hasta ~88 °C (su máximo es
 * 95), una RX 5700 XT hasta ~86, su punto caliente hasta ~100 (máximo 110), y la RAM y los SSD se
 * calientan mucho menos.
 */
export type Pieza = 'cpu' | 'gpu' | 'puntoCaliente' | 'ram' | 'disco'

const LIMITES: Record<Pieza, { tibio: number; caliente: number }> = {
  cpu: { tibio: 88, caliente: 94 },
  gpu: { tibio: 86, caliente: 95 },
  puntoCaliente: { tibio: 100, caliente: 108 },
  ram: { tibio: 55, caliente: 70 },
  disco: { tibio: 55, caliente: 70 },
}

export type Calor = 'fresco' | 'tibio' | 'caliente'

export function calor(pieza: Pieza, grados: number): Calor {
  const l = LIMITES[pieza]
  return grados >= l.caliente ? 'caliente' : grados >= l.tibio ? 'tibio' : 'fresco'
}
