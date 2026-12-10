/**
 * Los chats de Claude Code, para leerlos en la tablet.
 *
 * Cada sesión es un archivo ~/.claude/projects/<carpeta>/<id>.jsonl, una línea JSON por cosa que
 * pasa. De ahí solo se sacan lo que escribiste, lo que Claude contestó y qué acciones hizo; lo
 * demás (resultados de las herramientas, lo que Claude piensa, avisos internos) no sale de la PC.
 * Los archivos pesan hasta cientos de MB: se lee solo el final.
 */
import fs from 'node:fs'
import path from 'node:path'
import type { Chat, MensajeChat, ResumenChat } from '../shared/protocolo.js'
import { describir, recortar } from './ia.js'
import { carpetaClaude } from './uso.js'

const CUANTOS = 30
const COLA_LISTA = 256 * 1024
const COLA_CHAT = 16 * 1024 * 1024
// registros internos de la app: son lo que más pesa en el archivo y no hace falta abrirlos
const INTERNAS = /^\{"type":"(api-request|data-flow)/
const MAX_MENSAJES = 60
const MAX_TEXTO = 4000
// los de los subagentes van en subcarpetas y con otros nombres: no cuentan
const ARCHIVO = /^([0-9a-f-]{36})\.jsonl$/

/** Las líneas completas del final de un archivo. */
async function cola(ruta: string, bytes: number): Promise<any[]> {
  const fd = await fs.promises.open(ruta, 'r')
  try {
    const { size } = await fd.stat()
    const desde = Math.max(0, size - bytes)
    const trozo = Buffer.alloc(size - desde)
    const { bytesRead } = await fd.read(trozo, 0, trozo.length, desde)
    const lineas = trozo.subarray(0, bytesRead).toString('utf8').split('\n')
    if (desde > 0) lineas.shift() // empezó a la mitad
    return lineas.flatMap(l => {
      if (INTERNAS.test(l)) return []
      try {
        const m = JSON.parse(l)
        return m && typeof m === 'object' ? [m] : []
      } catch {
        return []
      }
    })
  } finally {
    await fd.close()
  }
}

/** Todos los chats, el más reciente primero. */
async function archivos(base: string) {
  const lista: { id: string; ruta: string; actualizado: number; tamano: number }[] = []
  for (const carpeta of await fs.promises.readdir(base).catch(() => [])) {
    for (const nombre of await fs.promises.readdir(path.join(base, carpeta)).catch(() => [])) {
      const id = ARCHIVO.exec(nombre)?.[1]
      if (!id) continue
      const ruta = path.join(base, carpeta, nombre)
      const st = await fs.promises.stat(ruta).catch(() => null)
      if (st) lista.push({ id, ruta, actualizado: st.mtimeMs, tamano: st.size })
    }
  }
  return lista.sort((a, b) => b.actualizado - a.actualizado)
}

/** Lo que escribiste, sin lo que la app le agrega por su cuenta. */
function loQueEscribiste(t: string) {
  const limpio = t
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
    .replace(/<pasted_content[^>]*>[\s\S]*?<\/pasted_content[^>]*>/g, '[texto pegado]')
    .trim()
  const comando = limpio.match(/<command-name>([^<]*)<\/command-name>/)
  if (comando) return comando[1]
  // un aviso automático entre etiquetas (una tarea que terminó, otra sesión): no lo escribiste tú
  return /^<[a-z_-]+[\s>]/.test(limpio) ? '' : limpio
}

const cortar = (t: string) => (t.length > MAX_TEXTO ? t.slice(0, MAX_TEXTO) + '…' : t)

function mensajes(lineas: any[]): MensajeChat[] {
  const lista: MensajeChat[] = []
  for (const m of lineas) {
    if (m.isSidechain || m.isMeta || m.isCompactSummary) continue
    const contenido = m.message?.content
    const bloques: any[] = typeof contenido === 'string' ? [{ type: 'text', text: contenido }] : Array.isArray(contenido) ? contenido : []
    if (m.type === 'user') {
      const texto = loQueEscribiste(
        bloques
          .map(b => (b.type === 'text' ? String(b.text) : b.type === 'image' ? '[imagen]' : ''))
          .filter(Boolean)
          .join('\n'),
      )
      if (texto) lista.push({ de: 'tu', texto: cortar(texto) })
    } else if (m.type === 'assistant') {
      for (const b of bloques) {
        if (b.type === 'text' && String(b.text).trim()) lista.push({ de: 'claude', texto: cortar(String(b.text).trim()) })
        else if (b.type === 'tool_use') {
          const texto = describir(String(b.name), b.input ?? {})
          // muchas acciones seguidas se juntan: se ve la última y cuántas fueron
          const antes = lista[lista.length - 1]
          if (antes?.de === 'accion') lista[lista.length - 1] = { de: 'accion', texto, veces: antes.veces! + 1 }
          else lista.push({ de: 'accion', texto, veces: 1 })
        }
      }
    }
  }
  return lista.slice(-MAX_MENSAJES)
}

function cabecera(lineas: any[]) {
  let nombre: unknown
  let pedido: unknown
  let carpeta: unknown
  for (const m of lineas) {
    if (m.type === 'custom-title') nombre = m.customTitle
    else if (m.type === 'ai-title') nombre ??= m.aiTitle
    else if (m.type === 'last-prompt') pedido = m.lastPrompt
    if (typeof m.cwd === 'string') carpeta = m.cwd
  }
  return {
    titulo: recortar(nombre, 70) ?? recortar(loQueEscribiste(typeof pedido === 'string' ? pedido : ''), 70),
    proyecto: typeof carpeta === 'string' ? recortar(path.basename(carpeta), 40) : undefined,
  }
}

export function iniciarChats(base = path.join(carpetaClaude(), 'projects')) {
  // la tablet vuelve a pedir el chat abierto cada pocos segundos: si no cambió, no se relee
  let ultimo: { clave: string; chat: Chat } | null = null

  return {
    async lista(): Promise<ResumenChat[]> {
      const lista: ResumenChat[] = []
      for (const a of (await archivos(base)).slice(0, CUANTOS)) {
        const { titulo, proyecto } = cabecera(await cola(a.ruta, COLA_LISTA).catch(() => []))
        if (titulo || proyecto) lista.push({ id: a.id, titulo: titulo ?? 'Sin título', proyecto: proyecto ?? '', actualizado: a.actualizado })
      }
      return lista
    },
    /** La carpeta donde empezó un chat (desde ahí hay que retomarlo); null si no existe. */
    async carpeta(id: string): Promise<string | null> {
      const a = (await archivos(base)).find(x => x.id === id)
      if (!a) return null
      const fd = await fs.promises.open(a.ruta, 'r')
      try {
        const inicio = Buffer.alloc(Math.min(a.tamano, 1024 * 1024))
        await fd.read(inicio, 0, inicio.length, 0)
        const cwd = /"cwd":("(?:[^"\\]|\\.)*")/.exec(inicio.toString('utf8'))
        return cwd ? (JSON.parse(cwd[1]) as string) : null
      } finally {
        await fd.close()
      }
    },
    /** null si no existe. El id solo se compara con los chats que hay: nunca se vuelve una ruta. */
    async leer(id: string): Promise<Chat | null> {
      const a = (await archivos(base)).find(x => x.id === id)
      if (!a) return null
      const clave = `${a.ruta}:${a.tamano}:${a.actualizado}`
      if (ultimo?.clave === clave) return ultimo.chat
      const lineas = await cola(a.ruta, COLA_CHAT)
      const chat = { id, titulo: cabecera(lineas).titulo ?? 'Sin título', mensajes: mensajes(lineas) }
      ultimo = { clave, chat }
      return chat
    },
  }
}
