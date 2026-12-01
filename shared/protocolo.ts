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

/** Mensajes de la PC al panel. */
export type DeAgente =
  | { tipo: 'hola'; protocolo: number; version: string; equipo: Equipo }
  | { tipo: 'sistema'; datos: Sistema }
  /** el panel responde con `pong` y el mismo id; así se mide la ida y vuelta sin comparar relojes */
  | { tipo: 'ping'; id: number }
  /** lo que tardó el último ping, para que el panel lo muestre */
  | { tipo: 'latencia'; ms: number }

/** Mensajes del panel a la PC. */
export type DePanel =
  | { tipo: 'hola'; protocolo: number; version: string; dispositivo: string }
  | { tipo: 'pong'; id: number }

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
