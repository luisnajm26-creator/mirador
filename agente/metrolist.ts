/**
 * Metrolist (el reproductor de YouTube Music) desde la tablet: ver tus listas, buscar y poner
 * canciones, y el «me gusta». Usa su API remota (Metrolist 14.2 o más nuevo: Ajustes → API remota),
 * que escucha solo en esta PC y pide una llave que se crea ahí mismo.
 *
 * La API no tiene «me gusta»: aquí es agregar la canción a una lista tuya de Metrolist (LISTA). Tampoco
 * deja quitar canciones, así que quitar un me gusta se hace en Metrolist.
 */
import http from 'node:http'
import type { Cancion, EstadoMetrolist, ListaMusica } from '../shared/protocolo.js'

export const LISTA = 'Me gusta (Mirador)'
const PLAZO_MS = 12_000
const MAX_CANCIONES = 300

const texto = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '')

function cancion(c: any): Cancion | null {
  const id = texto(c?.video_id, 40)
  return id ? { id, titulo: texto(c.title), artista: texto(c.artists), duracion: Number(c.duration_seconds) || null } : null
}
const canciones = (lista: unknown): Cancion[] => (Array.isArray(lista) ? lista.map(cancion).filter(c => c !== null).slice(0, MAX_CANCIONES) : [])

export function iniciarMetrolist(opciones: {
  configuracion: () => { activo: boolean; puerto: number; llave: string | null }
  alCambiar: (estado: EstadoMetrolist) => void
}) {
  let estado: EstadoMetrolist = { conectado: false, motivo: 'Sin configurar', gusta: false }
  let gustadas = new Set<string>()
  let espera: NodeJS.Timeout | undefined

  const cambiar = (nuevo: EstadoMetrolist) => {
    if (JSON.stringify(nuevo) === JSON.stringify(estado)) return
    estado = nuevo
    opciones.alCambiar(estado)
  }

  // http.request y no fetch: la API rechaza cualquier pedido con Origin (para que una página web no la use)
  function pedir(operacion: string, datos: object = {}): Promise<any> {
    const { activo, puerto, llave } = opciones.configuracion()
    if (!activo || !llave) return Promise.reject(new Error('Sin configurar'))
    return new Promise((bien, mal) => {
      const p = http.request(
        { host: '127.0.0.1', port: puerto, path: `/api/v1/${operacion}`, method: 'POST', timeout: PLAZO_MS, headers: { Authorization: `Bearer ${llave}`, 'Content-Type': 'application/json' } },
        r => {
          let cuerpo = ''
          r.setEncoding('utf8')
          r.on('data', d => (cuerpo += d))
          r.on('error', mal)
          r.on('end', () => {
            if (r.statusCode === 401) return mal(new Error('La llave no sirve: crea otra en Metrolist'))
            let j: any
            try {
              j = JSON.parse(cuerpo)
            } catch {}
            if (r.statusCode === 200 && j !== undefined) bien(j)
            else mal(new Error(texto(j?.error) || `Metrolist respondió ${r.statusCode}`))
          })
        },
      )
      p.on('timeout', () => p.destroy(new Error('Metrolist tardó demasiado')))
      p.on('error', (e: NodeJS.ErrnoException) => mal(e.code === 'ECONNREFUSED' ? new Error('Abre Metrolist en la PC, con su API remota encendida') : e))
      p.end(JSON.stringify(datos))
    })
  }

  const leerListas = async (): Promise<ListaMusica[]> =>
    ((await pedir('list_playlists')) as any[]).map(l => ({ id: texto(l?.playlist_id, 100), nombre: texto(l?.name), canciones: Number(l?.song_count) || 0 })).filter(l => l.id)

  /** ¿Responde? ¿Le diste me gusta a la que suena? */
  async function revisar() {
    try {
      const sonando = await pedir('now_playing')
      if (!estado.conectado) {
        const mia = (await leerListas()).find(l => l.nombre === LISTA)
        gustadas = new Set(mia ? canciones((await pedir('get_playlist', { playlist_id: mia.id })).songs).map(c => c.id) : [])
      }
      cambiar({ conectado: true, gusta: gustadas.has(sonando.song?.video_id) })
    } catch (e) {
      cambiar({ conectado: false, motivo: e instanceof Error ? e.message : String(e), gusta: false })
    }
  }

  return {
    estado: () => estado,
    revisar,
    /** Otra canción en Windows: Metrolist tarda un momento en cambiar la suya. */
    alCambiarCancion() {
      clearTimeout(espera)
      espera = setTimeout(() => void revisar(), 700)
    },
    async listas() {
      // sin nada sonando todavía no se ha revisado si Metrolist está
      if (!estado.conectado) await revisar()
      return leerListas()
    },
    lista: async (id: string) => canciones((await pedir('get_playlist', { playlist_id: id })).songs),
    buscar: async (que: string) => canciones(await pedir('search_songs', { query: que, limit: 25 })),
    poner: (ids: string[]) => pedir('play', { video_ids: ids }),
    async meGusta() {
      const c = cancion((await pedir('now_playing')).song)
      if (!c) throw new Error('No suena nada en Metrolist')
      if (!gustadas.has(c.id)) {
        const tracks = [{ video_id: c.id, title: c.titulo, artist: c.artista }]
        const mia = (await leerListas()).find(l => l.nombre === LISTA)
        await (mia ? pedir('add_to_playlist', { playlist_id: mia.id, tracks }) : pedir('create_playlist', { name: LISTA, tracks }))
        gustadas.add(c.id)
      }
      cambiar({ conectado: true, gusta: true })
    },
  }
}
