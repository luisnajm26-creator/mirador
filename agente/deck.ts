/**
 * El deck: los botones guardados en la PC (deck.json en la carpeta de datos del agente).
 * Aquí viven las acciones (rutas, comandos); a la tablet solo le llega `deckVisible`.
 */
import crypto from 'node:crypto'
import path from 'node:path'
import { guardarJson, leerJson } from './archivo.js'
import { ACCIONES_OBS, type AccionDeck, type BotonDeck, type Deck, type ModoDeck } from '../shared/protocolo.js'

/** Un nombre de proceso razonable («Discord», «Teams», «steam»): sin rutas ni comodines. */
export const procesoValido = (p: string) => /^[\w .()+-]{1,80}$/.test(p)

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

const texto = (v: unknown, largo: number) => String(v ?? '').slice(0, largo)
const porciento = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : undefined)

/** Un modo: cada campo revisado (lo guarda el editor y la PC lo ejecuta). Lo raro se descarta. */
export function normalizarModo(m: unknown): ModoDeck {
  const x = (m && typeof m === 'object' ? m : {}) as Partial<ModoDeck>
  const lista = <T>(v: unknown) => (Array.isArray(v) ? (v.slice(0, 20) as T[]) : [])
  return {
    abrir: lista<ModoDeck['abrir'][number]>(x.abrir)
      .filter(a => a && typeof a.ruta === 'string' && a.ruta)
      .map(a => ({ ruta: texto(a.ruta, 500), argumentos: a.argumentos ? texto(a.argumentos, 500) : undefined, nombre: texto(a.nombre, 60) })),
    cerrar: lista<ModoDeck['cerrar'][number]>(x.cerrar)
      .filter(c => c && procesoValido(String(c.proceso)))
      .map(c => ({ proceso: String(c.proceso), nombre: texto(c.nombre || c.proceso, 60), forzar: c.forzar === true })),
    salida: x.salida && typeof x.salida.id === 'string' ? { id: texto(x.salida.id, 200), nombre: texto(x.salida.nombre, 100) } : undefined,
    volumen: porciento(x.volumen),
    noMolestar: typeof x.noMolestar === 'boolean' ? x.noMolestar : undefined,
    energia: x.energia && /^[0-9a-f-]{36}$/i.test(String(x.energia.guid)) ? { guid: String(x.energia.guid), nombre: texto(x.energia.nombre, 60) } : undefined,
    brillo: porciento(x.brillo),
  }
}

/** Revisa que lo leído (o lo que mandó el editor) tenga la forma correcta, y la corrige si no. */
export function normalizarDeck(d: unknown): Deck | null {
  if (!d || typeof d !== 'object') return null
  const x = d as Deck
  const columnas = Math.min(8, Math.max(2, Math.round(Number(x.columnas) || 5)))
  const filas = Math.min(6, Math.max(1, Math.round(Number(x.filas) || 3)))
  if (!Array.isArray(x.paginas) || x.paginas.length === 0) return null
  const tipos = ['app', 'web', 'atajo', 'volumen', 'microfono', 'comando', 'modo', 'obs']
  return {
    columnas,
    filas,
    paginas: x.paginas.slice(0, 20).map(p => {
      const botones = (Array.isArray(p.botones) ? p.botones : []).slice(0, columnas * filas).map(b =>
        b && typeof b === 'object' && b.accion && tipos.includes(b.accion.tipo) && (b.accion.tipo !== 'obs' || (ACCIONES_OBS as readonly string[]).includes(b.accion.accion))
          ? { id: String(b.id || crypto.randomUUID()), nombre: String(b.nombre ?? '').slice(0, 40), icono: typeof b.icono === 'string' && b.icono.startsWith('data:image/') ? b.icono : undefined, color: /^#[0-9a-f]{6}$/i.test(String(b.color)) ? b.color : undefined, accion: b.accion.tipo === 'modo' ? { tipo: 'modo' as const, modo: normalizarModo(b.accion.modo) } : b.accion }
          : null,
      )
      while (botones.length < columnas * filas) botones.push(null)
      return { id: String(p.id || crypto.randomUUID()), nombre: String(p.nombre ?? 'Página').slice(0, 30), botones }
    }),
  }
}

export function iniciarDeck(carpeta: string) {
  const archivo = path.join(carpeta, 'deck.json')
  // primera vez (o archivo roto): el deck inicial
  let deck: Deck = leerJson(archivo, normalizarDeck) ?? deckInicial()

  return {
    actual: () => deck,
    guardar(nuevo: Deck) {
      deck = nuevo
      guardarJson(archivo, deck)
    },
    buscar(id: string) {
      for (const p of deck.paginas) for (const b of p.botones) if (b?.id === id) return b
      return null
    },
  }
}
