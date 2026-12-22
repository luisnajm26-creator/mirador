/**
 * Las fechas de México que visten a Mirador: colores, lo que cae por el fondo y la guirnalda de
 * arriba. La primera que coincide gana, así que las de un solo día van antes que las largas.
 */
export type Particula = 'nieve' | 'confeti' | 'corazon' | 'petalo' | 'estrella' | 'flor'

export interface Temporada {
  id: string
  /** lo que dice la tarjeta «Hoy» */
  nombre: string
  /** [de día, de noche] */
  acento: [string, string]
  /** el inicio de las barras: del mismo tono o vecino (rojo → verde parecería una alarma) */
  acento2: [string, string]
  /** los colores de lo que cae y de la guirnalda */
  colores: string[]
  particula: Particula
  guirnalda?: 'luces' | 'papel'
}

const TRICOLOR = ['#0b8f55', '#f4f4ef', '#d3303b']
const PATRIO = { acento: ['#0b8f55', '#35b57d'], acento2: ['#7cc9a3', '#1f7d53'], colores: TRICOLOR, guirnalda: 'papel' } satisfies Partial<Temporada>
const NAVIDAD = { acento: ['#c8313c', '#e85c62'], acento2: ['#eab14f', '#e0a94c'], colores: ['#ffd166', '#ef5b62', '#4cc38a', '#6fb7ff'], particula: 'nieve', guirnalda: 'luces' } satisfies Partial<Temporada>
const ROSAS = { acento: ['#d1447c', '#ee7fab'], acento2: ['#f29bbd', '#b84c78'], colores: ['#f29bbd', '#e0567f', '#f7c6d8'], particula: 'petalo' } satisfies Partial<Temporada>

/** `desde` y `hasta` en «mes-día», incluidos; `movil` para las que cambian cada año. */
type Fecha = Temporada & { desde?: string; hasta?: string; movil?: (anio: number) => [Date, Date]; fiesta?: string }

const dia = (anio: number, mes: number, d: number) => new Date(anio, mes - 1, d)

/** El domingo de Pascua (algoritmo de Butcher): de él sale la Semana Santa. */
export function pascua(anio: number) {
  const a = anio % 19
  const b = Math.floor(anio / 100)
  const c = anio % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return dia(anio, Math.floor(n / 31), (n % 31) + 1)
}

/** El tercer domingo de junio. */
function diaDelPadre(anio: number) {
  return dia(anio, 6, 1 + ((7 - dia(anio, 6, 1).getDay()) % 7) + 14)
}

/** `fiesta`: el día que se celebra, para la cuenta regresiva (si no, el último). */
const FECHAS: Fecha[] = [
  { id: 'anio-nuevo', nombre: '¡Feliz Año Nuevo!', desde: '12-31', hasta: '01-02', fiesta: '01-01', acento: ['#a87a14', '#e2b64f'], acento2: ['#e2b64f', '#8a6a24'], colores: ['#e2b64f', '#f6e3ad', '#b9c3d6'], particula: 'confeti', guirnalda: 'luces' },
  { id: 'reyes', nombre: 'Día de Reyes', desde: '01-03', hasta: '01-06', acento: ['#7147c9', '#a98bf0'], acento2: ['#d8a62a', '#e0b94e'], colores: ['#f3cf5b', '#c9b4ff', '#fff3c4'], particula: 'estrella', guirnalda: 'luces' },
  { id: 'candelaria', nombre: 'Día de la Candelaria', desde: '02-01', hasta: '02-02', acento: ['#c26a1d', '#eb9d4f'], acento2: ['#3f9a63', '#5fb884'], colores: ['#f2b155', '#f7d9a4'], particula: 'estrella' },
  { id: 'amor', nombre: 'Amor y amistad', desde: '02-10', hasta: '02-14', acento: ['#d6336c', '#f2719c'], acento2: ['#f59ab8', '#b2446c'], colores: ['#f2719c', '#e8486f', '#fbb8cc'], particula: 'corazon' },
  { id: 'bandera', nombre: 'Día de la Bandera', desde: '02-23', hasta: '02-24', ...PATRIO, particula: 'confeti' } as Fecha,
  { id: 'semana-santa', nombre: 'Semana Santa', movil: a => [new Date(+pascua(a) - 7 * 86400_000), pascua(a)], acento: ['#7a55b8', '#ab8be0'], acento2: ['#c3aee6', '#6b4fa0'], colores: ['#b79be6', '#d9cbf3', '#8f6fd0'], particula: 'petalo' },
  { id: 'primavera', nombre: 'Primavera y natalicio de Benito Juárez', desde: '03-19', hasta: '03-22', fiesta: '03-21', acento: ['#3f9a4b', '#6cc777'], acento2: ['#e58ab0', '#d47aa2'], colores: ['#f4a6c4', '#ffd66e', '#b48be8'], particula: 'flor' },
  { id: 'nino', nombre: 'Día del Niño', desde: '04-27', hasta: '04-30', acento: ['#1f7fd6', '#5aa9f2'], acento2: ['#f0913a', '#e8a05a'], colores: ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#b983ff'], particula: 'confeti', guirnalda: 'papel' },
  { id: 'puebla', nombre: 'Batalla de Puebla', desde: '05-05', hasta: '05-05', ...PATRIO, particula: 'confeti' } as Fecha,
  { id: 'madres', nombre: 'Día de las Madres', desde: '05-08', hasta: '05-10', ...ROSAS } as Fecha,
  { id: 'padre', nombre: 'Día del Padre', movil: a => [new Date(+diaDelPadre(a) - 2 * 86400_000), diaDelPadre(a)], acento: ['#2f6db3', '#6ea6e0'], acento2: ['#7aa5cf', '#40618a'], colores: ['#6ea6e0', '#bcd6f0', '#e6c26a'], particula: 'confeti' },
  { id: 'independencia', nombre: '¡Viva México!', desde: '09-01', hasta: '09-16', ...PATRIO, particula: 'confeti' } as Fecha,
  { id: 'muertos', nombre: 'Día de Muertos', desde: '10-27', hasta: '11-02', acento: ['#d9701a', '#f59a3d'], acento2: ['#7b3fa8', '#a874d6'], colores: ['#f59a1f', '#ffb84d', '#e8730c'], particula: 'petalo', guirnalda: 'papel' },
  { id: 'revolucion', nombre: 'Revolución Mexicana', desde: '11-18', hasta: '11-20', ...PATRIO, particula: 'confeti' } as Fecha,
  { id: 'guadalupe', nombre: 'Virgen de Guadalupe', desde: '12-12', hasta: '12-12', ...ROSAS, guirnalda: 'luces' } as Fecha,
  { id: 'nochebuena', nombre: 'Nochebuena', desde: '12-24', hasta: '12-24', ...NAVIDAD } as Fecha,
  { id: 'navidad-dia', nombre: '¡Feliz Navidad!', desde: '12-25', hasta: '12-25', ...NAVIDAD } as Fecha,
  { id: 'posadas', nombre: 'Posadas', desde: '12-16', hasta: '12-23', ...NAVIDAD } as Fecha,
  { id: 'navidad', nombre: 'Navidad', desde: '12-01', hasta: '12-30', fiesta: '12-25', ...NAVIDAD } as Fecha,
]

const clave = (f: Date) => `${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`
const medianoche = (f: Date) => new Date(f.getFullYear(), f.getMonth(), f.getDate())

function toca(f: Fecha, hoy: Date) {
  if (f.movil) {
    const [desde, hasta] = f.movil(hoy.getFullYear())
    const h = medianoche(hoy)
    // medianoche() también aquí: restar días en ms puede caer a otra hora si cambió el horario
    return h >= medianoche(desde) && h <= medianoche(hasta)
  }
  const k = clave(hoy)
  return f.desde! <= f.hasta! ? k >= f.desde! && k <= f.hasta! : k >= f.desde! || k <= f.hasta!
}

export const temporadaDe = (hoy: Date): Temporada | null => FECHAS.find(f => toca(f, hoy)) ?? null

/** Las que se cuentan hacia atrás en la tarjeta «Hoy». */
const CUENTAN = ['anio-nuevo', 'reyes', 'candelaria', 'amor', 'nino', 'madres', 'padre', 'independencia', 'muertos', 'revolucion', 'navidad']
const NOMBRES: Record<string, string> = { 'anio-nuevo': 'Año Nuevo', independencia: 'el Día de la Independencia', navidad: 'Navidad', amor: 'el 14 de febrero', revolucion: 'el Día de la Revolución' }

/** La próxima fiesta, si falta un mes o menos: «Faltan 3 días para Navidad». */
export function cuentaRegresiva(hoy: Date): string | null {
  const h = medianoche(hoy)
  let mejor: { dias: number; nombre: string } | null = null
  for (const f of FECHAS) {
    if (!CUENTAN.includes(f.id)) continue
    for (const anio of [h.getFullYear(), h.getFullYear() + 1]) {
      const [mes, d] = (f.fiesta ?? f.hasta ?? '1-1').split('-').map(Number)
      const cuando = medianoche(f.movil ? f.movil(anio)[1] : dia(anio, mes, d))
      const dias = Math.round((+cuando - +h) / 86400_000)
      if (dias >= 1 && dias <= 31 && (!mejor || dias < mejor.dias)) mejor = { dias, nombre: NOMBRES[f.id] ?? `el ${f.nombre}` }
    }
  }
  return mejor && (mejor.dias === 1 ? `Mañana es ${mejor.nombre}` : `Faltan ${mejor.dias} días para ${mejor.nombre}`)
}
