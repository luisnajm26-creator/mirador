/**
 * Conectar Mirador con Claude Code: poner (o quitar) sus hooks en ~/.claude/settings.json.
 *
 * - Hooks de tipo «http»: Claude Code manda cada evento directo al agente
 *   (POST http://127.0.0.1:47200/claude), sin scripts ni Node de por medio. Si el agente está
 *   cerrado, el pedido falla al instante y Claude sigue normal (un hook así nunca lo frena). El
 *   agente responde vacío: nunca decide nada por Claude (ni aprueba ni bloquea).
 * - Línea de estado: es lo único de Claude Code que trae los límites del plan (5 horas y 7 días).
 *   Si no tienes una tuya, se pone un script pequeño que se los pasa al agente y escribe una línea
 *   como «Opus 5.5 · contexto 34 % · 5 h 23 % · semana 41 %». Si ya tienes una, no se toca.
 *
 * Se cambia solo lo de Mirador: lo demás del archivo queda igual. La primera vez se guarda una
 * copia (settings.json.antes-de-mirador). Si el archivo no se puede leer (JSON roto), no se escribe
 * nada y se avisa.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { PUERTO } from '../shared/protocolo.js'
import { carpetaClaude } from './uso.js'

export const URL_HOOK = `http://127.0.0.1:${PUERTO}/claude`
const URL_LINEA = `http://127.0.0.1:${PUERTO}/claude/linea`
const NOMBRE_SCRIPT = 'linea-de-estado-mirador.mjs'

/** Los eventos que escucha Mirador (sin «matcher»: todas las herramientas). */
const EVENTOS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'Notification', 'Stop', 'StopFailure', 'SessionEnd']

const SCRIPT = `// Línea de estado de Claude Code puesta por Mirador. Le pasa al agente los límites del plan
// (es lo único que los trae) y escribe una línea corta. Si el agente está cerrado, solo escribe.
let datos = ''
process.stdin.on('data', t => (datos += t))
process.stdin.on('end', async () => {
  let j = {}
  try { j = JSON.parse(datos) } catch {}
  try {
    await fetch('${URL_LINEA}', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rate_limits: j.rate_limits ?? null }),
      signal: AbortSignal.timeout(300),
    })
  } catch {}
  const r = j.rate_limits ?? {}
  const pct = v => (typeof v === 'number' ? Math.round(v) + ' %' : null)
  const partes = [
    j.model?.display_name,
    pct(j.context_window?.used_percentage) && 'contexto ' + pct(j.context_window.used_percentage),
    pct(r.five_hour?.used_percentage) && '5 h ' + pct(r.five_hour.used_percentage),
    pct(r.seven_day?.used_percentage) && 'semana ' + pct(r.seven_day.used_percentage),
  ]
  process.stdout.write(partes.filter(Boolean).join(' · '))
})
`

type Ajustes = Record<string, any>

const esNuestro = (h: any) => h?.type === 'http' && h?.url === URL_HOOK
const esNuestraLinea = (l: any) => typeof l?.command === 'string' && l.command.includes(NOMBRE_SCRIPT)

/** ¿Está Node en el PATH? (la línea de estado lo necesita; los hooks no) */
function hayNode() {
  try {
    return spawnSync('node', ['--version'], { windowsHide: true, timeout: 5000 }).status === 0
  } catch {
    return false
  }
}

export function iniciarClaudeCode(carpetaDatos: string) {
  const archivo = () => path.join(carpetaClaude(), 'settings.json')
  const script = path.join(carpetaDatos, NOMBRE_SCRIPT)

  /** Lanza un error si el archivo existe pero no es JSON válido: así nunca se pisa. */
  function leer(): Ajustes {
    if (!fs.existsSync(archivo())) return {}
    const texto = fs.readFileSync(archivo(), 'utf8').replace(/^﻿/, '')
    if (!texto.trim()) return {}
    const a = JSON.parse(texto)
    if (!a || typeof a !== 'object' || Array.isArray(a)) throw new Error('settings.json no es un objeto')
    return a
  }

  function escribir(a: Ajustes) {
    const ruta = archivo()
    fs.mkdirSync(path.dirname(ruta), { recursive: true })
    const copia = ruta + '.antes-de-mirador'
    if (fs.existsSync(ruta) && !fs.existsSync(copia)) fs.copyFileSync(ruta, copia)
    // primero a un archivo aparte y luego se reemplaza: si algo falla a la mitad, el original queda bien
    const temporal = ruta + '.mirador-tmp'
    fs.writeFileSync(temporal, JSON.stringify(a, null, 2) + '\n', 'utf8')
    fs.renameSync(temporal, ruta)
  }

  function conectado() {
    try {
      const hooks = leer().hooks ?? {}
      return EVENTOS.every(e => Array.isArray(hooks[e]) && hooks[e].some((g: any) => g?.hooks?.some?.(esNuestro)))
    } catch {
      return false
    }
  }

  return {
    archivo,
    conectado,

    /** Pone los hooks (y la línea de estado si se puede). Devuelve si quedó la línea de estado. */
    conectar(): { lineaDeEstado: boolean } {
      const a = leer()
      const antes = JSON.stringify(a)
      if (!a.hooks || typeof a.hooks !== 'object') a.hooks = {}
      for (const e of EVENTOS) {
        const grupos: any[] = Array.isArray(a.hooks[e]) ? a.hooks[e] : []
        if (!grupos.some(g => g?.hooks?.some?.(esNuestro))) grupos.push({ hooks: [{ type: 'http', url: URL_HOOK, timeout: 2 }] })
        a.hooks[e] = grupos
      }
      // La nuestra se vuelve a escribir siempre: el script puede haber quedado en la carpeta de otro
      // agente (uno de prueba en Temp) que ya no existe, o ser de una versión vieja.
      let lineaDeEstado = false
      if ((!a.statusLine || esNuestraLinea(a.statusLine)) && hayNode()) {
        fs.mkdirSync(carpetaDatos, { recursive: true })
        fs.writeFileSync(script, SCRIPT, 'utf8')
        a.statusLine = { type: 'command', command: `node "${script.replace(/\\/g, '/')}"` }
        lineaDeEstado = true
      }
      if (JSON.stringify(a) !== antes) escribir(a)
      return { lineaDeEstado }
    },

    /** Quita solo lo de Mirador. */
    desconectar() {
      const a = leer()
      if (a.hooks && typeof a.hooks === 'object') {
        for (const e of Object.keys(a.hooks)) {
          if (!Array.isArray(a.hooks[e])) continue
          a.hooks[e] = a.hooks[e]
            .map((g: any) => (Array.isArray(g?.hooks) ? { ...g, hooks: g.hooks.filter((h: any) => !esNuestro(h)) } : g))
            .filter((g: any) => !Array.isArray(g?.hooks) || g.hooks.length > 0)
          if (a.hooks[e].length === 0) delete a.hooks[e]
        }
        if (Object.keys(a.hooks).length === 0) delete a.hooks
      }
      if (esNuestraLinea(a.statusLine)) delete a.statusLine
      escribir(a)
      try {
        fs.rmSync(script, { force: true })
      } catch {}
    },
  }
}
