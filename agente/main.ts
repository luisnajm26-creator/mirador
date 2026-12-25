/**
 * Agente de Mirador: vive en la bandeja de Windows (sin ventana) y le manda a los paneles
 * los datos de esta PC.
 */
import { spawnSync } from 'node:child_process'
import { app, dialog, Menu, nativeImage, safeStorage, shell, Tray } from 'electron'
import os from 'node:os'
import path from 'node:path'
import { deckVisible, PUERTO, textoQr, type BotonDeck, type Notificacion } from '../shared/protocolo.js'
import { ejecutar } from './acciones.js'
import { iniciarAjustes } from './ajustes.js'
import { responderBusquedas } from './busqueda.js'
import { abrirSobre, acordarLlave, cerrarSobre, codigoNuevo } from './emparejar.js'
import { crearVentanaVincular } from './ventanaVincular.js'
import { iniciarAyudante } from './ayudante.js'
import { iniciarCamara } from './camara.js'
import { iniciarChats } from './chats.js'
import { iniciarClaudeCode } from './claudeCode.js'
import { iniciarIA } from './ia.js'
import { iniciarLetras } from './letras.js'
import { iniciarModos } from './modos.js'
import { iniciarJuegos } from './juegos.js'
import { pedirLimites } from './limites.js'
import { iniciarMetrolist } from './metrolist.js'
import { iniciarObs } from './obs.js'
import { iniciarOrdenes } from './ordenes.js'
import { iniciarUso } from './uso.js'
import { crearLector, leerEquipo } from './datos.js'
import { iniciarDeck } from './deck.js'
import { iniciarDiscord } from './discord.js'
import { prepararEditor } from './editor.js'
import { iniciarSalud } from './salud.js'
import { iniciarSensores } from './sensores.js'
import { iniciarPantalla, resolucionesVirtuales } from './pantalla.js'
import { iniciarServidor } from './servidor.js'
import { encontrarAdb, vigilarUsb } from './usb.js'
import { direccionesLocales, iniciarVinculos } from './vinculos.js'

let bandeja: Tray | null = null

// El id de la app en Windows: agrupa sus avisos y es el nombre de su entrada en «Iniciar con
// Windows». Va antes de todo: si --desinstalar no lo pone, busca la entrada con otro nombre y no la quita.
if (process.platform === 'win32') app.setAppUserModelId('io.github.luisnajm26creator.mirador')

if (process.argv.includes('--desinstalar')) {
  // Lo corre el desinstalador antes de borrar los archivos (resources/instalador.nsh): deja la PC
  // como estaba. Va antes del candado de «una sola copia» porque el agente puede seguir abierto.
  void app.whenReady().then(() => {
    try {
      const claude = iniciarClaudeCode(app.getPath('userData'))
      if (claude.conectado()) claude.desconectar()
    } catch (e) {
      console.error('No se pudo desconectar Claude Code:', e)
    }
    app.setLoginItemSettings({ openAtLogin: false })
    try {
      iniciarAjustes(app.getPath('userData')).olvidarInicioConfigurado()
    } catch (e) {
      console.error(e)
    }
    // la tarea de los sensores se creó con administrador: si Windows no deja quitarla así, se queda
    // (no hace nada sin el programa); se quita desde la bandeja antes de desinstalar
    spawnSync('schtasks', ['/Delete', '/TN', 'Mirador Sensores', '/F'], { windowsHide: true })
    app.exit(0)
  })
} else if (!app.requestSingleInstanceLock()) {
  // ya hay un agente abierto: este se cierra
  app.quit()
} else {
  app.whenReady()
    .then(arrancar)
    .catch(e => {
      console.error(e)
      dialog.showErrorBox('Mirador no pudo abrir', e instanceof Error ? e.message : String(e))
      app.exit(1)
    })
}

async function arrancar() {
  // Por encima de lo normal: Mirador casi no usa CPU, pero con la PC al 100 % (una compilación)
  // competía de igual a igual con decenas de hilos y los datos le llegaban tarde a la tablet.
  // Así Windows lo atiende primero, y lo que compila apenas lo nota.
  try {
    os.setPriority(os.constants.priority.PRIORITY_ABOVE_NORMAL)
  } catch {
    // sin permiso para subirla: sigue igual
  }
  const raiz = app.getAppPath()
  // Los programas en C#. En desarrollo, junto al código (npm run ayudante / sensores). Instalada,
  // en resources/programas: dentro de app.asar Windows no puede ejecutar nada.
  const programas = app.isPackaged
    ? {
        ayudante: path.join(process.resourcesPath, 'programas', 'ayudante', 'MiradorAyudante.exe'),
        sensores: path.join(process.resourcesPath, 'programas', 'sensores', 'MiradorSensores.exe'),
        tareaSensores: path.join(process.resourcesPath, 'tarea-sensores.ps1'),
      }
    : {
        ayudante: path.join(raiz, 'dist-ayudante', 'MiradorAyudante.exe'),
        sensores: path.join(raiz, 'dist-sensores', 'MiradorSensores.exe'),
        tareaSensores: path.join(raiz, 'agente', 'tarea-sensores.ps1'),
      }

  const equipo = { ...(await leerEquipo()), resoluciones: resolucionesVirtuales() }
  const vinculos = iniciarVinculos(app.getPath('userData'))
  const deck = iniciarDeck(app.getPath('userData'))
  const ajustes = iniciarAjustes(app.getPath('userData'))
  // Instalada, la primera vez arranca con Windows (un panel que hay que abrir a mano no sirve de
  // mucho). Se quita desde la bandeja: «Iniciar con Windows».
  if (app.isPackaged && !ajustes.inicioConfigurado()) {
    app.setLoginItemSettings({ openAtLogin: true })
    ajustes.marcarInicioConfigurado()
  }

  // vincular una tablet sin cable: un código que vale 10 minutos y 5 intentos
  const ventanaVincular = crearVentanaVincular(raiz)
  let emparejando: { codigo: string; hasta: number; fallos: number; reloj: ReturnType<typeof setTimeout> } | null = null
  const terminarEmparejamiento = () => {
    if (emparejando) clearTimeout(emparejando.reloj)
    emparejando = null
  }
  const empezarEmparejamiento = () => {
    terminarEmparejamiento()
    // si la tablet quedó bloqueada por intentos fallidos, el código tampoco entraría
    servidor.perdonar()
    // MIRADOR_CODIGO: un código fijo, solo para probar (desarrollo)
    const codigo = process.env.MIRADOR_CODIGO || codigoNuevo()
    const hasta = Date.now() + 10 * 60_000
    const reloj = setTimeout(() => {
      terminarEmparejamiento()
      ventanaVincular.vencido('Pasaron 10 minutos.')
    }, hasta - Date.now())
    emparejando = { codigo, hasta, fallos: 0, reloj }
    const direcciones = direccionesLocales()
    // si la persona cierra la ventana, el código deja de valer
    ventanaVincular.mostrar(codigo, textoQr(direcciones, PUERTO, codigo), direcciones, hasta, terminarEmparejamiento)
  }
  /**
   * Por USB, una tablet sin vínculo pide uno. Cualquier app de la tablet puede abrir ese puerto, así
   * que se pregunta aquí. Una pregunta a la vez y, tras un «No», 10 minutos sin volver a preguntar
   * (si no, una app insistente llenaría la pantalla de ventanas).
   */
  let preguntando = false
  let ultimoNo = 0
  async function confirmarVinculo(dispositivo: string) {
    if (preguntando || Date.now() - ultimoNo < 10 * 60_000) return false
    preguntando = true
    try {
      const { response } = await dialog.showMessageBox({
        type: 'question',
        title: 'Mirador',
        message: `¿Vincular la tablet «${dispositivo}»?`,
        detail: 'La pidió por el cable USB. Con el vínculo podrá ver los datos de esta PC y usar el deck, también por Wi-Fi.\n\nSi no estás conectando tu tablet ahora, elige «No».',
        buttons: ['Vincular', 'No'],
        defaultId: 1, // un Enter que ibas a dar en otra ventana no debe dar acceso
        cancelId: 1,
        noLink: true,
      })
      if (response !== 0) ultimoNo = Date.now()
      return response === 0
    } finally {
      preguntando = false
    }
  }
  responderBusquedas(() => ({ id: ajustes.equipoId(), nombre: equipo.nombre }))
  // las notificaciones tal cual las lee el ayudante; a la tablet van sin las apps silenciadas
  let notificaciones: { permitido: boolean; lista: Notificacion[] } = { permitido: true, lista: [] }
  const mandarNotificaciones = () => {
    const silenciadas = ajustes.silenciadas()
    servidor.enviarNotificaciones({
      permitido: notificaciones.permitido,
      lista: notificaciones.lista.filter(n => !silenciadas.some(s => s.app === n.app)),
      silenciadas,
    })
  }
  // fase 7: lo que hacen Claude y otras IAs, y cuánto se ha usado Claude
  const claudeCode = iniciarClaudeCode(app.getPath('userData'))
  // ya conectado: repara la línea de estado (su script pudo quedar en la carpeta de otro agente)
  try {
    if (claudeCode.conectado()) claudeCode.conectar()
  } catch (e) {
    console.error('Claude Code:', e)
  }
  const ia = iniciarIA({
    cambio: sesiones => {
      servidor.enviarIA(sesiones)
      actualizarMenu()
    },
    aviso: a => servidor.enviarAvisoIA(a),
  })
  const uso = iniciarUso({ cambio: u => servidor.enviarUsoIA(u), conectado: () => claudeCode.conectado(), limites: () => pedirLimites() }, path.join(app.getPath('userData'), 'limites.json'))
  const chats = iniciarChats()
  const ordenes = iniciarOrdenes({
    carpetas: () => ajustes.carpetasClaude(),
    carpetaDeChat: id => chats.carpeta(id),
    ocupado: id => ia.lista().some(s => s.id === id && s.estado === 'trabajando'),
    alCambiar: e => servidor.enviarOrdenes(e),
  })
  // letras sincronizadas (lrclib.net): se buscan al cambiar de canción
  const letras = iniciarLetras(app.getPath('userData'), { cambio: l => servidor.enviarLetra(l), activas: () => ajustes.letras() })
  let ultimaMusica: Parameters<typeof letras.alCambiarMusica>[0] = { activa: false }

  // OBS: la contraseña se guarda cifrada por Windows (safeStorage) y solo se descifra para conectarse
  const obs = iniciarObs({
    configuracion: () => {
      const c = ajustes.obs()
      let contrasena: string | null = null
      try {
        if (c.contrasenaCifrada) contrasena = safeStorage.decryptString(Buffer.from(c.contrasenaCifrada, 'base64'))
      } catch {}
      return { activo: c.activo, puerto: c.puerto, contrasena, automatica: c.automatica }
    },
    alCambiar: e => {
      servidor.enviarObs(e)
      actualizarMenu()
    },
  })
  // la tablet como cámara: scrcpy y la cámara virtual de OBS
  const camara = iniciarCamara({
    adb: encontrarAdb(),
    serie: modelo => usb.tablets().find(t => t.modelo === modelo)?.serie ?? null,
    camaraVirtual: si => obs.camaraVirtual(si),
    alCambiar: e => servidor.enviarCamara(e),
  })
  // Discord: igual que OBS, lo secreto se guarda cifrado por Windows
  const cifrar = (texto: string) => safeStorage.encryptString(texto).toString('base64')
  const descifrar = (texto: string | null) => {
    try {
      return texto ? safeStorage.decryptString(Buffer.from(texto, 'base64')) : null
    } catch {
      return null
    }
  }
  const metrolist = iniciarMetrolist({
    configuracion: () => {
      const c = ajustes.metrolist()
      return { activo: c.activo, puerto: c.puerto, llave: descifrar(c.llaveCifrada) }
    },
    alCambiar: e => servidor.enviarMetrolist(e),
  })
  const discord = iniciarDiscord({
    configuracion: () => {
      const c = ajustes.discord()
      const llave = descifrar(c.llaveCifrada)
      return { activo: c.activo, id: c.id, secreto: descifrar(c.secretoCifrado), llave: llave ? JSON.parse(llave) : null }
    },
    guardarLlave: llave => ajustes.cambiarDiscord({ ...ajustes.discord(), llaveCifrada: cifrar(JSON.stringify(llave)) }),
    alCambiar: e => servidor.enviarDiscord(e),
  })
  // el último ping a internet (el ayudante lo mide mientras haya una tablet conectada)
  let ultimoPing: number | null = null
  // el juego que se está jugando: tiempo, ping, y la repetición de OBS sola
  const juegos = iniciarJuegos(app.getPath('userData'), {
    cambio: j => servidor.enviarJuego(j),
    empieza: j => {
      void obs.alEmpezarJuego()
      if (j.ruta) void ayudante.icono(j.ruta).then(icono => icono && servidor.enviarIconoJuego(j.pid, icono))
    },
    termina: () => void obs.alTerminarJuego(),
  })
  const pantalla = iniciarPantalla(
    (cuadro, clave) => servidor.enviarPantalla(cuadro, clave),
    (si, resolucion) => ayudante.monitorVirtual(si, resolucion),
  )
  let problema: string | null = null
  const servidor = iniciarServidor({
    alFallar: motivo => {
      problema = motivo
      bandeja?.displayBalloon({ title: 'La tablet no podrá conectarse', content: motivo })
      actualizarMenu()
    },
    carpetaPanel: path.join(raiz, 'dist'),
    version: app.getVersion(),
    equipo,
    vinculos,
    alCambiar: () => {
      // el espectro (60 por segundo) solo se calcula si alguien está mirando
      ayudante.espectro(servidor.paneles().length > 0)
      ayudante.ping(servidor.paneles().length > 0)
      // una sola captura: la del primer panel que la pidió
      void pantalla.activar(servidor.paneles().find(p => p.pantalla)?.pantalla ?? null)
      // una sola captura para todos: si algún panel pidió todo, todo; si no, solo la música
      const fuentes = servidor.paneles().map(p => p.sonido)
      ayudante.sonido(fuentes.includes('todo') ? 'todo' : fuentes.includes('musica') ? 'musica' : null)
      actualizarMenu()
    },
    alControlarMusica: (accion, posicion) => ayudante.controlar(accion, posicion),
    deckVisible: () => deckVisible(deck.actual()),
    equipoId: ajustes.equipoId(),
    alEmparejar: sobre => {
      // ¿hay un código vigente? Si no, la tablet lo intentó con la ventana cerrada: no es un fallo
      if (!emparejando || Date.now() > emparejando.hasta) return 'sin-codigo'
      const codigo = emparejando.codigo
      try {
        const pedido = abrirSobre<{ publica: string; dispositivo: string }>(codigo, 'pedido', sobre)
        const { llave, publica } = acordarLlave(String(pedido.publica), codigo)
        const nombre = String(pedido.dispositivo || 'Tablet').slice(0, 60)
        const v = vinculos.crear(nombre, llave)
        terminarEmparejamiento()
        ventanaVincular.exito(nombre)
        actualizarMenu()
        return cerrarSobre(codigo, 'respuesta', {
          publica,
          id: v.id,
          direcciones: direccionesLocales(),
          puerto: PUERTO,
          equipo: equipo.nombre,
          equipoId: ajustes.equipoId(),
        })
      } catch {
        // código equivocado (el sobre no abre): a los 5 intentos el código deja de valer
        emparejando.fallos++
        if (emparejando.fallos >= 5) {
          terminarEmparejamiento()
          ventanaVincular.vencido('Hubo 5 intentos con un código equivocado.')
        }
        return null
      }
    },
    confirmarVinculo,
    alClaude: d => {
      ia.claude(d)
      // terminó un turno: hay tokens nuevos en sus registros
      if (d.hook_event_name === 'Stop') uso.revisarPronto()
    },
    alLineaClaude: d => uso.linea(d),
    metrolist,
    alCamara: (modelo, activa, lado) => (activa ? void camara.encender(modelo, lado) : camara.apagar()),
    estadoCamara: () => camara.estado(),
    alChats: () => chats.lista(),
    alChat: id => chats.leer(id),
    ordenes,
    alEventoIA: d => ia.generico(d),
    estadoIA: () => ({ sesiones: ia.lista(), uso: uso.actual() }),
    alAudio: async accion => {
      try {
        await (accion === 'microfono' ? ayudante.microfono() : ayudante.volumen(accion))
        return { ok: true }
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) }
      }
    },
    alObs: async accion => {
      try {
        await obs.accion(accion)
        return { ok: true }
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) }
      }
    },
    alDiscord: async accion => {
      try {
        // abrirlo no necesita la conexión: Windows trae Discord al frente
        await (accion === 'abrir' ? shell.openExternal('discord://') : discord.accion(accion))
        return { ok: true }
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) }
      }
    },
    alNotificacion: a => {
      // si falla, que quede anotado (antes se tragaba el error y no se sabía por qué no borraba)
      if (a.accion === 'descartar') void ayudante.descartar(a.id).catch(e => console.warn('No se pudo descartar:', e.message))
      else if (a.accion === 'descartarTodas') void ayudante.descartar().catch(e => console.warn('No se pudieron borrar todas:', e.message))
      else {
        if (a.accion === 'silenciarApp') ajustes.silenciar(a.app, a.nombre)
        else ajustes.mostrar(a.app)
        mandarNotificaciones()
      }
    },
    alTocarBoton: async id => {
      const boton = deck.buscar(id)
      if (!boton) return { ok: false, error: 'Ese botón ya no existe' }
      try {
        await tocar(boton)
        return { ok: true }
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) }
      }
    },
  })
  const ayudante = iniciarAyudante(programas.ayudante, {
    musica: m => {
      servidor.enviarMusica(m)
      // otra canción (o Metrolist se abrió o se cerró)
      if (JSON.stringify([m.activa && m.titulo, m.activa && m.app]) !== JSON.stringify([ultimaMusica.activa && ultimaMusica.titulo, ultimaMusica.activa && ultimaMusica.app])) metrolist.alCambiarCancion()
      ultimaMusica = m
      letras.alCambiarMusica(m)
    },
    portada: p => servidor.enviarPortada(p),
    espectro: cuadro => servidor.enviarEspectro(cuadro),
    sonido: paquete => servidor.enviarSonido(paquete),
    audio: estado => servidor.enviarAudio(estado),
    notificaciones: (permitido, lista) => {
      notificaciones = { permitido, lista }
      mandarNotificaciones()
    },
    iconoApp: (app, icono) => servidor.enviarIconoApp(app, icono),
    juego: j => juegos.alDetectar(j),
    ping: ms => {
      ultimoPing = ms
      juegos.alPing(ms)
    },
  })
  // si el agente se cerró de golpe mientras la tablet veía la pantalla, el monitor virtual quedó conectado
  void ayudante.monitorVirtual(false)
  // modos del deck: un botón que hace varias cosas; tocarlo otra vez lo apaga
  const modos = iniciarModos({ ayudante, archivo: path.join(app.getPath('userData'), 'modo.json'), alCambiar: (activo, noMolestar) => servidor.enviarModo(activo, noMolestar) })
  const tocar = (boton: BotonDeck) =>
    boton.accion.tipo === 'modo' ? modos.tocar(boton.id, boton.accion.modo) : boton.accion.tipo === 'obs' ? obs.accion(boton.accion.accion) : ejecutar(boton.accion, ayudante)
  const editor = prepararEditor({
    raiz,
    deck,
    ayudante,
    probar: tocar,
    ordenes: {
      carpetas: () => ajustes.carpetasClaude(),
      cambiar: carpetas => {
        ajustes.cambiarCarpetasClaude(carpetas)
        ordenes.revisar()
      },
    },
    obs: {
      leer: () => {
        const c = ajustes.obs()
        return { activo: c.activo, puerto: c.puerto, hayContrasena: !!c.contrasenaCifrada, automatica: c.automatica, estado: obs.estado() }
      },
      guardar: c => {
        const antes = ajustes.obs()
        const contrasenaCifrada =
          c.contrasena === undefined ? antes.contrasenaCifrada : c.contrasena ? safeStorage.encryptString(c.contrasena).toString('base64') : null
        ajustes.cambiarObs({ activo: c.activo, puerto: c.puerto, contrasenaCifrada, automatica: c.automatica })
        obs.reconectar()
      },
    },
    metrolist: {
      leer: () => {
        const c = ajustes.metrolist()
        return { activo: c.activo, puerto: c.puerto, hayLlave: !!c.llaveCifrada, estado: metrolist.estado() }
      },
      guardar: async c => {
        ajustes.cambiarMetrolist({ activo: c.activo, puerto: c.puerto, llaveCifrada: c.llave === undefined ? ajustes.metrolist().llaveCifrada : cifrar(c.llave) })
        await metrolist.revisar()
      },
    },
    discord: {
      leer: () => {
        const c = ajustes.discord()
        return { activo: c.activo, id: c.id, haySecreto: !!c.secretoCifrado, estado: discord.estado() }
      },
      guardar: c => {
        const antes = ajustes.discord()
        // otra aplicación u otro secreto: la llave anterior ya no sirve
        const cambio = c.id !== antes.id || c.secreto !== undefined
        ajustes.cambiarDiscord({
          activo: c.activo,
          id: c.id,
          secretoCifrado: c.secreto === undefined ? antes.secretoCifrado : c.secreto ? cifrar(c.secreto) : null,
          llaveCifrada: cambio ? null : antes.llaveCifrada,
        })
        if (c.autorizar) discord.autorizar()
        else discord.reconectar()
      },
    },
    alGuardar: () => {
      servidor.enviarDeck(deckVisible(deck.actual()))
      // si borraste el botón del modo encendido, se apaga
      void modos.olvidarSiNoExiste(id => !!deck.buscar(id))
    },
  })
  // los botones de programas sin ícono (como los del deck inicial) lo reciben solos, en 256 px
  setTimeout(async () => {
    const actual = deck.actual()
    let cambio = false
    for (const p of actual.paginas)
      for (const b of p.botones)
        if (b && !b.icono && b.accion.tipo === 'app' && b.accion.ruta) {
          const icono = await ayudante.icono(b.accion.ruta)
          if (icono) {
            b.icono = icono
            cambio = true
          }
        }
    if (cambio) {
      deck.guardar(actual)
      servidor.enviarDeck(deckVisible(actual))
    }
  }, 2000)

  // `npm run agente -- --editor`: abre el editor del deck al arrancar; `--vincular`, el código
  if (process.argv.includes('--editor')) editor.abrir()
  if (process.argv.includes('--vincular')) empezarEmparejamiento()
  const usb = vigilarUsb(PUERTO, () => actualizarMenu())
  const sensores = iniciarSensores(programas.sensores, programas.tareaSensores, () => actualizarMenu())
  const lector = crearLector()
  const salud = iniciarSalud(app.getPath('userData'))

  // Cada segundo exacto (sin que el error del reloj se acumule) y solo si hay alguien mirando.
  const inicio = performance.now()
  let vuelta = 0
  const ciclo = async () => {
    try {
      salud.contar(sensores.actuales(), juegos.actual()?.primerPlano === true)
      if (servidor.paneles().length > 0) servidor.enviarSistema({ ...(await lector.leer(sensores.actuales())), salud: salud.actual(), ping: ultimoPing })
    } catch (e) {
      console.error('No se pudieron leer los datos:', e)
    }
    // si la PC estuvo suspendida, sigue desde ahora: repetir los segundos perdidos contaba horas de uso
    vuelta = Math.max(vuelta + 1, Math.floor((performance.now() - inicio) / 1000))
    setTimeout(ciclo, Math.max(0, inicio + vuelta * 1000 - performance.now()))
  }
  void ciclo()

  bandeja = new Tray(nativeImage.createFromPath(path.join(raiz, 'resources', 'bandeja.png')))
  bandeja.on('click', () => bandeja?.popUpContextMenu())

  function actualizarMenu() {
    if (!bandeja) return
    const paneles = servidor.paneles()
    const tablets = usb.tablets()
    const estado =
      paneles.length === 0
        ? 'Ningún panel conectado'
        : paneles
            .map(p => `${p.dispositivo} · ${{ usb: 'USB', wifi: 'Wi-Fi', navegador: 'navegador' }[p.via]}${p.latencia !== null ? ` · ${p.latencia} ms` : ''}`)
            .join('\n')
    const lineaUsb = !usb.disponible
      ? 'USB: no encontré adb (Android SDK)'
      : tablets.length === 0
        ? 'USB: ninguna tablet con depuración'
        : `USB: ${tablets.map(t => t.modelo).join(', ')}`

    const lineaSensores = {
      completos: 'Temperaturas: procesador y gráfica',
      'solo-gpu': 'Temperaturas: solo la gráfica',
      'sin-datos': 'Temperaturas: esperando al programa de sensores…',
      'sin-compilar': 'Temperaturas: falta compilar (npm run sensores)',
    }[sensores.estado()]

    const claudeConectado = claudeCode.conectado()
    const sesionesIA = ia.lista().length
    const estadoObs = obs.estado()
    const lineaObs = estadoObs.conectado
      ? `OBS: conectado${estadoObs.repeticion ? ' · repetición encendida' : ''}${estadoObs.grabando ? ' · grabando' : ''}`
      : `OBS: ${estadoObs.motivo === 'Sin configurar' ? 'sin configurar (Editar el deck… → OBS)' : 'sin conexión'}`
    const lineaClaude = claudeConectado
      ? `Claude Code: conectado${sesionesIA ? ` · ${sesionesIA === 1 ? '1 sesión' : `${sesionesIA} sesiones`}` : ''}`
      : 'Claude Code: sin conectar'

    bandeja.setToolTip(`Mirador · ${paneles.length === 1 ? '1 panel conectado' : `${paneles.length} paneles conectados`}`)
    bandeja.setContextMenu(
      Menu.buildFromTemplate([
        { label: `Mirador ${app.getVersion()} · ${equipo.nombre}`, enabled: false },
        ...(problema ? [{ label: problema, enabled: false }] : []),
        { type: 'separator' },
        ...estado.split('\n').map(label => ({ label, enabled: false })),
        { label: lineaUsb, enabled: false },
        {
          label: vinculos.lista().length
            ? `Wi-Fi: ${vinculos.lista().join(', ')} (en ${direccionesLocales().join(', ')})`
            : 'Wi-Fi: conecta la tablet una vez por USB para vincularla',
          enabled: false,
        },
        { label: lineaSensores, enabled: false },
        { label: lineaClaude, enabled: false },
        { label: lineaObs, enabled: false },
        { type: 'separator' },
        ...(vinculos.lista().length
          ? [
              {
                label: 'Olvidar las tablets vinculadas por Wi-Fi',
                click: () => {
                  vinculos.olvidarTodos()
                  ordenes.parar()
                  servidor.cerrarTablets()
                  actualizarMenu()
                },
              },
            ]
          : []),
        // la tarea corre una copia en Program Files (ver tarea-sensores.ps1): tras actualizar Mirador
        // (o recompilar los sensores) la copia queda vieja hasta volver a copiarla, con permiso
        ...(sensores.copiaVieja()
          ? [{ label: 'Actualizar las temperaturas completas… (pide permiso)', click: () => void sensores.activar() }]
          : []),
        // la temperatura de la CPU necesita administrador
        sensores.tareaActiva()
          ? {
              label: 'Quitar las temperaturas completas…',
              click: () => void sensores.desactivar(),
            }
          : {
              label: 'Activar todas las temperaturas… (pide permiso una vez)',
              enabled: sensores.estado() !== 'sin-compilar',
              click: async () => {
                const listo = await sensores.activar()
                if (!listo)
                  bandeja?.displayBalloon({
                    title: 'Mirador',
                    content: 'No se activaron: hace falta aceptar el permiso de administrador.',
                  })
              },
            },
        claudeConectado
          ? {
              label: 'Desconectar Claude Code',
              click: () => {
                try {
                  claudeCode.desconectar()
                } catch (e) {
                  bandeja?.displayBalloon({ title: 'Mirador', content: `No se pudo cambiar ${claudeCode.archivo()}: ${e instanceof Error ? e.message : e}` })
                }
                uso.avisarSiCambio()
                actualizarMenu()
              },
            }
          : {
              label: 'Conectar Claude Code (sección IA)',
              click: () => {
                try {
                  const { lineaDeEstado } = claudeCode.conectar()
                  bandeja?.displayBalloon({
                    title: 'Mirador',
                    content: lineaDeEstado
                      ? 'Listo. Las sesiones nuevas de Claude Code se verán en la tablet, con sus límites.'
                      : 'Listo. Las sesiones nuevas de Claude Code se verán en la tablet (los límites no: ya tienes tu propia línea de estado, o falta Node).',
                  })
                } catch (e) {
                  bandeja?.displayBalloon({ title: 'Mirador', content: `No se pudo cambiar ${claudeCode.archivo()}: ${e instanceof Error ? e.message : e}` })
                }
                uso.avisarSiCambio()
                actualizarMenu()
              },
            },
        {
          label: 'Buscar letras de las canciones (lrclib.net)',
          type: 'checkbox' as const,
          checked: ajustes.letras(),
          click: (item: Electron.MenuItem) => {
            ajustes.cambiarLetras(item.checked)
            letras.reiniciar(ultimaMusica)
          },
        },
        { label: 'Editar el deck…', click: () => editor.abrir() },
        { label: 'Vincular una tablet por Wi-Fi…', click: empezarEmparejamiento },
        { label: 'Abrir el panel en el navegador', click: () => shell.openExternal(`http://localhost:${PUERTO}`) },
        // solo en la app instalada: en desarrollo registraría electron.exe sin la app
        ...(app.isPackaged
          ? [
              {
                label: 'Iniciar con Windows',
                type: 'checkbox' as const,
                checked: app.getLoginItemSettings().openAtLogin,
                click: (item: Electron.MenuItem) => app.setLoginItemSettings({ openAtLogin: item.checked }),
              },
            ]
          : []),
        { type: 'separator' },
        {
          label: 'Salir',
          click: async () => {
            // primero el reverse, con el puerto todavía abierto (ver usb.parar)
            await usb.parar()
      salud.guardar()
            juegos.cerrar()
            camara.apagar()
            ordenes.parar()
            sensores.cerrar()
            // antes que cerrar el ayudante: él desconecta el monitor virtual
            void pantalla.activar(null)
            ayudante.cerrar()
            servidor.cerrar()
            app.quit()
          },
        },
      ]),
    )
  }
  actualizarMenu()
  console.log(`Mirador escuchando en 127.0.0.1:${PUERTO} · ${equipo.cpu} · ${equipo.gpus.join(', ')}`)
}

// sin ventanas: que cerrar una (si algún día hay) no cierre el agente
app.on('window-all-closed', () => {})
