/**
 * El idioma que hablan el agente (PC) y el panel (tablet): qué mensajes existen y su forma.
 * Lo usan los dos lados, así que si algo cambia aquí TypeScript avisa en ambos.
 *
 * Reglas:
 * - La PC manda los datos a su ritmo (el sistema 1 vez por segundo) y el panel interpola
 *   para que todo se mueva a 120 Hz aunque el dato llegue más lento.
 * - El panel nunca manda comandos libres: en la fase 4 mandará acciones por id, y el agente
 *   solo ejecuta las que estén en su lista.
 */

export const PUERTO = 47200
/** Sube cuando un cambio rompe la compatibilidad entre versiones del agente y del panel. */
export const PROTOCOLO = 1

/** Lo que no cambia mientras la PC está encendida. Se manda una vez, al conectar. */
export interface Equipo {
  nombre: string
  /** «Windows 11 Pro» */
  sistema: string
  cpu: string
  /** núcleos lógicos (hilos) */
  hilos: number
  gpus: string[]
  /** bytes */
  ramTotal: number
}

export interface Disco {
  /** «C:» */
  nombre: string
  usado: number
  total: number
}

/**
 * Lo que lee el programa `sensores` (C#, LibreHardwareMonitor). null = ese sensor no se pudo
 * leer. Sin administrador solo hay GPU; con la tarea programada activa, todo. Los nombres deben
 * coincidir con sensores/Lectura.cs.
 */
export interface Sensores {
  /** si corre con administrador (si no, faltan CPU, RAM, discos y ventiladores) */
  administrador: boolean
  /** °C y W */
  cpu: { temperatura: number | null; potencia: number | null }
  gpu: {
    nombre: string
    /** 0–100 */
    carga: number | null
    temperatura: number | null
    puntoCaliente: number | null
    potencia: number | null
    /** MB */
    memoriaUsada: number | null
    memoriaTotal: number | null
    /** rpm (0 = parado, las gráficas lo hacen con poca carga) */
    ventilador: number | null
    /** cuadros por segundo del juego en pantalla completa; null si no hay */
    fps: number | null
  } | null
  ram: { temperatura: number | null }
  discos: { nombre: string; temperatura: number | null }[]
  ventiladores: { nombre: string; rpm: number }[]
}

/** Una foto del sistema; llega cada segundo. */
export interface Sistema {
  cpu: {
    /** 0–100, todos los núcleos */
    carga: number
    /** 0–100 por núcleo lógico */
    nucleos: number[]
  }
  /** bytes */
  ram: { usada: number; total: number }
  /** bytes por segundo, todas las interfaces juntas */
  red: { bajada: number; subida: number }
  /** se lee cada 30 s; entre lecturas se repite el último valor */
  discos: Disco[]
  /** segundos desde que se encendió la PC */
  encendida: number
  /** null si el programa de sensores no está corriendo */
  sensores: Sensores | null
}

/** Lo que suena en la PC (el control de medios de Windows). Lo lee el ayudante (ayudante/Musica.cs). */
export type Musica =
  | { activa: false }
  | {
      activa: true
      /** «Spotify», «Metrolist» */
      app: string
      titulo: string
      artista: string
      album: string
      estado: 'reproduciendo' | 'pausa' | 'detenido'
      /** segundos, al momento de mandarlo; el panel la avanza solo mientras suena */
      posicion: number
      duracion: number
      /** qué deja hacer la app que suena */
      controles: { anterior: boolean; siguiente: boolean; reproducirPausa: boolean; buscar: boolean }
      /** id de la portada (llega antes en un mensaje `portada`), o null si no tiene */
      portada: string | null
    }

/** Lo que el panel le puede pedir a la música. Nada más: el agente ignora cualquier otra cosa. */
export const ACCIONES_MUSICA = ['reproducir-pausa', 'siguiente', 'anterior', 'buscar'] as const
export type AccionMusica = (typeof ACCIONES_MUSICA)[number]

/**
 * El espectro viaja en binario (60 por segundo, 131 bytes):
 *   [0] = ESPECTRO · [1..64] bandas izquierda · [65..128] bandas derecha · [129] nivel izq · [130] nivel der
 * Bandas: 0 = -72 dB, 255 = 0 dB (30 Hz a 16 kHz, escala logarítmica). Niveles: 0 = -60 dB, 255 = 0 dB.
 */
export const ESPECTRO = 1
export const BANDAS = 64

/**
 * Vínculo para conectarse por Wi-Fi. Se pide por el cable USB (que ya es de confianza): la PC
 * le da a la tablet una llave secreta. Por Wi-Fi, la PC manda un `reto` al azar y la tablet
 * responde con su firma (HMAC-SHA256 de FIRMA_PREFIJO + reto con la llave): la llave nunca viaja
 * por la red y una firma vieja no sirve para otro reto.
 */
export interface Vinculo {
  id: string
  /** 32 bytes en base64 */
  llave: string
  /** IPs de la PC en la red local, para buscarla sin cable */
  direcciones: string[]
  puerto: number
  /** nombre de la PC, para mostrarlo */
  equipo: string
}
export const FIRMA_PREFIJO = 'mirador-wifi-1|'

/** Mensajes de la PC al panel. */
export type DeAgente =
  | { tipo: 'hola'; protocolo: number; version: string; equipo: Equipo }
  /** solo por Wi-Fi, antes de cualquier otra cosa: firma esto para entrar */
  | { tipo: 'reto'; reto: string }
  /** respuesta a `vincular` (solo por USB) */
  | { tipo: 'vinculo'; vinculo: Vinculo }
  | { tipo: 'sistema'; datos: Sistema }
  | { tipo: 'musica'; datos: Musica }
  /** la imagen en base64; `id` es su huella, para no mandarla dos veces */
  | { tipo: 'portada'; id: string; mime: string; datos: string }
  /** el panel responde con `pong` y el mismo id; así se mide la ida y vuelta sin comparar relojes */
  | { tipo: 'ping'; id: number }
  /** lo que tardó el último ping, para que el panel lo muestre */
  | { tipo: 'latencia'; ms: number }

/** Mensajes del panel a la PC. */
export type DePanel =
  | { tipo: 'hola'; protocolo: number; version: string; dispositivo: string }
  | { tipo: 'pong'; id: number }
  | { tipo: 'musica'; accion: AccionMusica; posicion?: number }
  /** por USB: dame (o renuévame) el vínculo para conectarme por Wi-Fi */
  | { tipo: 'vincular'; id?: string; dispositivo: string }
  /** por Wi-Fi: la firma del reto con la llave del vínculo `id` */
  | { tipo: 'respuesta'; id: string; firma: string }

/** Para leer un mensaje que llegó por la red sin confiar en él a ciegas. */
export function leerMensaje<T extends { tipo: string }>(texto: string): T | null {
  try {
    const m = JSON.parse(texto) as unknown
    if (m && typeof m === 'object' && typeof (m as { tipo?: unknown }).tipo === 'string') return m as T
  } catch {
    // no era JSON
  }
  return null
}
