/**
 * Cuánto se ha usado Claude: los tokens de cada respuesta, por día y por modelo.
 *
 * Claude Code guarda cada sesión en ~/.claude/projects/<carpeta>/<sesión>.jsonl, una línea JSON
 * por mensaje; las respuestas traen `message.usage` (tokens de entrada, de caché y de salida) y
 * `message.model`. Se leen solo los archivos que cambiaron en la última semana y, de cada uno,
 * solo lo nuevo desde la vez anterior (se guarda hasta qué byte se leyó): así revisar cada 30 s
 * cuesta casi nada aunque la carpeta pese cientos de MB.
 *
 * Los límites del plan (5 horas y 7 días, en %) no están en esos archivos: se le preguntan a Claude
 * Code (ver limites.ts), más seguido mientras lo usas. También los manda su línea de estado, si hay
 * una terminal abierta (ver claudeCode.ts). Lo único que sí queda escrito es cuando se llega al límite («You've hit your 5-hour limit»), con la hora a la que se
 * reinicia: eso se usa para el aviso de «bloqueado».
 * Lo último que se supo se guarda (limites.json) y cada porcentaje vale hasta que su ventana se reinicia.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { LimiteIA, UsoIA } from '../shared/protocolo.js'
import { guardarJson, leerJson } from './archivo.js'
import type { pedirLimites } from './limites.js'

const DIAS = 7
const CADA_MS = 30_000
const BLOQUE = 8 * 1024 * 1024
// los límites: con tokens nuevos, a los 3 min; sin nada nuevo, cada 30 (la semana baja aunque no lo
// uses aquí); sin sesión, cada 2 min, para que aparezcan pronto después de iniciarla
const LIMITES_USANDO_MS = 3 * 60_000
const LIMITES_QUIETO_MS = 30 * 60_000
const LIMITES_SIN_SESION_MS = 2 * 60_000

interface Suma {
  entrada: number
  cache: number
  salida: number
}

/** La carpeta de Claude Code (CLAUDE_CONFIG_DIR si la cambiaste). */
export const carpetaClaude = () => process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude')

/** «2026-11-30» en la hora de esta PC (no en UTC: el día termina a medianoche de aquí). */
export function fechaLocal(ms: number) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Los porcentajes que siguen diciendo algo: los de una ventana que ya se reinició, no. */
export function limitesVigentes(l: UsoIA['limites'], ahora = Date.now()): UsoIA['limites'] {
  if (!l) return null
  // sin hora de reinicio, a las 6 h ya no dice nada
  const vale = (v?: LimiteIA) => (v && ahora < (v.reinicia ?? l.cuando + 6 * 3600_000) ? v : undefined)
  const cincoHoras = vale(l.cincoHoras)
  const sieteDias = vale(l.sieteDias)
  return cincoHoras || sieteDias ? { cincoHoras, sieteDias, cuando: l.cuando } : null
}

export function iniciarUso(eventos: { cambio: (uso: UsoIA) => void; conectado: () => boolean; limites: typeof pedirLimites }, archivoLimites: string) {
  // por día → por modelo → suma
  const porDia = new Map<string, Map<string, Suma>>()
  // una respuesta larga se escribe en varias líneas con el mismo id y los mismos tokens: se cuenta una vez
  const vistos = new Map<string, string>() // id del mensaje → día
  const leidos = new Map<string, number>() // archivo → bytes ya leídos
  let bloqueo: UsoIA['bloqueo'] = null
  let limites: UsoIA['limites'] = leerJson(archivoLimites, d => (typeof (d as any)?.cuando === 'number' ? (d as NonNullable<UsoIA['limites']>) : null))
  let ultimo = ''
  let leyendo = false
  let sinSesion = false
  let preguntado = 0
  let tokensPreguntado = -1

  /** Le pregunta a Claude Code los límites, si ya toca. */
  async function revisarLimites() {
    let tokens = 0
    for (const modelos of porDia.values()) for (const s of modelos.values()) tokens += s.entrada + s.salida
    const cada = sinSesion ? LIMITES_SIN_SESION_MS : tokens !== tokensPreguntado ? LIMITES_USANDO_MS : LIMITES_QUIETO_MS
    if (!eventos.conectado() || Date.now() - preguntado < cada) return
    preguntado = Date.now()
    tokensPreguntado = tokens
    const r = await eventos.limites()
    if (!r) return
    sinSesion = !r.sesion
    if (r.limites) guardarLimites(r.limites)
    avisarSiCambio()
  }
  function guardarLimites(l: NonNullable<UsoIA['limites']>) {
    limites = l
    guardarJson(archivoLimites, l)
  }

  function sumar(linea: string) {
    // filtro barato antes de JSON.parse: casi todas las líneas no traen tokens
    const conUso = linea.includes('"usage"')
    const conLimite = linea.includes('usage_limit_reached')
    if (!conUso && !conLimite) return
    let m: any
    try {
      m = JSON.parse(linea)
    } catch {
      return
    }
    const hora = Date.parse(m?.timestamp)
    if (!Number.isFinite(hora)) return

    if (conLimite && m.apiError === 'usage_limit_reached') {
      const info = m.apiErrorParams?.rate_limit_info
      const hasta = Number(info?.resetsAt) * 1000
      if (Number.isFinite(hasta) && hasta > Date.now() && (!bloqueo || hasta > bloqueo.hasta)) {
        bloqueo = { tipo: String(info?.rateLimitType ?? ''), hasta }
      }
    }

    const uso = m?.message?.usage
    const modelo = m?.message?.model
    if (m?.type !== 'assistant' || !uso || typeof modelo !== 'string' || modelo.startsWith('<')) return
    const id = String(m.message.id ?? m.requestId ?? m.uuid)
    const dia = fechaLocal(hora)
    if (vistos.has(id)) return
    vistos.set(id, dia)
    let modelos = porDia.get(dia)
    if (!modelos) porDia.set(dia, (modelos = new Map()))
    const s = modelos.get(modelo) ?? { entrada: 0, cache: 0, salida: 0 }
    s.entrada += (Number(uso.input_tokens) || 0) + (Number(uso.cache_creation_input_tokens) || 0)
    s.cache += Number(uso.cache_read_input_tokens) || 0
    s.salida += Number(uso.output_tokens) || 0
    modelos.set(modelo, s)
  }

  /** Lee lo nuevo de un archivo, solo líneas completas (la última puede estar a medio escribir). */
  async function leerNuevo(archivo: string, tamano: number) {
    let desde = leidos.get(archivo) ?? 0
    if (tamano < desde) desde = 0 // se reescribió
    if (tamano === desde) return
    const fd = await fs.promises.open(archivo, 'r')
    try {
      let resto = Buffer.alloc(0)
      while (desde + resto.length < tamano) {
        const cuanto = Math.min(BLOQUE, tamano - desde - resto.length)
        const trozo = Buffer.alloc(cuanto)
        const { bytesRead } = await fd.read(trozo, 0, cuanto, desde + resto.length)
        if (bytesRead === 0) break
        const junto = Buffer.concat([resto, trozo.subarray(0, bytesRead)])
        const fin = junto.lastIndexOf(0x0a)
        if (fin < 0) {
          resto = junto
          continue
        }
        for (const linea of junto.subarray(0, fin).toString('utf8').split('\n')) if (linea) sumar(linea)
        desde += fin + 1
        resto = junto.subarray(fin + 1)
      }
      leidos.set(archivo, desde)
    } finally {
      await fd.close()
    }
  }

  /** Todos los .jsonl (también los de los subagentes) que cambiaron desde `desde`. */
  async function archivos(carpeta: string, desde: number, lista: { ruta: string; tamano: number }[] = []) {
    let entradas: fs.Dirent[]
    try {
      entradas = await fs.promises.readdir(carpeta, { withFileTypes: true })
    } catch {
      return lista
    }
    for (const e of entradas) {
      const ruta = path.join(carpeta, e.name)
      if (e.isDirectory()) await archivos(ruta, desde, lista)
      else if (e.name.endsWith('.jsonl')) {
        try {
          const st = await fs.promises.stat(ruta)
          if (st.mtimeMs >= desde) lista.push({ ruta, tamano: st.size })
        } catch {}
      }
    }
    return lista
  }

  function armar(): UsoIA {
    const hoy = Date.now()
    const dias: UsoIA['dias'] = []
    for (let i = DIAS - 1; i >= 0; i--) {
      const fecha = fechaLocal(hoy - i * 86400_000)
      let tokens = 0
      for (const s of porDia.get(fecha)?.values() ?? []) tokens += s.entrada + s.salida
      dias.push({ fecha, tokens })
    }
    const hoyModelos = [...(porDia.get(fechaLocal(hoy)) ?? new Map<string, Suma>())]
      .map(([modelo, s]) => ({ modelo, ...s }))
      .sort((a, b) => b.entrada + b.salida - (a.entrada + a.salida))
    if (bloqueo && bloqueo.hasta < Date.now()) bloqueo = null
    return { dias, hoy: hoyModelos, limites: limitesVigentes(limites), bloqueo, conectado: eventos.conectado(), sinSesion }
  }

  function avisarSiCambio() {
    const uso = armar()
    const texto = JSON.stringify(uso)
    if (texto === ultimo) return
    ultimo = texto
    eventos.cambio(uso)
  }

  async function revisar() {
    if (leyendo) return
    leyendo = true
    try {
      const desde = Date.now() - (DIAS + 1) * 86400_000
      for (const { ruta, tamano } of await archivos(path.join(carpetaClaude(), 'projects'), desde)) {
        try {
          await leerNuevo(ruta, tamano)
        } catch {}
      }
      // olvida lo de hace más de una semana
      const corte = fechaLocal(desde)
      for (const dia of porDia.keys()) if (dia < corte) porDia.delete(dia)
      for (const [id, dia] of vistos) if (dia < corte) vistos.delete(id)
      avisarSiCambio()
      void revisarLimites()
    } catch (e) {
      console.warn('Uso de Claude:', e instanceof Error ? e.message : e)
    } finally {
      leyendo = false
    }
  }

  void revisar()
  setInterval(() => void revisar(), CADA_MS).unref()

  const limite = (v: any): LimiteIA | undefined => {
    const p = Number(v?.used_percentage)
    if (!Number.isFinite(p)) return undefined
    const r = Number(v?.resets_at)
    return { porcentaje: Math.max(0, Math.min(100, p)), reinicia: Number.isFinite(r) ? r * 1000 : null }
  }

  return {
    actual: () => armar(),
    /** Lo que manda la línea de estado de Claude Code: { rate_limits: { five_hour, seven_day } } */
    linea(d: Record<string, unknown>) {
      const r = d.rate_limits as any
      if (!r || typeof r !== 'object') return
      const cincoHoras = limite(r.five_hour)
      const sieteDias = limite(r.seven_day)
      if (!cincoHoras && !sieteDias) return
      guardarLimites({ cincoHoras, sieteDias, cuando: Date.now() })
      avisarSiCambio()
    },
    /** Después de una respuesta de Claude hay tokens nuevos: se revisa sin esperar los 30 s. */
    revisarPronto() {
      setTimeout(() => void revisar(), 1500)
    },
    avisarSiCambio,
  }
}
