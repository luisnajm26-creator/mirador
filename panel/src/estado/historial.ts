/**
 * Historial de los últimos minutos, para las gráficas.
 *
 * Vive fuera de React a propósito: las gráficas lo leen en cada cuadro (hasta 120 veces por
 * segundo) directamente, sin que React tenga que volver a dibujar nada.
 */

/** Cuántas muestras se guardan (una por segundo: 2 minutos). */
export const LARGO = 120

export class Serie {
  readonly valores = new Float32Array(LARGO)
  /** cuántas muestras reales hay (al principio, menos de LARGO) */
  cuenta = 0
  /** cuándo llegó la última (reloj de esta página: performance.now) */
  llegada = 0

  /**
   * @param rellenarConCero para datos a picos (la red): si la primera muestra es un pico,
   *   llenar con ella dibujaría una meseta falsa de dos minutos
   * @param periodo cada cuántos ms llega una muestra (la gráfica se desliza a ese ritmo)
   */
  constructor(
    private rellenarConCero = false,
    readonly periodo = 1000,
  ) {}

  agregar(valor: number) {
    // la primera muestra llena toda la historia: la línea arranca pareja de lado a lado,
    // en vez de un bloque con la orilla cortada
    if (this.cuenta === 0) {
      this.valores.fill(this.rellenarConCero ? 0 : valor)
      this.valores[LARGO - 1] = valor
      this.cuenta = LARGO
      this.llegada = performance.now()
      return
    }
    // corre todo un lugar a la izquierda y pone la nueva al final
    this.valores.copyWithin(0, 1)
    this.valores[LARGO - 1] = valor
    this.cuenta = Math.min(LARGO, this.cuenta + 1)
    this.llegada = performance.now()
  }

  ultima() {
    return this.valores[LARGO - 1]
  }

  vaciar() {
    this.valores.fill(0)
    this.cuenta = 0
  }
}

export const historial = {
  cpu: new Serie(),
  ram: new Serie(),
  bajada: new Serie(true),
  subida: new Serie(true),
  gpu: new Serie(),
  cpuTemperatura: new Serie(),
  gpuTemperatura: new Serie(),
  puntoCaliente: new Serie(),
}

/** El promedio de las últimas `n` muestras (segundos), o null si no ha llegado ninguna. */
export function media(serie: Serie, n = 30) {
  if (serie.cuenta === 0) return null
  return serie.valores.subarray(LARGO - n).reduce((a, b) => a + b, 0) / n
}

export function vaciarHistorial() {
  for (const serie of Object.values(historial)) serie.vaciar()
}
