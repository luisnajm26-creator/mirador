/**
 * Servidor del agente en el puerto 47200.
 * - WebSocket: los paneles se conectan aquí.
 *   · Por USB: `adb reverse` hace que el «localhost:47200» de la tablet sea el puerto PUERTO_USB
 *     de la PC. Cualquier app de la tablet puede abrir ese puerto, así que también ahí la tablet
 *     firma un reto con la llave de su vínculo. Sin vínculo, pide uno y en la PC se pregunta.
 *   · Por Wi-Fi: desde la red local. Antes de ver nada, la tablet tiene que firmar un reto con la
 *     llave de su vínculo (ver vinculos.ts). Sin firma, no recibe datos ni puede mandar controles.
 *   · El navegador de esta PC (Vite o el panel de abajo) entra sin firma: un programa de la PC ya
 *     tiene los permisos de tu usuario.
 * - HTTP: sirve el panel compilado (dist/) solo a esta misma PC, para verlo en su navegador.
 *   Y recibe los eventos de las IAs (fase 7): POST /claude (hooks de Claude Code), /claude/linea
 *   (su línea de estado) y /ia/evento (otras IAs). También solo desde esta PC (ver recibirEvento).
 *
 *     Después de la firma, todo va cifrado con una llave propia de esa conexión (cifrado.ts).
 *
 * La tablet se vincula por USB (aceptándolo en la PC) o con un código (fase 6).
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'
import { CSP } from '../shared/csp.js'
import {
  ACCIONES_AUDIO, ACCIONES_MUSICA,
  CIERRE,
  leerMensaje,
  type AccionNotificacion,
  type AvisoIA,
  type EstadoNotificaciones,
  type EstadoJuego,
  type EstadoObs,
  type FuenteSonido,
  ACCIONES_OBS,
  type AccionObs,
  ACCIONES_DISCORD,
  type AccionDiscord,
  type EstadoDiscord,
  type EstadoCamara,
  type EstadoMetrolist,
  type Chat,
  type ResumenChat,
  type EstadoOrdenes,
  type Letra,
  PROTOCOLO,
  PUERTO,
  PUERTO_USB,
  PANTALLA,
  ajustesDePantalla,
  type AjustesPantalla,
  type AccionAudio, type AccionMusica,
  type DeAgente,
  type DeckVisible,
  type DePanel,
  type Equipo,
  type EstadoAudio,
  type Musica,
  type SesionIA,
  type Sistema,
  type Sobre,
  type UsoIA,
} from '../shared/protocolo.js'
import { BINARIO, crearSesion, TEXTO } from './cifrado.js'
import type { iniciarMetrolist } from './metrolist.js'
import type { iniciarOrdenes } from './ordenes.js'
import { direccionesLocales, type iniciarVinculos, type Vinculo } from './vinculos.js'

export interface Panel {
  dispositivo: string
  via: 'usb' | 'navegador' | 'wifi'
  /** ida y vuelta del último ping, en ms */
  latencia: number | null
  /** cómo pidió ver la pantalla de la PC; null si no la pidió */
  pantalla: AjustesPantalla | null
  /** se le saltaron cuadros (iba atrasado): hasta el próximo cuadro clave no se le manda nada */
  esperaClave: boolean
  /** si pidió el sonido de la PC, y de dónde */
  sonido: FuenteSonido | null
}

/**
 * Quién puede conectarse. Una página cualquiera abierta en el navegador de la PC también podría
 * abrir ws://localhost:47200 (los WebSocket no tienen la protección CORS), así que se revisa
 * de dónde viene: la app de la tablet (Capacitor sirve desde http://localhost; por USB o Wi-Fi),
 * y en esta PC Vite en desarrollo y el propio panel servido por el agente.
 */
const ORIGEN_APP = 'http://localhost'
const ORIGENES = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  `http://localhost:${PUERTO}`,
  `http://127.0.0.1:${PUERTO}`,
])

/** ¿Viene de esta misma PC? (USB con adb reverse, o el navegador de la PC) */
const esLocal = (ip: string | undefined) => !!ip && (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1')

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
}

function servirArchivo(carpeta: string, pedido: http.IncomingMessage, respuesta: http.ServerResponse) {
  // el panel por HTTP solo para esta PC: desde la red no se sirve nada
  if (!esLocal(pedido.socket.remoteAddress)) {
    respuesta.writeHead(403).end()
    return
  }
  let ruta: string
  try {
    ruta = decodeURIComponent(new URL(pedido.url ?? '/', 'http://x').pathname)
  } catch {
    // «/%E0%A4%A» no se puede decodificar: sin esto, el error tumbaba el agente
    respuesta.writeHead(400).end()
    return
  }
  const archivo = path.resolve(carpeta, '.' + (ruta === '/' ? '/index.html' : ruta))
  // nada fuera de dist/ (por ejemplo «/../package.json»)
  if (!archivo.startsWith(carpeta + path.sep) || !fs.existsSync(archivo) || !fs.statSync(archivo).isFile()) {
    respuesta.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    respuesta.end(fs.existsSync(carpeta) ? 'No existe.' : 'Falta compilar el panel: npm run build')
    return
  }
  respuesta.writeHead(200, {
    'Content-Type': TIPOS[path.extname(archivo)] ?? 'application/octet-stream',
    'Cache-Control': 'no-cache',
    'Content-Security-Policy': `${CSP}; frame-ancestors 'none'`,
  })
  fs.createReadStream(archivo).pipe(respuesta)
}

/** Lo más que se acepta de un evento (el de una herramienta que escribe un archivo trae el archivo entero). */
const EVENTO_MAXIMO = 2 * 1024 * 1024
const HOSTS_LOCALES = new Set([`127.0.0.1:${PUERTO}`, `localhost:${PUERTO}`, `[::1]:${PUERTO}`])

/**
 * Un evento de una IA (POST con JSON). Reglas:
 * - solo desde esta PC;
 * - sin encabezado Origin: los navegadores siempre lo mandan en un POST, así una página web
 *   cualquiera no puede inventar avisos (Claude Code y curl no lo mandan);
 * - el Host tiene que ser 127.0.0.1 o localhost (contra el «DNS rebinding»: una página cuyo
 *   dominio apunta a 127.0.0.1);
 * - Content-Type JSON (un formulario no puede mandarlo sin permiso del servidor) y tamaño máximo.
 * Siempre responde vacío (204): Claude Code toma una respuesta con JSON como una decisión, y el
 * agente nunca decide nada por él.
 */
function recibirEvento(pedido: http.IncomingMessage, respuesta: http.ServerResponse, alLlegar: (d: Record<string, unknown>) => void) {
  if (!esLocal(pedido.socket.remoteAddress) || pedido.headers.origin || !HOSTS_LOCALES.has(String(pedido.headers.host))) {
    respuesta.writeHead(403).end()
    return
  }
  if (!String(pedido.headers['content-type'] ?? '').startsWith('application/json')) {
    respuesta.writeHead(415).end()
    return
  }
  const trozos: Buffer[] = []
  let tamano = 0
  pedido.on('data', (t: Buffer) => {
    tamano += t.length
    if (tamano > EVENTO_MAXIMO) {
      respuesta.writeHead(413).end()
      pedido.destroy()
      return
    }
    trozos.push(t)
  })
  pedido.on('end', () => {
    if (tamano > EVENTO_MAXIMO) return
    respuesta.writeHead(204).end()
    try {
      const d = JSON.parse(Buffer.concat(trozos).toString('utf8'))
      if (d && typeof d === 'object' && !Array.isArray(d)) alLlegar(d)
    } catch {
      // no era JSON: se ignora
    }
  })
}

/** Si una IP falla la firma muchas veces, se le cierra la puerta un rato (igual que en Mitzi). */
const FALLOS_MAXIMOS = 10
const BLOQUEO_MS = 10 * 60_000

/**
 * Por qué se rechazó una conexión de la tablet: sin esto no hay forma de saber por qué no entra.
 * `quien` es «Wi-Fi <ip>» o «USB».
 */
const ultimosAvisos = new Map<string, string>()
function avisar(quien: string, motivo: string) {
  // la tablet reintenta cada pocos segundos: el mismo motivo seguido se escribe una sola vez
  if (ultimosAvisos.get(quien) === motivo) return
  ultimosAvisos.set(quien, motivo)
  console.warn(`${new Date().toLocaleTimeString()} ${quien}: ${motivo}`)
}

export function iniciarServidor(opciones: {
  carpetaPanel: string
  version: string
  equipo: Equipo
  vinculos: ReturnType<typeof iniciarVinculos>
  alCambiar: () => void
  /** un panel pidió un control de música (ya validado: solo acciones de la lista) */
  alControlarMusica: (accion: AccionMusica, posicion?: number) => void
  /** tocaron un botón del deck: se busca por id y se hace lo guardado en la PC */
  alTocarBoton: (id: string) => Promise<{ ok: boolean; error?: string }>
  /** el deck (sin acciones) para mandarle a cada panel que entra */
  deckVisible: () => DeckVisible
  /** descartar notificaciones o silenciar apps (ya validado) */
  alNotificacion: (accion: AccionNotificacion) => void
  /** un botón de OBS de la página Juego (ya validado); responde como un botón del deck */
  alObs: (accion: AccionObs) => Promise<{ ok: boolean; error?: string }>
  /** un botón de la tarjeta Discord (ya validado); responde como un botón del deck */
  alDiscord: (accion: AccionDiscord) => Promise<{ ok: boolean; error?: string }>
  /** elegir canciones en Metrolist (los pedidos ya validados) */
  metrolist: ReturnType<typeof iniciarMetrolist>
  /** la tablet como cámara: el modelo de quien la pidió (para encontrarla por USB) y qué cámara */
  alCamara: (modelo: string, activa: boolean, lado: 'frontal' | 'trasera') => void
  estadoCamara: () => EstadoCamara
  /** los chats de Claude, para leerlos en la tablet */
  alChats: () => Promise<ResumenChat[]>
  alChat: (id: string) => Promise<Chat | null>
  /** órdenes a Claude (solo se le habla desde una tablet que firmó) */
  ordenes: ReturnType<typeof iniciarOrdenes>
  alAudio: (accion: AccionAudio) => Promise<{ ok: boolean; error?: string }>
  /** id fijo de esta PC (va en el vínculo) */
  equipoId: string
  /** una tablet sin vínculo manda su sobre con el código; null si el código no sirve */
  alEmparejar: (sobre: Sobre) => Sobre | null | 'sin-codigo'
  /** por USB, una tablet pide un vínculo nuevo: ¿lo acepta la persona en la PC? */
  confirmarVinculo: (dispositivo: string) => Promise<boolean>
  /** eventos de las IAs (ya revisado que vienen de esta PC) */
  alClaude: (d: Record<string, unknown>) => void
  alLineaClaude: (d: Record<string, unknown>) => void
  alEventoIA: (d: Record<string, unknown>) => void
  /** lo actual de la IA, para cada panel que entra */
  estadoIA: () => { sesiones: SesionIA[]; uso: UsoIA | null }
  /** no se pudo escuchar en un puerto (lo tiene otro programa): la tablet no podrá entrar */
  alFallar: (motivo: string) => void
  /** solo los cambian las pruebas */
  puertos?: { red: number; usb: number }
}) {
  const puertos = opciones.puertos ?? { red: PUERTO, usb: PUERTO_USB }
  const carpeta = path.resolve(opciones.carpetaPanel)
  // solo los paneles ya aceptados (por USB, el navegador de la PC, o Wi-Fi con firma correcta)
  const paneles = new Map<WebSocket, Panel>()
  // lo último de la música: se le manda a cada panel que entra
  let musica: Musica = { activa: false }
  let portada: Extract<DeAgente, { tipo: 'portada' }> | null = null
  let audio: EstadoAudio | null = null
  let notificaciones: EstadoNotificaciones | null = null
  let letra: Letra | null = null
  let modo: { activo: string | null; noMolestar: boolean } = { activo: null, noMolestar: false }
  let juego: EstadoJuego | null = null
  let iconoJuego: Extract<DeAgente, { tipo: 'iconoJuego' }> | null = null
  let obs: EstadoObs = { conectado: false, motivo: 'Sin configurar', repeticion: false, grabando: false }
  let discord: EstadoDiscord = { conectado: false, motivo: 'Sin configurar', silenciado: false, ensordecido: false, canal: null }
  const iconosApps = new Map<string, string>()
  const fallos = new Map<string, { cuantos: number; hasta: number }>()

  const rutasIA: Record<string, (d: Record<string, unknown>) => void> = {
    '/claude': opciones.alClaude,
    '/claude/linea': opciones.alLineaClaude,
    '/ia/evento': opciones.alEventoIA,
  }
  const servidor = http.createServer((pedido, respuesta) => {
    let ruta: string
    try {
      ruta = new URL(pedido.url ?? '/', 'http://x').pathname
    } catch {
      // «//» no es una dirección: sin esto, cualquiera en la red podía tumbar el agente
      respuesta.writeHead(400).end()
      return
    }
    if (pedido.method === 'POST' && Object.hasOwn(rutasIA, ruta)) recibirEvento(pedido, respuesta, rutasIA[ruta])
    else servirArchivo(carpeta, pedido, respuesta)
  })
  const wss = new WebSocketServer({
    server: servidor,
    maxPayload: 64 * 1024,
    verifyClient: ({ origin, req }: { origin?: string; req: http.IncomingMessage }) => {
      const ip = req.socket.remoteAddress ?? ''
      const f = fallos.get(ip)
      if (f && f.cuantos >= FALLOS_MAXIMOS && Date.now() < f.hasta) {
        avisar(`Wi-Fi ${ip}`, `bloqueada ${Math.ceil((f.hasta - Date.now()) / 60_000)} min más por ${f.cuantos} fallos`)
        return false
      }
      // desde la red, solo la app de la tablet (el navegador de otra PC no tiene nada que hacer aquí)
      if (!esLocal(ip)) {
        if (origin !== ORIGEN_APP) avisar(`Wi-Fi ${ip}`, `origen no permitido: ${origin}`)
        return origin === ORIGEN_APP
      }
      return !origin || ORIGENES.has(origin)
    },
  })

  // USB: solo escucha en esta PC; lo que llega aquí viene del cable (adb reverse). El Origin se
  // revisa igual: así una página abierta en el navegador de la PC no puede hacerse pasar por la tablet.
  const servidorUsb = http.createServer((_, respuesta) => respuesta.writeHead(404).end())
  const wssUsb = new WebSocketServer({ server: servidorUsb, maxPayload: 64 * 1024, verifyClient: ({ origin }: { origin?: string }) => origin === ORIGEN_APP })

  // la tablet (USB o Wi-Fi) tiene su llave en cada conexión (ver cifrado.ts); el navegador de la PC, sin cifrar
  const sesiones = new Map<WebSocket, ReturnType<typeof crearSesion>>()

  /** Manda algo a un panel: cifrado si llegó por Wi-Fi. */
  const mandar = (ws: WebSocket, tipo: number, datos: string | Buffer) => {
    if (ws.readyState !== WebSocket.OPEN) return
    const sesion = sesiones.get(ws)
    if (sesion) ws.send(sesion.cifrar(tipo, datos))
    else ws.send(datos)
  }
  const enviar = (ws: WebSocket, m: DeAgente) => mandar(ws, TEXTO, JSON.stringify(m))

  const alConectar = (ws: WebSocket, pedido: http.IncomingMessage) => {
    const ip = pedido.socket.remoteAddress ?? ''
    const panel: Panel = {
      dispositivo: 'Panel',
      via: pedido.socket.localPort === puertos.usb ? 'usb' : esLocal(ip) ? 'navegador' : 'wifi',
      latencia: null,
      sonido: null,
      pantalla: null,
      esperaClave: true,
    }
    const quien = panel.via === 'usb' ? 'USB' : `Wi-Fi ${ip}`
    let aceptado = false
    /** el vínculo con el que firmó (USB o Wi-Fi) */
    let vinculoId: string | null = null
    const darVinculo = (v: Vinculo) =>
      enviar(ws, {
        tipo: 'vinculo',
        vinculo: { id: v.id, llave: v.llave, direcciones: direccionesLocales(), puerto: PUERTO, equipo: opciones.equipo.nombre, equipoId: opciones.equipoId },
      })

    /** Desde aquí recibe datos y puede mandar controles. */
    const aceptar = () => {
      aceptado = true
      paneles.set(ws, panel)
      opciones.alCambiar()
      enviar(ws, { tipo: 'hola', protocolo: PROTOCOLO, version: opciones.version, equipo: opciones.equipo })
      if (portada) enviar(ws, portada)
      enviar(ws, { tipo: 'musica', datos: musica })
      if (letra) enviar(ws, { tipo: 'letra', letra })
      enviar(ws, { tipo: 'deck', deck: opciones.deckVisible() })
      enviar(ws, { tipo: 'modo', ...modo })
      enviar(ws, { tipo: 'juego', juego })
      if (iconoJuego && iconoJuego.pid === juego?.pid) enviar(ws, iconoJuego)
      enviar(ws, { tipo: 'metrolist', metrolist: opciones.metrolist.estado() })
      enviar(ws, { tipo: 'obs', obs })
      enviar(ws, { tipo: 'discord', discord })
      enviar(ws, { tipo: 'camara', camara: opciones.estadoCamara() })
      if (audio) enviar(ws, { tipo: 'audio', estado: audio })
      for (const [app, icono] of iconosApps) enviar(ws, { tipo: 'iconoApp', app, icono })
      if (notificaciones) enviar(ws, { tipo: 'notificaciones', estado: notificaciones })
      const ia = opciones.estadoIA()
      enviar(ws, { tipo: 'ia', sesiones: ia.sesiones })
      if (ia.uso) enviar(ws, { tipo: 'usoIA', uso: ia.uso })
      if (panel.via !== 'navegador') enviar(ws, { tipo: 'ordenes', estado: opciones.ordenes.estado() })
    }

    // la tablet: primero el reto; si en 5 s no llega una firma correcta, se cierra
    const reto = crypto.randomBytes(32).toString('base64')
    let plazo: ReturnType<typeof setTimeout> | undefined
    if (panel.via === 'navegador') aceptar()
    else {
      enviar(ws, { tipo: 'reto', reto })
      plazo = setTimeout(() => {
        avisar(quien, 'no firmó el reto en 5 s')
        ws.close(CIERRE.sinFirma, 'sin firma')
      }, 5000)
    }
    /** Un intento fallido por Wi-Fi; por USB no se cuenta (la IP es la de esta PC: bloquearía también al navegador). */
    const fallo = () => {
      if (panel.via !== 'wifi') return ''
      const f = fallos.get(ip) ?? { cuantos: 0, hasta: 0 }
      f.cuantos++
      f.hasta = Date.now() + BLOQUEO_MS
      fallos.set(ip, f)
      return `; fallo ${f.cuantos}`
    }

    // ping cada 3 s: mide la ida y vuelta, y si no contesta en 10 s se da por perdido
    let ultimoPong = Date.now()
    const pings = new Map<number, number>()
    let siguiente = 1
    const latido = setInterval(() => {
      if (!aceptado) return
      if (Date.now() - ultimoPong > 10_000) {
        if (panel.via !== 'navegador') avisar(quien, 'no contestó el ping en 10 s')
        return ws.terminate()
      }
      const id = siguiente++
      pings.set(id, performance.now())
      enviar(ws, { tipo: 'ping', id })
    }, 3000)

    ws.on('message', (datos, binario) => {
      let texto: string
      const sesion = sesiones.get(ws)
      if (sesion) {
        // la tablet ya entró: todo tiene que venir cifrado con su llave; lo demás se ignora
        if (!binario) return
        const claro = sesion.descifrar(Buffer.isBuffer(datos) ? datos : Buffer.from(datos as ArrayBuffer))
        if (!claro || claro.tipo !== TEXTO) return
        texto = claro.datos.toString()
      } else {
        if (binario) return
        texto = datos.toString()
      }
      const m = leerMensaje<DePanel>(texto)
      if (!m) return

      if (!aceptado) {
        // sin vínculo, por Wi-Fi: vincular con el código que muestra la PC. Un sobre que no abre
        // cuenta como fallo (para la IP y para el código, que a los 5 deja de valer)
        if (m.tipo === 'emparejar' && panel.via === 'wifi') {
          clearTimeout(plazo)
          const respuesta = m.sobre && typeof m.sobre === 'object' ? opciones.alEmparejar(m.sobre) : null
          if (respuesta === 'sin-codigo') {
            // la PC no está mostrando un código: no es un intento de adivinarlo, no cuenta como fallo
            avisar(quien, 'quiso vincularse con código, pero la PC no muestra ninguno')
            ws.close(CIERRE.sinCodigo, 'sin código')
            return
          }
          if (!respuesta) {
            avisar(quien, `código incorrecto o vencido${fallo()}`)
            ws.close(CIERRE.codigoIncorrecto, 'código incorrecto o vencido')
            return
          }
          enviar(ws, { tipo: 'emparejado', sobre: respuesta })
          // listo: la tablet se vuelve a conectar, ya con su vínculo (reto y firma)
          setTimeout(() => ws.close(CIERRE.vinculada, 'vinculada'), 500)
          return
        }
        // por el cable, sin vínculo (o con uno que esta PC ya no tiene): uno nuevo, si la persona
        // lo acepta en la PC. Cualquier app de la tablet podría pedirlo; quien está frente a la PC decide
        if (m.tipo === 'vincular' && panel.via === 'usb') {
          clearTimeout(plazo)
          const nombre = String(m.dispositivo).slice(0, 60)
          void opciones.confirmarVinculo(nombre).then(si => {
            if (ws.readyState !== WebSocket.OPEN) return
            if (!si) {
              avisar(quien, `en la PC no se aceptó el vínculo de ${nombre}`)
              ws.close(CIERRE.vinculoRechazado, 'vínculo rechazado')
              return
            }
            darVinculo(opciones.vinculos.obtener(undefined, nombre))
            opciones.alCambiar()
            // la tablet se vuelve a conectar, ya con su vínculo (reto y firma)
            setTimeout(() => ws.close(CIERRE.vinculada, 'vinculada'), 500)
          })
          return
        }
        // antes de entrar, lo único que se escucha es la firma
        if (m.tipo !== 'respuesta') return
        const vinculo = opciones.vinculos.comprobar(String(m.id), reto, String(m.firma))
        if (!vinculo) {
          avisar(quien, `firma incorrecta del vínculo ${String(m.id).slice(0, 8)}… (${opciones.vinculos.existe(String(m.id)) ? 'la llave no coincide' : 'ese vínculo no existe en esta PC'}${fallo()})`)
          ws.close(CIERRE.firmaIncorrecta, 'firma incorrecta')
          return
        }
        clearTimeout(plazo)
        if (panel.via === 'wifi') fallos.delete(ip)
        avisar(quien, `entró ${vinculo.nombre} (vínculo ${vinculo.id.slice(0, 8)}…)`)
        vinculoId = vinculo.id
        panel.dispositivo = vinculo.nombre
        // desde aquí, todo cifrado con la llave de esta conexión
        sesiones.set(ws, crearSesion(vinculo.llave, reto))
        aceptar()
        return
      }

      if (m.tipo === 'hola') {
        panel.dispositivo = String(m.dispositivo).slice(0, 60)
        if (m.protocolo !== PROTOCOLO) console.warn(`Panel con otro protocolo (${m.protocolo}); este agente usa ${PROTOCOLO}`)
        opciones.alCambiar()
      } else if (m.tipo === 'pong') {
        ultimoPong = Date.now()
        const enviado = pings.get(m.id)
        pings.delete(m.id)
        if (enviado !== undefined) {
          panel.latencia = Math.round(performance.now() - enviado)
          enviar(ws, { tipo: 'latencia', ms: panel.latencia })
        }
      } else if (m.tipo === 'musica') {
        // solo acciones conocidas, y la posición tiene que ser un número razonable
        if (!(ACCIONES_MUSICA as readonly string[]).includes(m.accion)) return
        const posicion = typeof m.posicion === 'number' && Number.isFinite(m.posicion) && m.posicion >= 0 ? m.posicion : undefined
        opciones.alControlarMusica(m.accion, posicion)
      } else if (m.tipo === 'deck') {
        // solo un id: qué hace ese botón lo sabe la PC
        const id = String(m.id).slice(0, 100)
        void opciones.alTocarBoton(id).then(r => enviar(ws, { tipo: 'deckHecho', id, ...r }))
      } else if (m.tipo === 'audio') {
        if (!(ACCIONES_AUDIO as readonly string[]).includes(m.accion)) return
        const id = `audio:${m.accion}`
        void opciones.alAudio(m.accion).then(r => enviar(ws, { tipo: 'deckHecho', id, ...r }))
      } else if (m.tipo === 'obs') {
        // solo las acciones de la lista; la respuesta llega como la de un botón con id «obs:<acción>»
        if (!(ACCIONES_OBS as readonly string[]).includes(m.accion)) return
        const id = `obs:${m.accion}`
        void opciones.alObs(m.accion).then(r => enviar(ws, { tipo: 'deckHecho', id, ...r }))
      } else if (m.tipo === 'discord') {
        if (!(ACCIONES_DISCORD as readonly string[]).includes(m.accion)) return
        const id = `discord:${m.accion}`
        void opciones.alDiscord(m.accion).then(r => enviar(ws, { tipo: 'deckHecho', id, ...r }))
      } else if (m.tipo === 'metrolist') {
        const hacer = (id: string, tarea: Promise<unknown>) =>
          void tarea.then(
            () => enviar(ws, { tipo: 'deckHecho', id, ok: true }),
            e => enviar(ws, { tipo: 'deckHecho', id, ok: false, error: e.message }),
          )
        if (m.accion === 'listas')
          void opciones.metrolist.listas().then(
            listas => enviar(ws, { tipo: 'listasMusica', listas }),
            e => enviar(ws, { tipo: 'listasMusica', listas: [], error: e.message }),
          )
        else if ((m.accion === 'lista' || m.accion === 'buscar') && typeof m.de === 'string' && m.de.trim()) {
          const de = m.de.slice(0, 200)
          void opciones.metrolist[m.accion](de).then(
            canciones => enviar(ws, { tipo: 'canciones', de, canciones }),
            e => enviar(ws, { tipo: 'canciones', de, canciones: [], error: e.message }),
          )
        } else if (m.accion === 'poner' && Array.isArray(m.ids)) {
          // ids de YouTube y nada más
          const ids = m.ids.filter(x => typeof x === 'string' && /^[\w-]{6,40}$/.test(x)).slice(0, 300)
          if (ids.length) hacer('metrolist:poner', opciones.metrolist.poner(ids))
        } else if (m.accion === 'gusta') hacer('metrolist:gusta', opciones.metrolist.meGusta())
      } else if (m.tipo === 'camara') {
        // prender una cámara: solo la tablet que firmó
        if (panel.via === 'navegador') return
        opciones.alCamara(panel.dispositivo, m.activa === true, m.lado === 'trasera' ? 'trasera' : 'frontal')
      } else if (m.tipo === 'chats') {
        void opciones.alChats().then(
          chats => enviar(ws, { tipo: 'chats', chats }),
          e => console.warn('Chats:', e),
        )
      } else if (m.tipo === 'chat') {
        const id = m.id
        if (typeof id !== 'string') return
        void opciones.alChat(id).then(
          chat => enviar(ws, { tipo: 'chat', id, chat }),
          e => console.warn('Chats:', e),
        )
      } else if (m.tipo === 'orden' || m.tipo === 'permiso' || m.tipo === 'pararOrden') {
        // Claude en la PC: solo la tablet que firmó. El navegador entra sin firma, así que no
        if (panel.via === 'navegador') return
        if (m.tipo === 'permiso') {
          if (typeof m.id === 'string') opciones.ordenes.responder(m.id, m.permitir === true)
        } else if (m.tipo === 'pararOrden') opciones.ordenes.parar()
        else if (typeof m.texto === 'string') {
          console.log(`${new Date().toLocaleTimeString()} ${panel.dispositivo}: orden para Claude`)
          void opciones.ordenes.mandar(m.texto, {
            chat: typeof m.chat === 'string' ? m.chat : undefined,
            carpeta: typeof m.carpeta === 'string' ? m.carpeta : undefined,
          })
        }
      } else if (m.tipo === 'notificacion') {
        // solo estas acciones, con datos de la forma correcta
        if (m.accion === 'descartar' && Number.isInteger(m.id)) opciones.alNotificacion({ accion: 'descartar', id: m.id })
        else if (m.accion === 'descartarTodas') opciones.alNotificacion({ accion: 'descartarTodas' })
        else if (m.accion === 'silenciarApp' && typeof m.app === 'string') opciones.alNotificacion({ accion: 'silenciarApp', app: m.app, nombre: String(m.nombre ?? '') })
        else if (m.accion === 'mostrarApp' && typeof m.app === 'string') opciones.alNotificacion({ accion: 'mostrarApp', app: m.app })
      } else if (m.tipo === 'pantalla') {
        // el navegador de esta PC no: se vería a sí mismo dentro de sí mismo
        panel.pantalla = m.activo === true && panel.via !== 'navegador' ? ajustesDePantalla(m.ajustes) : null
        panel.esperaClave = true
        opciones.alCambiar()
      } else if (m.tipo === 'pantallaEco') {
        if (!Number.isFinite(m.t)) return
        // ida (agente → tablet → dibujado) + vuelta del eco; la vuelta se resta con la mitad del ping
        const ida = ((Math.round(performance.now()) - m.t) >>> 0) - (panel.latencia ?? 0) / 2
        if (ida >= 0 && ida < 10_000) enviar(ws, { tipo: 'pantallaRetraso', ms: Math.round(ida) })
      } else if (m.tipo === 'sonido') {
        // el navegador de esta PC no: tocaría el sonido que se está capturando y haría eco sin fin
        panel.sonido = m.activo === true && panel.via !== 'navegador' ? (m.fuente === 'musica' ? 'musica' : 'todo') : null
        opciones.alCambiar()
      } else if (m.tipo === 'vincular') {
        // ya dentro por el cable: renueva el vínculo con el que firmó (con las IPs de ahora). Nunca
        // por la red, y nunca otro vínculo que el suyo
        if (panel.via !== 'usb' || !vinculoId) return
        darVinculo(opciones.vinculos.obtener(vinculoId, String(m.dispositivo).slice(0, 60)))
        opciones.alCambiar()
      }
    })
    ws.on('close', () => {
      clearInterval(latido)
      clearTimeout(plazo)
      paneles.delete(ws)
      sesiones.delete(ws)
      opciones.alCambiar()
    })
    ws.on('error', () => ws.terminate())
  }
  wss.on('connection', alConectar)
  wssUsb.on('connection', alConectar)

  // ws repite aquí los errores de su servidor http (si nadie los escucha, tumban el agente)
  const fallar = (e: NodeJS.ErrnoException) => {
    console.error('Servidor:', e)
    opciones.alFallar(e.code === 'EADDRINUSE' ? `Otro programa usa el puerto ${(e as { port?: number }).port}. Ciérralo y vuelve a abrir Mirador.` : e.message)
  }
  wss.on('error', fallar)
  wssUsb.on('error', fallar)
  // en todas las interfaces: la tablet puede llegar por Wi-Fi (con firma)
  servidor.listen(puertos.red, '0.0.0.0')
  servidorUsb.listen(puertos.usb, '127.0.0.1')

  const aTodos = (texto: string) => {
    for (const ws of paneles.keys()) mandar(ws, TEXTO, texto)
  }

  return {
    paneles: () => [...paneles.values()],
    enviarSistema(datos: Sistema) {
      aTodos(JSON.stringify({ tipo: 'sistema', datos } satisfies DeAgente))
    },
    enviarMusica(datos: Musica) {
      musica = datos
      aTodos(JSON.stringify({ tipo: 'musica', datos } satisfies DeAgente))
    },
    enviarPortada(p: { id: string; mime: string; datos: string }) {
      portada = { tipo: 'portada', ...p }
      aTodos(JSON.stringify(portada))
    },
    /** el espectro, 60 por segundo: binario y sin esperar (si un panel va lento, se salta cuadros) */
    enviarEspectro(cuadro: Buffer) {
      for (const ws of paneles.keys()) if (ws.bufferedAmount < 64 * 1024) mandar(ws, BINARIO, cuadro)
    },
    /**
     * Un cuadro de la pantalla, solo a quien la pidió. Si un panel va atrasado (más de 1 MB sin
     * salir), se le saltan cuadros hasta el próximo clave: sin él no podría seguir decodificando.
     */
    enviarPantalla(cuadro: Buffer, clave: boolean) {
      let paquete: Buffer | null = null
      for (const [ws, p] of paneles) {
        if (!p.pantalla) continue
        if (ws.bufferedAmount > 1024 * 1024) p.esperaClave = true
        else if (clave) p.esperaClave = false
        if (p.esperaClave) continue
        if (!paquete) {
          paquete = Buffer.alloc(6 + cuadro.length)
          paquete[0] = PANTALLA
          paquete[1] = clave ? 1 : 0
          paquete.writeUInt32BE(Math.round(performance.now()) >>> 0, 2)
          cuadro.copy(paquete, 6)
        }
        mandar(ws, BINARIO, paquete)
      }
    },
    /** el sonido, solo a quien lo pidió; si un panel va atrasado se saltan paquetes (la tablet lo aguanta) */
    enviarSonido(paquete: Buffer) {
      for (const [ws, p] of paneles) if (p.sonido !== null && ws.bufferedAmount < 64 * 1024) mandar(ws, BINARIO, paquete)
    },
    enviarLetra(l: Letra) {
      letra = l
      aTodos(JSON.stringify({ tipo: 'letra', letra: l } satisfies DeAgente))
    },
    enviarJuego(j: EstadoJuego | null) {
      juego = j
      aTodos(JSON.stringify({ tipo: 'juego', juego: j } satisfies DeAgente))
    },
    enviarIconoJuego(pid: number, icono: string) {
      iconoJuego = { tipo: 'iconoJuego', pid, icono }
      aTodos(JSON.stringify(iconoJuego))
    },
    enviarMetrolist(metrolist: EstadoMetrolist) {
      aTodos(JSON.stringify({ tipo: 'metrolist', metrolist } satisfies DeAgente))
    },
    enviarObs(o: EstadoObs) {
      obs = o
      aTodos(JSON.stringify({ tipo: 'obs', obs: o } satisfies DeAgente))
    },
    enviarDiscord(d: EstadoDiscord) {
      discord = d
      aTodos(JSON.stringify({ tipo: 'discord', discord: d } satisfies DeAgente))
    },
    enviarCamara(camara: EstadoCamara) {
      aTodos(JSON.stringify({ tipo: 'camara', camara } satisfies DeAgente))
    },
    enviarModo(activo: string | null, noMolestar: boolean) {
      modo = { activo, noMolestar }
      aTodos(JSON.stringify({ tipo: 'modo', ...modo } satisfies DeAgente))
    },
    enviarDeck(deck: DeckVisible) {
      aTodos(JSON.stringify({ tipo: 'deck', deck } satisfies DeAgente))
    },
    enviarAudio(estado: EstadoAudio) {
      audio = estado
      aTodos(JSON.stringify({ tipo: 'audio', estado } satisfies DeAgente))
    },
    enviarNotificaciones(estado: EstadoNotificaciones) {
      notificaciones = estado
      aTodos(JSON.stringify({ tipo: 'notificaciones', estado } satisfies DeAgente))
    },
    enviarIconoApp(app: string, icono: string) {
      iconosApps.set(app, icono)
      aTodos(JSON.stringify({ tipo: 'iconoApp', app, icono } satisfies DeAgente))
    },
    enviarIA(sesiones: SesionIA[]) {
      aTodos(JSON.stringify({ tipo: 'ia', sesiones } satisfies DeAgente))
    },
    enviarAvisoIA(aviso: AvisoIA) {
      aTodos(JSON.stringify({ tipo: 'avisoIA', aviso } satisfies DeAgente))
    },
    enviarOrdenes(estado: EstadoOrdenes) {
      for (const [ws, p] of paneles) if (p.via !== 'navegador') enviar(ws, { tipo: 'ordenes', estado })
    },
    enviarUsoIA(uso: UsoIA) {
      aTodos(JSON.stringify({ tipo: 'usoIA', uso } satisfies DeAgente))
    },
    /**
     * Quita los bloqueos por intentos fallidos. Se llama al abrir «Vincular por Wi-Fi» en la PC:
     * quien está ahí es el dueño. Pasó: la tablet acumuló 10 fallos, su IP quedó bloqueada
     * 10 minutos y el vínculo con código tampoco entraba, sin ningún aviso.
     */
    perdonar() {
      if (fallos.size > 0) console.warn(`${new Date().toLocaleTimeString()} Wi-Fi: se quitan los bloqueos de ${[...fallos.keys()].join(', ')}`)
      fallos.clear()
      ultimosAvisos.clear()
    },
    /** Cierra las conexiones de la tablet, por USB o Wi-Fi (al olvidar los vínculos). */
    cerrarTablets() {
      for (const [ws, p] of paneles) if (p.via !== 'navegador') ws.close(CIERRE.vinculoOlvidado, 'vínculo olvidado')
    },
    cerrar() {
      for (const ws of paneles.keys()) ws.terminate()
      wss.close()
      wssUsb.close()
      servidor.close()
      servidorUsb.close()
    },
  }
}
