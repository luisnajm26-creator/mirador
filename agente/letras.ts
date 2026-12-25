/**
 * Letras sincronizadas: cuando cambia la canción, el agente busca su letra en lrclib.net (gratis,
 * abierto, sin cuenta) y se la manda a la tablet. La tablet nunca sale a internet: su CSP solo la
 * deja hablar con la PC.
 *
 * A lrclib solo va lo de la canción (título, artista, álbum y duración), con un nombre de cliente
 * genérico. Se puede apagar en la bandeja («Buscar letras»).
 *
 * Cada resultado se guarda en <datos>/letras/ (también «no la tienen», por una semana): la misma
 * canción no se vuelve a pedir, y sin internet siguen saliendo las que ya se buscaron.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { claveCancion, type Letra, type Musica } from '../shared/protocolo.js'

const API = 'https://lrclib.net/api'
// lrclib pide que cada programa diga quién es (sin datos de la persona)
const CLIENTE = 'Mirador (https://github.com/luisnajm26-creator/mirador)'
const PLAZO_MS = 8000
const REINTENTAR_SIN_LETRA_MS = 7 * 86400_000
const MAX_LINEAS = 400
/** Búsquedas por canción: en una transmisión en vivo la duración no deja de cambiar. */
const MAX_BUSQUEDAS = 3

interface RespuestaLrclib {
  duration?: number
  instrumental?: boolean
  plainLyrics?: string | null
  syncedLyrics?: string | null
}

type Guardada = { letra: Omit<Letra, 'cancion'>; cuando: number }

/** «[01:02.50] texto» → { t: 62.5, texto }. Una línea puede traer varios tiempos («[00:10][00:40] coro»). */
export function leerLrc(lrc: string): Letra['lineas'] {
  const lineas: Letra['lineas'] = []
  for (const linea of lrc.split(/\r?\n/)) {
    const tiempos = [...linea.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)]
    if (!tiempos.length) continue
    const texto = linea.replace(/\[[^\]]*\]/g, '').trim()
    for (const m of tiempos) lineas.push({ t: Number(m[1]) * 60 + Number(m[2].replace(':', '.')), texto })
  }
  return lineas.sort((a, b) => a.t - b.t).slice(0, MAX_LINEAS)
}

function aLetra(r: RespuestaLrclib): Omit<Letra, 'cancion'> {
  if (r.instrumental) return { estado: 'instrumental', lineas: [] }
  if (r.syncedLyrics) {
    const lineas = leerLrc(r.syncedLyrics)
    if (lineas.length) return { estado: 'sincronizada', lineas }
  }
  if (r.plainLyrics) {
    const lineas = r.plainLyrics.split(/\r?\n/).slice(0, MAX_LINEAS).map(texto => ({ t: -1, texto: texto.trim() }))
    return { estado: 'simple', lineas }
  }
  return { estado: 'sin-letra', lineas: [] }
}

/** Títulos de video: «Canción (Official Video)», «Canción [Lyrics]», artista «Banda - Topic». */
function limpiar(texto: string) {
  return texto
    .replace(/\s*[([][^)\]]*(official|video|lyric|audio|visualizer|letra|remaster)[^)\]]*[)\]]/gi, '')
    .replace(/\s+-\s+topic$/i, '')
    .trim()
}

async function pedir(ruta: string, parametros: Record<string, string>) {
  const url = `${API}/${ruta}?${new URLSearchParams(parametros)}`
  const r = await fetch(url, { headers: { 'User-Agent': CLIENTE }, signal: AbortSignal.timeout(PLAZO_MS) })
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`lrclib respondió ${r.status}`)
  return (await r.json()) as unknown
}

/** Primero la búsqueda exacta (título, artista, álbum y duración); si no, la de texto, con la duración más parecida. */
async function buscar(m: Extract<Musica, { activa: true }>): Promise<Omit<Letra, 'cancion'>> {
  const titulo = m.titulo.trim()
  const artista = m.artista.trim()
  const duracion = m.duracion > 0 ? Math.round(m.duracion) : 0
  if (duracion) {
    const exacta = (await pedir('get', {
      track_name: titulo,
      artist_name: artista,
      ...(m.album ? { album_name: m.album } : {}),
      duration: String(duracion),
    })) as RespuestaLrclib | null
    if (exacta) return aLetra(exacta)
  }
  const lista = (await pedir('search', { track_name: limpiar(titulo), artist_name: limpiar(artista) })) as RespuestaLrclib[] | null
  if (!Array.isArray(lista) || !lista.length) return { estado: 'sin-letra', lineas: [] }
  // sin duración, el primero; con duración, el más parecido (y no más de 5 s de diferencia), con tiempos de preferencia
  const candidatos = duracion ? lista.filter(r => Math.abs((r.duration ?? 0) - duracion) <= 5) : lista
  if (!candidatos.length) return { estado: 'sin-letra', lineas: [] }
  const elegido = [...candidatos].sort((a, b) => {
    const tiempos = Number(!!b.syncedLyrics) - Number(!!a.syncedLyrics)
    return tiempos || Math.abs((a.duration ?? 0) - duracion) - Math.abs((b.duration ?? 0) - duracion)
  })[0]
  return aLetra(elegido)
}

export function iniciarLetras(carpetaDatos: string, eventos: { cambio: (letra: Letra) => void; activas: () => boolean }) {
  const carpeta = path.join(carpetaDatos, 'letras')
  let actual: Letra | null = null
  let cancion = ''
  let duracion = 0
  let busquedas = 0

  const archivo = (m: Extract<Musica, { activa: true }>) =>
    path.join(carpeta, crypto.createHash('sha1').update(`${m.titulo}|${m.artista}|${m.album}|${Math.round(m.duracion)}`).digest('hex').slice(0, 20) + '.json')

  function leerGuardada(ruta: string): Guardada | null {
    try {
      const g = JSON.parse(fs.readFileSync(ruta, 'utf8')) as Guardada
      if (g.letra.estado === 'sin-letra' && Date.now() - g.cuando > REINTENTAR_SIN_LETRA_MS) return null
      return g
    } catch {
      return null
    }
  }

  function mandar(letra: Letra) {
    actual = letra
    eventos.cambio(letra)
  }

  return {
    /**
     * Cada aviso de la música (llegan varios por canción): solo hace algo si cambió la canción. O si
     * cambió la duración y no hay letra: Windows avisa el título antes que la duración, y con la de la
     * canción anterior la letra no aparece.
     */
    alCambiarMusica(m: Musica) {
      if (!m.activa || !m.titulo) return
      const clave = claveCancion(m.titulo, m.artista)
      const otra = clave !== cancion
      if (!otra) {
        const sinLetra = actual?.estado === 'buscando' || actual?.estado === 'sin-letra'
        if (!sinLetra || Math.abs(m.duracion - duracion) < 1 || busquedas >= MAX_BUSQUEDAS) return
      }
      cancion = clave
      duracion = m.duracion
      const esta = (busquedas = otra ? 1 : busquedas + 1)
      const vigente = () => cancion === clave && busquedas === esta
      if (!eventos.activas()) return mandar({ cancion: clave, estado: 'apagada', lineas: [] })

      const ruta = archivo(m)
      const guardada = leerGuardada(ruta)
      if (guardada) return mandar({ cancion: clave, ...guardada.letra })

      mandar({ cancion: clave, estado: 'buscando', lineas: [] })
      void buscar(m)
        .then(letra => {
          try {
            fs.mkdirSync(carpeta, { recursive: true })
            fs.writeFileSync(ruta, JSON.stringify({ letra, cuando: Date.now() } satisfies Guardada))
          } catch {}
          // si mientras tanto cambió la canción o su duración, esta respuesta ya no sirve
          if (vigente()) mandar({ cancion: clave, ...letra })
        })
        .catch(e => {
          console.warn('Letras:', e instanceof Error ? e.message : e)
          if (vigente()) mandar({ cancion: clave, estado: 'error', lineas: [] })
        })
    },

    /** Al prender o apagar «Buscar letras» en la bandeja: se vuelve a buscar la de ahora. */
    reiniciar(m: Musica) {
      cancion = ''
      this.alCambiarMusica(m)
    },
  }
}
