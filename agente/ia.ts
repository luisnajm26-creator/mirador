/**
 * Fase 7: qué hacen las IAs en esta PC.
 *
 * Claude Code avisa con sus hooks: en cada momento importante (empieza una sesión, le escribes,
 * usa una herramienta, te pide permiso, termina su turno…) manda un JSON a
 * http://127.0.0.1:47200/claude (ver claudeCode.ts, que los pone en su configuración). Aquí esos
 * eventos se vuelven «sesiones» con su estado, lo que están haciendo y su lista de pasos.
 *
 * Otras IAs (Codex, Gemini, un script propio) pueden mandar algo más simple a /ia/evento (ver
 * `generico`).
 *
 * Lo que llega viene de esta misma PC (el servidor lo revisa), pero igual se trata como texto
 * cualquiera: se recorta, se revisa su tipo y nunca se ejecuta nada.
 */
import path from 'node:path'
import type { AvisoIA, EstadoSesionIA, PasoIA, SesionIA } from '../shared/protocolo.js'

type Datos = Record<string, unknown>

/** Texto en una línea y de largo máximo (o undefined si no es texto). */
export function recortar(valor: unknown, largo: number): string | undefined {
  if (typeof valor !== 'string') return undefined
  const t = valor.replace(/\s+/g, ' ').trim()
  if (!t) return undefined
  return t.length > largo ? t.slice(0, largo - 1) + '…' : t
}

const texto = (d: Datos, clave: string) => (typeof d[clave] === 'string' ? (d[clave] as string) : undefined)
const nombreDeArchivo = (ruta: unknown) => (typeof ruta === 'string' ? path.basename(ruta) : '')

/** Lo que hace una herramienta, en palabras para la tablet. */
export function describir(herramienta: string, entrada: Datos): string {
  const desc = recortar(entrada.description, 80)
  switch (herramienta) {
    case 'Bash':
    case 'PowerShell':
      return desc ?? `Comando: ${recortar(entrada.command, 60) ?? ''}`
    case 'Read':
      return `Leyendo ${nombreDeArchivo(entrada.file_path)}`
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return `Editando ${nombreDeArchivo(entrada.file_path ?? entrada.notebook_path)}`
    case 'Write':
      return `Escribiendo ${nombreDeArchivo(entrada.file_path)}`
    case 'Grep':
      return `Buscando «${recortar(entrada.pattern, 40) ?? ''}»`
    case 'Glob':
      return `Buscando archivos ${recortar(entrada.pattern, 40) ?? ''}`
    case 'WebFetch':
      try {
        return `Leyendo ${new URL(String(entrada.url)).host}`
      } catch {
        return 'Leyendo una página'
      }
    case 'WebSearch':
      return `Buscando en la web: ${recortar(entrada.query, 50) ?? ''}`
    case 'Agent':
    case 'Task':
      return `Agente: ${desc ?? recortar(entrada.subagent_type, 40) ?? 'trabajando aparte'}`
    case 'TodoWrite':
      return 'Actualizando sus pasos'
    case 'Skill':
      return `Habilidad: ${recortar(entrada.skill, 40) ?? ''}`
  }
  if (herramienta.endsWith('__update_plan')) return 'Actualizando sus pasos'
  if (herramienta.includes('Browser') || herramienta.includes('chrome')) return 'Usando el navegador'
  // herramientas MCP: «mcp__servidor__accion» → «accion»
  const partes = herramienta.split('__')
  return recortar((partes.length >= 3 ? partes.slice(2).join(' ') : herramienta).replace(/_/g, ' '), 60) ?? herramienta
}

const ESTADOS_PASO: Record<string, PasoIA['estado']> = {
  pending: 'pendiente',
  in_progress: 'en_curso',
  completed: 'hecho',
}
const MAX_PASOS = 14

/** Los pasos que manda TodoWrite: [{ content, status, activeForm }] */
function pasosDeTodoWrite(entrada: Datos): PasoIA[] | null {
  if (!Array.isArray(entrada.todos)) return null
  return entrada.todos.slice(0, MAX_PASOS).flatMap(p => {
    if (!p || typeof p !== 'object') return []
    const d = p as Datos
    const estado = ESTADOS_PASO[String(d.status)] ?? 'pendiente'
    const t = recortar(estado === 'en_curso' ? (d.activeForm ?? d.content) : d.content, 90)
    return t ? [{ texto: t, estado }] : []
  })
}

/**
 * El plan de la app de escritorio de Claude: o la lista entera ({ items }), o solo avances
 * ({ advance: true }, { done: [2], start: 4 }, con números desde 1).
 */
function pasosDelPlan(entrada: Datos, antes: PasoIA[]): PasoIA[] | null {
  if (Array.isArray(entrada.items)) {
    return entrada.items.slice(0, MAX_PASOS).flatMap(p => {
      if (!p || typeof p !== 'object') return []
      const d = p as Datos
      const t = recortar(d.content, 90)
      return t ? [{ texto: t, estado: ESTADOS_PASO[String(d.status)] ?? 'pendiente' }] : []
    })
  }
  if (antes.length === 0) return null
  const pasos = antes.map(p => ({ ...p }))
  if (entrada.advance === true) {
    const i = pasos.findIndex(p => p.estado === 'en_curso')
    if (i >= 0) pasos[i].estado = 'hecho'
    const j = pasos.findIndex((p, k) => k > i && p.estado === 'pendiente')
    if (j >= 0) pasos[j].estado = 'en_curso'
  }
  if (Array.isArray(entrada.done)) for (const n of entrada.done) if (typeof n === 'number' && pasos[n - 1]) pasos[n - 1].estado = 'hecho'
  if (typeof entrada.start === 'number' && pasos[entrada.start - 1]) {
    for (const p of pasos) if (p.estado === 'en_curso') p.estado = 'hecho'
    pasos[entrada.start - 1].estado = 'en_curso'
  }
  return pasos
}

/** Notificaciones de Claude Code que significan «te necesito». */
const TE_NECESITA = new Set(['permission_prompt', 'agent_needs_input', 'elicitation_dialog', 'elicitation_url_dialog'])

/** Una sesión sin movimiento por tanto tiempo se quita de la lista (se cerró la ventana, por ejemplo). */
const OLVIDAR_MS = 3 * 3600_000

export function iniciarIA(eventos: { cambio: (sesiones: SesionIA[]) => void; aviso: (a: AvisoIA) => void }) {
  const sesiones = new Map<string, SesionIA>()

  const lista = () => [...sesiones.values()].sort((a, b) => b.actualizada - a.actualizada)

  // Un turno de Claude manda muchos eventos seguidos (antes y después de cada herramienta): se
  // juntan los de 150 ms en un solo envío a la tablet.
  let pendiente: ReturnType<typeof setTimeout> | null = null
  const avisarCambio = () => {
    if (pendiente) return
    pendiente = setTimeout(() => {
      pendiente = null
      eventos.cambio(lista())
    }, 150)
  }

  setInterval(() => {
    const limite = Date.now() - OLVIDAR_MS
    let quitadas = false
    for (const [id, s] of sesiones) {
      if (s.actualizada < limite) {
        sesiones.delete(id)
        quitadas = true
      }
    }
    if (quitadas) avisarCambio()
  }, 60_000).unref()

  function obtener(id: string, fuente: string, carpeta: string | undefined): SesionIA {
    let s = sesiones.get(id)
    if (!s) {
      s = { id, fuente, proyecto: '', estado: 'listo', herramientas: 0, pasos: [], desde: Date.now(), actualizada: Date.now() }
      sesiones.set(id, s)
    }
    if (carpeta) s.proyecto = recortar(path.basename(carpeta), 40) ?? s.proyecto
    s.actualizada = Date.now()
    return s
  }

  function cambiarEstado(s: SesionIA, estado: EstadoSesionIA) {
    if (s.estado === estado) return
    s.estado = estado
    s.desde = Date.now()
  }

  function avisar(s: SesionIA, tipo: AvisoIA['tipo'], textoAviso: string) {
    eventos.aviso({ sesion: s.id, fuente: s.fuente, proyecto: s.proyecto, tipo, texto: textoAviso })
  }

  return {
    lista,

    /** Un evento de un hook de Claude Code, tal cual lo manda. */
    claude(d: Datos) {
      const id = texto(d, 'session_id')
      const evento = texto(d, 'hook_event_name')
      if (!id || !/^[\w-]{1,80}$/.test(id) || !evento) return

      if (evento === 'SessionEnd') {
        if (sesiones.delete(id)) avisarCambio()
        return
      }
      const s = obtener(id, 'Claude', texto(d, 'cwd'))
      const titulo = recortar(d.session_title, 60)
      if (titulo) s.titulo = titulo

      switch (evento) {
        case 'SessionStart':
          break
        case 'UserPromptSubmit':
          cambiarEstado(s, 'trabajando')
          s.pedido = recortar(d.prompt, 160)
          s.haciendo = 'Pensando…'
          s.herramientas = 0
          s.mensaje = undefined
          break
        case 'PreToolUse': {
          const herramienta = texto(d, 'tool_name') ?? ''
          const entrada = (d.tool_input && typeof d.tool_input === 'object' ? d.tool_input : {}) as Datos
          cambiarEstado(s, 'trabajando')
          s.haciendo = describir(herramienta, entrada)
          s.herramientas++
          const pasos = herramienta === 'TodoWrite' ? pasosDeTodoWrite(entrada) : herramienta.endsWith('__update_plan') ? pasosDelPlan(entrada, s.pasos) : null
          if (pasos) s.pasos = pasos
          break
        }
        case 'PostToolUse':
        case 'PostToolUseFailure':
          // si estaba esperando un permiso, ya se lo dieron
          cambiarEstado(s, 'trabajando')
          break
        case 'Notification': {
          if (!TE_NECESITA.has(String(d.notification_type))) break
          cambiarEstado(s, 'esperando')
          s.mensaje = recortar(d.message, 200) ?? 'Te necesita'
          avisar(s, 'esperando', s.mensaje)
          break
        }
        case 'Stop':
          cambiarEstado(s, 'listo')
          s.haciendo = undefined
          s.mensaje = recortar(d.last_assistant_message, 240)
          avisar(s, 'listo', s.mensaje ?? 'Terminó')
          break
        case 'StopFailure':
          cambiarEstado(s, 'listo')
          s.haciendo = undefined
          s.mensaje = 'Se detuvo por un error'
          avisar(s, 'listo', s.mensaje)
          break
        default:
          return
      }
      avisarCambio()
    },

    /**
     * Otras IAs: { fuente: "Codex", sesion: "abc", evento, proyecto?, texto? }
     *   evento: "pedido" (empezó a trabajar), "haciendo" (texto = qué), "esperando" (te necesita),
     *           "listo" (terminó; texto = su mensaje), "fin" (se cerró)
     */
    generico(d: Datos) {
      const fuente = recortar(d.fuente, 20)
      const id = texto(d, 'sesion')
      const evento = texto(d, 'evento')
      if (!fuente || !id || !/^[\w.-]{1,80}$/.test(id) || !evento) return
      const clave = `${fuente}:${id}`
      if (evento === 'fin') {
        if (sesiones.delete(clave)) avisarCambio()
        return
      }
      const s = obtener(clave, fuente, undefined)
      const proyecto = recortar(d.proyecto, 40)
      if (proyecto) s.proyecto = proyecto
      const t = recortar(d.texto, 240)
      switch (evento) {
        case 'pedido':
          cambiarEstado(s, 'trabajando')
          s.pedido = recortar(d.texto, 160)
          s.haciendo = 'Pensando…'
          s.herramientas = 0
          s.mensaje = undefined
          break
        case 'haciendo':
          cambiarEstado(s, 'trabajando')
          s.haciendo = recortar(d.texto, 80) ?? s.haciendo
          s.herramientas++
          break
        case 'esperando':
          cambiarEstado(s, 'esperando')
          s.mensaje = t ?? 'Te necesita'
          avisar(s, 'esperando', s.mensaje)
          break
        case 'listo':
          cambiarEstado(s, 'listo')
          s.haciendo = undefined
          s.mensaje = t
          avisar(s, 'listo', t ?? 'Terminó')
          break
        default:
          return
      }
      avisarCambio()
    },
  }
}
