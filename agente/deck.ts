/**
 * El deck: los botones guardados en la PC (deck.json en la carpeta de datos del agente).
 * Aquí viven las acciones (rutas, comandos); a la tablet solo le llega `deckVisible`.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { AccionDeck, BotonDeck, Deck } from '../shared/protocolo.js'

const boton = (nombre: string, accion: AccionDeck, color?: string): BotonDeck => ({ id: crypto.randomUUID(), nombre, accion, color })

/** Para no empezar en blanco: cosas que sirven en cualquier PC con Windows. */
function deckInicial(): Deck {
  const columnas = 5
  const filas = 3
  const botones: (BotonDeck | null)[] = [
    boton('Bajar volumen', { tipo: 'volumen', accion: 'bajar' }),
    boton('Silenciar', { tipo: 'volumen', accion: 'silenciar' }),
    boton('Subir volumen', { tipo: 'volumen', accion: 'subir' }),
    boton('Micrófono', { tipo: 'microfono' }, '#ef4d5a'),
    boton('Escritorio', { tipo: 'atajo', teclas: ['win', 'd'] }),
    boton('Captura', { tipo: 'atajo', teclas: ['win', 'shift', 's'] }, '#8d6bff'),
    boton('Administrador de tareas', { tipo: 'atajo', teclas: ['ctrl', 'shift', 'esc'] }),
    boton('Explorador', { tipo: 'app', ruta: 'C:\\Windows\\explorer.exe' }, '#f0a020'),
    // Win+L no se puede mandar como teclas (Windows lo protege): va como comando
    boton('Bloquear PC', { tipo: 'comando', comando: 'rundll32.exe user32.dll,LockWorkStation' }, '#22b07d'),
  ]
  while (botones.length < columnas * filas) botones.push(null)
  return { columnas, filas, paginas: [{ id: crypto.randomUUID(), nombre: 'Principal', botones }] }
}

/** Revisa que lo leído (o lo que mandó el editor) tenga la forma correcta, y la corrige si no. */
export function normalizarDeck(d: unknown): Deck | null {
  if (!d || typeof d !== 'object') return null
  const x = d as Deck
  const columnas = Math.min(8, Math.max(2, Math.round(Number(x.columnas) || 5)))
  const filas = Math.min(6, Math.max(1, Math.round(Number(x.filas) || 3)))
  if (!Array.isArray(x.paginas) || x.paginas.length === 0) return null
  const tipos = ['app', 'web', 'atajo', 'volumen', 'microfono', 'comando']
  return {
    columnas,
    filas,
    paginas: x.paginas.slice(0, 20).map(p => {
      const botones = (Array.isArray(p.botones) ? p.botones : []).slice(0, columnas * filas).map(b =>
        b && typeof b === 'object' && b.accion && tipos.includes(b.accion.tipo)
          ? { id: String(b.id || crypto.randomUUID()), nombre: String(b.nombre ?? '').slice(0, 40), icono: typeof b.icono === 'string' && b.icono.startsWith('data:image/') ? b.icono : undefined, color: /^#[0-9a-f]{6}$/i.test(String(b.color)) ? b.color : undefined, accion: b.accion }
          : null,
      )
      while (botones.length < columnas * filas) botones.push(null)
      return { id: String(p.id || crypto.randomUUID()), nombre: String(p.nombre ?? 'Página').slice(0, 30), botones }
    }),
  }
}

export function iniciarDeck(carpeta: string) {
  const archivo = path.join(carpeta, 'deck.json')
  let deck: Deck = deckInicial()
  try {
    deck = normalizarDeck(JSON.parse(fs.readFileSync(archivo, 'utf8'))) ?? deck
  } catch {
    // primera vez: el deck inicial
  }

  return {
    actual: () => deck,
    guardar(nuevo: Deck) {
      deck = nuevo
      fs.mkdirSync(carpeta, { recursive: true })
      fs.writeFileSync(archivo, JSON.stringify(deck, null, 2))
    },
    buscar(id: string) {
      for (const p of deck.paginas) for (const b of p.botones) if (b?.id === id) return b
      return null
    },
  }
}
