/**
 * Datos inventados con la misma forma que los del agente, para diseñar el panel en el
 * navegador sin la PC. Cambian poco a poco (como los reales), no a saltos.
 */
import {
  BANDAS,
  ESPECTRO,
  type AccionMusica,
  type AccionNotificacion,
  type AvisoIA,
  type DeckVisible,
  type Equipo,
  type EstadoAudio,
  type EstadoNotificaciones,
  type EstadoOrdenes,
  type Musica,
  type Notificacion,
  type PasoIA,
  type SesionIA,
  type Sistema,
  type UsoIA,
  type Letra,
  claveCancion,
  type AccionDiscord,
  type AccionObs,
  type Chat,
  type ResumenChat,
  type EstadoJuego,
  type EstadoDiscord,
  type EstadoObs,
  type Cancion,
  type ListaMusica,
} from '../../../shared/protocolo'

const GB = 1024 ** 3

export const equipoDePrueba: Equipo = {
  nombre: 'PC-DE-PRUEBA',
  sistema: 'Windows 11 Pro',
  cpu: 'AMD Ryzen 5 7600X',
  hilos: 12,
  gpus: ['AMD Radeon RX 5700 XT'],
  ramTotal: 32 * GB,
  resoluciones: ['2200x1440', '1920x1080'],
}

/** Un valor que camina al azar sin salirse de sus límites. */
function caminante(inicial: number, min: number, max: number, paso: number) {
  let v = inicial
  return () => (v = Math.max(min, Math.min(max, v + (Math.random() - 0.5) * paso)))
}

/** Canciones de mentira, con portadas dibujadas aquí (degradados), para probar los colores. */
// letra inventada para el simulador (no es de ninguna canción real): una línea cada ~4 s
const LETRA_SIM: Letra['lineas'] = [
  'La tarde se dobla sobre la ventana',
  'y el café se enfría sin pedir perdón',
  '',
  'Cuento los coches que pasan despacio',
  'como si el tiempo tuviera sabor',
  'Luz de media tarde, quédate un rato',
  'que todavía no aprendí tu canción',
  '',
  'Las sombras se estiran por el pasillo',
  'y el gato reclama su lugar al sol',
  'Luz de media tarde, quédate un rato',
  'que todavía no aprendí tu canción',
  'Si mañana llueve, guárdame un poco',
  'de este dorado en el corazón',
  'Luz de media tarde, quédate un rato',
  'que todavía no aprendí tu canción',
].map((texto, i) => ({ t: 8 + i * 4, texto }))

const CANCIONES = [
  { titulo: 'Luz de media tarde', artista: 'Orquesta de Prueba', album: 'Sesiones', duracion: 214, colores: ['#f7b267', '#f25c54'] },
  { titulo: 'Azul profundo', artista: 'Los Simulados', album: 'Mareas', duracion: 187, colores: ['#4ea8de', '#5e60ce'] },
  { titulo: 'Bosque', artista: 'Dato Inventado', album: 'Verde', duracion: 241, colores: ['#80ed99', '#22577a'] },
]

function dibujarPortada(colores: string[]) {
  const c = document.createElement('canvas')
  c.width = c.height = 300
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 300, 300)
  g.addColorStop(0, colores[0])
  g.addColorStop(1, colores[1])
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 300, 300)
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.beginPath()
  ctx.arc(150, 150, 58, 0, Math.PI * 2)
  ctx.fill()
  return c.toDataURL('image/png')
}

let controlar: ((accion: AccionMusica, posicion?: number) => void) | null = null

/** Un deck de mentira con todos los tipos de botón (sin íconos de programas: se ven los del tipo). */
const deckDePrueba: DeckVisible = {
  columnas: 5,
  filas: 3,
  paginas: [
    {
      id: 'principal',
      nombre: 'Principal',
      botones: [
        { id: 'vol-', nombre: 'Bajar volumen', tipo: 'volumen', detalle: 'bajar' },
        { id: 'mute', nombre: 'Silenciar', tipo: 'volumen', detalle: 'silenciar' },
        { id: 'vol+', nombre: 'Subir volumen', tipo: 'volumen', detalle: 'subir' },
        { id: 'mic', nombre: 'Micrófono', tipo: 'microfono', color: '#ef4d5a' },
        { id: 'escritorio', nombre: 'Escritorio', tipo: 'atajo' },
        { id: 'captura', nombre: 'Captura', tipo: 'atajo', color: '#8d6bff' },
        { id: 'tareas', nombre: 'Administrador de tareas', tipo: 'atajo' },
        { id: 'explorador', nombre: 'Explorador', tipo: 'app', color: '#f0a020' },
        { id: 'web', nombre: 'YouTube', tipo: 'web', color: '#ef4d5a' },
        { id: 'error', nombre: 'Este falla', tipo: 'comando', color: '#22b07d' },
        { id: 'modo-gamer', nombre: 'Modo gamer', tipo: 'modo', color: '#8d6bff' },
        { id: 'modo-trabajo', nombre: 'Modo trabajo', tipo: 'modo', color: '#14b8c4' },
        null,
        null,
        null,
      ],
    },
    { id: 'juegos', nombre: 'Juegos', botones: Array(15).fill(null) },
  ],
}

let audio: EstadoAudio = { volumen: 40, silenciado: false, microfono: { silenciado: false } }
let alAudio: ((a: EstadoAudio) => void) | null = null
let alResultado: ((id: string, ok: boolean, error?: string) => void) | null = null

// ---------- notificaciones de mentira ----------

const minutos = (m: number) => Date.now() - m * 60_000
let notificaciones: Notificacion[] = [
  { id: 1, app: 'whatsapp', nombre: 'WhatsApp', titulo: 'Mamá', texto: '¿Ya comiste? Te guardé de la sopa que te gusta', hora: minutos(2) },
  { id: 2, app: 'whatsapp', nombre: 'WhatsApp', titulo: 'Equipo de fútbol', texto: 'Carlos: ¿Quién lleva el balón el sábado?', hora: minutos(14) },
  { id: 3, app: 'discord', nombre: 'Discord', titulo: '#general', texto: 'Ana: ya subí el video, avísenme qué tal quedó', hora: minutos(31) },
  { id: 4, app: 'claude', nombre: 'Claude', titulo: 'Claude terminó', texto: 'La tarea «Mirador · fase 5» está lista para revisar', hora: minutos(48) },
  { id: 5, app: 'windows', nombre: 'Seguridad de Windows', titulo: 'Análisis completado', texto: 'No se encontraron amenazas', hora: minutos(95) },
]
let silenciadas: { app: string; nombre: string }[] = []
let alNotificacionesSim: ((e: EstadoNotificaciones) => void) | null = null
const mandarNotificaciones = () =>
  alNotificacionesSim?.({ permitido: true, lista: notificaciones.filter(n => !silenciadas.some(s => s.app === n.app)), silenciadas })

/** Las acciones de la página Avisos, cuando se usa el simulador. */
export function simularNotificacion(a: AccionNotificacion) {
  if (a.accion === 'descartar') notificaciones = notificaciones.filter(n => n.id !== a.id)
  if (a.accion === 'descartarTodas') notificaciones = []
  if (a.accion === 'silenciarApp') silenciadas = [...silenciadas, { app: a.app, nombre: a.nombre }]
  if (a.accion === 'mostrarApp') silenciadas = silenciadas.filter(s => s.app !== a.app)
  mandarNotificaciones()
}

let discordSim: EstadoDiscord = {
  conectado: true,
  silenciado: false,
  ensordecido: false,
  canal: {
    nombre: 'Los de siempre',
    personas: [
      { id: '1', nombre: 'Tú', silenciado: false, ensordecido: false },
      { id: '2', nombre: 'Ana', silenciado: false, ensordecido: false },
      { id: '3', nombre: 'Carlos', silenciado: true, ensordecido: false },
      { id: '4', nombre: 'Sofía', silenciado: true, ensordecido: true },
    ],
  },
}
let alDiscordSim: ((d: EstadoDiscord) => void) | null = null

/** Los botones de Discord, cuando se usa el simulador. */
export function simularDiscord(accion: AccionDiscord) {
  setTimeout(() => {
    if (accion === 'silenciar') discordSim = { ...discordSim, silenciado: !discordSim.silenciado, ensordecido: false }
    if (accion === 'ensordecer') discordSim = { ...discordSim, ensordecido: !discordSim.ensordecido, silenciado: !discordSim.ensordecido }
    alDiscordSim?.(discordSim)
    alResultado?.(`discord:${accion}`, true)
  }, 200)
}

/** Órdenes de mentira: al mandar una, «Claude» pide un permiso; al contestarlo, termina. */
export const ordenesDePrueba = (pide = false): EstadoOrdenes => ({
  carpetas: ['C:\\Proyectos\\Mirador', 'C:\\Proyectos\\Recetas'],
  trabajando: pide,
  chat: pide ? 'demo-1' : null,
  permiso: pide ? { id: 'demo', herramienta: 'Bash', detalle: 'command: npm run build\ndescription: Compilar el panel' } : null,
  error: null,
})

/** Chats inventados, para la hoja «Chats de Claude». */
export const chatsDePrueba = (): ResumenChat[] => [
  { id: 'demo-1', titulo: 'Arreglar el botón de guardar', proyecto: 'Mirador', actualizado: Date.now() - 2 * 60_000 },
  { id: 'demo-2', titulo: 'Notificaciones en segundo plano', proyecto: 'Cabina', actualizado: Date.now() - 3 * 3600_000 },
  { id: 'demo-3', titulo: 'Convertir un PDF a EPUB', proyecto: 'Libros', actualizado: Date.now() - 2 * 86400_000 },
]

export const chatDePrueba = (id: string): Chat => ({
  id,
  titulo: chatsDePrueba().find(c => c.id === id)?.titulo ?? 'Arreglar el botón de guardar',
  mensajes: [
    { de: 'tu', texto: 'El botón de guardar a veces no responde. ¿Puedes revisarlo?' },
    { de: 'accion', texto: 'Leyendo Editor.tsx', veces: 3 },
    { de: 'claude', texto: 'Ya encontré el problema: el botón se desactivaba mientras se guardaba y, si fallaba, nunca volvía a activarse.' },
    { de: 'tu', texto: 'Arréglalo, por favor.' },
    { de: 'accion', texto: 'Editando Editor.tsx', veces: 1 },
    { de: 'accion', texto: 'Correr las pruebas', veces: 2 },
    { de: 'claude', texto: 'Listo. Ahora el botón vuelve a activarse aunque falle, y muestra el motivo debajo.\n\nLas pruebas pasan.' },
  ],
})

let modoSim: string | null = null
let obsSim: EstadoObs = { conectado: true, repeticion: true, grabando: false, clip: { nombre: 'Replay 2026-12-02 19-41-08.mkv', cuando: Date.now() - 6 * 60_000 } }
let alObsSim: ((o: EstadoObs) => void) | null = null
const mandarObs = () => alObsSim?.(obsSim)

/** Los botones de OBS de la página Juego, cuando se usa el simulador. */
export function simularObs(accion: AccionObs) {
  setTimeout(() => {
    const id = `obs:${accion}`
    if (accion === 'guardar') {
      if (!obsSim.repeticion) return alResultado?.(id, false, 'La repetición instantánea está apagada')
      obsSim = { ...obsSim, clip: { nombre: `Replay ${new Date().toISOString().slice(0, 19).replace('T', ' ').replace(/:/g, '-')}.mkv`, cuando: Date.now() } }
    } else if (accion === 'repeticion') obsSim = { ...obsSim, repeticion: !obsSim.repeticion }
    else obsSim = { ...obsSim, grabando: !obsSim.grabando }
    mandarObs()
    alResultado?.(id, true)
  }, 200)
}
let alModo: ((activo: string | null, noMolestar: boolean) => void) | null = null

/** Un botón del deck, cuando se usa el simulador: responde como la PC (y el volumen cambia de verdad). */
export function simularBoton(id: string) {
  setTimeout(() => {
    // los modos: encender uno apaga el otro; tocar el encendido lo apaga
    if (id.startsWith('modo-')) {
      modoSim = modoSim === id ? null : id
      alModo?.(modoSim, modoSim === 'modo-gamer')
      return alResultado?.(id, true)
    }
    if (id === 'error') return alResultado?.(id, false, 'Así se ve cuando algo falla')
    if (id === 'vol+') audio = { ...audio, volumen: Math.min(100, audio.volumen + 5), silenciado: false }
    if (id === 'vol-') audio = { ...audio, volumen: Math.max(0, audio.volumen - 5) }
    if (id === 'mute') audio = { ...audio, silenciado: !audio.silenciado }
    if (id === 'mic') audio = { ...audio, microfono: { silenciado: !audio.microfono?.silenciado } }
    alAudio?.(audio)
    alResultado?.(id, true)
  }, 180)
}

/** Los botones de la música, cuando se usa el simulador. */
export function simularControl(accion: AccionMusica, posicion?: number) {
  controlar?.(accion, posicion)
}

export function crearSimulador(
  alLlegar: (s: Sistema) => void,
  alMusica: (m: Musica) => void,
  alPortada: (id: string, url: string) => void,
  alEspectro: (cuadro: Uint8Array) => void,
  deck: {
    alDeck: (d: DeckVisible) => void
    alAudio: (a: EstadoAudio) => void
    alResultado: (id: string, ok: boolean, error?: string) => void
    alNotificaciones: (e: EstadoNotificaciones) => void
    alIA: (s: SesionIA[]) => void
    alUsoIA: (u: UsoIA) => void
    alAvisoIA: (a: AvisoIA) => void
    alLetra: (l: Letra) => void
    alModo: (activo: string | null, noMolestar: boolean) => void
    alJuego: (j: EstadoJuego | null) => void
    alIconoJuego: (pid: number, icono: string) => void
    alObs: (o: EstadoObs) => void
    alDiscord: (d: EstadoDiscord) => void
  },
) {
  alAudio = deck.alAudio
  alModo = deck.alModo
  alResultado = deck.alResultado
  deck.alDeck(deckDePrueba)
  deck.alAudio(audio)
  alNotificacionesSim = deck.alNotificaciones
  mandarNotificaciones()
  // cada 25 s llega una nueva, para ver el aviso emergente
  let siguienteId = 100
  const relojAvisos = setInterval(() => {
    notificaciones = [{ id: siguienteId++, app: 'discord', nombre: 'Discord', titulo: '#juegos', texto: 'Luis: ¿una partida en 10 min?', hora: Date.now() }, ...notificaciones]
    mandarNotificaciones()
  }, 25_000)
  const cpu = caminante(24, 3, 96, 14)
  const ram = caminante(0.58, 0.4, 0.9, 0.02)
  const bajada = caminante(1.2e6, 0, 9e6, 1.4e6)
  const subida = caminante(2e5, 0, 2e6, 2.4e5)
  const nucleos = Array.from({ length: equipoDePrueba.hilos }, () => caminante(20, 0, 100, 30))
  const gpu = caminante(35, 0, 99, 18)
  const tempCpu = caminante(58, 42, 86, 3)
  const tempGpu = caminante(55, 40, 84, 2.5)
  const fps = caminante(144, 60, 165, 10)
  let encendida = 3 * 86400 + 4 * 3600 + 17 * 60
  // 9 días sin reiniciar y 2 h 14 min sin pausa: para ver los avisos de la tarjeta «Salud»
  encendida += 6 * 86400
  let usoHoy = 5 * 3600 + 41 * 60
  let usoSeguido = 2 * 3600 + 14 * 60

  // un juego abierto desde hace 47 min (hoy, 1 h 52 min), con OBS y la repetición encendida
  const juegoDesde = Date.now() - 47 * 60_000
  let hoyJugado = 112 * 60
  const ping = caminante(24, 12, 60, 6)
  alObsSim = deck.alObs
  mandarObs()
  alDiscordSim = deck.alDiscord
  deck.alDiscord(discordSim)
  const tiemposDeCuadro = () => {
    const tiempos: number[] = []
    let t = 0
    while (t < 1000) {
      // ~144 FPS (6,9 ms) con un poco de ruido y, de vez en cuando, un tirón
      const d = Math.random() < 0.01 ? 18 + Math.random() * 14 : 6.94 + (Math.random() - 0.5) * 1.4
      tiempos.push(Math.round(d * 100) / 100)
      t += d
    }
    return tiempos
  }

  const latido = () => {
    const carga = cpu()
    deck.alJuego({ pid: 4242, nombre: 'Juego de Prueba', proceso: 'JuegoDePrueba', primerPlano: true, desde: juegoDesde, hoy: hoyJugado++, ping: Math.round(ping()) })
    const cargaGpu = gpu()
    const tGpu = tempGpu()
    alLlegar({
      // los núcleos rondan la carga total
      cpu: { carga, nucleos: nucleos.map(n => Math.max(0, Math.min(100, (n() + carga) / 2))) },
      ram: { usada: ram() * equipoDePrueba.ramTotal, total: equipoDePrueba.ramTotal },
      red: { bajada: bajada(), subida: subida() },
      discos: [
        { nombre: 'C:', usado: 652 * 1e9, total: 999 * 1e9 },
        { nombre: 'D:', usado: 1210 * 1e9, total: 2000 * 1e9 },
      ],
      encendida: encendida++,
      ping: Math.round(ping()),
      sensores: {
        administrador: true,
        cpu: { temperatura: tempCpu(), potencia: 30 + carga * 0.8 },
        gpu: {
          nombre: 'AMD Radeon RX 5700 XT',
          carga: cargaGpu,
          temperatura: tGpu,
          puntoCaliente: tGpu + 9,
          potencia: 12 + cargaGpu * 1.6,
          memoriaUsada: 2800 + cargaGpu * 30,
          memoriaTotal: 8176,
          ventilador: cargaGpu > 30 ? 900 + cargaGpu * 12 : 0,
          fps: cargaGpu > 40 ? fps() : null,
        },
        ram: { temperatura: null },
        discos: [],
        ventiladores: [],
        cuadros: { pid: 4242, proceso: 'JuegoDePrueba', tiempos: tiemposDeCuadro() },
      },
      salud: {
        usoHoy: usoHoy++,
        usoSeguido: usoSeguido++,
        calor: { cpu: { maxima: 89.4, caliente: 7 * 60 + 12 }, gpu: { maxima: 81.2, caliente: 0 }, puntoCaliente: { maxima: 93.5, caliente: 0 } },
      },
    })
  }
  latido()
  // el ícono llega después que el juego, como de la PC
  setTimeout(() => deck.alIconoJuego(4242, ICONO_DE_JUEGO), 300)
  const reloj = setInterval(latido, 1000)

  // --- música ---
  let cancion = 0
  let posicion = 47
  let sonando = true
  let desde = performance.now()
  const ahora = () => posicion + (sonando ? (performance.now() - desde) / 1000 : 0)
  const mandarMusica = () => {
    const c = CANCIONES[cancion]
    alMusica({
      activa: true,
      app: 'Simulador',
      titulo: c.titulo,
      artista: c.artista,
      album: c.album,
      estado: sonando ? 'reproduciendo' : 'pausa',
      posicion: ahora(),
      duracion: c.duracion,
      controles: { anterior: true, siguiente: true, reproducirPausa: true, buscar: true },
      portada: `sim${cancion}`,
    })
  }
  const cambiarCancion = (i: number) => {
    cancion = (i + CANCIONES.length) % CANCIONES.length
    posicion = 0
    desde = performance.now()
    alPortada(`sim${cancion}`, dibujarPortada(CANCIONES[cancion].colores))
    mandarMusica()
    mandarLetra()
  }
  // la letra llega un momento después, como cuando el agente la busca en lrclib
  function mandarLetra() {
    const c = CANCIONES[cancion]
    const clave = claveCancion(c.titulo, c.artista)
    deck.alLetra({ cancion: clave, estado: 'buscando', lineas: [] })
    const lineas = cancion === 0 ? LETRA_SIM : []
    setTimeout(() => deck.alLetra({ cancion: clave, estado: cancion === 1 ? 'instrumental' : lineas.length ? 'sincronizada' : 'sin-letra', lineas }), 900)
  }
  controlar = (accion, nueva) => {
    if (accion === 'reproducir-pausa') {
      posicion = ahora()
      desde = performance.now()
      sonando = !sonando
    } else if (accion === 'siguiente') return cambiarCancion(cancion + 1)
    else if (accion === 'anterior') return cambiarCancion(cancion - 1)
    else if (accion === 'buscar' && nueva !== undefined) {
      posicion = nueva
      desde = performance.now()
    }
    mandarMusica()
  }
  cambiarCancion(0)
  posicion = 47
  mandarMusica()
  const relojCancion = setInterval(() => {
    if (ahora() >= CANCIONES[cancion].duracion) cambiarCancion(cancion + 1)
  }, 500)

  // --- espectro: graves con pulso de 120 BPM, medios que respiran y agudos con ruido ---
  const cuadro = new Uint8Array(1 + 2 * BANDAS + 2)
  cuadro[0] = ESPECTRO
  const relojEspectro = setInterval(() => {
    const t = performance.now() / 1000
    const golpe = sonando ? Math.exp(-((t * 2) % 1) * 6) : 0
    // un "acorde" que cambia cada 2 s: picos en algunas bandas, como notas
    const acorde = Math.floor(t / 2)
    for (let b = 0; b < BANDAS; b++) {
      const x = b / BANDAS
      const nota = Math.exp(-(((b - 18 - (acorde % 5) * 4) / 2.2) ** 2)) * 0.25 + Math.exp(-(((b - 34 - (acorde % 3) * 5) / 3) ** 2)) * 0.18
      const base = sonando ? 0.62 - x * 0.42 + nota + Math.sin(t * 1.3 + b * 0.35) * 0.05 : 0
      const graves = x < 0.18 ? golpe * 0.3 : 0
      const agudos = x > 0.7 && Math.random() < 0.15 ? 0.2 : 0
      const v = (r: number) => Math.max(0, Math.min(1, base + graves + agudos + (Math.random() - 0.5) * 0.1 * r)) * 255
      cuadro[1 + b] = sonando ? v(1) : 0
      cuadro[1 + BANDAS + b] = sonando ? v(1.3) : 0
    }
    cuadro[1 + 2 * BANDAS] = sonando ? 170 + golpe * 50 : 0
    cuadro[2 + 2 * BANDAS] = sonando ? 165 + golpe * 50 : 0
    alEspectro(cuadro.slice())
  }, 1000 / 60)

  const pararIA = simularIA(deck.alIA, deck.alUsoIA, deck.alAvisoIA)

  return () => {
    pararIA()
    clearInterval(reloj)
    clearInterval(relojCancion)
    clearInterval(relojEspectro)
    clearInterval(relojAvisos)
    controlar = null
  }
}

// --- IA: una sesión de Claude que avanza sola por sus pasos, y otra esperando un permiso ---

const PASOS_SIM = [
  'Revisar la prueba del hook y el servidor',
  'Recibir los eventos de Claude en el agente',
  'Leer el uso de tokens y los límites',
  'Página IA en el panel (y simulador)',
  'Instalar los hooks desde la bandeja',
  'Compilar, capturas y probar en la tablet',
]
const HACIENDO_SIM = [
  'Leyendo servidor.ts',
  'Buscando «hook_event_name»',
  'Escribiendo ia.ts',
  'Editando protocolo.ts',
  'Typecheck the agent',
  'Escribiendo PaginaIA.tsx',
  'Editando ia.css',
  'Build the panel',
  'Capturas de la página IA',
]

function simularIA(alIA: (s: SesionIA[]) => void, alUso: (u: UsoIA) => void, alAviso: (a: AvisoIA) => void) {
  const hoy = new Date()
  const fecha = (atras: number) => {
    const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - atras)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const tokensDias = [2.1e6, 3.4e6, 0.6e6, 4.2e6, 2.8e6, 5.1e6, 3.6e6]
  let salida = 41_000
  const mandarUso = () =>
    alUso({
      dias: tokensDias.map((tokens, i) => ({ fecha: fecha(6 - i), tokens: i === 6 ? tokens + salida * 3 : tokens })),
      hoy: [
        { modelo: 'claude-opus-5-5', entrada: 3.1e6, cache: 48e6, salida: salida * 3 },
        { modelo: 'claude-haiku-5-5', entrada: 0.42e6, cache: 2e6, salida: 18_000 },
      ],
      limites: { cincoHoras: { porcentaje: 37 + salida / 20_000, reinicia: Date.now() + 2.4 * 3600_000 }, sieteDias: { porcentaje: 62, reinicia: Date.now() + 3.2 * 86400_000 }, cuando: Date.now() },
      bloqueo: null,
      conectado: true,
    })

  const esperando: SesionIA = {
    id: 'sim-2',
    fuente: 'Claude',
    proyecto: 'Cabina',
    estado: 'esperando',
    pedido: 'Revisa por qué falla la compilación del APK',
    haciendo: 'Comando: ./gradlew assembleDebug',
    herramientas: 7,
    pasos: [],
    mensaje: 'Claude necesita tu permiso para usar PowerShell',
    desde: Date.now() - 4 * 60_000,
    actualizada: Date.now() - 4 * 60_000,
  }
  let paso = 0
  let vuelta = 0
  let estado: SesionIA['estado'] = 'trabajando'
  let desde = Date.now() - 3 * 60_000
  let herramientas = 9
  const trabajando = (): SesionIA => ({
    id: 'sim-1',
    fuente: 'Claude',
    proyecto: 'Mirador',
    estado,
    pedido: 'Continuemos con la fase 7: la sección de IA',
    haciendo: estado === 'trabajando' ? HACIENDO_SIM[vuelta % HACIENDO_SIM.length] : undefined,
    herramientas,
    pasos: PASOS_SIM.map((texto, i): PasoIA => ({ texto, estado: i < paso ? 'hecho' : i === paso ? 'en_curso' : 'pendiente' })),
    mensaje: estado === 'listo' ? 'Listo: la página IA ya muestra las sesiones, el uso de hoy y los límites. Falta probarla en la tablet.' : undefined,
    desde,
    actualizada: Date.now(),
  })
  const mandar = () => alIA([trabajando(), esperando])
  mandar()
  mandarUso()

  const reloj = setInterval(() => {
    vuelta++
    if (estado === 'listo') {
      // a los 12 s vuelve a empezar
      if (Date.now() - desde > 12_000) {
        estado = 'trabajando'
        paso = 0
        herramientas = 0
        desde = Date.now()
      }
    } else {
      herramientas++
      salida += 1800
      if (vuelta % 3 === 0) paso++
      if (paso >= PASOS_SIM.length) {
        estado = 'listo'
        desde = Date.now()
        const s = trabajando()
        alAviso({ sesion: s.id, fuente: s.fuente, proyecto: s.proyecto, tipo: 'listo', texto: s.mensaje ?? 'Terminó' })
      }
      mandarUso()
    }
    mandar()
  }, 2500)
  return () => clearInterval(reloj)
}

const ICONO_DE_JUEGO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="256" height="256"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#19c3a6"/><stop offset="1" stop-color="#2456c9"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#g)"/><path d="M32 13l15 9v20l-15 9-15-9V22z" fill="#eafff9"/></svg>',
  )

export const listasDePrueba: ListaMusica[] = [
  { id: 'a', nombre: 'Para programar', canciones: 48 },
  { id: 'b', nombre: 'Me gusta (Mirador)', canciones: 12 },
  { id: 'c', nombre: 'Carretera', canciones: 87 },
]
export const cancionesDePrueba: Cancion[] = [
  ['Luz de media tarde', 'Orquesta de Prueba', 214],
  ['Café a las seis', 'Los Ejemplos', 187],
  ['Línea dos', 'Metro Imaginario', 243],
  ['Lluvia en el patio', 'Orquesta de Prueba', 201],
  ['Domingo sin prisa', 'Los Ejemplos', 176],
  ['Mapa del sur', 'Metro Imaginario', 259],
].map(([titulo, artista, duracion], i) => ({ id: `prueba-${i}`, titulo, artista, duracion }) as Cancion)
