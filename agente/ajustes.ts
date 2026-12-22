/**
 * Ajustes del agente que se guardan (ajustes.json en su carpeta de datos):
 * - las apps cuyas notificaciones no se mandan a la tablet (en Windows siguen apareciendo normal),
 * - el id fijo de esta PC (para que la tablet la reconozca aunque cambie de IP),
 * - si ya se configuró «Iniciar con Windows» la primera vez (para no volver a ponerlo si lo quitaste),
 * - si se buscan las letras de las canciones en lrclib.net (sí, salvo que lo apagues),
 * - la conexión con OBS: puerto, contraseña (cifrada por Windows con safeStorage: en el archivo no
 *   se puede leer) y si la repetición se enciende sola al jugar,
 * - la conexión con Discord: el id de tu aplicación, su secreto y la llave (los dos cifrados),
 * - la conexión con Metrolist: puerto y llave de su API remota (cifrada),
 * - las carpetas donde la tablet puede darle órdenes a Claude (ninguna: apagado).
 */
import crypto from 'node:crypto'
import path from 'node:path'
import { guardarJson, leerJson } from './archivo.js'

interface Ajustes {
  equipoId: string
  silenciadas: { app: string; nombre: string }[]
  inicioConfigurado?: boolean
  letras?: boolean
  obs?: { activo: boolean; puerto: number; contrasenaCifrada: string | null; automatica: boolean }
  discord?: { activo: boolean; id: string; secretoCifrado: string | null; llaveCifrada: string | null }
  metrolist?: { activo: boolean; puerto: number; llaveCifrada: string | null }
  carpetasClaude?: string[]
}

export function iniciarAjustes(carpeta: string) {
  const archivo = path.join(carpeta, 'ajustes.json')
  let ajustes: Ajustes = { equipoId: '', silenciadas: [] }
  // primera vez: {}
  const leido = leerJson(archivo, d => (d && typeof d === 'object' && !Array.isArray(d) ? (d as Partial<Ajustes>) : null)) ?? {}
  if (Array.isArray(leido.silenciadas)) ajustes.silenciadas = leido.silenciadas.filter(s => s && typeof s.app === 'string')
  if (typeof leido.equipoId === 'string') ajustes.equipoId = leido.equipoId
  if (leido.inicioConfigurado === true) ajustes.inicioConfigurado = true
  if (leido.letras === false) ajustes.letras = false
  const o = leido.obs
  if (o && typeof o === 'object')
    ajustes.obs = {
      activo: o.activo === true,
      puerto: Number.isInteger(o.puerto) && o.puerto > 0 && o.puerto < 65536 ? o.puerto : 4455,
      contrasenaCifrada: typeof o.contrasenaCifrada === 'string' ? o.contrasenaCifrada : null,
      automatica: o.automatica !== false,
    }
  if (Array.isArray(leido.carpetasClaude)) ajustes.carpetasClaude = leido.carpetasClaude.filter(c => typeof c === 'string' && path.isAbsolute(c))
  const d = leido.discord
  if (d && typeof d === 'object')
    ajustes.discord = {
      activo: d.activo === true,
      id: typeof d.id === 'string' ? d.id : '',
      secretoCifrado: typeof d.secretoCifrado === 'string' ? d.secretoCifrado : null,
      llaveCifrada: typeof d.llaveCifrada === 'string' ? d.llaveCifrada : null,
    }
  const m = leido.metrolist
  if (m && typeof m === 'object')
    ajustes.metrolist = {
      activo: m.activo === true,
      puerto: Number.isInteger(m.puerto) && m.puerto > 0 && m.puerto < 65536 ? m.puerto : 8765,
      llaveCifrada: typeof m.llaveCifrada === 'string' ? m.llaveCifrada : null,
    }
  const guardar = () => guardarJson(archivo, ajustes)
  if (!ajustes.equipoId) {
    ajustes.equipoId = crypto.randomUUID()
    guardar()
  }
  return {
    equipoId: () => ajustes.equipoId,
    inicioConfigurado: () => ajustes.inicioConfigurado === true,
    letras: () => ajustes.letras !== false,
    obs: () => ajustes.obs ?? { activo: false, puerto: 4455, contrasenaCifrada: null, automatica: true },
    cambiarObs(obs: NonNullable<Ajustes['obs']>) {
      ajustes = { ...ajustes, obs }
      guardar()
    },
    discord: () => ajustes.discord ?? { activo: false, id: '', secretoCifrado: null, llaveCifrada: null },
    cambiarDiscord(discord: NonNullable<Ajustes['discord']>) {
      ajustes = { ...ajustes, discord }
      guardar()
    },
    metrolist: () => ajustes.metrolist ?? { activo: false, puerto: 8765, llaveCifrada: null },
    cambiarMetrolist(metrolist: NonNullable<Ajustes['metrolist']>) {
      ajustes = { ...ajustes, metrolist }
      guardar()
    },
    carpetasClaude: () => ajustes.carpetasClaude ?? [],
    cambiarCarpetasClaude(carpetas: string[]) {
      ajustes = { ...ajustes, carpetasClaude: carpetas }
      guardar()
    },
    cambiarLetras(si: boolean) {
      ajustes = { ...ajustes, letras: si }
      guardar()
    },
    marcarInicioConfigurado() {
      ajustes = { ...ajustes, inicioConfigurado: true }
      guardar()
    },
    /** Al desinstalar: si se vuelve a instalar, arranca con Windows otra vez. */
    olvidarInicioConfigurado() {
      ajustes = { ...ajustes, inicioConfigurado: false }
      guardar()
    },
    silenciadas: () => ajustes.silenciadas,
    silenciar(app: string, nombre: string) {
      if (ajustes.silenciadas.some(s => s.app === app)) return
      ajustes = { ...ajustes, silenciadas: [...ajustes.silenciadas, { app: app.slice(0, 300), nombre: nombre.slice(0, 80) }] }
      guardar()
    },
    mostrar(app: string) {
      ajustes = { ...ajustes, silenciadas: ajustes.silenciadas.filter(s => s.app !== app) }
      guardar()
    },
  }
}
