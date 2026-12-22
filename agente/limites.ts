/**
 * Los límites del plan de Claude (5 horas y 7 días), preguntándole a Claude Code: `get_usage` es lo
 * mismo que muestra su comando /usage. No manda ningún mensaje, así que no gasta plan, y tarda medio
 * segundo. Antes solo llegaban con la línea de estado, que corre únicamente en una terminal abierta.
 *
 * Necesita la sesión de Claude Code de la terminal (`claude auth login`), que es aparte de la app.
 * shortcut: Anthropic marca `get_usage` como experimental; si cambia, se quedan los de la línea de estado.
 */
import { spawn } from 'node:child_process'
import os from 'node:os'
import type { LimiteIA, UsoIA } from '../shared/protocolo.js'
import { rutaClaude } from './ordenes.js'

// sin ajustes ni hooks: si no, esta consulta saldría en la tablet como una sesión de Claude
const ARGUMENTOS = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--setting-sources', '', '--settings', '{"disableAllHooks":true}', '--strict-mcp-config']
const PLAZO_MS = 20_000

function limite(v: any): LimiteIA | undefined {
  if (typeof v?.utilization !== 'number') return undefined
  const reinicia = Date.parse(v.resets_at)
  return { porcentaje: Math.max(0, Math.min(100, v.utilization)), reinicia: Number.isFinite(reinicia) ? reinicia : null }
}

/** `sesion`: false si Claude Code no tiene una cuenta con plan. null si no se pudo preguntar. */
export function pedirLimites(comando: string[] = [rutaClaude()]): Promise<{ sesion: boolean; limites: UsoIA['limites'] } | null> {
  return new Promise(resolver => {
    const [programa, ...antes] = comando
    const p = spawn(programa, [...antes, ...ARGUMENTOS], { cwd: os.tmpdir(), windowsHide: true })
    const terminar = (r: Awaited<ReturnType<typeof pedirLimites>>) => {
      clearTimeout(plazo)
      p.kill()
      resolver(r)
    }
    const plazo = setTimeout(() => terminar(null), PLAZO_MS)
    p.on('error', () => terminar(null))
    p.on('close', () => terminar(null))
    p.stdin.on('error', () => {})
    let texto = ''
    p.stdout.on('data', d => {
      texto += d
      const lineas = texto.split('\n')
      texto = lineas.pop()!
      for (const linea of lineas) {
        let m: any
        try {
          m = JSON.parse(linea)
        } catch {
          continue
        }
        if (m?.type !== 'control_response') continue
        const r = m.response?.response
        if (!r) return terminar(null)
        const cincoHoras = limite(r.rate_limits?.five_hour)
        const sieteDias = limite(r.rate_limits?.seven_day)
        return terminar({ sesion: r.subscription_type != null, limites: cincoHoras || sieteDias ? { cincoHoras, sieteDias, cuando: Date.now() } : null })
      }
    })
    p.stdin.write(JSON.stringify({ type: 'control_request', request_id: 'limites', request: { subtype: 'get_usage', skip_behaviors: true } }) + '\n')
  })
}
