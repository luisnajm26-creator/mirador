/**
 * Un muelle (resorte): el valor persigue a su destino con inercia y frena solo, sin rebotar
 * de más. Se avanza con el tiempo real entre cuadros, en pasos pequeños para que sea estable
 * aunque un cuadro tarde.
 */
export class Muelle {
  velocidad = 0

  constructor(
    public valor: number,
    public destino = valor,
    /** qué tan fuerte jala (más = más rápido) */
    public rigidez = 220,
    /** qué tanto frena (con 2·√rigidez llega sin pasarse) */
    public friccion = 30,
  ) {}

  /** Avanza `ms` milisegundos. */
  avanzar(ms: number) {
    const total = Math.min(ms, 64) / 1000
    const pasos = Math.max(1, Math.ceil(total / (1 / 240)))
    const h = total / pasos
    for (let i = 0; i < pasos; i++) {
      const aceleracion = -this.rigidez * (this.valor - this.destino) - this.friccion * this.velocidad
      this.velocidad += aceleracion * h
      this.valor += this.velocidad * h
    }
  }

  quieto(margen = 0.0005) {
    return Math.abs(this.valor - this.destino) < margen && Math.abs(this.velocidad) < margen * 10
  }

  /** Salta al destino sin animar. */
  fijar(valor: number) {
    this.valor = this.destino = valor
    this.velocidad = 0
  }
}
