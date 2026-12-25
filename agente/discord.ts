/**
 * Discord por su control local (RPC por una tubería, «discord-ipc-N»): saber si estás silenciado,
 * silenciarte o ensordecerte y ver quién está en tu canal de voz. Hace falta una «aplicación» tuya
 * en el portal de desarrolladores de Discord (docs/discord.md) y autorizarla una vez.
 *
 * El protocolo: cada mensaje es [operación (int32), largo (int32), JSON]. Se saluda (op 0) con el id
 * de la aplicación y Discord contesta READY. Después, pedidos {cmd, args, nonce} (op 1). La primera
 * vez, AUTHORIZE abre una ventana en Discord; el código que devuelve se cambia en discord.com por
 * una llave, y con ella se entra (AUTHENTICATE).
 *
 * Regla de Discord: lo que se cambie por aquí vuelve a como estaba si Mirador se cierra.
 */
import crypto from 'node:crypto'
import net from 'node:net'
import type { EstadoDiscord } from '../shared/protocolo.js'

export interface LlaveDiscord {
  acceso: string
  refresco: string
  /** cuándo vence (ms) */
  vence: number
}

export interface ConfiguracionDiscord {
  activo: boolean
  /** «Application ID» de tu aplicación */
  id: string
  secreto: string | null
  llave: LlaveDiscord | null
}

const SALUDO = 0
const MENSAJE = 1
const CIERRE = 2
const PING = 3
const PONG = 4
const PERMISOS = ['rpc', 'rpc.voice.read', 'rpc.voice.write', 'identify']
const EVENTOS_DEL_CANAL = ['VOICE_STATE_CREATE', 'VOICE_STATE_UPDATE', 'VOICE_STATE_DELETE']
/** La que hay que registrar en el portal: discord.com exige que coincida al pedir la llave. */
export const REDIRECCION = 'http://localhost'

const APAGADO = { conectado: false, silenciado: false, ensordecido: false, canal: null }

export function iniciarDiscord(opciones: {
  configuracion: () => ConfiguracionDiscord
  guardarLlave: (l: LlaveDiscord) => void
  alCambiar: (e: EstadoDiscord) => void
  /** solo las cambian las pruebas */
  tuberias?: string[]
  red?: typeof fetch
  reintentoMs?: number
}) {
  const tuberias = opciones.tuberias ?? Array.from({ length: 10 }, (_, i) => `\\\\?\\pipe\\discord-ipc-${i}`)
  const red = opciones.red ?? fetch
  let estado: EstadoDiscord = { ...APAGADO, motivo: 'Sin configurar' }
  let conexion: net.Socket | null = null
  let reloj: ReturnType<typeof setTimeout> | undefined
  // AUTHORIZE abre una ventana en Discord: solo cuando se pide desde el editor, nunca al reintentar
  let quiereAutorizar = false
  let canalSuscrito: string | null = null
  const pendientes = new Map<string, (error: Error | null, datos?: any) => void>()

  function cambiar(c: Partial<EstadoDiscord>) {
    estado = { ...estado, ...c }
    if (estado.conectado) delete estado.motivo
    opciones.alCambiar({ ...estado })
  }

  function enviar(operacion: number, datos: unknown) {
    const cuerpo = Buffer.from(JSON.stringify(datos))
    const cabeza = Buffer.alloc(8)
    cabeza.writeInt32LE(operacion, 0)
    cabeza.writeInt32LE(cuerpo.length, 4)
    conexion?.write(Buffer.concat([cabeza, cuerpo]))
  }

  function pedir(cmd: string, args: object = {}, evt?: string, plazoMs = 5000): Promise<any> {
    if (!conexion) return Promise.reject(new Error('Discord no está conectado'))
    const nonce = crypto.randomUUID()
    return new Promise((bien, mal) => {
      const plazo = setTimeout(() => {
        pendientes.delete(nonce)
        mal(new Error('Discord no respondió'))
      }, plazoMs)
      pendientes.set(nonce, (error, datos) => {
        clearTimeout(plazo)
        if (error) mal(error)
        else bien(datos)
      })
      enviar(MENSAJE, { cmd, args, evt, nonce })
    })
  }

  async function llaveNueva(c: ConfiguracionDiscord, parametros: Record<string, string>): Promise<LlaveDiscord> {
    const r = await red('https://discord.com/api/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({ client_id: c.id, client_secret: c.secreto!, ...parametros }),
      signal: AbortSignal.timeout(10_000),
    })
    // 400 y 401: los datos están mal, y repetir el pedido no lo arregla
    if (!r.ok)
      throw Object.assign(new Error(`Discord rechazó los datos (${r.status}): revisa el ID, el secreto y que ${REDIRECCION} esté en «Redirects»`), {
        definitivo: r.status === 400 || r.status === 401,
      })
    const d = (await r.json()) as { access_token: string; refresh_token: string; expires_in: number }
    const llave = { acceso: d.access_token, refresco: d.refresh_token, vence: Date.now() + d.expires_in * 1000 }
    opciones.guardarLlave(llave)
    return llave
  }

  /** Entra con la llave guardada (renovándola si vence en menos de un día) o, si se pidió, autoriza. */
  async function entrar(c: ConfiguracionDiscord) {
    if (!quiereAutorizar && c.llave) {
      let llave = c.llave
      if (llave.vence < Date.now() + 86_400_000) llave = await llaveNueva(c, { grant_type: 'refresh_token', refresh_token: llave.refresco })
      await pedir('AUTHENTICATE', { access_token: llave.acceso })
      return
    }
    if (!quiereAutorizar) throw new Error('Falta autorizar: en la PC, «Editar el deck…» → Discord → «Autorizar»')
    quiereAutorizar = false
    cambiar({ motivo: 'Acepta la ventana que abrió Discord' })
    const { code } = await pedir('AUTHORIZE', { client_id: c.id, scopes: PERMISOS }, undefined, 120_000)
    const llave = await llaveNueva(c, { grant_type: 'authorization_code', code, redirect_uri: REDIRECCION })
    await pedir('AUTHENTICATE', { access_token: llave.acceso })
  }

  async function leerVoz() {
    const v = await pedir('GET_VOICE_SETTINGS')
    // ensordecido también es no hablar
    cambiar({ silenciado: !!(v.mute || v.deaf), ensordecido: !!v.deaf })
  }

  async function leerCanal() {
    const c = await pedir('GET_SELECTED_VOICE_CHANNEL')
    const id: string | null = c?.id ?? null
    // los avisos de quién entra, sale o se silencia se piden canal por canal
    if (id !== canalSuscrito) {
      for (const evento of EVENTOS_DEL_CANAL) {
        if (canalSuscrito) void pedir('UNSUBSCRIBE', { channel_id: canalSuscrito }, evento).catch(() => {})
        if (id) void pedir('SUBSCRIBE', { channel_id: id }, evento).catch(() => {})
      }
      canalSuscrito = id
    }
    cambiar({
      canal: c
        ? {
            nombre: String(c.name || 'Llamada'),
            personas: ((c.voice_states ?? []) as any[]).slice(0, 30).map(p => {
              const v = p.voice_state ?? {}
              const ensordecido = !!(v.deaf || v.self_deaf)
              return { id: String(p.user?.id), nombre: String(p.nick || p.user?.username || '¿?'), silenciado: ensordecido || !!(v.mute || v.self_mute), ensordecido }
            }),
          }
        : null,
    })
  }

  async function alEstarListo(c: ConfiguracionDiscord) {
    const mia = conexion
    try {
      await entrar(c)
      await leerVoz()
      await pedir('SUBSCRIBE', {}, 'VOICE_SETTINGS_UPDATE')
      await pedir('SUBSCRIBE', {}, 'VOICE_CHANNEL_SELECT')
      await leerCanal()
      cambiar({ conectado: true })
    } catch (e) {
      if (conexion !== mia) return // se cortó: lo atiende «close»
      cambiar({ ...APAGADO, motivo: e instanceof Error ? e.message : String(e) })
      // sin internet al prender la PC, por ejemplo. Sin llave no: falta autorizar en el editor
      if (opciones.configuracion().llave && !(e as { definitivo?: boolean }).definitivo) reloj = setTimeout(reconectar, opciones.reintentoMs ?? 60_000)
    }
  }

  function soltar() {
    clearTimeout(reloj)
    const anterior = conexion
    conexion = null
    canalSuscrito = null
    for (const responder of pendientes.values()) responder(new Error('Se cerró la conexión con Discord'))
    pendientes.clear()
    anterior?.destroy()
  }

  /** Discord usa la primera tubería libre de la 0 a la 9: se prueban en orden. */
  function conectar(i = 0) {
    clearTimeout(reloj)
    const c = opciones.configuracion()
    if (!c.activo || !c.id || !c.secreto) return cambiar({ ...APAGADO, motivo: 'Sin configurar' })
    if (i >= tuberias.length) {
      cambiar({ ...APAGADO, motivo: 'Discord está cerrado' })
      reloj = setTimeout(conectar, 10_000)
      return
    }
    const socket = net.connect(tuberias[i])
    conexion = socket
    let abierta = false
    let resto = Buffer.alloc(0)
    let motivo = 'Discord está cerrado'

    socket.once('connect', () => {
      abierta = true
      enviar(SALUDO, { v: 1, client_id: c.id })
    })
    socket.on('data', datos => {
      resto = Buffer.concat([resto, datos as Buffer])
      // un mensaje puede llegar en pedazos, o varios juntos
      while (resto.length >= 8) {
        const operacion = resto.readInt32LE(0)
        const largo = resto.readInt32LE(4)
        if (largo < 0 || largo > 1 << 20) return void socket.destroy()
        if (resto.length < 8 + largo) break
        const texto = resto.subarray(8, 8 + largo).toString()
        resto = resto.subarray(8 + largo)
        let m: any
        try {
          m = JSON.parse(texto)
        } catch {
          continue
        }
        if (operacion === PING) enviar(PONG, m)
        else if (operacion === CIERRE) {
          motivo = `Discord cerró la conexión: ${m.message ?? 'sin motivo'}`
          socket.destroy()
        } else if (operacion === MENSAJE) {
          const esperando = pendientes.get(m.nonce)
          if (esperando) {
            pendientes.delete(m.nonce)
            esperando(m.evt === 'ERROR' ? new Error(m.data?.message ?? 'Discord no pudo') : null, m.data)
          } else if (m.evt === 'READY') void alEstarListo(c)
          else if (m.evt === 'VOICE_SETTINGS_UPDATE') void leerVoz().catch(() => {})
          else if (m.evt === 'VOICE_CHANNEL_SELECT' || EVENTOS_DEL_CANAL.includes(m.evt)) void leerCanal().catch(() => {})
        }
      }
    })
    socket.on('error', () => {
      // no existe esa tubería: «close» viene después y prueba la siguiente
    })
    socket.on('close', () => {
      if (conexion !== socket) return
      soltar()
      if (!abierta) return conectar(i + 1)
      // para saber después por qué se cortó (queda en el registro del agente)
      if (estado.conectado) console.error(`${new Date().toLocaleTimeString()} Discord se desconectó: ${motivo}`)
      cambiar({ ...APAGADO, motivo })
      reloj = setTimeout(conectar, 10_000)
    })
  }

  function reconectar() {
    soltar()
    estado = { ...APAGADO }
    conectar()
  }

  // en la siguiente vuelta: quien recibe los avisos (el servidor) puede crearse después que esto
  reloj = setTimeout(conectar, 0)

  return {
    estado: () => estado,
    /** Al cambiar la configuración en el editor. */
    reconectar,
    autorizar() {
      quiereAutorizar = true
      reconectar()
    },
    /** Lanza un error con el motivo si Discord no pudo. */
    async accion(a: 'silenciar' | 'ensordecer') {
      if (!estado.conectado) throw new Error(estado.motivo ?? 'Discord no está conectado')
      // como en Discord: quitar el silencio estando ensordecido te devuelve el audio y el micrófono
      const cambio = a === 'ensordecer' ? { deaf: !estado.ensordecido } : estado.ensordecido ? { deaf: false, mute: false } : { mute: !estado.silenciado }
      await pedir('SET_VOICE_SETTINGS', cambio)
      await leerVoz()
    },
    cerrar: soltar,
  }
}
