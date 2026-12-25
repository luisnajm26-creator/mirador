/**
 * Abre el ayudante (C#, sin administrador) como proceso hijo y habla con él por su entrada y
 * salida estándar, una línea JSON por mensaje. Si se cae, lo vuelve a abrir.
 * - Avisos que manda solo: música, portada, espectro, estado del audio.
 * - Pedidos con respuesta (por id): teclas, volumen, micrófono → `hecho`; ícono → `icono`.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import readline from 'node:readline'
import { BANDAS, ESPECTRO, SONIDO, type AccionMusica, type FuenteSonido, type EstadoAudio, type Musica, type Notificacion } from '../shared/protocolo.js'

export interface EventosAyudante {
  musica(m: Musica): void
  portada(p: { id: string; mime: string; datos: string }): void
  /** ya armado en el formato binario del protocolo (131 bytes) */
  espectro(cuadro: Buffer): void
  /** el sonido de la PC, ya armado en el formato binario del protocolo (ver SONIDO) */
  sonido(paquete: Buffer): void
  audio(estado: EstadoAudio): void
  notificaciones(permitido: boolean, lista: Notificacion[]): void
  iconoApp(app: string, icono: string): void
  /** el juego que se está jugando (o null): lo detecta el ayudante cada 2 s */
  juego(j: JuegoDetectado | null): void
  /** ping a internet en ms (null: no respondió); solo mientras se pidió con ping(true) */
  ping(ms: number | null): void
}

export interface JuegoDetectado {
  pid: number
  nombre: string
  proceso: string
  /** si su ventana está delante ahora */
  primerPlano: boolean
  /** su .exe, para sacarle el ícono (no sale de la PC) */
  ruta?: string
}

/** Lo que tarda como mucho un pedido (un ícono de un programa grande puede tardar un poco). */
const PLAZO_MS = 8000
/** Si Windows no lo deja abrir (antivirus), cada cuánto se vuelve a probar. */
const REINTENTO_MS = 30_000

/** `exe`: la ruta de MiradorAyudante.exe (ver `programas` en main.ts). */
/** Lo que devuelve `sistema()`: null en lo que no se pudo leer (por ejemplo, un monitor sin DDC/CI). */
export interface EstadoSistema {
  salidas: { id: string; nombre: string; predeterminada: boolean }[]
  salida: string | null
  volumen: number | null
  brillo: number | null
  noMolestar: boolean | null
}

export function iniciarAyudante(exe: string, eventos: EventosAyudante) {
  let hijo: ChildProcess | null = null
  let cerrando = false
  let espectroActivo = false
  let sonido: FuenteSonido | null = null
  let pingActivo = false
  // pedidos esperando respuesta, por id
  const pendientes = new Map<string, (m: Record<string, unknown>) => void>()

  const enviar = (m: object) => {
    if (hijo?.stdin?.writable) hijo.stdin.write(JSON.stringify(m) + '\n')
  }

  function abrir() {
    if (cerrando || !fs.existsSync(exe)) return
    // si Windows no lo deja abrir, spawn lanza el error aquí mismo o lo avisa después con «error»
    const noAbrio = (e: unknown) => {
      hijo = null
      console.error('No se pudo abrir el ayudante (música, volumen, notificaciones):', e)
      setTimeout(abrir, REINTENTO_MS)
    }
    try {
      hijo = spawn(exe, [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    } catch (e) {
      return noAbrio(e)
    }
    const { pid } = hijo
    hijo.on('error', e => pid === undefined && noAbrio(e))
    hijo.stdin!.on('error', () => {}) // se cerró antes de leernos: lo atiende «exit»
    // como el agente (ver main.ts): el espectro y el sonido no se cortan con la PC al 100 %
    try {
      if (hijo.pid) os.setPriority(hijo.pid, os.constants.priority.PRIORITY_ABOVE_NORMAL)
    } catch {
      // se queda en normal
    }
    readline.createInterface({ input: hijo.stdout! }).on('line', linea => {
      let m: { tipo?: string; id?: string; [k: string]: unknown }
      try {
        m = JSON.parse(linea)
      } catch {
        return
      }
      if ((m.tipo === 'hecho' || m.tipo === 'icono') && m.id) {
        pendientes.get(m.id)?.(m)
        pendientes.delete(m.id)
      } else if (m.tipo === 'musica') {
        const { tipo: _tipo, ...datos } = m
        eventos.musica(datos as unknown as Musica)
      } else if (m.tipo === 'portada') {
        eventos.portada(m as unknown as { id: string; mime: string; datos: string })
      } else if (m.tipo === 'audio') {
        eventos.audio(m.estado as EstadoAudio)
      } else if (m.tipo === 'notificaciones') {
        eventos.notificaciones(m.permitido !== false, Array.isArray(m.lista) ? (m.lista as Notificacion[]) : [])
      } else if (m.tipo === 'juego') {
        eventos.juego((m.juego as JuegoDetectado | null) ?? null)
      } else if (m.tipo === 'ping') {
        eventos.ping(typeof m.ms === 'number' ? m.ms : null)
      } else if (m.tipo === 'iconoApp' && typeof m.app === 'string' && typeof m.icono === 'string') {
        eventos.iconoApp(m.app, m.icono)
      } else if (m.tipo === 'espectro') {
        const izquierda = Buffer.from(String(m.izquierda), 'base64')
        const derecha = Buffer.from(String(m.derecha), 'base64')
        const nivel = m.nivel as [number, number]
        if (izquierda.length !== BANDAS || derecha.length !== BANDAS) return
        const cuadro = Buffer.alloc(1 + 2 * BANDAS + 2)
        cuadro[0] = ESPECTRO
        izquierda.copy(cuadro, 1)
        derecha.copy(cuadro, 1 + BANDAS)
        cuadro[1 + 2 * BANDAS] = nivel[0]
        cuadro[2 + 2 * BANDAS] = nivel[1]
        eventos.espectro(cuadro)
      } else if (m.tipo === 'sonido' && typeof m.frecuencia === 'number' && typeof m.datos === 'string') {
        const pcm = Buffer.from(m.datos, 'base64')
        const paquete = Buffer.alloc(5 + pcm.length)
        paquete[0] = SONIDO
        paquete.writeUInt32LE(m.frecuencia, 1)
        pcm.copy(paquete, 5)
        eventos.sonido(paquete)
      }
    })
    hijo.stderr!.on('data', d => console.warn('[ayudante]', String(d).trim()))
    hijo.on('exit', () => {
      hijo = null
      // los pedidos que quedaron sin respuesta, con error (si no, se quedarían esperando)
      for (const responder of pendientes.values()) responder({ ok: false, error: 'El ayudante se cerró' })
      pendientes.clear()
      if (!cerrando) setTimeout(abrir, 3000)
    })
    // al volver a abrirse, recupera el estado del espectro
    if (espectroActivo) enviar({ tipo: 'espectro', activo: true })
    if (sonido) enviar({ tipo: 'sonido', activo: true, fuente: sonido })
    if (pingActivo) enviar({ tipo: 'ping', activo: true })
  }
  abrir()

  /** Manda un pedido y espera su respuesta (o un error a los PLAZO_MS). */
  function pedir(m: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!hijo) return Promise.resolve({ ok: false, error: 'El ayudante no está corriendo (npm run ayudante)' })
    const id = crypto.randomUUID()
    return new Promise(resolver => {
      const reloj = setTimeout(() => {
        pendientes.delete(id)
        resolver({ ok: false, error: 'El ayudante no respondió' })
      }, PLAZO_MS)
      pendientes.set(id, r => {
        clearTimeout(reloj)
        resolver(r)
      })
      enviar({ ...m, id })
    })
  }
  const hecho = async (m: Record<string, unknown>) => {
    const r = await pedir(m)
    if (!r.ok) throw new Error(String(r.error ?? 'Algo salió mal'))
  }

  return {
    disponible: () => fs.existsSync(exe),
    controlar(accion: AccionMusica, posicion?: number) {
      enviar({ tipo: 'control', accion, posicion })
    },
    /** El espectro solo se calcula mientras hay paneles mirando. */
    espectro(activo: boolean) {
      if (activo === espectroActivo) return
      espectroActivo = activo
      enviar({ tipo: 'espectro', activo })
    },
    /** El sonido de la PC solo se captura mientras algún panel lo pidió (null: nadie). */
    sonido(fuente: FuenteSonido | null) {
      if (fuente === sonido) return
      sonido = fuente
      enviar({ tipo: 'sonido', activo: fuente !== null, fuente: fuente ?? 'todo' })
    },
    teclas: (teclas: string[]) => hecho({ tipo: 'teclas', teclas }),
    volumen: (accion: string) => hecho({ tipo: 'volumen', accion }),
    microfono: () => hecho({ tipo: 'microfono' }),
    /** Quita una notificación de Windows (o todas, sin id). */
    descartar: (notificacion?: number) => hecho({ tipo: 'descartar', notificacion }),
    /** Cómo está ahora el sistema (salidas de audio, volumen, brillo, No molestar): para los modos. */
    async sistema(): Promise<EstadoSistema> {
      const r = await pedir({ tipo: 'sistema' })
      if (!r.ok) throw new Error(String(r.error ?? 'El ayudante no respondió'))
      return r.datos as EstadoSistema
    },
    salida: (dispositivo: string) => hecho({ tipo: 'salida', dispositivo }),
    /** Ping a internet cada segundo, mientras haya paneles mirando. */
    ping(activo: boolean) {
      if (activo === pingActivo) return
      pingActivo = activo
      enviar({ tipo: 'ping', activo })
    },
    volumenFijar: (valor: number) => hecho({ tipo: 'volumenFijar', valor: Math.round(valor) }),
    brillo: (valor: number) => hecho({ tipo: 'brillo', valor: Math.round(valor) }),
    noMolestar: (activo: boolean) => hecho({ tipo: 'noMolestar', activo }),
    /** Conecta o desconecta el monitor virtual (la tablet como segunda pantalla); false si no se pudo. */
    async monitorVirtual(activo: boolean, resolucion: string | null = null) {
      const [ancho, alto] = resolucion?.split('x').map(Number) ?? [0, 0]
      const r = await pedir({ tipo: 'monitorVirtual', activo, ancho, alto })
      if (!r.ok) console.warn(`Monitor virtual: ${String(r.error)}`)
      return r.ok === true
    },
    /** El ícono de un programa en 256 px como data URL, o null. */
    async icono(ruta: string) {
      const r = await pedir({ tipo: 'icono', ruta })
      return typeof r.png === 'string' ? `data:image/png;base64,${r.png}` : null
    },
    cerrar() {
      cerrando = true
      hijo?.stdin?.end()
      setTimeout(() => hijo?.kill(), 1000)
    },
  }
}
