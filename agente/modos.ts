/**
 * Modos del deck (modo gamer, trabajo, película…): un botón que hace varias cosas de una vez.
 *
 * Al encender un modo (si no había otro) se guarda una «foto» de cómo estaba todo: salida de
 * audio, volumen, «No molestar», plan de energía y brillo. Al apagarlo (tocarlo otra vez) se
 * vuelve a esa foto. Si se pasa de un modo a otro, la foto sigue siendo la de antes del primero:
 * apagar siempre regresa a como estaba la PC antes de los modos. Las apps que se abrieron o
 * cerraron se quedan como estén (cerrar algo que abriste tú podría perder tu trabajo).
 *
 * Todo corre como tu usuario: nada pide administrador.
 */
import { execFile } from 'node:child_process'
import type { AccionDeck, ModoDeck } from '../shared/protocolo.js'
import { ejecutar } from './acciones.js'
import type { iniciarAyudante } from './ayudante.js'

type Ayudante = ReturnType<typeof iniciarAyudante>

interface Foto {
  salida: string | null
  volumen: number | null
  noMolestar: boolean | null
  energia: string | null
  brillo: number | null
}

const correr = (exe: string, args: string[]) =>
  new Promise<string>((resolver, rechazar) =>
    execFile(exe, args, { windowsHide: true, timeout: 15_000, encoding: 'utf8' }, (e, salida) => (e ? rechazar(e) : resolver(salida))),
  )

const GUID = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i

/** Los planes de energía de Windows: «GUID …: 381b…  (Equilibrado) *» */
export async function planesDeEnergia() {
  const texto = await correr('powercfg', ['/list'])
  return texto.split(/\r?\n/).flatMap(l => {
    const g = GUID.exec(l)
    const nombre = /\(([^)]+)\)/.exec(l)
    return g ? [{ guid: g[1].toLowerCase(), nombre: nombre?.[1] ?? g[1], activo: l.trim().endsWith('*') }] : []
  })
}

async function planActivo() {
  try {
    return GUID.exec(await correr('powercfg', ['/getactivescheme']))?.[1].toLowerCase() ?? null
  } catch {
    return null
  }
}

/** Las apps abiertas con ventana (para elegir cuáles cierra un modo, en el editor). */
export async function appsAbiertas(): Promise<{ proceso: string; nombre: string }[]> {
  const ps =
    '[Console]::OutputEncoding = [Text.Encoding]::UTF8; ' +
    'Get-Process | Where-Object { $_.MainWindowTitle } | ForEach-Object { [pscustomobject]@{ proceso = $_.ProcessName; nombre = if ($_.Description) { $_.Description } else { $_.ProcessName } } } | Sort-Object proceso -Unique | ConvertTo-Json -Compress'
  try {
    const lista = JSON.parse((await correr('powershell', ['-NoProfile', '-Command', ps])) || '[]')
    return (Array.isArray(lista) ? lista : [lista]).filter(a => a && typeof a.proceso === 'string')
  } catch {
    return []
  }
}

/** Un nombre de proceso razonable («Discord», «Teams», «steam»): sin rutas ni comodines. */
const procesoValido = (p: string) => /^[\w .()+-]{1,80}$/.test(p)

export function iniciarModos(opciones: { ayudante: Ayudante; alCambiar: (activo: string | null, noMolestar: boolean) => void }) {
  const { ayudante } = opciones
  let activo: { id: string; noMolestar: boolean } | null = null
  let antes: Foto | null = null
  let ocupado = false

  async function foto(): Promise<Foto> {
    const s = await ayudante.sistema().catch(() => null)
    return { salida: s?.salida ?? null, volumen: s?.volumen ?? null, noMolestar: s?.noMolestar ?? null, energia: await planActivo(), brillo: s?.brillo ?? null }
  }

  /** Hace cada paso aunque otro falle; devuelve lo que no se pudo. */
  async function aplicar(m: ModoDeck) {
    const errores: string[] = []
    const intentar = async (que: string, paso: () => Promise<unknown>) => {
      try {
        await paso()
      } catch (e) {
        errores.push(`${que}: ${e instanceof Error ? e.message : e}`)
      }
    }
    for (const c of m.cerrar) {
      if (!procesoValido(c.proceso)) continue
      // sin /F, Windows le pide que se cierre (como la X); con /F se cierra sí o sí
      await intentar(`cerrar ${c.nombre}`, () =>
        correr('taskkill', ['/IM', `${c.proceso}.exe`, ...(c.forzar ? ['/F', '/T'] : [])]).catch((e: { code?: unknown }) => {
          // código 128 = «no se encontró el proceso»: ya estaba cerrado, no es un error
          if (e.code !== 128) throw new Error('no quiso cerrarse (prueba con «forzar»)')
        }),
      )
    }
    if (m.salida) await intentar('salida de audio', () => ayudante.salida(m.salida!.id))
    if (m.volumen != null) await intentar('volumen', () => ayudante.volumenFijar(m.volumen!))
    if (m.noMolestar != null) await intentar('No molestar', () => ayudante.noMolestar(m.noMolestar!))
    if (m.energia) await intentar('energía', () => correr('powercfg', ['/setactive', m.energia!.guid]))
    if (m.brillo != null) await intentar('brillo', () => ayudante.brillo(m.brillo!))
    for (const a of m.abrir) {
      const accion: AccionDeck = { tipo: 'app', ruta: a.ruta, argumentos: a.argumentos }
      await intentar(`abrir ${a.nombre}`, () => ejecutar(accion, ayudante))
    }
    return errores
  }

  async function volver(f: Foto) {
    const errores: string[] = []
    const intentar = (p: Promise<unknown>) => p.catch(e => errores.push(e instanceof Error ? e.message : String(e)))
    if (f.salida) await intentar(ayudante.salida(f.salida))
    if (f.volumen != null) await intentar(ayudante.volumenFijar(f.volumen))
    if (f.noMolestar != null) await intentar(ayudante.noMolestar(f.noMolestar))
    if (f.energia) await intentar(correr('powercfg', ['/setactive', f.energia]))
    if (f.brillo != null) await intentar(ayudante.brillo(f.brillo))
    return errores
  }

  const avisar = () => opciones.alCambiar(activo?.id ?? null, activo?.noMolestar ?? false)

  return {
    activo: () => ({ activo: activo?.id ?? null, noMolestar: activo?.noMolestar ?? false }),

    /** Tocar un modo: si está encendido se apaga; si no, se enciende (y el anterior se deja). */
    async tocar(id: string, modo: ModoDeck) {
      if (ocupado) throw new Error('Espera, todavía se está cambiando de modo')
      ocupado = true
      try {
        let errores: string[]
        if (activo?.id === id) {
          errores = antes ? await volver(antes) : []
          activo = null
          antes = null
        } else {
          antes ??= await foto()
          activo = { id, noMolestar: !!modo.noMolestar }
          errores = await aplicar(modo)
        }
        avisar()
        if (errores.length) throw new Error(errores.join(' · '))
      } finally {
        ocupado = false
      }
    },

    /** Si se borra del deck el botón del modo encendido: se apaga (vuelve a como estaba). */
    async olvidarSiNoExiste(existe: (id: string) => boolean) {
      if (!activo || existe(activo.id)) return
      if (antes) await volver(antes)
      activo = null
      antes = null
      avisar()
    },
  }
}
