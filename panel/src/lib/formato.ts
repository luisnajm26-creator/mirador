/** Formatos de números para mostrar (español de México: punto decimal, «2.8 MB/s»). */

const decimal1 = new Intl.NumberFormat('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** «9,8» GB */
export function gigas(bytes: number) {
  return decimal1.format(bytes / 1024 ** 3)
}

/** Velocidad de red legible: «820 KB/s», «12,4 MB/s». */
export function ritmo(bytesPorSegundo: number): { valor: string; unidad: string } {
  const b = Math.max(0, bytesPorSegundo)
  if (b < 1024) return { valor: String(Math.round(b)), unidad: 'B/s' }
  if (b < 1024 ** 2) return { valor: String(Math.round(b / 1024)), unidad: 'KB/s' }
  if (b < 1024 ** 3) return { valor: decimal1.format(b / 1024 ** 2), unidad: 'MB/s' }
  return { valor: decimal1.format(b / 1024 ** 3), unidad: 'GB/s' }
}

/** Tiempo encendida: «3 d 4 h», «4 h 17 min», «12 min». */
export function duracion(segundos: number) {
  const d = Math.floor(segundos / 86400)
  const h = Math.floor((segundos % 86400) / 3600)
  const m = Math.floor((segundos % 3600) / 60)
  if (d > 0) return `${d} d ${h} h`
  if (h > 0) return `${h} h ${m} min`
  return `${m} min`
}

/** Hace cuánto: «ahora», «hace 3 min», «hace 2 h», «ayer», «hace 4 d». */
export function haceCuanto(ms: number, ahora = Date.now()) {
  const s = Math.max(0, (ahora - ms) / 1000)
  if (s < 60) return 'ahora'
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`
  if (s < 2 * 86400) return 'ayer'
  return `hace ${Math.floor(s / 86400)} d`
}

/** Tamaño de disco: «652 GB» o «1,2 TB». */
export function tamano(bytes: number) {
  return bytes >= 1e12 ? `${decimal1.format(bytes / 1e12)} TB` : `${Math.round(bytes / 1e9)} GB`
}
