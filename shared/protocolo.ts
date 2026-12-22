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
/**
 * Por USB, `adb reverse` lleva el «localhost:47200» de la tablet a este otro puerto de la PC (que
 * solo escucha en la propia PC). Así el agente sabe que algo viene del cable por el puerto al que
 * llegó, y no por el Origin, que cualquier app de la tablet puede inventar.
 */
export const PUERTO_USB = 47201
/** Sube cuando un cambio rompe la compatibilidad entre versiones del agente y del panel. */
export const PROTOCOLO = 2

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
  /** las del monitor virtual («2200x1440»); vacío o sin dato si no está instalado */
  resoluciones?: string[]
}

/** Cómo se ve la pantalla de la PC en la tablet. La tablet los guarda y los manda al pedirla. */
export interface AjustesPantalla {
  /** ampliar: la tablet es un monitor más (el virtual); duplicar: lo mismo que el principal */
  modo: 'ampliar' | 'duplicar'
  /** al ampliar; null: la más grande que haya */
  resolucion: string | null
  fps: 30 | 60
  /** calidad, en Mbit/s */
  mbits: 6 | 12 | 20
}

/** Lo que llegue de fuera (la tablet, o lo guardado) con forma válida: terminan en los argumentos de FFmpeg. */
export function ajustesDePantalla(x: unknown): AjustesPantalla {
  const a = (x ?? {}) as Partial<Record<keyof AjustesPantalla, unknown>>
  return {
    modo: a.modo === 'duplicar' ? 'duplicar' : 'ampliar',
    resolucion: typeof a.resolucion === 'string' && /^\d{3,4}x\d{3,4}$/.test(a.resolucion) ? a.resolucion : null,
    fps: a.fps === 30 ? 30 : 60,
    mbits: a.mbits === 6 || a.mbits === 20 ? a.mbits : 12,
  }
}

export interface Disco {
  /** «C:» */
  nombre: string
  usado: number
  total: number
}

/**
 * Lo que lee el programa `sensores` (C#, LibreHardwareMonitor). null = ese sensor no se pudo
 * leer. Sin administrador solo hay GPU; con la tarea programada activa, también CPU. Los nombres
 * deben coincidir con sensores/Lectura.cs.
 */
export interface Sensores {
  /** si corre con administrador (si no, falta la CPU) */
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
  /** siempre null: ya no se lee (ver sensores/Program.cs); sigue aquí por los paneles ya instalados */
  ram: { temperatura: number | null }
  /** siempre vacío, como la RAM */
  discos: { nombre: string; temperatura: number | null }[]
  /** los de la placa: siempre vacío, como la RAM */
  ventiladores: { nombre: string; rpm: number }[]
  /**
   * Tiempos entre cuadros (ms) del último segundo del programa que está delante. Ya no llegan de
   * la PC (ver sensores/Program.cs): solo los manda el simulador.
   */
  cuadros?: { pid: number; proceso: string; tiempos: number[] } | null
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
  /** lo de hoy (lo cuenta el agente aunque la tablet esté apagada); falta en un agente viejo */
  salud?: SaludPC
  /** ms de ping a internet (null: no respondió); falta en un agente viejo */
  ping?: number | null
}

/** Lo de hoy, para la tarjeta «Salud». Se reinicia a medianoche. */
export interface SaludPC {
  /** segundos frente a la PC hoy (teclado o mouse en los últimos 2 min) */
  usoHoy: number
  /** segundos de uso sin una pausa de 5 min */
  usoSeguido: number
  /** por pieza: la temperatura más alta de hoy y cuántos segundos estuvo caliente (ver shared/calor.ts) */
  calor: Partial<Record<'cpu' | 'gpu' | 'puntoCaliente', { maxima: number; caliente: number }>>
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
 * El sonido de la PC, solo a los paneles que lo pidieron (`{ tipo: 'sonido', activo }`):
 *   [0] = SONIDO · [1..4] frecuencia (Hz, uint32 little endian) · [5..] PCM de 16 bits estéreo
 *   intercalado (izq, der, izq, der…, little endian), tal cual llega de Windows (en esta PC, ~50 ms por paquete).
 */
export const SONIDO = 2
/**
 * La pantalla de la PC (prueba), solo a los paneles que la pidieron (`{ tipo: 'pantalla', activo }`):
 *   [0] = PANTALLA · [1] 1 si es cuadro clave · [2..5] cuándo salió del agente (ms, uint32 big endian)
 *   · [6..] un cuadro H.264 en formato Annex B (empieza con su AUD; los clave traen SPS y PPS).
 */
export const PANTALLA = 3

/** De dónde sale el sonido que se manda: solo la app de la música, o todo lo que suena en la PC. */
export type FuenteSonido = 'musica' | 'todo'

// ---------- deck ----------

/**
 * Lo que hace un botón del deck. Vive SOLO en la PC (deck.json del agente): a la tablet nunca le
 * llega la ruta ni el comando, solo el nombre, el ícono y el tipo. La tablet pide «el botón con
 * este id» y el agente hace lo que está guardado.
 */
export type AccionDeck =
  | { tipo: 'app'; ruta: string; argumentos?: string }
  | { tipo: 'web'; url: string }
  /** teclas por nombre: ['ctrl', 'shift', 'm'] (ver ayudante/Teclas.cs) */
  | { tipo: 'atajo'; teclas: string[] }
  | { tipo: 'volumen'; accion: 'subir' | 'bajar' | 'silenciar' }
  /** silenciar o activar el micrófono */
  | { tipo: 'microfono' }
  /** lo corre cmd.exe; `ventana`: si se ve la consola */
  | { tipo: 'comando'; comando: string; ventana?: boolean }
  /** un modo (gamer, trabajo, película…): varias cosas de una vez; tocarlo otra vez lo apaga */
  | { tipo: 'modo'; modo: ModoDeck }
  /** OBS: guardar un clip de la repetición, encender/apagar la repetición, grabar */
  | { tipo: 'obs'; accion: AccionObs }

/**
 * Lo que hace un modo al encenderse. Lo que no se pone, no se toca. Al apagarlo vuelven la salida
 * de audio, el volumen, «No molestar», el plan de energía y el brillo de antes (las apps abiertas
 * o cerradas se quedan como estén).
 */
export interface ModoDeck {
  abrir: { ruta: string; argumentos?: string; nombre: string }[]
  /** `proceso`: el nombre del programa sin «.exe» («Discord»); `forzar`: cerrarlo aunque no quiera (se pierde lo no guardado) */
  cerrar: { proceso: string; nombre: string; forzar?: boolean }[]
  salida?: { id: string; nombre: string }
  /** 0–100 */
  volumen?: number
  noMolestar?: boolean
  energia?: { guid: string; nombre: string }
  /** 0–100 */
  brillo?: number
}

export type TipoBoton = AccionDeck['tipo']

export interface BotonDeck {
  id: string
  nombre: string
  /** imagen en data URL (el ícono del programa, o una elegida); si no, el ícono del tipo */
  icono?: string
  /** color del botón (#rrggbb); si no, el azul de siempre */
  color?: string
  accion: AccionDeck
}

export interface Deck {
  columnas: number
  filas: number
  /** cada página es una rejilla columnas × filas; null = hueco vacío */
  paginas: { id: string; nombre: string; botones: (BotonDeck | null)[] }[]
}

/** Lo que la tablet sabe de un botón: sin la acción (ni rutas ni comandos). */
export interface BotonVisible {
  id: string
  nombre: string
  icono?: string
  color?: string
  tipo: TipoBoton
  /** volumen u OBS: qué hace (para elegir su ícono y su estado) */
  detalle?: 'subir' | 'bajar' | 'silenciar' | AccionObs
}
export interface DeckVisible {
  columnas: number
  filas: number
  paginas: { id: string; nombre: string; botones: (BotonVisible | null)[] }[]
}

/** El deck sin las acciones, para mandarlo a la tablet. */
export function deckVisible(d: Deck): DeckVisible {
  return {
    columnas: d.columnas,
    filas: d.filas,
    paginas: d.paginas.map(p => ({
      id: p.id,
      nombre: p.nombre,
      botones: p.botones.map(b =>
        b ? { id: b.id, nombre: b.nombre, icono: b.icono, color: b.color, tipo: b.accion.tipo, detalle: b.accion.tipo === 'volumen' || b.accion.tipo === 'obs' ? b.accion.accion : undefined } : null,
      ),
    })),
  }
}

/** Los controles rápidos de la tablet (en cualquier página). Nada más que esto. */
export const ACCIONES_AUDIO = ['subir', 'bajar', 'silenciar', 'microfono'] as const
export type AccionAudio = (typeof ACCIONES_AUDIO)[number]

/** Volumen y micrófono de la PC (para que los botones muestren su estado). */
export interface EstadoAudio {
  /** 0–100 */
  volumen: number
  silenciado: boolean
  /** null = no hay micrófono */
  microfono: { silenciado: boolean } | null
}

// ---------- notificaciones ----------

/** Una notificación de Windows (la lee el ayudante, ver ayudante/Notificaciones.cs). */
export interface Notificacion {
  /** id de Windows (sirve para descartarla) */
  id: number
  /** id de la app («5319275A.WhatsAppDesktop_…!App») */
  app: string
  /** nombre de la app («WhatsApp») */
  nombre: string
  titulo: string
  texto: string
  /** cuándo llegó (ms desde 1970) */
  hora: number
}

export interface EstadoNotificaciones {
  /** false: Windows no dejó leerlas */
  permitido: boolean
  /** sin las de las apps silenciadas */
  lista: Notificacion[]
  /** apps que el usuario no quiere ver en la tablet */
  silenciadas: { app: string; nombre: string }[]
}

export type AccionNotificacion =
  | { accion: 'descartar'; id: number }
  | { accion: 'descartarTodas' }
  | { accion: 'silenciarApp'; app: string; nombre: string }
  | { accion: 'mostrarApp'; app: string }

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
  /** id fijo de la PC: si cambia de IP, la tablet la vuelve a encontrar buscándola en la red */
  equipoId?: string
}

/**
 * Vincular sin cable, con el código que muestra la PC (como en Mitzi):
 * 1. La tablet crea un par de llaves de un solo uso (ECDH P-256) y manda su parte pública en un
 *    sobre cifrado con una llave que sale del código (PBKDF2): `emparejar`.
 * 2. Si el código es el correcto, la PC hace lo mismo y responde con su parte pública: `emparejado`.
 * 3. Cada lado calcula por su cuenta la llave del vínculo (ECDH + HKDF con el código como sal).
 * La llave nunca viaja: aunque alguien grabe todo y algún día adivine el código, no la puede sacar.
 * Un código vale 10 minutos y 5 intentos equivocados.
 */
export const EMPAREJAR_SAL = 'mirador-emparejar-1'
export const EMPAREJAR_VUELTAS = 150_000
export const VINCULO_INFO = 'mirador-vinculo-1'
/** Sin 0, O, 1 ni I, que se confunden al escribirlos. */
export const ALFABETO_CODIGO = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const LARGO_CODIGO = 8
/** El código como lo escribió la persona: sin espacios ni guiones, en mayúsculas. */
export const limpiarCodigo = (texto: string) => texto.toUpperCase().replace(/[^0-9A-Z]/g, '')
/** Para mostrarlo: K7QM-3XPA */
export const formatoCodigo = (codigo: string) => codigo.replace(/(.{4})(?=.)/g, '$1-')
/** El QR: «MIRADOR1:192.168.1.151,10.0.0.5:47200:K7QM3XPA» */
export const textoQr = (direcciones: string[], puerto: number, codigo: string) => `MIRADOR1:${direcciones.join(',')}:${puerto}:${codigo}`
export function leerQr(texto: string) {
  const m = /^MIRADOR1:([^:]+):(\d+):([0-9A-Z]+)$/.exec(texto.trim())
  return m ? { direcciones: m[1].split(','), puerto: Number(m[2]), codigo: m[3] } : null
}

/** Sobre cifrado del emparejamiento (base64). */
export interface Sobre {
  iv: string
  datos: string
}

/** Búsqueda en la red (UDP, mismo número de puerto): la tablet pregunta, las PCs responden. */
export const PREGUNTA_UDP = 'MIRADOR?'
export const RESPUESTA_UDP = 'MIRADOR!'
export const FIRMA_PREFIJO = 'mirador-wifi-1|'
/** Para derivar la llave de cada conexión por Wi-Fi (HKDF): ver agente/cifrado.ts. */
export const SESION_INFO = 'mirador-sesion-2'
/** Cierres con motivo (los códigos 4000-4999 son libres para cada app). */
export const CIERRE = {
  sinFirma: 4001,
  firmaIncorrecta: 4003,
  vinculoOlvidado: 4004,
  codigoIncorrecto: 4005,
  /** la tablet quiso vincularse con código, pero la PC no está mostrando ninguno */
  sinCodigo: 4006,
  /** por USB: en la PC dijeron que no al vínculo nuevo */
  vinculoRechazado: 4007,
  vinculada: 4010,
} as const

/* ---------- juego y OBS ---------- */

/** El juego que se está jugando (lo detecta el ayudante; el agente lleva el tiempo). */
export interface EstadoJuego {
  pid: number
  nombre: string
  proceso: string
  /** si su ventana está delante */
  primerPlano: boolean
  /** cuándo empezó esta sesión (ms) */
  desde: number
  /** segundos jugados hoy de este juego, con la sesión de ahora */
  hoy: number
  /** ms a internet (1.1.1.1); null si no respondió */
  ping: number | null
}

/* ---------- Metrolist (agente/metrolist.ts): elegir canciones desde la tablet ---------- */

export interface Cancion {
  /** el id de YouTube */
  id: string
  titulo: string
  artista: string
  /** segundos */
  duracion: number | null
}
export interface ListaMusica {
  id: string
  nombre: string
  canciones: number
}
export interface EstadoMetrolist {
  conectado: boolean
  /** por qué no está conectado */
  motivo?: string
  /** la canción que suena está en la lista de «me gusta» */
  gusta: boolean
}

/** Lo que el panel (o un botón del deck) le puede pedir a OBS. Nada más. */
export const ACCIONES_OBS = ['guardar', 'repeticion', 'grabar'] as const
export type AccionObs = (typeof ACCIONES_OBS)[number]

/** La tablet como cámara de la PC (agente/camara.ts). */
export type LadoCamara = 'frontal' | 'trasera'
export interface EstadoCamara {
  activa: boolean
  lado: LadoCamara
  /** OBS la está sacando como cámara de Windows */
  virtual: boolean
  /** algo que hay que saber: por qué no se encendió, o que falta OBS */
  aviso: string | null
}

export interface EstadoObs {
  conectado: boolean
  /** por qué no está conectado (OBS cerrado, falta la contraseña…) */
  motivo?: string
  /** la repetición instantánea está encendida (guardando los últimos minutos) */
  repeticion: boolean
  grabando: boolean
  /** el último clip guardado: el nombre del archivo y cuándo */
  clip?: { nombre: string; cuando: number }
}

/** Lo que el panel le puede pedir a Discord. Nada más. */
export const ACCIONES_DISCORD = ['silenciar', 'ensordecer', 'abrir'] as const
export type AccionDiscord = (typeof ACCIONES_DISCORD)[number]

export interface EstadoDiscord {
  conectado: boolean
  /** por qué no está conectado (Discord cerrado, falta autorizar…) */
  motivo?: string
  silenciado: boolean
  ensordecido: boolean
  /** el canal de voz en el que estás, o null */
  canal: { nombre: string; personas: { id: string; nombre: string; silenciado: boolean; ensordecido: boolean }[] } | null
}

/* ---------- letras sincronizadas (de lrclib.net, las busca el agente) ---------- */

/**
 * buscando · sincronizada (con tiempos) · simple (sin tiempos: se muestra quieta) · instrumental ·
 * sin-letra (lrclib no la tiene) · error (no se pudo buscar: sin internet) · apagada (en la bandeja)
 */
export type EstadoLetra = 'buscando' | 'sincronizada' | 'simple' | 'instrumental' | 'sin-letra' | 'error' | 'apagada'

export interface Letra {
  /** de qué canción es («título|artista»): si ya cambió de canción, el panel la ignora */
  cancion: string
  estado: EstadoLetra
  /** `t` en segundos desde el inicio; en una letra simple, -1 */
  lineas: { t: number; texto: string }[]
}

/** La clave de una canción, igual en el agente y en el panel. */
export const claveCancion = (titulo: string, artista: string) => `${titulo}|${artista}`

/* ---------- IA (fase 7): lo que hacen Claude y otras IAs en la PC ----------
 * La tablet mira, avisa y puede leer los chats. Y, si en la PC se eligió alguna carpeta, le da
 * órdenes a una sesión de Claude que abre Mirador y contesta sus permisos (agente/ordenes.ts). */

/** Lo más largo que puede ser una orden. */
export const MAX_ORDEN = 4000

/** Algo que Claude quiere hacer y espera tu sí. */
export interface PermisoClaude {
  id: string
  herramienta: string
  /** entero: el comando, o el archivo y lo que le va a escribir */
  detalle: string
}

export interface EstadoOrdenes {
  /** las carpetas elegidas en la PC; vacío: no se pueden dar órdenes */
  carpetas: string[]
  trabajando: boolean
  /** el chat de la orden en curso o de la última (null hasta que Claude dice cuál es) */
  chat: string | null
  permiso: PermisoClaude | null
  /** por qué falló la última orden */
  error: string | null
}

/** Un chat de Claude Code guardado en la PC. */
export interface ResumenChat {
  id: string
  titulo: string
  proyecto: string
  /** cuándo cambió por última vez (ms) */
  actualizado: number
}

export interface MensajeChat {
  de: 'tu' | 'claude' | 'accion'
  texto: string
  /** cuántas acciones seguidas resume (solo se ve la última) */
  veces?: number
}

export interface Chat {
  id: string
  titulo: string
  /** los últimos mensajes, del más viejo al más nuevo */
  mensajes: MensajeChat[]
}

/** trabajando: haciendo algo; esperando: te necesita (un permiso, una pregunta); listo: terminó su turno */
export type EstadoSesionIA = 'trabajando' | 'esperando' | 'listo'

export interface PasoIA {
  texto: string
  estado: 'pendiente' | 'en_curso' | 'hecho'
}

export interface SesionIA {
  id: string
  /** «Claude», «Codex», «Gemini»… */
  fuente: string
  /** la carpeta en la que trabaja (solo el nombre) */
  proyecto: string
  titulo?: string
  estado: EstadoSesionIA
  /** lo último que se le pidió, recortado */
  pedido?: string
  /** lo que está haciendo ahora, en palabras: «Editando Audio.cs», «Comando: npm run build» */
  haciendo?: string
  /** herramientas usadas en este turno */
  herramientas: number
  /** su lista de pasos (TodoWrite o el plan de la app), si tiene */
  pasos: PasoIA[]
  /** al terminar o al pedir algo: el mensaje, recortado */
  mensaje?: string
  /** desde cuándo está en este estado (ms) */
  desde: number
  actualizada: number
}

export interface AvisoIA {
  sesion: string
  fuente: string
  proyecto: string
  tipo: 'listo' | 'esperando'
  texto: string
}

export interface LimiteIA {
  /** de 0 a 100 */
  porcentaje: number
  /** cuándo se reinicia (ms) */
  reinicia: number | null
}

export interface UsoIA {
  /** tokens por día, los últimos 7 (el último es hoy) */
  dias: { fecha: string; tokens: number }[]
  /** hoy, por modelo */
  hoy: { modelo: string; entrada: number; cache: number; salida: number }[]
  /** los da Claude Code (agente/limites.ts); null si no hay sesión con plan o no se ha podido preguntar */
  limites: { cincoHoras?: LimiteIA; sieteDias?: LimiteIA; cuando: number } | null
  /** si se llegó al límite: hasta cuándo (ms) y cuál */
  bloqueo: { tipo: string; hasta: number } | null
  /** si los hooks de Mirador están puestos en Claude Code */
  conectado: boolean
  /** Claude Code no tiene sesión iniciada en la terminal: sin ella no hay límites */
  sinSesion?: boolean
}

/** Mensajes de la PC al panel. */
export type DeAgente =
  | { tipo: 'hola'; protocolo: number; version: string; equipo: Equipo }
  /** solo por Wi-Fi, antes de cualquier otra cosa: firma esto para entrar */
  | { tipo: 'reto'; reto: string }
  /** respuesta a `vincular` (solo por USB) */
  | { tipo: 'vinculo'; vinculo: Vinculo }
  /** respuesta a `emparejar`: la parte pública de la PC y los datos del vínculo, en un sobre con el código */
  | { tipo: 'emparejado'; sobre: Sobre }
  | { tipo: 'sistema'; datos: Sistema }
  | { tipo: 'musica'; datos: Musica }
  /** la imagen en base64; `id` es su huella, para no mandarla dos veces */
  | { tipo: 'portada'; id: string; mime: string; datos: string }
  | { tipo: 'deck'; deck: DeckVisible }
  /** cómo le fue a un botón que tocó el panel */
  | { tipo: 'deckHecho'; id: string; ok: boolean; error?: string }
  | { tipo: 'audio'; estado: EstadoAudio }
  | { tipo: 'notificaciones'; estado: EstadoNotificaciones }
  /** el logo de una app (data URL); llega una vez por app */
  | { tipo: 'iconoApp'; app: string; icono: string }
  /** el panel responde con `pong` y el mismo id; así se mide la ida y vuelta sin comparar relojes */
  | { tipo: 'ping'; id: number }
  /** lo que tardó el último ping, para que el panel lo muestre */
  | { tipo: 'latencia'; ms: number }
  /** el juego abierto (o null); cada segundo mientras hay uno (para el ping) */
  | { tipo: 'juego'; juego: EstadoJuego | null }
  /** el ícono del juego abierto (data URL), una vez por juego; de él salen los colores del panel */
  | { tipo: 'iconoJuego'; pid: number; icono: string }
  | { tipo: 'metrolist'; metrolist: EstadoMetrolist }
  /** solo a quien las pidió */
  | { tipo: 'listasMusica'; listas: ListaMusica[]; error?: string }
  /** `de`: el id de la lista, o lo que se buscó */
  | { tipo: 'canciones'; de: string; canciones: Cancion[]; error?: string }
  | { tipo: 'obs'; obs: EstadoObs }
  | { tipo: 'discord'; discord: EstadoDiscord }
  | { tipo: 'camara'; camara: EstadoCamara }
  /** qué modo del deck está encendido (id del botón) y si pide «No molestar» */
  | { tipo: 'modo'; activo: string | null; noMolestar: boolean }
  /** la letra de la canción que suena (llega al cambiar de canción) */
  | { tipo: 'letra'; letra: Letra }
  /** las sesiones de IA abiertas (la lista completa cada vez que algo cambia) */
  | { tipo: 'ia'; sesiones: SesionIA[] }
  /** una IA terminó o te necesita: el panel lo muestra emergente con un sonido */
  | { tipo: 'avisoIA'; aviso: AvisoIA }
  | { tipo: 'usoIA'; uso: UsoIA }
  /** solo a quien los pidió */
  | { tipo: 'chats'; chats: ResumenChat[] }
  | { tipo: 'chat'; id: string; chat: Chat | null }
  /** solo a la tablet vinculada, nunca al navegador de la PC */
  | { tipo: 'ordenes'; estado: EstadoOrdenes }
  /** de la salida del agente hasta que la tablet dibujó el cuadro, en ms (sin la captura y la compresión) */
  | { tipo: 'pantallaRetraso'; ms: number }

/** Mensajes del panel a la PC. */
export type DePanel =
  | { tipo: 'hola'; protocolo: number; version: string; dispositivo: string }
  | { tipo: 'pong'; id: number }
  | { tipo: 'musica'; accion: AccionMusica; posicion?: number }
  /**
   * por USB: sin vínculo (o con uno que la PC ya no tiene), pide uno nuevo y la PC lo pregunta en
   * pantalla; ya dentro (con firma), renueva el suyo (las IPs de la PC pueden cambiar)
   */
  | { tipo: 'vincular'; dispositivo: string }
  /** por USB o Wi-Fi: la firma del reto con la llave del vínculo `id` */
  | { tipo: 'respuesta'; id: string; firma: string }
  /** por Wi-Fi, sin vínculo: la parte pública de la tablet en un sobre con el código de la PC */
  | { tipo: 'emparejar'; sobre: Sobre }
  /** tocaron un botón del deck: solo el id; la PC sabe qué hacer */
  | { tipo: 'deck'; id: string }
  | ({ tipo: 'notificacion' } & AccionNotificacion)
  /** volumen o micrófono desde los controles rápidos; responde como un botón con id «audio:<acción>» */
  | { tipo: 'audio'; accion: AccionAudio }
  /** un botón de OBS en la página Juego (solo las de ACCIONES_OBS) */
  | { tipo: 'obs'; accion: AccionObs }
  /** elegir canciones en Metrolist; `poner` y `gusta` responden como un botón con id «metrolist:<acción>» */
  | { tipo: 'metrolist'; accion: 'listas' | 'gusta' }
  | { tipo: 'metrolist'; accion: 'lista' | 'buscar'; de: string }
  | { tipo: 'metrolist'; accion: 'poner'; ids: string[] }
  /** usar la cámara de la tablet como cámara de la PC (solo la tablet que firmó) */
  | { tipo: 'camara'; activa: boolean; lado?: LadoCamara }
  /** silenciarse, ensordecerse o traer Discord al frente (solo las de ACCIONES_DISCORD) */
  | { tipo: 'discord'; accion: AccionDiscord }
  /** la lista de chats de Claude, o uno (para leerlos) */
  | { tipo: 'chats' }
  | { tipo: 'chat'; id: string }
  /** una orden para Claude: sigue un chat, o empieza uno en una de las carpetas elegidas en la PC */
  | { tipo: 'orden'; texto: string; chat?: string; carpeta?: string }
  /** tu respuesta a un permiso que pidió Claude */
  | { tipo: 'permiso'; id: string; permitir: boolean }
  | { tipo: 'pararOrden' }
  /** que la PC le mande (o deje de mandarle) su pantalla a este panel (ver PANTALLA) */
  | { tipo: 'pantalla'; activo: boolean; ajustes?: AjustesPantalla }
  /** de vez en cuando: ya se dibujó el cuadro que salió del agente en `t` (para medir el retraso) */
  | { tipo: 'pantallaEco'; t: number }
  /** que la PC le mande (o deje de mandarle) su sonido a este panel */
  | { tipo: 'sonido'; activo: boolean; fuente: FuenteSonido }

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
