/**
 * Servidor del agente en el puerto 47200.
 * - WebSocket: los paneles se conectan aquí.
 *   · Por USB: `adb reverse` hace que el «localhost:47200» de la tablet sea el de la PC. Es de
 *     confianza (hace falta el cable y la depuración USB), y por ahí la tablet pide su vínculo.
 *   · Por Wi-Fi: desde la red local. Antes de ver nada, la tablet tiene que firmar un reto con la
 *     llave de su vínculo (ver vinculos.ts). Sin firma, no recibe datos ni puede mandar controles.
 * - HTTP: sirve el panel compilado (dist/) solo a esta misma PC, para verlo en su navegador.
 *   Y recibe los eventos de las IAs (fase 7): POST /claude (hooks de Claude Code), /claude/linea
 *   (su línea de estado) y /ia/evento (otras IAs). También solo desde esta PC (ver recibirEvento).
 *
 *     Después de la firma, todo va cifrado con una llave propia de esa conexión (cifrado.ts).
 *
 * La tablet se vincula por USB o con un código (fase 6).
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'
import { CSP } from '../shared/csp.js'
import {
  ACCIONES_MUSICA,
  leerMensaje,
  type AccionNotificacion,
  type AvisoIA,
  type EstadoNotificaciones,
  type EstadoJuego,
  type EstadoObs,
  ACCIONES_OBS,
  type AccionObs,
  type Letra,
  PROTOCOLO,
  PUERTO,
  type AccionMusica,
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
import { direccionesLocales, type iniciarVinculos } from './vinculos.js'

export interface Panel {
  dispositivo: string
  via: 'usb' | 'navegador' | 'wifi'
  /** ida y vuelta del último ping, en ms */
  latencia: number | null
}

/**
 * Quién puede conectarse. Una página cualquiera abierta en el navegador de la PC también podría
 * abrir ws://localhost:47200 (los WebSocket no tienen la protección CORS), así que se revisa
 * de dónde viene: la app de la tablet (Capacitor sirve desde http://localhost), Vite en
 * desarrollo y el propio panel servido por el agente.
 */
const ORIGEN_APP = 'http://localhost'
const ORIGENES = new Set([
  ORIGEN_APP,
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
  const ruta = decodeURIComponent(new URL(pedido.url ?? '/', 'http://x').pathname)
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
  /** id fijo de esta PC (va en el vínculo) */
  equipoId: string
  /** una tablet sin vínculo manda su sobre con el código; null si el código no sirve */
  alEmparejar: (sobre: Sobre) => Sobre | null
  /** eventos de las IAs (ya revisado que vienen de esta PC) */
  alClaude: (d: Record<string, unknown>) => void
  alLineaClaude: (d: Record<string, unknown>) => void
  alEventoIA: (d: Record<string, unknown>) => void
  /** lo actual de la IA, para cada panel que entra */
  estadoIA: () => { sesiones: SesionIA[]; uso: UsoIA | null }
}) {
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
  let obs: EstadoObs = { conectado: false, motivo: 'Sin configurar', repeticion: false, grabando: false }
  const iconosApps = new Map<string, string>()
  const fallos = new Map<string, { cuantos: number; hasta: number }>()

  const rutasIA: Record<string, (d: Record<string, unknown>) => void> = {
    '/claude': opciones.alClaude,
    '/claude/linea': opciones.alLineaClaude,
    '/ia/evento': opciones.alEventoIA,
  }
  const servidor = http.createServer((pedido, respuesta) => {
    const ruta = new URL(pedido.url ?? '/', 'http://x').pathname
    if (pedido.method === 'POST' && Object.hasOwn(rutasIA, ruta)) recibirEvento(pedido, respuesta, rutasIA[ruta])
    else servirArchivo(carpeta, pedido, respuesta)
  })
  const wss = new WebSocketServer({
    server: servidor,
    maxPayload: 64 * 1024,
    verifyClient: ({ origin, req }: { origin?: string; req: http.IncomingMessage }) => {
      const ip = req.socket.remoteAddress ?? ''
      const f = fallos.get(ip)
      if (f && f.cuantos >= FALLOS_MAXIMOS && Date.now() < f.hasta) return false
      // desde la red, solo la app de la tablet (el navegador de otra PC no tiene nada que hacer aquí)
      if (!esLocal(ip)) return origin === ORIGEN_APP
      return !origin || ORIGENES.has(origin)
    },
  })

  // por Wi-Fi, cada conexión tiene su llave (ver cifrado.ts); por USB y en la PC, sin cifrar
  const sesiones = new Map<WebSocket, ReturnType<typeof crearSesion>>()

  /** Manda algo a un panel: cifrado si llegó por Wi-Fi. */
  const mandar = (ws: WebSocket, tipo: number, datos: string | Buffer) => {
    if (ws.readyState !== WebSocket.OPEN) return
    const sesion = sesiones.get(ws)
    if (sesion) ws.send(sesion.cifrar(tipo, datos))
    else ws.send(datos)
  }
  const enviar = (ws: WebSocket, m: DeAgente) => mandar(ws, TEXTO, JSON.stringify(m))

  wss.on('connection', (ws, pedido) => {
    const ip = pedido.socket.remoteAddress ?? ''
    const local = esLocal(ip)
    const panel: Panel = {
      dispositivo: 'Panel',
      via: !local ? 'wifi' : pedido.headers.origin === ORIGEN_APP ? 'usb' : 'navegador',
      latencia: null,
    }
    let aceptado = false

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
      enviar(ws, { tipo: 'obs', obs })
      if (audio) enviar(ws, { tipo: 'audio', estado: audio })
      for (const [app, icono] of iconosApps) enviar(ws, { tipo: 'iconoApp', app, icono })
      if (notificaciones) enviar(ws, { tipo: 'notificaciones', estado: notificaciones })
      const ia = opciones.estadoIA()
      enviar(ws, { tipo: 'ia', sesiones: ia.sesiones })
      if (ia.uso) enviar(ws, { tipo: 'usoIA', uso: ia.uso })
    }

    // por Wi-Fi: primero el reto; si en 5 s no llega una firma correcta, se cierra
    const reto = crypto.randomBytes(32).toString('base64')
    let plazo: ReturnType<typeof setTimeout> | undefined
    if (local) aceptar()
    else {
      enviar(ws, { tipo: 'reto', reto })
      plazo = setTimeout(() => ws.close(4001, 'sin firma'), 5000)
    }

    // ping cada 3 s: mide la ida y vuelta, y si no contesta en 10 s se da por perdido
    let ultimoPong = Date.now()
    const pings = new Map<number, number>()
    let siguiente = 1
    const latido = setInterval(() => {
      if (!aceptado) return
      if (Date.now() - ultimoPong > 10_000) return ws.terminate()
      const id = siguiente++
      pings.set(id, performance.now())
      enviar(ws, { tipo: 'ping', id })
    }, 3000)

    ws.on('message', (datos, binario) => {
      let texto: string
      const sesion = sesiones.get(ws)
      if (sesion) {
        // ya entró por Wi-Fi: todo tiene que venir cifrado con su llave; lo demás se ignora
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
        if (m.tipo === 'emparejar' && !local) {
          clearTimeout(plazo)
          const respuesta = m.sobre && typeof m.sobre === 'object' ? opciones.alEmparejar(m.sobre) : null
          if (!respuesta) {
            const f = fallos.get(ip) ?? { cuantos: 0, hasta: 0 }
            f.cuantos++
            f.hasta = Date.now() + BLOQUEO_MS
            fallos.set(ip, f)
            ws.close(4005, 'código incorrecto o vencido')
            return
          }
          enviar(ws, { tipo: 'emparejado', sobre: respuesta })
          // listo: la tablet se vuelve a conectar, ya con su vínculo (reto y firma)
          setTimeout(() => ws.close(4010, 'vinculada'), 500)
          return
        }
        // antes de entrar, lo único que se escucha es la firma
        if (m.tipo !== 'respuesta') return
        const vinculo = opciones.vinculos.comprobar(String(m.id), reto, String(m.firma))
        if (!vinculo) {
          const f = fallos.get(ip) ?? { cuantos: 0, hasta: 0 }
          f.cuantos++
          f.hasta = Date.now() + BLOQUEO_MS
          fallos.set(ip, f)
          ws.close(4003, 'firma incorrecta')
          return
        }
        clearTimeout(plazo)
        fallos.delete(ip)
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
      } else if (m.tipo === 'obs') {
        // solo las acciones de la lista; la respuesta llega como la de un botón con id «obs:<acción>»
        if (!(ACCIONES_OBS as readonly string[]).includes(m.accion)) return
        const id = `obs:${m.accion}`
        void opciones.alObs(m.accion).then(r => enviar(ws, { tipo: 'deckHecho', id, ...r }))
      } else if (m.tipo === 'notificacion') {
        // solo estas acciones, con datos de la forma correcta
        if (m.accion === 'descartar' && Number.isInteger(m.id)) opciones.alNotificacion({ accion: 'descartar', id: m.id })
        else if (m.accion === 'descartarTodas') opciones.alNotificacion({ accion: 'descartarTodas' })
        else if (m.accion === 'silenciarApp' && typeof m.app === 'string') opciones.alNotificacion({ accion: 'silenciarApp', app: m.app, nombre: String(m.nombre ?? '') })
        else if (m.accion === 'mostrarApp' && typeof m.app === 'string') opciones.alNotificacion({ accion: 'mostrarApp', app: m.app })
      } else if (m.tipo === 'vincular') {
        // el vínculo solo se da por el cable (la app de la tablet por USB), nunca por la red
        if (panel.via !== 'usb') return
        const v = opciones.vinculos.obtener(typeof m.id === 'string' ? m.id : undefined, String(m.dispositivo).slice(0, 60))
        enviar(ws, {
          tipo: 'vinculo',
          vinculo: { id: v.id, llave: v.llave, direcciones: direccionesLocales(), puerto: PUERTO, equipo: opciones.equipo.nombre, equipoId: opciones.equipoId },
        })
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
  })

  servidor.on('error', e => console.error('Servidor:', e))
  // en todas las interfaces: la tablet puede llegar por Wi-Fi (con firma)
  servidor.listen(PUERTO, '0.0.0.0')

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
    enviarLetra(l: Letra) {
      letra = l
      aTodos(JSON.stringify({ tipo: 'letra', letra: l } satisfies DeAgente))
    },
    enviarJuego(j: EstadoJuego | null) {
      juego = j
      aTodos(JSON.stringify({ tipo: 'juego', juego: j } satisfies DeAgente))
    },
    enviarObs(o: EstadoObs) {
      obs = o
      aTodos(JSON.stringify({ tipo: 'obs', obs: o } satisfies DeAgente))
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
    enviarUsoIA(uso: UsoIA) {
      aTodos(JSON.stringify({ tipo: 'usoIA', uso } satisfies DeAgente))
    },
    /** Cierra las conexiones por Wi-Fi (al olvidar los vínculos). */
    cerrarWifi() {
      for (const [ws, p] of paneles) if (p.via === 'wifi') ws.close(4004, 'vínculo olvidado')
    },
    cerrar() {
      for (const ws of paneles.keys()) ws.terminate()
      wss.close()
      servidor.close()
    },
  }
}
