/**
 * Órdenes a Claude desde la tablet: Mirador abre su propio `claude -p` y habla con él por stdin y
 * stdout (una línea JSON por mensaje). Cada vez que Claude pide un permiso, se pregunta en la tablet.
 *
 * Es lo único de Mirador que deja a la tablet pedir algo libre en la PC, así que:
 * - solo en las carpetas elegidas en la PC (sin ninguna, está apagado) y solo desde la tablet
 *   vinculada (ver servidor.ts);
 * - siempre en modo manual y sin los permisos que la carpeta tenga guardados
 *   (--setting-sources user): con ellos Claude hacía cosas sin preguntar;
 * - sin respuesta en 5 minutos, es que no.
 */
import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { MAX_ORDEN, type EstadoOrdenes, type PermisoClaude } from '../shared/protocolo.js'

const ARGUMENTOS = [
  '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
  '--permission-mode', 'manual', '--permission-prompt-tool', 'stdio',
  '--setting-sources', 'user',
  // una pregunta con opciones no se puede contestar desde la tablet: que pregunte escribiendo
  '--disallowedTools=AskUserQuestion',
  // sin los ajustes de la carpeta no carga su CLAUDE.md solo
  '--append-system-prompt', 'Si esta carpeta tiene un CLAUDE.md, léelo antes de empezar.',
]
const ESPERA_PERMISO = 5 * 60_000
// más largo que esto no se puede revisar en la tablet, y aprobar sin ver el final no es aprobar
const MAX_DETALLE = 20_000

export const rutaClaude = () => {
  const propia = path.join(os.homedir(), '.local', 'bin', 'claude.exe')
  return fs.existsSync(propia) ? propia : 'claude'
}

const dentro = (carpeta: string, base: string) => {
  const r = path.relative(base, carpeta)
  return !r.startsWith('..') && !path.isAbsolute(r)
}

/** Todo lo que Claude le pasaría a la herramienta, sin esconder nada. */
const detallar = (entrada: Record<string, unknown>) =>
  Object.entries(entrada)
    .map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
    .join('\n')

const explicar = (t: string) =>
  /authenticat|oauth|\/login|invalid api key|not logged in/i.test(t)
    ? 'Claude no tiene la sesión iniciada en la terminal. En la PC abre una terminal, escribe claude y luego /login.'
    : t.slice(0, 300)

export function iniciarOrdenes(opciones: {
  /** las carpetas elegidas en la PC */
  carpetas: () => string[]
  /** la carpeta donde empezó un chat; null si no existe */
  carpetaDeChat: (id: string) => Promise<string | null>
  /** ¿ese chat está trabajando ahora en la PC? */
  ocupado: (id: string) => boolean
  alCambiar: (estado: EstadoOrdenes) => void
  /** solo para las pruebas: qué correr en vez de claude */
  comando?: string[]
}) {
  let proceso: ChildProcessWithoutNullStreams | null = null
  /** donde trabaja la orden de ahora */
  let carpetaEnUso = ''
  let preparando = false
  let chat: string | null = null
  let error: string | null = null
  // Claude puede pedir varios a la vez: se preguntan uno por uno
  const permisos = new Map<string, PermisoClaude & { entrada: unknown; reloj: NodeJS.Timeout }>()

  const estado = (): EstadoOrdenes => {
    const p = permisos.values().next().value
    return {
      carpetas: opciones.carpetas(),
      trabajando: proceso !== null,
      chat,
      permiso: p ? { id: p.id, herramienta: p.herramienta, detalle: p.detalle } : null,
      error,
    }
  }
  const cambio = () => opciones.alCambiar(estado())
  const permitida = (carpeta: string) => opciones.carpetas().some(base => dentro(carpeta, base))
  const escribir = (m: unknown) => proceso?.stdin.write(JSON.stringify(m) + '\n')
  const contestar = (id: string, response: unknown) => escribir({ type: 'control_response', response: { subtype: 'success', request_id: id, response } })

  function quitarPermiso(id: string) {
    const p = permisos.get(id)
    if (p) clearTimeout(p.reloj)
    permisos.delete(id)
    return p
  }
  function olvidarPermisos() {
    for (const id of [...permisos.keys()]) quitarPermiso(id)
  }

  function responder(id: string, permitir: boolean) {
    const p = quitarPermiso(id)
    if (!p) return
    contestar(id, permitir ? { behavior: 'allow', updatedInput: p.entrada } : { behavior: 'deny', message: 'La persona dijo que no desde la tablet.' })
    cambio()
  }

  function arrancar(texto: string, carpeta: string, reanudar: string | undefined) {
    const [programa, ...antes] = opciones.comando ?? [rutaClaude()]
    const p = spawn(programa, [...antes, ...ARGUMENTOS, ...(reanudar ? ['--resume', reanudar] : [])], { cwd: carpeta, windowsHide: true })
    proceso = p
    carpetaEnUso = carpeta
    chat = reanudar ?? null
    let termino = false
    let errores = ''
    p.stderr.on('data', d => (errores = (errores + d).slice(-300)))
    p.stdin.on('error', () => {}) // se cerró antes de leernos: lo cuenta 'close'
    p.on('error', e => (errores = `No se pudo abrir Claude Code: ${e.message}`))
    p.on('close', () => {
      if (proceso !== p) return // lo paraste
      if (!termino) error = explicar(errores.trim() || 'Claude se cerró sin terminar')
      proceso = null
      olvidarPermisos()
      cambio()
    })

    readline.createInterface({ input: p.stdout }).on('line', linea => {
      if (proceso !== p) return
      let m: any
      try {
        m = JSON.parse(linea)
      } catch {
        return
      }
      if (typeof m?.session_id === 'string' && m.session_id !== chat) {
        chat = m.session_id
        cambio()
      }
      if (m?.type === 'control_request') {
        const id = String(m.request_id)
        if (m.request?.subtype !== 'can_use_tool') {
          escribir({ type: 'control_response', response: { subtype: 'error', request_id: id, error: 'No soportado' } })
          return
        }
        const entrada = m.request.input ?? {}
        const detalle = detallar(entrada)
        if (detalle.length > MAX_DETALLE) {
          contestar(id, { behavior: 'deny', message: 'Es demasiado largo para revisarlo en la tablet. Hazlo en partes.' })
          return
        }
        const reloj = setTimeout(() => responder(id, false), ESPERA_PERMISO)
        permisos.set(id, { id, herramienta: String(m.request.tool_name), detalle, entrada, reloj })
        cambio()
      } else if (m?.type === 'control_cancel_request') {
        if (quitarPermiso(String(m.request_id))) cambio()
      } else if (m?.type === 'result') {
        termino = true
        if (m.is_error) error = explicar(String(m.result ?? m.subtype))
        p.stdin.end()
      }
    })

    escribir({ type: 'user', message: { role: 'user', content: texto }, parent_tool_use_id: null, session_id: '' })
  }

  /** Una orden: sigue un chat, o empieza uno en una de las carpetas elegidas. Si no se puede, queda en `error`. */
  async function mandar(texto: string, destino: { chat?: string; carpeta?: string }) {
    if (proceso || preparando) return // una a la vez: el panel no deja mandar otra
    preparando = true
    error = null
    try {
      texto = texto.trim()
      if (!texto || texto.length > MAX_ORDEN) throw new Error('La orden está vacía o es demasiado larga')
      let carpeta: string | undefined
      if (destino.chat) {
        // el de la última orden ya no corre aunque se haya parado sin avisar
        if (destino.chat !== chat && opciones.ocupado(destino.chat)) throw new Error('Ese chat está trabajando en la PC. Espera a que termine.')
        const suya = await opciones.carpetaDeChat(destino.chat)
        if (!suya) throw new Error('Ese chat ya no existe')
        if (!permitida(suya)) throw new Error('La carpeta de ese chat no está entre las elegidas en la PC')
        carpeta = suya
      } else {
        carpeta = opciones.carpetas().find(c => c === destino.carpeta)
        if (!carpeta) throw new Error('Esa carpeta no está entre las elegidas en la PC')
      }
      if (!fs.existsSync(carpeta)) throw new Error('Esa carpeta ya no existe')
      arrancar(texto, carpeta, destino.chat)
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    } finally {
      preparando = false
      cambio()
    }
  }

  function parar() {
    const p = proceso
    if (!p) return
    proceso = null
    olvidarPermisos()
    // en Windows, cerrar claude no cierra los comandos que dejó corriendo
    if (process.platform === 'win32' && p.pid) spawnSync('taskkill', ['/T', '/F', '/PID', String(p.pid)], { windowsHide: true })
    else p.kill()
    cambio()
  }

  return {
    estado,
    mandar,
    responder,
    parar,
    /** cambiaron las carpetas en la PC: si la de la orden de ahora ya no está, se para */
    revisar() {
      if (proceso && !permitida(carpetaEnUso)) parar()
      cambio()
    },
  }
}
