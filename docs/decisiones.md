# Decisiones de la fase 0

Pruebas desechables en `pruebas/fase0/` (ya borradas: están en el commit `737ccad`, `git show 737ccad:pruebas/fase0/...`) para saber, antes de construir, qué funciona de verdad en esta PC (Ryzen 5 7600X, RX 5700 XT, Windows 11) y en la MatePad 11.5 (BTK-W09, Android 12, WebView de Huawei 114). Fecha: 2026-11-30.

| # | Pregunta | Resultado | Decisión |
|---|---|---|---|
| 1 | ¿La tablet recibe datos de la PC por WebSocket desde Capacitor? | **Sí**, por USB (`adb reverse`) y por Wi-Fi. ~62 mensajes/s parejos (variación de ±5 ms) | `androidScheme: "http"` + `cleartext: true`. No hace falta el socket nativo de Mitzi |
| 1b | ¿La app corre a 120 Hz? | **Solo mientras se toca.** Con la frecuencia en «Estándar/Inteligente», siempre 60. Con **«Alta»**: arranca a ~100–120, baja a 60 a los ~2 s sin tocar y vuelve a **120 parejo (119–121) mientras se desliza el dedo**. Android sí acepta el pedido (modo base 120 Hz): es la capa de Huawei la que decide. Una superficie de 1×1 con `setFrameRate(120, FIXED_SOURCE)` **no sirvió** (se quedó en 60) | Tablet con «Alta» (se dice en la primera pantalla de la app). Todas las animaciones dependen del tiempo, así que a 60 Hz sin tocar se ven igual de suaves, solo con menos cuadros. Los gestos (pasar de pantalla, botones del deck) van a 120. Descartado: tocar la pantalla de mentira desde la PC para engañar a Huawei |
| 2 | ¿Se lee la música de Windows? | **Sí** (SMTC sin paquete): app, canción, artista, álbum, posición, portada (~70 KB) y qué botones están disponibles | `ayudante` en C# con `net8.0-windows10.0.19041` |
| 2b | ¿Se captura el audio para el espectro? | **Sí** (NAudio loopback): 48 kHz estéreo float, 58 espectros/s de 64 bandas, 0,09 ms cada uno | El espectro se calcula en la PC y viaja como 64 bytes |
| 3 | ¿Se leen los sensores? | **Sin administrador:** carga de CPU, RAM, red, discos y **toda la GPU AMD** (temperaturas y consumo). **Con administrador:** además temperatura y consumo de la CPU (59 °C, 41 W), ventiladores, RAM y SSD. Lectura completa: 14–34 ms | Dos programas: `ayudante` normal y `sensores` con administrador (tarea programada) |
| 4 | ¿Se leen las notificaciones sin paquete? | **Sí**: `UserNotificationListener` dio permiso `Allowed` y leyó 22 notificaciones con su texto (WhatsApp, Claude, etc.) | Usarlo leyendo cada 1–2 s. Falta comprobar si el **evento** de notificación nueva funciona sin paquete; si no, se queda la lectura periódica. Plan B: `wpndatabase.db` |
| 5 | ¿Un hook de Claude Code llega al agente? | **Sí**: `SessionStart`, `UserPromptSubmit` y `SessionEnd` llegaron al instante con `session_id`, `cwd` y `prompt` | Hook de tipo `command` con un script de Node que reenvía a `127.0.0.1`. Faltan `PreToolUse`/`PostToolUse`: el `claude` de la terminal tiene la sesión vencida |

## Fase 1 y 2 (lo que se decidió construyendo)

- **Lecturas de cada segundo sin `systeminformation`**: en Windows abre PowerShell y tarda (memoria ~300 ms, red ~1 s). CPU y RAM con `os` de Node, red con `netstat -e` (~40 ms). `systeminformation` solo para lo que se lee una vez o cada 30 s.
- **Sensores en un programa aparte** (`sensores/`, C#) que le habla al agente por la tubería `\\.\pipe\mirador-sensores`. El agente lo abre sin administrador (ya hay GPU); con «Activar todas las temperaturas» se crea la tarea programada «Mirador Sensores» (con privilegios, al iniciar sesión, sin límite de 72 h) y se suman CPU, RAM, discos y ventiladores.
- **Sin administrador, LibreHardwareMonitor da 0 en vez de nada** (0 °C, 0 W en la CPU): `sensores` trata esos ceros como «no se pudo leer».
- **«Fullscreen FPS»** de la GPU cuenta lo que esté en pantalla completa, también un fondo animado (marcaba 30 sin juego): el panel solo lo muestra con la GPU por encima del 15 %.
- **Gráficas en primer plano** (pedido del autor): de orilla a orilla, escala automática con mínimo («bonita»: 25, 50, 100…) que se mueve con muelle, brillo, punto vivo y guías.
- **Fluidez medida en la tablet**: quieta, 60 cuadros/s y 0 tirones; deslizando, 120 Hz con la mitad de los cuadros en 9 ms y 4,4 % tardíos. Las gráficas que no se ven no se dibujan (IntersectionObserver).

## Fase 3 (música)

- **El ayudante** (`ayudante/`, C#, sin administrador) es hijo del agente y habla por la entrada y salida estándar (JSON por línea). Lee la música con SMTC (por eventos y cada 5 s), manda la portada solo si cambió (por su huella SHA-1) y obedece cuatro controles: reproducir/pausa, siguiente, anterior y buscar.
- **Espectro**: 64 bandas por canal (30 Hz – 16 kHz, logarítmicas) y el nivel RMS, 60 veces por segundo, y solo mientras hay un panel conectado. El agente lo pasa al panel en **binario** (131 bytes). Si cambia la salida de audio, la captura se vuelve a abrir sola.
- **Posición de la canción**: muchas apps la avisan de vez en cuando; el ayudante suma lo que pasó desde su último aviso y el panel la avanza solo mientras suena.
- **Botones al instante**: el panel cambia la pantalla sin esperar a la PC (pausa, saltar), y el estado real lo corrige después.
- **Colores de la portada**: paleta de Mitzi (k-means en OKLab). La tela se tiñe solo mientras suena; el color de la música se ajusta en luz y viveza para leerse en perla y en noche.
- **Espectrograma**: correr el canvas sobre sí mismo con el modo normal acumulaba transparencia (quedaba un bloque sólido); va con `globalCompositeOperation = 'copy'`. Y con contraste: debajo del 30 % no se pinta.
- **Letras sincronizadas**: quedan para después. Mandarían el título y el artista a un servicio de internet (lrclib), así que tienen que ser opcionales.

## Wi-Fi (adelanto de la fase 6) y fluidez

- **Vínculo por el cable**: por USB (de confianza) la tablet pide su vínculo y la PC le da una llave de 32 bytes (`vinculos.json` en la carpeta de datos del agente; en la tablet, `localStorage`). Por Wi-Fi la PC manda un reto al azar y la tablet responde HMAC-SHA256(llave, prefijo + reto). La llave no viaja por la red; una firma no sirve para otro reto; firma falsa = cierre inmediato; 10 fallos = IP bloqueada 10 min. Probado: firma buena entra, falsa (4003) y ninguna (4001) no ven nada.
- **Lo que falta para la fase 6**: cifrar los mensajes del Wi-Fi (hoy viajan en claro por la red de casa) y vincular sin cable (código o QR).
- **Firewall**: la red de la PC está como «Pública» y Windows creó reglas que bloqueaban a Electron. `scripts/firewall-wifi.ps1` quita los bloqueos de ese programa y abre solo el puerto 47200 a la red local.
- **adb por Wi-Fi** (`adb tcpip 5555`) para instalar y medir sin cable; dura hasta reiniciar la tablet. El agente no hace `adb reverse` por esas conexiones, para que el Wi-Fi se pruebe de verdad. `MIRADOR_SIN_USB=1` en el agente fuerza el Wi-Fi con el cable puesto.
- **Fluidez**: con la tablet al 9 % de batería, quieta cada cuadro tardaba 20–22 ms. Quitando piezas con la depuración remota (`scripts/cdp.mjs`), lo que más pesaba era la tela en WebGL redibujándose sin parar (20 → 13 ms sin ella). Ahora el shader pinta dos «fotos» cada 14 s y CSS las mueve y funde (solo transform/opacity); el tinte es una capa de color. Además, mientras se pasa de página, las gráficas y el espectro no se redibujan, y las gráficas van a 60 cuadros por segundo. Música quieta: 21 → 13 ms. Con poca batería las medidas varían mucho (Huawei ajusta el rendimiento): repetir con la tablet cargada (`scripts/medir-fluidez.ps1`).

## Fase 4 (deck)

- **Las acciones viven solo en la PC** (`deck.json`). La tablet recibe `deckVisible` (nombre, ícono, color, tipo) y manda solo el id del botón; el agente busca y ejecuta. Probado: el deck que llega no trae rutas ni comandos; un id inexistente da «Ese botón ya no existe».
- **Seis tipos**: programa (`shell.openPath`, o `spawn` con argumentos), web (solo http/https), atajo (SendInput en el ayudante), volumen y micrófono (NAudio CoreAudio, con avisos de cambio para que la tablet muestre el estado real), comando (cmd.exe; solo existe lo que escribes en el editor de la PC).
- **Editor en la PC**: el mismo panel en `#editor`, dentro de una ventana de Electron con un puente (`preload.cts`, contextIsolation + sandbox). Cada llamada del puente se acepta solo si viene de `http://localhost:47200`; la ventana no navega ni abre otras. Guarda solo, medio segundo después de cada cambio.
- **Íconos de 256 px** desde el Shell de Windows (IShellItemImageFactory → GetDIBits → PNG armado a mano, sin librerías). Electron solo da 32 px.
- **Lección**: el primer intento de íconos «fallaba» con E_INVALIDARG… pero el error era del script de prueba: escrito desde la consola de Git Bash, las barras dobles de la ruta se volvieron sencillas y JavaScript las borró («C:Windowsexplorer.exe»). Los scripts de prueba con rutas de Windows van en archivo (herramienta de escritura), no en heredoc.
- Límites de Windows: SendInput no llega a ventanas de administrador ni manda Win+L (para bloquear, un comando `rundll32.exe user32.dll,LockWorkStation`, que viene en el deck inicial).

## Fase 5 (notificaciones) y Wi-Fi cifrado

- **Primero el cifrado**: las notificaciones traen mensajes privados y el Wi-Fi viajaba en claro por la red de casa. Se adelantó de la fase 6: tras la firma, cada conexión deriva su llave con HKDF-SHA256(llave del vínculo, reto) y todo va con AES-256-GCM ([12 de azar][cifrado + 16 de sello]; primer byte adentro: 0 JSON, 1 binario). Node (`agente/cifrado.ts`) y WebCrypto (`panel/src/conexion/cifrado.ts`) usan el mismo formato; probado en los dos sentidos (mensajes, 354 cuadros de espectro y un pong cifrado que la PC entendió). En la tablet, colas para que cifrar/descifrar (asíncrono) no cruce mensajes.
- **Notificaciones**: el ayudante lee el centro de actividades cada 1,5 s (el evento de «nueva» pide paquete) y avisa solo si cambió; manda el logo de cada app una vez (las de escritorio no tienen: la tablet pone la inicial con un color estable por nombre). Descartar quita también de Windows.
- **«Borrar todas» no borraba**: `ClearNotifications` no hace nada desde una app sin paquete (y el agente se tragaba el error). Ahora se borran una por una con `RemoveNotification`, que sí funciona, y los errores quedan anotados. La tablet, además, ocultaba todo con la animación aunque no se hubiera borrado: ahora lo vuelve a mostrar si la PC lo sigue informando a los 3 s.
- **Atascado en Avisos**: la lista con desplazamiento propio tenía `touch-action: auto` y el navegador se quedaba con el deslizamiento horizontal; con `pan-y` el gesto vuelve al paginador (comprobado en la tablet: entra y sale de Avisos deslizando sobre la lista).
- **Apps silenciadas** se guardan en `ajustes.json` del agente y no se mandan a la tablet; en Windows siguen normal.
- **Emergente** solo para lo que llega después de conectar (la primera lista no cuenta como nueva).
- **Privacidad al probar**: revisar la página Avisos con `scripts/cdp.mjs` contando grupos y avisos, no con capturas (una captura en esa página mostró mensajes reales). Para probar descartar, usar un aviso propio (`ToastNotificationManager` desde PowerShell), nunca los del usuario.

## Fase 6 (vincular sin cable) y versión 1

- **Vincular por código**, como en Mitzi: la tablet manda la parte pública de un par ECDH P-256 de un solo uso en un sobre AES-GCM con una llave que sale del código (PBKDF2, 150 000 vueltas); la PC hace lo mismo y cada una calcula la llave del vínculo (ECDH + HKDF con el código como sal). La llave nunca viaja: grabar todo y adivinar el código después no basta. Código de 8 caracteres sin letras confusas, 10 minutos, 5 intentos; cerrar la ventana lo anula.
- **Probado**: con un código fijo de desarrollo (`MIRADOR_CODIGO`), un script con WebCrypto hizo de tablet: la búsqueda UDP encontró la PC, un código equivocado se rechazó (4005), el correcto vinculó y con ese vínculo entró por reto, firma y cifrado. Después, desde la tablet real (su propia ventana), se vinculó y se conectó por Wi-Fi.
- **Búsqueda por UDP** («MIRADOR?» → «MIRADOR!» con id, nombre y puerto) en el mismo número de puerto. La tablet la usa para elegir la PC al vincular y, si no la encuentra en sus IPs guardadas, cada 3 rondas la busca por su id fijo (`equipoId` en ajustes.json) y guarda la IP nueva.
- **QR** con qrcode-generator en la PC y jsQR + cámara en la tablet (como Mitzi): `MIRADOR1:ips:puerto:código`.
- **Lección**: `Set-Content -Encoding utf8` de PowerShell 5.1 escribe BOM y `JSON.parse` del agente fallaría (perdería los vínculos). Archivos que lee Node: con `[IO.File]::WriteAllText` sin BOM o desde Node.
- **Versión 1.0.0**: monitoreo, temperaturas, música, deck, notificaciones, USB y Wi-Fi vinculado y cifrado. Queda la fase 7 (IA) y, para quien no use el SDK de Android, un instalador.

## Fase 7 (IA)

- **Hooks de tipo `http`** en vez de un script: Claude Code (2.1.x) manda cada evento directo a `http://127.0.0.1:47200/claude`. No hace falta Node ni abrir un proceso por evento; si el agente está cerrado, el pedido falla al instante y Claude sigue. Eventos: SessionStart, UserPromptSubmit, PreToolUse, PostToolUse(Failure), Notification, Stop(Failure), SessionEnd. Sin `matcher` (todas las herramientas).
- **El agente nunca decide por Claude**: responde siempre 204 vacío (Claude Code toma un JSON en la respuesta como decisión) y no escucha `PermissionRequest`. La tablet solo mira y avisa.
- **Seguridad del POST**: solo desde la PC, sin encabezado `Origin` (los navegadores lo mandan siempre en un POST: una página web no puede inventar avisos), `Host` 127.0.0.1/localhost (contra DNS rebinding), `Content-Type: application/json` (un formulario no puede mandarlo) y 2 MB como máximo. Probado: 204 normal; 403 con Origin; 415 con text/plain; 403 con otro Host.
- **Los pasos** salen de `TodoWrite` (CLI) o de la herramienta de plan de la app de escritorio (`…__update_plan`: lista entera con `items`, o avances con `advance`/`done`/`start`).
- **Uso**: de `~/.claude/projects/**/*.jsonl` (también subagentes). Cada respuesta trae `message.usage` y `message.model`; una respuesta larga se escribe en varias líneas con el mismo `message.id` y se cuenta una vez. Se lee solo lo nuevo de cada archivo (se guarda el byte) y solo los que cambiaron en 8 días: la carpeta pesa ~740 MB. «Tokens» = entrada + creación de caché + salida (las lecturas de caché aparte: inflarían todo).
- **Límites (5 h y 7 días)**: solo los trae la línea de estado (`rate_limits`, para Pro/Max). Los registros únicamente guardan cuando ya llegaste al límite (`apiError: usage_limit_reached` con `resetsAt`): eso se muestra como «bloqueo». La línea de estado de Mirador es un script de Node que los manda al agente; solo se pone si no tienes una propia. En la app de escritorio puede no correr: ahí los porcentajes no llegan.
- **Conectar** cambia `~/.claude/settings.json` sin tocar lo demás (copia `.antes-de-mirador` la primera vez, escritura atómica, y si el JSON está roto no escribe). Probado en una carpeta de prueba (`CLAUDE_CONFIG_DIR`): respeta hooks propios, no duplica, desconectar deja el archivo idéntico.
- **Espectro de una sola app** (pedido del autor, jugando con música): ver la trampa en CLAUDE.md.

## Instalador (versión 1.1.0)

- **NSIS por usuario** con electron-builder (como Mitzi): sin administrador, en `%LOCALAPPDATA%\Programs\Mirador`. Sin acceso directo en el escritorio (vive en la bandeja); arranca con Windows desde la primera vez (se quita en la bandeja).
- **.NET adentro**: el ayudante y sensores se publican autocontenidos (`npm run programas`), para que funcionen en PCs sin .NET 8. Cada uno en su carpeta (juntos chocaban las versiones de `System.Threading.AccessControl`). Instalador: ~160 MB.
- **Sensores y las actualizaciones**: con «todas las temperaturas», sensores corre con administrador y tiene tomados sus archivos; el instalador, sin administrador, no lo puede cerrar. Solución: el instalador deja un archivo `salir-sensores` y el programa se cierra solo al verlo (probado: 86 ms); después el agente vuelve a correr la tarea.
- **Probado**: instalar en silencio (`/S`), abrir (escucha en 47200, ayudante desde `resources/programas`, tablet por USB, página IA con la sesión real), instalar encima y desinstalar (archivos, acceso directo, inicio con Windows y hooks de Claude fuera; con `CLAUDE_CONFIG_DIR` de prueba para no tocar el real). Dos errores encontrados así: faltaba `qrcode-generator` en app.asar (lo vio el autor en un cuadro de error; ahora lo revisa `scripts/revisar-asar.mjs`) y `--desinstalar` no quitaba el inicio con Windows (sin `setAppUserModelId`, Electron buscaba la entrada con otro nombre).
- **APK firmado**: llave en `~/.mirador/` (`npm run llave`), versión de package.json (versionCode = mayor·10000 + menor·100 + parche). La de prueba también se firma con ella (si existe), así se instalan una encima de la otra sin perder el vínculo.

## Letras sincronizadas

- **De lrclib.net**: gratis, abierto, sin cuenta ni llave. Las pide el agente (la tablet no sale a internet), solo con título, artista, álbum y duración, y un nombre de cliente genérico. Se apagan en la bandeja.
- **Búsqueda**: `api/get` exacto (necesita la duración, ±2 s); si no, `api/search` con el título limpio («(Official Video)», «- Topic») y la de duración más parecida (±5 s), prefiriendo las que traen tiempos. Probado: exacta en ~0,5 s; título de video encontrado; inexistente → «sin letra».
- **Caché** en `<datos>/letras/` (también «no la tienen», una semana): la misma canción sale en 1 ms y sin internet.
- **Panel**: tarjeta propia (horizontal: a la derecha de «Ahora suena»; vertical: junto al espectro). La línea actual se calcula cada 100 ms con la posición que el panel ya avanza solo (+0,25 s de adelanto); al cambiar, la columna se corre con `transform` y la línea solo cambia opacidad y escala. Tocar una línea salta ahí.

## Fondo, colores y modos

- **Fondo que se deformaba con las horas** (reporte del autor): el tiempo de la tela crecía sin límite y en la tablet el shader usa 16 bits; con tiempos de cientos, los ángulos de sin() avanzaban a saltos. Ahora entran ya reducidos a una vuelta (misma tela). Reproducido y comprobado en la tablet con `?tela=20000` (~9 h).
- **Colores desde la portada en toda la app**: el acento (`--acento`, `--acento-2`) toma los de la portada mientras hay música (los de temperatura y GPU no cambian). Se funde en 1,4 s gracias a `@property`.
- **Modos del deck**: un tipo de botón más («modo») que abre y cierra apps, cambia la salida de audio y el volumen, «No molestar», el plan de energía y el brillo. Encender guarda una foto de cómo estaba la PC; apagar vuelve a ella (las apps se quedan). Probado con el ayudante real: energía y «No molestar» cambian y vuelven exactos.
- **«No molestar»** también en la tablet: sin avisos emergentes de Windows ni sonido de la IA mientras el modo lo pida.

## Pantalla de la PC en la tablet (prueba, como Spacedesk)

- **Captura y compresión con FFmpeg** (winget `Gyan.FFmpeg`, GPL: falta decidir cómo va en el instalador): `ddagrab` (Desktop Duplication) + `h264_amf` (el codificador de la AMD) en «ultralowlatency», 12 Mbit/s, un cuadro clave por segundo. CPU ~3 %. En la tablet, `VideoDecoder` (WebCodecs) con el chip y un lienzo.
- **Segunda pantalla**: Virtual Display Driver (MIT, firmado), un monitor virtual de 2200×1440 (el tamaño de la tablet, en `C:\VirtualDisplayDriver\vdd_settings.xml`). Instalarlo pide administrador una vez; después se conecta y desconecta sin administrador.
- **Solo mientras se ve** (pedido del autor: que no gaste al final del día): al dejar de ver, cerrar la app o salir de Mirador, el ayudante lo desconecta del escritorio (como «Desconectar esta pantalla»). Su tubería (`SETDISPLAYCOUNT 0`) no servía: el controlador vuelve a crear un monitor. Al arrancar, el agente lo desconecta por si quedó prendido.
- **Pantalla completa** sí; **toque** no (el autor no le ve uso).
- **Medido por USB**: 60 fps, 40–66 ms. Por Wi-Fi (espejo): 60 fps, 29–99 ms. Con la tablet al 4 % de batería bajó a 20 fps y 1 s: medir cargada.

## Notas

- La latencia «ida y vuelta» de la prueba 1 no sirve: los relojes de la PC y la tablet están desfasados ~4,4 s. En la app hay que medirla con un ping que vaya y vuelva, sin comparar relojes.
- `dotnet new` sobrescribe `Program.cs` si ya existe: crear el proyecto antes de escribir el código.
- La primera compilación con Gradle falló al mover su caché (`Could not move temporary workspace`), casi seguro el antivirus. Al reintentar compiló.
- Windows puede preguntar si Node puede usar la red: hay que aceptar en «Redes privadas» para que la tablet entre por Wi-Fi.
