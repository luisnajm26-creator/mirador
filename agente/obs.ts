/**
 * OBS por su control remoto (obs-websocket 5, viene dentro de OBS desde la versión 28):
 * Herramientas → Ajustes del servidor WebSocket → activarlo; ahí están el puerto (4455) y la
 * contraseña. Mirador se conecta solo a esta PC (127.0.0.1) y se reconecta si OBS se cierra.
 *
 * Qué hace:
 * - repetición instantánea: OBS guarda siempre los últimos minutos y «guardar» los vuelve un clip.
 *   Si está activado «automática», se enciende al abrir un juego y se apaga al cerrarlo (solo si
 *   la encendió Mirador: si la prendiste tú, la deja).
 * - grabar: empieza o termina una grabación.
 *
 * El protocolo: OBS saluda (op 0) con un reto; se responde «identificarse» (op 1) con
 * base64(sha256(base64(sha256(contraseña + sal)) + reto)); OBS confirma (op 2). Después, pedidos
 * (op 6) con id y su respuesta (op 7), y eventos (op 5) de lo que pasa en OBS.
 */
import crypto from 'node:crypto'
import path from 'node:path'
import { WebSocket } from 'ws'
import type { AccionObs, EstadoObs } from '../shared/protocolo.js'

export interface ConfiguracionObs {
  puerto: number
  /** null: sin contraseña (OBS permite apagarla) */
  contrasena: string | null
  /** encender la repetición al abrir un juego */
  automatica: boolean
  /** si se configuró alguna vez (si no, ni se intenta conectar) */
  activo: boolean
}

const SALIDAS = 1 << 6 // EventSubscription.Outputs: cambios de grabación y repetición
const sha256 = (texto: string) => crypto.createHash('sha256').update(texto).digest('base64')

export function iniciarObs(opciones: { configuracion: () => ConfiguracionObs; alCambiar: (e: EstadoObs) => void }) {
  let estado: EstadoObs = { conectado: false, motivo: 'Sin configurar', repeticion: false, grabando: false }
  let ws: WebSocket | null = null
  let reloj: ReturnType<typeof setTimeout> | undefined
  let encendidaPorMi = false
  let camaraPorMi = false
  const pendientes = new Map<string, (r: { ok: boolean; comentario?: string; datos?: Record<string, unknown> }) => void>()

  const cambiar = (c: Partial<EstadoObs>) => {
    estado = { ...estado, ...c }
    if (estado.conectado) delete estado.motivo
    opciones.alCambiar(estado)
  }

  function pedir(tipo: string, datos?: Record<string, unknown>): Promise<{ ok: boolean; comentario?: string; datos?: Record<string, unknown> }> {
    if (!ws || ws.readyState !== WebSocket.OPEN || !estado.conectado) return Promise.resolve({ ok: false, comentario: 'OBS no está conectado' })
    const requestId = crypto.randomUUID()
    return new Promise(resolver => {
      const plazo = setTimeout(() => {
        pendientes.delete(requestId)
        resolver({ ok: false, comentario: 'OBS no respondió' })
      }, 5000)
      pendientes.set(requestId, r => {
        clearTimeout(plazo)
        resolver(r)
      })
      ws!.send(JSON.stringify({ op: 6, d: { requestType: tipo, requestId, requestData: datos } }))
    })
  }

  function conectar() {
    clearTimeout(reloj)
    const c = opciones.configuracion()
    if (!c.activo) return cambiar({ conectado: false, motivo: 'Sin configurar', repeticion: false, grabando: false })
    const socket = new WebSocket(`ws://127.0.0.1:${c.puerto}`, { handshakeTimeout: 4000 })
    ws = socket
    let reintentarEn = 5000
    // por qué se cerró (si nadie dice otra cosa: OBS no está abierto)
    let motivo = 'OBS está cerrado (o su servidor WebSocket está apagado)'

    socket.on('message', async datos => {
      let m: { op: number; d: Record<string, any> }
      try {
        m = JSON.parse(datos.toString())
      } catch {
        return
      }
      if (m.op === 0) {
        // saludo: si pide contraseña, se responde el reto
        const auth = m.d.authentication as { challenge: string; salt: string } | undefined
        if (auth && !c.contrasena) {
          reintentarEn = 30_000
          motivo = 'OBS pide contraseña: ponla en el editor del deck'
          return socket.close()
        }
        const identificacion = auth ? sha256(sha256(c.contrasena + auth.salt) + auth.challenge) : undefined
        socket.send(JSON.stringify({ op: 1, d: { rpcVersion: 1, authentication: identificacion, eventSubscriptions: SALIDAS } }))
      } else if (m.op === 2) {
        cambiar({ conectado: true })
        const [rep, grab] = await Promise.all([pedir('GetReplayBufferStatus'), pedir('GetRecordStatus')])
        cambiar({ repeticion: rep.datos?.outputActive === true, grabando: grab.datos?.outputActive === true })
      } else if (m.op === 7) {
        const r = m.d.requestStatus as { result: boolean; comment?: string } | undefined
        pendientes.get(m.d.requestId)?.({ ok: !!r?.result, comentario: r?.comment, datos: m.d.responseData })
        pendientes.delete(m.d.requestId)
      } else if (m.op === 5) {
        const e = m.d.eventData ?? {}
        if (m.d.eventType === 'ReplayBufferStateChanged') {
          if (!e.outputActive) encendidaPorMi = false
          cambiar({ repeticion: !!e.outputActive })
        } else if (m.d.eventType === 'RecordStateChanged') cambiar({ grabando: !!e.outputActive })
        else if (m.d.eventType === 'ReplayBufferSaved' && typeof e.savedReplayPath === 'string') {
          cambiar({ clip: { nombre: path.basename(e.savedReplayPath), cuando: Date.now() } })
        }
      }
    })
    socket.on('close', codigo => {
      if (ws !== socket) return
      ws = null
      for (const r of pendientes.values()) r({ ok: false, comentario: 'Se cerró la conexión con OBS' })
      pendientes.clear()
      // 4009: contraseña equivocada (no tiene caso reintentar seguido)
      if (codigo === 4009) {
        reintentarEn = 30_000
        motivo = 'La contraseña de OBS no es la correcta'
      }
      cambiar({ conectado: false, motivo, repeticion: false, grabando: false })
      reloj = setTimeout(conectar, reintentarEn)
    })
    socket.on('error', () => {
      // la conexión se rechazó (OBS cerrado): «close» viene después y reintenta
    })
  }

  // en la siguiente vuelta: quien recibe los avisos (el servidor) puede crearse después que esto
  setTimeout(conectar, 0)

  return {
    estado: () => estado,
    /** Al cambiar la configuración en el editor: se vuelve a conectar con lo nuevo. */
    reconectar() {
      encendidaPorMi = false
      const anterior = ws
      ws = null
      anterior?.removeAllListeners()
      anterior?.terminate()
      conectar()
    },

    /** Guardar clip, encender/apagar la repetición o grabar. Lanza un error con el motivo si OBS no pudo. */
    async accion(a: AccionObs) {
      if (!estado.conectado) throw new Error(estado.motivo ?? 'OBS no está conectado')
      if (a === 'guardar' && !estado.repeticion) throw new Error('La repetición instantánea está apagada')
      const r = await pedir(a === 'guardar' ? 'SaveReplayBuffer' : a === 'repeticion' ? 'ToggleReplayBuffer' : 'ToggleRecord')
      if (!r.ok) throw new Error(a === 'repeticion' && /not|no /i.test(r.comentario ?? '') ? 'Activa el búfer de repetición en OBS: Ajustes → Salida → Búfer de repetición' : (r.comentario ?? 'OBS no pudo'))
    },

    /**
     * La cámara virtual de OBS (para la tablet como cámara). Se apaga solo si la encendió Mirador.
     * Devuelve por qué no se pudo, o null.
     */
    async camaraVirtual(si: boolean): Promise<string | null> {
      if (!estado.conectado) return estado.motivo ?? 'OBS no está conectado'
      if (!si) {
        if (camaraPorMi) await pedir('StopVirtualCam')
        camaraPorMi = false
        return null
      }
      if ((await pedir('GetVirtualCamStatus')).datos?.outputActive === true) return null
      const r = await pedir('StartVirtualCam')
      camaraPorMi = r.ok
      return r.ok ? null : (r.comentario ?? 'OBS no pudo encenderla')
    },

    /** Se abrió un juego: si está la repetición automática, se enciende. */
    async alEmpezarJuego() {
      if (!opciones.configuracion().automatica || !estado.conectado || estado.repeticion) return
      const r = await pedir('StartReplayBuffer')
      if (r.ok) encendidaPorMi = true
      else console.warn('OBS: no se pudo encender la repetición:', r.comentario)
    },

    /** Se cerró el juego: si la repetición la encendió Mirador, se apaga. */
    async alTerminarJuego() {
      if (!encendidaPorMi || !estado.repeticion) return
      encendidaPorMi = false
      await pedir('StopReplayBuffer')
    },
  }
}
