/**
 * Servidor del agente en el puerto 47200, solo en 127.0.0.1 (nadie de la red puede entrar).
 * - WebSocket: los paneles se conectan aquí. La tablet llega por USB gracias a `adb reverse`,
 *   que hace que su «localhost:47200» sea el de la PC.
 * - HTTP: sirve el panel compilado (dist/) para verlo también en el navegador de la PC.
 *
 * El Wi-Fi llega en la fase 6, con vínculo por código y mensajes cifrados.
 */
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'
import { CSP } from '../shared/csp.js'
import {
  ACCIONES_MUSICA,
  leerMensaje,
  PROTOCOLO,
  PUERTO,
  type AccionMusica,
  type DeAgente,
  type DePanel,
  type Equipo,
  type Musica,
  type Sistema,
} from '../shared/protocolo.js'

export interface Panel {
  dispositivo: string
  via: 'usb' | 'navegador'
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

export function iniciarServidor(opciones: {
  carpetaPanel: string
  version: string
  equipo: Equipo
  alCambiar: () => void
  /** un panel pidió un control de música (ya validado: solo acciones de la lista) */
  alControlarMusica: (accion: AccionMusica, posicion?: number) => void
}) {
  const carpeta = path.resolve(opciones.carpetaPanel)
  const paneles = new Map<WebSocket, Panel>()
  // lo último de la música: se le manda a cada panel que se conecta
  let musica: Musica = { activa: false }
  let portada: Extract<DeAgente, { tipo: 'portada' }> | null = null

  const servidor = http.createServer((pedido, respuesta) => servirArchivo(carpeta, pedido, respuesta))
  const wss = new WebSocketServer({
    server: servidor,
    maxPayload: 64 * 1024,
    verifyClient: ({ origin }: { origin?: string }) => !origin || ORIGENES.has(origin),
  })

  const enviar = (ws: WebSocket, m: DeAgente) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m))
  }

  wss.on('connection', (ws, pedido) => {
    const panel: Panel = {
      dispositivo: 'Panel',
      via: pedido.headers.origin === ORIGEN_APP ? 'usb' : 'navegador',
      latencia: null,
    }
    paneles.set(ws, panel)
    opciones.alCambiar()
    enviar(ws, { tipo: 'hola', protocolo: PROTOCOLO, version: opciones.version, equipo: opciones.equipo })
    if (portada) enviar(ws, portada)
    enviar(ws, { tipo: 'musica', datos: musica })

    // ping cada 3 s: mide la ida y vuelta, y si no contesta en 10 s se da por perdido
    let ultimoPong = Date.now()
    const pings = new Map<number, number>()
    let siguiente = 1
    const latido = setInterval(() => {
      if (Date.now() - ultimoPong > 10_000) return ws.terminate()
      const id = siguiente++
      pings.set(id, performance.now())
      enviar(ws, { tipo: 'ping', id })
    }, 3000)

    ws.on('message', (datos, binario) => {
      if (binario) return
      const m = leerMensaje<DePanel>(datos.toString())
      if (!m) return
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
      }
    })
    ws.on('close', () => {
      clearInterval(latido)
      paneles.delete(ws)
      opciones.alCambiar()
    })
    ws.on('error', () => ws.terminate())
  })

  servidor.on('error', e => console.error('Servidor:', e))
  servidor.listen(PUERTO, '127.0.0.1')

  return {
    paneles: () => [...paneles.values()],
    enviarSistema(datos: Sistema) {
      const texto = JSON.stringify({ tipo: 'sistema', datos } satisfies DeAgente)
      for (const ws of paneles.keys()) if (ws.readyState === WebSocket.OPEN) ws.send(texto)
    },
    enviarMusica(datos: Musica) {
      musica = datos
      const texto = JSON.stringify({ tipo: 'musica', datos } satisfies DeAgente)
      for (const ws of paneles.keys()) if (ws.readyState === WebSocket.OPEN) ws.send(texto)
    },
    enviarPortada(p: { id: string; mime: string; datos: string }) {
      portada = { tipo: 'portada', ...p }
      const texto = JSON.stringify(portada)
      for (const ws of paneles.keys()) if (ws.readyState === WebSocket.OPEN) ws.send(texto)
    },
    /** el espectro, 60 por segundo: binario y sin esperar (si un panel va lento, se salta cuadros) */
    enviarEspectro(cuadro: Buffer) {
      for (const ws of paneles.keys()) if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 64 * 1024) ws.send(cuadro)
    },
    cerrar() {
      for (const ws of paneles.keys()) ws.terminate()
      wss.close()
      servidor.close()
    },
  }
}
