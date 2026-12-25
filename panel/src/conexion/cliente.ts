/**
 * Conexión con el agente de la PC.
 *
 * Prueba las direcciones de la plataforma una tras otra y, si se corta, vuelve a intentar
 * sola (cada vez esperando un poco más, hasta 4 s). Mientras no hay agente, los últimos datos
 * se quedan en pantalla. En el navegador de desarrollo, si a los 2,5 s no apareció el agente,
 * se usan datos inventados; en cuanto el agente aparece, se pasa a los reales.
 */
import { CIERRE, ESPECTRO, leerMensaje, PANTALLA, PROTOCOLO, SONIDO, type AccionAudio, type AccionDiscord, type AjustesPantalla, type AccionMusica, type AccionNotificacion, type AccionObs, type DeAgente, type DePanel, type FuenteSonido, type LadoCamara, type Sistema } from '../../../shared/protocolo'
import { recibirIconoApp, recibirNotificaciones } from '../estado/avisos'
import { recibirAvisoIA, recibirSesionesIA, recibirUsoIA } from '../estado/ia'
import { recibirCamara } from '../estado/camara'
import { recibirChat, recibirChats, recibirOrdenes, useChats } from '../estado/chats'
import { recibirCanciones, recibirListasMusica, recibirMetrolist, useMetrolist } from '../estado/metrolist'
import { fpsDelSistema, recibirDiscord, recibirIconoJuego, recibirJuego, recibirObs } from '../estado/juego'
import { historial, vaciarHistorial } from '../estado/historial'
import { recibirEspectro, recibirLetra, recibirMusica, recibirPortada, useMusica } from '../estado/musica'
import { usePanel } from '../estado/panel'
import { forzarSimulador, type Platform } from '../platform'
import { marcarResultado, useDeck } from '../estado/deck'
import { crearSimulador, equipoDePrueba, simularBoton, chatDePrueba, chatsDePrueba, ordenesDePrueba, simularControl, simularDiscord, simularNotificacion, simularObs, listasDePrueba, cancionesDePrueba } from './simulador'
import { BINARIO, crearSesion, TEXTO, type Sesion } from './cifrado'
import { firmar, guardarVinculo, leerVinculo } from './vinculo'
import { cambiarSonido, elegirFuente, recibirSonido, useSonido } from '../musica/transmision'
import { cambiarPantalla, guardarAjustes, recibirCuadro, recibirRetraso, usePantalla } from '../pantalla/video'

/** Sin que llegue nada en este tiempo (la PC manda un ping cada 3 s), se da por cortada. */
const SILENCIO_MS = 10_000
let iniciada = false
/** Pide conectarse ya (por ejemplo, recién vinculada por Wi-Fi); lo pone `iniciarConexion`. */
let alReconectar: (() => void) | null = null
export const reconectarAhora = () => alReconectar?.()
/** Manda un mensaje al agente si hay conexión (lo pone `conectar`). */
let enviarAlAgente: ((m: DePanel) => void) | null = null
/** Por USB, la PC no reconoció la firma (perdió el vínculo, o es otra PC): se pide uno nuevo. */
let vinculoRechazadoUsb = false

/**
 * Un botón de la música. La pantalla responde al instante (sin esperar a la PC): luego llega
 * el estado real y lo corrige si hiciera falta.
 */
export function controlarMusica(accion: AccionMusica, posicion?: number) {
  const { musica } = useMusica.getState()
  if (musica.activa) {
    if (accion === 'reproducir-pausa')
      recibirMusica({ ...musica, posicion: posicionAhora(), estado: musica.estado === 'reproduciendo' ? 'pausa' : 'reproduciendo' })
    if (accion === 'buscar' && posicion !== undefined) recibirMusica({ ...musica, posicion })
  }
  if (usePanel.getState().conexion === 'simulador') simularControl(accion, posicion)
  else enviarAlAgente?.({ tipo: 'musica', accion, posicion })
}

/**
 * Tocaron un botón del deck: se manda solo su id (qué hace lo sabe la PC). Si en 8 s no llega
 * respuesta, se marca como error para que el botón no se quede «enviando» para siempre.
 */
export function tocarBoton(id: string) {
  marcarResultado(id, 'enviando')
  if (usePanel.getState().conexion === 'simulador') return void simularBoton(id)
  if (!enviarAlAgente) return marcarResultado(id, 'error', 'Sin conexión con la PC')
  enviarAlAgente({ tipo: 'deck', id })
  setTimeout(() => {
    if (useDeck.getState().resultados[id]?.estado === 'enviando') marcarResultado(id, 'error', 'La PC no respondió')
  }, 8000)
}

/** El botón del sonido de la PC (página Música): prende el sonido aquí y se lo pide a la PC. */
export function alternarSonido() {
  const { activo, fuente } = useSonido.getState()
  cambiarSonido(!activo)
  enviarAlAgente?.({ tipo: 'sonido', activo: !activo, fuente })
}

/** Ver (o dejar de ver) la pantalla de la PC aquí. */
export function verPantalla(activo: boolean) {
  cambiarPantalla(activo)
  enviarAlAgente?.({ tipo: 'pantalla', activo, ajustes: usePantalla.getState().ajustes })
}

/** Otros ajustes: se guardan y, si se está viendo, la PC cambia la captura al momento. */
export function ajustarPantalla(cambio: Partial<AjustesPantalla>) {
  guardarAjustes({ ...usePantalla.getState().ajustes, ...cambio })
  if (usePantalla.getState().activo) verPantalla(true)
}

/** Ya se dibujó el cuadro que salió del agente en `t`: el agente calcula el retraso. */
export function ecoPantalla(t: number) {
  enviarAlAgente?.({ tipo: 'pantallaEco', t })
}

/** Solo la música o todo el audio de la PC; si ya está sonando, la PC cambia de captura al momento. */
export function cambiarFuenteSonido(fuente: FuenteSonido) {
  elegirFuente(fuente)
  if (useSonido.getState().activo) enviarAlAgente?.({ tipo: 'sonido', activo: true, fuente })
}

const enSimulador = () => usePanel.getState().conexion === 'simulador'

/** Elegir canciones en Metrolist (musica/Canciones.tsx); las respuestas llegan como mensaje aparte. */
export function pedirListasMusica() {
  if (enSimulador()) return recibirListasMusica(listasDePrueba)
  enviarAlAgente?.({ tipo: 'metrolist', accion: 'listas' })
}
export function pedirCanciones(de: string, titulo: string) {
  useMetrolist.setState({ de, titulo, canciones: null, error: null })
  if (enSimulador()) return recibirCanciones(de, cancionesDePrueba)
  enviarAlAgente?.({ tipo: 'metrolist', accion: 'lista', de })
}
export function buscarCanciones(de: string) {
  useMetrolist.setState({ de, titulo: null, canciones: null, error: null })
  if (enSimulador()) return recibirCanciones(de, cancionesDePrueba.slice(0, 4))
  enviarAlAgente?.({ tipo: 'metrolist', accion: 'buscar', de })
}
export function ponerCanciones(ids: string[]) {
  marcarResultado('metrolist:poner', 'enviando')
  if (enSimulador()) return simularControl('siguiente')
  enviarAlAgente?.({ tipo: 'metrolist', accion: 'poner', ids: ids.slice(0, 300) })
}
/** Me gusta a la que suena: se ve al instante; si la PC dice que no se pudo, se quita. */
export function darMeGusta() {
  const { estado } = useMetrolist.getState()
  if (estado.gusta) return
  recibirMetrolist({ ...estado, gusta: true })
  if (!enSimulador()) enviarAlAgente?.({ tipo: 'metrolist', accion: 'gusta' })
}

/** La lista de chats de Claude, o uno: la respuesta llega como mensaje aparte. */
export function pedirChats() {
  if (usePanel.getState().conexion === 'simulador') return recibirChats(chatsDePrueba())
  enviarAlAgente?.({ tipo: 'chats' })
}

export function pedirChat(id: string) {
  if (usePanel.getState().conexion === 'simulador') return recibirChat(id, chatDePrueba(id))
  enviarAlAgente?.({ tipo: 'chat', id })
}

/** Una orden para Claude: sigue un chat, o empieza uno en una carpeta de las elegidas en la PC. */
export function darOrden(texto: string, destino: { chat: string } | { carpeta: string }) {
  useChats.setState({ esperandoChat: 'carpeta' in destino })
  if (usePanel.getState().conexion === 'simulador') return recibirOrdenes(ordenesDePrueba(true))
  enviarAlAgente?.({ tipo: 'orden', texto, ...destino })
}

export function darPermiso(id: string, permitir: boolean) {
  if (usePanel.getState().conexion === 'simulador') return recibirOrdenes(ordenesDePrueba())
  enviarAlAgente?.({ tipo: 'permiso', id, permitir })
}

export function pararOrden() {
  if (usePanel.getState().conexion === 'simulador') return recibirOrdenes(ordenesDePrueba())
  enviarAlAgente?.({ tipo: 'pararOrden' })
}

/** La tablet como cámara de la PC: la respuesta llega como estado («camara»). */
export function usarCamara(activa: boolean, lado: LadoCamara) {
  if (usePanel.getState().conexion === 'simulador') return recibirCamara({ activa, lado, virtual: activa, aviso: null })
  enviarAlAgente?.({ tipo: 'camara', activa, lado })
}

/** Un botón de la tarjeta Discord: la respuesta llega como la de un botón con id «discord:<acción>». */
export function accionDiscord(accion: AccionDiscord) {
  const id = `discord:${accion}`
  marcarResultado(id, 'enviando')
  if (usePanel.getState().conexion === 'simulador') return void simularDiscord(accion)
  if (!enviarAlAgente) return marcarResultado(id, 'error', 'Sin conexión con la PC')
  enviarAlAgente({ tipo: 'discord', accion })
  setTimeout(() => {
    if (useDeck.getState().resultados[id]?.estado === 'enviando') marcarResultado(id, 'error', 'La PC no respondió')
  }, 8000)
}

/** Un botón de OBS de la página Juego: la respuesta llega como la de un botón con id «obs:<acción>». */
export function accionObs(accion: AccionObs) {
  const id = `obs:${accion}`
  marcarResultado(id, 'enviando')
  if (usePanel.getState().conexion === 'simulador') return void simularObs(accion)
  if (!enviarAlAgente) return marcarResultado(id, 'error', 'Sin conexión con la PC')
  enviarAlAgente({ tipo: 'obs', accion })
  setTimeout(() => {
    if (useDeck.getState().resultados[id]?.estado === 'enviando') marcarResultado(id, 'error', 'La PC no respondió')
  }, 8000)
}

/** Volumen y micrófono desde los controles rápidos: la respuesta llega con el id «audio:<acción>». */
export function controlAudio(accion: AccionAudio) {
  const id = `audio:${accion}`
  if (usePanel.getState().conexion === 'simulador') return void simularBoton({ subir: 'vol+', bajar: 'vol-', silenciar: 'mute', microfono: 'mic' }[accion])
  marcarResultado(id, 'enviando')
  if (!enviarAlAgente) return marcarResultado(id, 'error', 'Sin conexión con la PC')
  enviarAlAgente({ tipo: 'audio', accion })
  setTimeout(() => {
    if (useDeck.getState().resultados[id]?.estado === 'enviando') marcarResultado(id, 'error', 'La PC no respondió')
  }, 8000)
}

/** Descartar notificaciones o silenciar apps. */
export function accionNotificacion(a: AccionNotificacion) {
  if (usePanel.getState().conexion === 'simulador') return simularNotificacion(a)
  enviarAlAgente?.({ tipo: 'notificacion', ...a })
}

function posicionAhora() {
  const { musica, llegada } = useMusica.getState()
  if (!musica.activa) return 0
  return musica.posicion + (musica.estado === 'reproduciendo' ? (performance.now() - llegada) / 1000 : 0)
}

function guardarSistema(s: Sistema) {
  historial.cpu.agregar(s.cpu.carga)
  historial.ram.agregar((100 * s.ram.usada) / Math.max(1, s.ram.total))
  historial.bajada.agregar(s.red.bajada)
  historial.subida.agregar(s.red.subida)
  // los sensores pueden faltar (programa de sensores cerrado) o venir a medias (sin administrador):
  // solo se guarda lo que llegó, para no dibujar ceros falsos
  const gpu = s.sensores?.gpu
  if (gpu?.carga != null) historial.gpu.agregar(gpu.carga)
  if (gpu?.temperatura != null) historial.gpuTemperatura.agregar(gpu.temperatura)
  if (gpu?.puntoCaliente != null) historial.puntoCaliente.agregar(gpu.puntoCaliente)
  const cpuTemp = s.sensores?.cpu.temperatura
  if (cpuTemp != null) historial.cpuTemperatura.agregar(cpuTemp)
  usePanel.setState({ sistema: s })
  fpsDelSistema(s)
}

export function iniciarConexion(platform: Platform) {
  // React en desarrollo monta dos veces los efectos: una sola conexión
  if (iniciada) return
  iniciada = true

  // las direcciones se vuelven a pedir en cada ronda: el vínculo del Wi-Fi puede llegar después
  let ronda: string[] = []
  let espera = 1000
  let pararSimulador: (() => void) | null = null

  function usarSimulador() {
    if (pararSimulador || usePanel.getState().conexion === 'conectada') return
    vaciarHistorial()
    usePanel.setState({ conexion: 'simulador', equipo: equipoDePrueba, latencia: null })
    recibirOrdenes(ordenesDePrueba())
    recibirMetrolist({ conectado: true, gusta: false })
    pararSimulador = crearSimulador(guardarSistema, recibirMusica, recibirPortada, recibirEspectro, {
      alDeck: deck => useDeck.setState({ deck }),
      alAudio: audio => useDeck.setState({ audio }),
      alResultado: (id, ok, error) => marcarResultado(id, ok ? 'hecho' : 'error', error),
      alNotificaciones: recibirNotificaciones,
      alIA: recibirSesionesIA,
      alUsoIA: recibirUsoIA,
      alAvisoIA: recibirAvisoIA,
      alLetra: recibirLetra,
      alModo: (activo, noMolestar) => useDeck.setState({ modo: { activo, noMolestar } }),
      alJuego: recibirJuego,
      alIconoJuego: recibirIconoJuego,
      alObs: recibirObs,
      alDiscord: recibirDiscord,
    })
  }

  let reloj: ReturnType<typeof setTimeout> | undefined
  let enCurso = false
  let rondasFallidas = 0

  /** Prueba la siguiente dirección; al terminar la ronda (USB y luego Wi-Fi), espera un poco. */
  function siguiente() {
    enCurso = false
    if (ronda.length > 0) return void (reloj = setTimeout(conectar, 150))
    // cada 3 rondas sin suerte, se busca la PC en la red por si cambió de IP
    if (++rondasFallidas % 3 === 0) void buscarPcPerdida()
    reloj = setTimeout(conectar, espera)
    espera = Math.min(4000, espera * 1.6)
  }

  /** La PC vinculada no responde en sus IPs guardadas: se la busca por su id fijo (UDP). */
  async function buscarPcPerdida() {
    const v = leerVinculo()
    if (!v?.equipoId || !platform.buscarPcs) return
    const pc = (await platform.buscarPcs()).find(p => p.id === v.equipoId)
    if (!pc || v.direcciones.includes(pc.host)) return
    const nuevo = { ...v, direcciones: [pc.host, ...v.direcciones] }
    guardarVinculo(nuevo)
    usePanel.setState({ vinculo: nuevo.direcciones })
    ronda = []
  }

  alReconectar = () => {
    if (enCurso || usePanel.getState().conexion === 'conectada') return
    clearTimeout(reloj)
    espera = 1000
    ronda = []
    conectar()
  }

  function conectar() {
    enCurso = true
    if (ronda.length === 0) ronda = platform.direcciones()
    const url = ronda.shift()!
    // localhost = esta PC (USB con adb reverse, o el navegador); cualquier otra = Wi-Fi
    const local = /^ws:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url)
    const via = local ? platform.via : 'wifi'
    let ws: WebSocket
    try {
      ws = new WebSocket(url)
    } catch {
      siguiente()
      return
    }
    // Por USB y Wi-Fi, después de firmar el reto todo va cifrado (ver cifrado.ts). Las colas mantienen
    // el orden: cifrar y descifrar con WebCrypto es asíncrono y los mensajes no deben cruzarse.
    let sesion: Promise<Sesion> | null = null
    let salida = Promise.resolve()
    let entrada = Promise.resolve()
    // un mensaje que falla no debe detener a los que vienen detrás en su cola
    const anotar = (e: unknown) => console.warn('Mensaje:', e)
    // Si la PC se apaga de golpe o se cae la red, nadie avisa del cierre: se nota porque deja de
    // llegar todo (la PC manda un ping cada 3 s)
    let ultimo = performance.now()
    let vigilante: ReturnType<typeof setInterval> | undefined
    const enviar = (m: DePanel) => {
      if (ws.readyState !== WebSocket.OPEN) return
      const texto = JSON.stringify(m)
      if (!sesion) return void ws.send(texto)
      const s = sesion
      salida = salida.then(async () => {
        const paquete = await (await s).cifrar(TEXTO, texto)
        if (ws.readyState === WebSocket.OPEN) ws.send(paquete)
      }).catch(anotar)
    }
    // el espectro llega en binario: como ArrayBuffer se lee directo, sin convertir
    ws.binaryType = 'arraybuffer'
    // una IP que no responde puede tardar mucho en dar error: a los 3 s se pasa a la siguiente
    const plazo = setTimeout(() => ws.readyState === WebSocket.CONNECTING && ws.close(), 3000)
    const saludar = () => enviar({ tipo: 'hola', protocolo: PROTOCOLO, version: __MIRADOR_VERSION__, dispositivo: platform.nombre })

    ws.onopen = () => {
      clearTimeout(plazo)
      espera = 1000
      rondasFallidas = 0
      ronda = []
      enviarAlAgente = enviar
      // la tablet saluda después de entrar (antes de la firma la PC no escucha nada más)
      if (via === 'navegador') saludar()
    }

    const recibirBinario = (cuadro: Uint8Array) => {
      if (usePanel.getState().conexion !== 'conectada') return
      if (cuadro[0] === ESPECTRO) recibirEspectro(cuadro)
      else if (cuadro[0] === SONIDO) recibirSonido(cuadro)
      else if (cuadro[0] === PANTALLA) recibirCuadro(cuadro)
    }
    ws.onmessage = e => {
      ultimo = performance.now()
      if (sesion) {
        // ya dentro: todo llega cifrado (y en binario)
        if (!(e.data instanceof ArrayBuffer)) return
        const paquete = e.data
        const s = sesion
        entrada = entrada.then(async () => {
          const claro = await (await s).descifrar(paquete)
          if (!claro) return
          if (claro.tipo === BINARIO) recibirBinario(claro.datos)
          else {
            const m = leerMensaje<DeAgente>(new TextDecoder().decode(claro.datos))
            if (m) procesar(m)
          }
        }).catch(anotar)
        return
      }
      if (via === 'navegador' && e.data instanceof ArrayBuffer) return recibirBinario(new Uint8Array(e.data))
      if (typeof e.data !== 'string') return
      const m = leerMensaje<DeAgente>(e.data)
      if (!m) return
      // La tablet, antes de entrar, solo escucha el reto (y por el cable, el vínculo nuevo). Sin esto,
      // cualquier aparato de la red que se hiciera pasar por la PC podía mandar un «vinculo» falso.
      if (via !== 'navegador' && m.tipo !== 'reto' && !(m.tipo === 'vinculo' && via === 'usb')) return
      procesar(m)
    }

    function procesar(m: DeAgente) {
      switch (m.tipo) {
        case 'hola':
          // datos reales: fuera el simulador y su historial inventado
          if (pararSimulador) {
            pararSimulador()
            pararSimulador = null
            vaciarHistorial()
            recibirOrdenes(null)
          }
          usePanel.setState({ conexion: 'conectada', equipo: m.equipo, via })
          vigilante ??= setInterval(() => performance.now() - ultimo > SILENCIO_MS && ws.close(), 2000)
          if (via !== 'navegador') saludar()
          // la PC olvida quién pidió el sonido al cortarse la conexión: se le vuelve a pedir
          if (useSonido.getState().activo) enviar({ tipo: 'sonido', activo: true, fuente: useSonido.getState().fuente })
          if (usePantalla.getState().activo) {
            cambiarPantalla(true) // decodificador nuevo: la PC empieza desde un cuadro clave
            enviar({ tipo: 'pantalla', activo: true, ajustes: usePantalla.getState().ajustes })
          }
          // por el cable, la tablet renueva su vínculo (las IPs de la PC pueden haber cambiado)
          if (via === 'usb') enviar({ tipo: 'vincular', dispositivo: platform.nombre })
          break
        case 'reto': {
          // hay que firmar el reto para entrar; desde ahí, todo cifrado con las llaves que salen
          // del vínculo y de este reto. Por el cable y sin vínculo que sirva, se pide uno: la PC
          // pregunta en pantalla y, si lo aceptan, lo manda y cierra para entrar ya con él
          if (sesion) break
          const v = leerVinculo()
          if (via === 'usb' && (!v || vinculoRechazadoUsb)) {
            enviar({ tipo: 'vincular', dispositivo: platform.nombre })
            break
          }
          if (!v) break
          void firmar(v, m.reto).then(firma => {
            enviar({ tipo: 'respuesta', id: v.id, firma })
            sesion = crearSesion(v.llave, m.reto)
          })
          break
        }
        case 'vinculo':
          // solo por el cable (lo filtra onmessage): por la red nadie puede cambiar el vínculo
          vinculoRechazadoUsb = false
          guardarVinculo(m.vinculo)
          usePanel.setState({ vinculo: m.vinculo.direcciones })
          break
        case 'sistema':
          guardarSistema(m.datos)
          break
        case 'ping':
          enviar({ tipo: 'pong', id: m.id })
          break
        case 'latencia':
          usePanel.setState({ latencia: m.ms })
          break
        case 'musica':
          recibirMusica(m.datos)
          break
        case 'letra':
          recibirLetra(m.letra)
          break
        case 'portada':
          recibirPortada(m.id, `data:${m.mime};base64,${m.datos}`)
          break
        case 'deck':
          useDeck.setState({ deck: m.deck })
          break
        case 'juego':
          recibirJuego(m.juego)
          break
        case 'iconoJuego':
          recibirIconoJuego(m.pid, m.icono)
          break
        case 'metrolist':
          recibirMetrolist(m.metrolist)
          break
        case 'listasMusica':
          recibirListasMusica(m.listas, m.error)
          break
        case 'canciones':
          recibirCanciones(m.de, m.canciones, m.error)
          break
        case 'obs':
          recibirObs(m.obs)
          break
        case 'discord':
          recibirDiscord(m.discord)
          break
        case 'camara':
          recibirCamara(m.camara)
          break
        case 'modo':
          useDeck.setState({ modo: { activo: m.activo, noMolestar: m.noMolestar } })
          break
        case 'deckHecho':
          marcarResultado(m.id, m.ok ? 'hecho' : 'error', m.error)
          if (m.id === 'metrolist:gusta' && !m.ok) recibirMetrolist({ ...useMetrolist.getState().estado, gusta: false })
          break
        case 'audio':
          useDeck.setState({ audio: m.estado })
          break
        case 'notificaciones':
          recibirNotificaciones(m.estado)
          break
        case 'iconoApp':
          recibirIconoApp(m.app, m.icono)
          break
        case 'ia':
          recibirSesionesIA(m.sesiones)
          break
        case 'avisoIA':
          recibirAvisoIA(m.aviso)
          break
        case 'usoIA':
          recibirUsoIA(m.uso)
          break
        case 'chats':
          recibirChats(m.chats)
          break
        case 'chat':
          recibirChat(m.id, m.chat)
          break
        case 'ordenes':
          recibirOrdenes(m.estado)
          break
        case 'pantallaRetraso':
          recibirRetraso(m.ms)
          break
      }
    }

    ws.onclose = e => {
      clearTimeout(plazo)
      clearInterval(vigilante)
      if (via === 'usb' && e.code === CIERRE.firmaIncorrecta) vinculoRechazadoUsb = true
      if (enviarAlAgente === enviar) enviarAlAgente = null
      if (usePanel.getState().conexion === 'conectada') usePanel.setState({ conexion: 'buscando', latencia: null })
      siguiente()
    }
  }

  if (forzarSimulador) return usarSimulador()
  conectar()
  if (platform.permiteSimulador) setTimeout(usarSimulador, 2500)
}
