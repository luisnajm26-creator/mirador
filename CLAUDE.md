# Mirador

Panel para la tablet: monitoreo de la PC, música, deck de botones, notificaciones y, después, una sección para Claude y otras IAs. Un **agente** en la PC (Electron, en la bandeja) le manda datos a un **panel** (React + Vite, empaquetado con Capacitor para Android) por WebSocket. Se hizo con ayuda de Claude: el autor define la idea, el diseño y las pruebas. Este archivo es el mapa del proyecto.

El plan completo por fases está en el plan aprobado (fase 0 a 8). Hecho: **fase 0** (pruebas de que se puede, `docs/decisiones.md`), **fase 1** (esqueleto, diseño *Seda*, USB), **fase 2** (temperaturas, GPU y gráficas en primer plano) **fase 3** (música: canción, portada, controles, espectro, espectrograma, sonoridad), **fase 4** (deck con editor en la PC), **fase 5** (notificaciones) y **fase 6** (Wi-Fi: vínculo por cable o por código/QR, firma, cifrado AES-GCM y búsqueda UDP). Eso es la **versión 1.0.0**. Después, **fase 7** (página IA: sesiones de Claude por hooks http, avisos con sonido, uso de tokens y límites). Y el **instalador** (versión 1.1.0: NSIS por usuario, programas en C# autocontenidos, APK firmado). Después, **letras sincronizadas** (lrclib.net, las busca el agente), los **colores de toda la app desde la portada** los **modos del deck** (gamer, trabajo, película: apps, audio, No molestar, energía, brillo) el **sonido de la PC en la tablet** (botón en Música; solo la música o todo) y, de prueba, la **pantalla de la PC en la tablet** (segunda pantalla con FFmpeg y Virtual Display Driver; solo se ve). Lo siguiente: página de juego (FPS, tiempos de cuadro, juego y tiempo jugado, ping) y repetición instantánea con OBS.

## Reglas

- **Español** en respuestas, comentarios y commits. Los comentarios explican el porqué.
- **Sin servicios de Google**: la tablet es una Huawei MatePad 11.5 (BTK-W09, Android 12, WebView de Huawei **114**). Nada de Firebase, Play Services, etc. Antes de usar una API reciente de JS o CSS, revisar que exista en Chrome 114 (polyfills en `panel/src/lib/polyfills.ts`).
- **Fluidez**: animaciones que dependen del tiempo (`anim/tiempo.ts`), y en cada cuadro solo `transform`/`opacity`. Nada aparece ni desaparece de golpe.
- **Seguridad**: el agente escucha en la red, pero desde fuera de la PC solo acepta la app de la tablet (`Origin: http://localhost`) y, antes de darle nada, le exige firmar un reto con la llave de su vínculo (`agente/vinculos.ts`); después todo va cifrado (`agente/cifrado.ts` y su par en la tablet: una llave por dirección y un contador contra mensajes repetidos). Por USB también: `adb reverse` lleva la tablet al puerto `PUERTO_USB` (47201, solo local) y ahí cualquier app de la tablet podría entrar, así que firma igual. El vínculo se entrega por USB solo si la persona lo acepta en la PC (`confirmarVinculo` en main.ts), o con el código. Solo el navegador de la propia PC entra sin firma. El HTTP (el panel para el navegador) solo responde a la propia PC. Revisa el `Origin` de cada WebSocket. El panel nunca manda comandos libres: manda acciones por id y el agente solo ejecuta las de su lista. La única excepción son las **órdenes a Claude** (`agente/ordenes.ts`): apagadas hasta que en la PC se elige una carpeta, solo desde una tablet que firmó (nunca el navegador), solo en esas carpetas, siempre en modo manual (cada permiso se contesta en la tablet) y sin los permisos guardados en la carpeta (`--setting-sources user`). Nunca `--dangerously-skip-permissions`.
- El diseño se **inspira** en el fondo Cosmo Media Player (cosmolabs-kr/Wallpaper), que no tiene licencia: no se copia nada de su código ni de sus imágenes.
- Repo público (cuando se publique la versión 1) `luisnajm26-creator/mirador`, MIT, con correo noreply. Commits con la línea `Co-Authored-By` de Claude.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | El panel en el navegador (Vite, puerto 5173). Sin agente, a los 2,5 s usa el **simulador** (datos inventados) |
| `npm run agente` | Compila y abre el agente (ícono azul en la bandeja). Para no chocar con otra copia: `npx electron . --user-data-dir=<carpeta aparte>`. Con `-- --editor` abre el editor del deck y con `-- --vincular` el código para vincular. Desarrollo: `MIRADOR_CAPTURA=<png>` captura esa ventana, `MIRADOR_CODIGO=<8 caracteres>` fija el código, `MIRADOR_SIN_USB=1` fuerza el Wi-Fi |
| Acceso directo «Mirador (desarrollo)» | Lo crea `powershell -File scripts\acceso-directo.ps1` (`-Inicio`: también al prender la PC). Corre `scripts/abrir-desarrollo.ps1`: cierra la versión instalada y la de desarrollo, compila agente y panel solo si cambiaron y abre Electron sin terminal |
| `npm test` | Pruebas de lo que está escrito dos veces y debe dar los mismos bytes (cifrado, firma, vínculo por código) y de `normalizarDeck` (`pruebas/seguridad.test.ts`), y la conexión con Discord contra uno de mentira (`pruebas/discord.test.ts`), los chats de Claude (`pruebas/chats.test.ts`) las órdenes contra un claude de mentira (`pruebas/ordenes.test.ts`) y la cámara contra un scrcpy de mentira (`pruebas/camara.test.ts`), Metrolist y los límites contra unos de mentira (`pruebas/metrolist.test.ts`) y lo que decide el panel: salud, ritmo del plan y fechas (`pruebas/panel.test.ts`), quién entra al agente y quién no (`pruebas/servidor.test.ts`) y piezas sueltas: ajustes, letras, abrir programas y modos (`pruebas/agente.test.ts`). Node sobre los .ts; `npm run publicar` las corre antes |
| `npm run build` | `tsc -b` + `vite build` (→ `dist/`) + compila el agente (→ `dist-agente/`) + `npm run sensores` |
| `npm run ayudante` | Compila el ayudante (C#, .NET 8, sin administrador: música y espectro) en `dist-ayudante/`. El agente lo abre solo |
| `npm run sensores` | Compila el programa de sensores (C#, .NET 8) en `dist-sensores/`. Probar una lectura: `dist-sensores\MiradorSensores.exe --una` |
| `npm run android` | Compila, `cap sync` y `gradlew assembleDebug`; deja `release/Mirador-<versión>-prueba.apk`. Con `-- --install` lo instala por USB y lo abre |
| `npm run iconos` | Regenera los íconos (bandeja, Android, favicon) desde `resources/*.svg` |
| `npm run instalador` | Panel + agente + `npm run programas` (ayudante y sensores autocontenidos en `dist-programas/`) + electron-builder → `release/Mirador-Setup-<versión>.exe`, y `scripts/revisar-asar.mjs` (que app.asar lleve los paquetes del agente) |
| `npm run llave` | Crea una sola vez la llave de firma de Android en `~/.mirador/` (respaldarla). Con ella, `npm run android -- --release` deja `release/Mirador-<versión>.apk` firmado |
| `npm run publicar` | Instalador + APK firmado + `SHA256SUMS.txt` en `release/`. Con `-- --subir` crea la versión en GitHub (pública) |
| `npx electron scripts/capturas.mjs` | Capturas del panel a tamaño de la tablet (horizontal y vertical, ambas páginas). Variables: `URL`, `CARPETA`, `ESPERA_MS`, `TEMA=light\|dark` |

| `powershell -File scripts\medir-fluidez.ps1 [-Serie <adb>]` | Fluidez en la tablet con `gfxinfo`: quieta 5 s y deslizando |
| `node scripts/medir-llegadas.mjs [s]` | Cada cuánto le llegan los datos a la tablet (mediana, p95, huecos de más de 1,5 s). Mismo `adb forward` que cdp.mjs |
| `node scripts/medir-cortes.mjs [deslizadas]` | Desliza con adb y cuenta tareas largas del panel y silencios del sonido de la PC (con 0: 10 s quieta). Con el sonido prendido en la tablet |
| `node scripts/cdp.mjs "<js>"` | Ejecuta JavaScript en el panel de la tablet (antes: `adb forward tcp:9240 localabstract:webview_devtools_remote_<pid>`). Sirve para quitar piezas y medir qué pesa |
| `scripts\firewall-wifi.ps1 -Programa <exe>` | Como administrador: deja entrar a la tablet por Wi-Fi (solo puerto 47200, solo red local) |

`postinstall` copia las letras (Nunito y Outfit, OFL) a `panel/public/fonts/` y baja el binario de Electron.

## Mapa del código

```
shared/protocolo.ts     mensajes agente ↔ panel (DeAgente, DePanel), PUERTO 47200, PROTOCOLO
shared/csp.ts           CSP del panel (connect-src: solo el agente)
agente/                 main.ts (bandeja, ciclo de 1 s), servidor.ts (HTTP + WebSocket, orígenes, reto del Wi-Fi),
                        vinculos.ts (llaves de las tablets vinculadas, firma HMAC), cifrado.ts (AES-GCM del Wi-Fi),
                        archivo.ts (leer/guardar los .json sin perderlos: temporal + rename, «.roto»; si Windows no
                        deja leer uno, Mirador avisa y no abre en vez de guardar encima los de fábrica),
                        ajustes.ts (ajustes.json: apps silenciadas, equipoId), emparejar.ts (vínculo por código:
                        PBKDF2 + ECDH + HKDF), ventanaVincular.ts (código y QR), busqueda.ts (responde por UDP),
                        datos.ts (CPU/RAM con os, red con netstat -e, discos con systeminformation),
                        usb.ts (adb reverse automático; al conectar prende la tablet y abre la app; al salir quita el reverse), sensores.ts (tubería con el programa de sensores,
                        lo abre sin administrador o corre la tarea), tarea-sensores.ps1 (crea/quita la tarea)
                        ayudante.ts (abre el ayudante, pedidos con id y respuesta; el espectro a binario),
                        deck.ts (deck.json, deck inicial, normalizar), acciones.ts (ejecutar un botón),
                        editor.ts + preload.cts (ventana «Editar el deck» y su puente seguro),
                        salud.ts (lo de hoy para la tarjeta «Salud»: uso, sin pausa, máximas y tiempo caliente; salud.json),
                        ia.ts (eventos de Claude/otras IAs → sesiones, pasos y avisos), uso.ts (tokens de
                        ~/.claude/projects, leídos por partes; límites de la línea de estado, guardados en
                        limites.json), chats.ts (los chats de Claude para leerlos en la tablet: solo cuando
                        se piden, y solo lo escrito, las respuestas y qué acciones hizo),
                        limites.ts (los límites del plan: `get_usage` de Claude Code, sin gastar plan),
                        metrolist.ts (listas, buscar, poner y me gusta con la API remota de Metrolist),
                        ordenes.ts (órdenes desde la tablet: su propio `claude -p`, hablándole por stdin/stdout),
                        claudeCode.ts (pone/quita los hooks http y la línea de estado en settings.json),
                        letras.ts (busca la letra en lrclib.net al cambiar de canción; caché en <datos>/letras),
                        modos.ts (encender/apagar un modo: foto de antes, guardada en modo.json, aplicar, volver; planes de energía,
                        apps abiertas para el editor),
                        pantalla.ts (FFmpeg: captura y H.264 por cuadros; el monitor virtual solo mientras se ve),
                        discord.ts (RPC local: silenciarse y quién está en el canal; guía en docs/discord.md),
                        camara.ts (la tablet como cámara: scrcpy por USB + cámara virtual de OBS; guía en docs/obs.md)
ayudante/               C#, sin administrador, hijo del agente (stdin/stdout JSON): Musica.cs (SMTC, portada,
                        controles), Audio.cs (FFT, 64 bandas por canal y nivel, 60/s; solo con canción sonando),
                        Transmision.cs (el audio de la PC en PCM de 16 bits, solo si un panel lo pidió: de la app
                        de la música, como el espectro, o todo lo que suena),
                        CapturaDeApp.cs (audio de un solo proceso: process loopback), ProcesoDeApp.cs
                        (AppUserModelId de la música → proceso), Salida.cs,
                        Teclas.cs (SendInput), Volumen.cs (volumen y micrófono con avisos), Iconos.cs (256 px → PNG),
                        Notificaciones.cs (centro de actividades cada 1,5 s, logos, descartar),
                        Sistema.cs (para los modos: salida de audio con IPolicyConfig, brillo por DDC/CI,
                        «No molestar» por WNF; conectar/desconectar el monitor virtual)
sensores/               programa en C# con LibreHardwareMonitorLib: Program.cs (bucle y tubería),
                        Lectura.cs (qué sensores se eligen; nombres = Sensores de shared/protocolo.ts)
panel/index.html        pantalla de inicio (dentro del HTML para verse al instante)
panel/src/
  app/                  App, Paginador (muelle + arrastre + dock), Arriba (isla, controles, píldora de conexión),
                        Isla (lo que pasa en otra página), Controles (volumen, mic, música, modos), Insignia
                        (números del dock), Buscando, inicio.ts. Cómo se organiza: docs/estructura.md
  conexion/             cliente.ts (prueba USB y luego Wi-Fi, 3 s por dirección; reto, cifrado en orden, ping/pong),
                        simulador.ts, vinculo.ts (el vínculo guardado y la firma), cifrado.ts (AES-GCM con WebCrypto),
                        emparejar.ts (vínculo por código, el par de agente/emparejar.ts)
  vincular/Vincular.tsx ventana «Vincular por Wi-Fi»: PCs encontradas por UDP, código, QR con la cámara (jsQR)
  avisos/               PaginaAvisos (grupos por app en mosaico, descartar, silenciar), Detalle (un aviso en grande), Emergente, IconoDeApp
  estado/avisos.ts      notificaciones, logos y el aviso emergente; estado/navegacion.ts (irAPagina, página fijada);
                        estado/automatico.ts (ir solo a Música, Juego o IA según lo que pasa en la PC, salvo con
                        una página fijada desde Controles)
  estado/               panel.ts (zustand), historial.ts (series, fuera de React; cada una con su periodo),
                        musica.ts (canción y portada en zustand; espectro y sonoridad fuera de React)
  musica/               AhoraSuena (portada, vinilo, avance, controles, botón del sonido), transmision.ts (el sonido
                        de la PC: cada paquete programado con WebAudio sobre un colchón de 0,15 s), Letra (la línea actual al centro; tocar
                        una línea salta ahí), Visuales (espectro, espectrograma, sonoridad), colores.ts
  lib/paleta.ts         colores de una portada (de Mitzi), lib/color.ts (OKLab, de Mitzi)
  seda/                 seda.css + tarjetas.css (tokens, rejillas), marco.css (dock, isla, hoja), Hoja, Fondo (shader de tela), Cifra (dígitos
                        que ruedan), Grafica (canvas), Tarjeta/Etiqueta/Barra, Iconos
  tarjetas/             Resumen (las de Inicio: cada una lleva a su página), Reloj, Procesador, Gpu, Memoria, Red, Discos, Salud (juzga las lecturas
                        según lo que haces y dice qué hacer: shared/salud.ts)
  temporada/            fechas.ts (las fechas de México: colores, lo que cae, guirnalda y cuenta regresiva), Temporada.tsx
                        (el adorno en el fondo; ?fecha=2027-09-15 para ver otro día)
  lib/calor.ts          reexporta shared/calor.ts: límites por pieza (fresco, tibio, caliente); los usa también el agente
  deck/                 PaginaDeck (rejilla con proporción, pestañas, aviso de error), BotonDeck (toque, vibración,
                        sello, estado del volumen/micrófono)
  editor/               Editor (ventana de la PC, modo #editor), teclas.ts (nombres = ayudante/Teclas.cs),
                        simulado.ts (puente de mentira con ?simulador#editor)
  estado/deck.ts        deck visible, estado del audio y resultado de cada toque
  ia/PaginaIA.tsx       sesiones (estado, pedido, qué hace, pasos), uso de 7 días y límites; Chats.tsx (hoja con
                        la lista, la conversación y el cuadro para dar órdenes; estado/chats.ts), Permiso.tsx (Claude pide
                        permiso), estado/ia.ts,
                        lib/sonido.ts (campanita con WebAudio para los avisos de la IA)
  pantalla/             PaginaPantalla (tarjeta y pantalla completa en un portal), video.ts (VideoDecoder + lienzo),
                        Ajustes (hoja: ampliar o duplicar, resolución, 30/60 y calidad; se guardan en la tablet);
                        abajo, la tarjeta «Cámara de la tablet» (estado/camara.ts)
  paginas/Paginas.tsx   Inicio, Música y Rendimiento (App.tsx las ordena: Inicio, Música, Deck, Avisos, IA, Juego, Pantalla, Rendimiento)
  platform/             web o android: direcciones del agente y si se permite el simulador
android/.../MainActivity.java   pantalla encendida, pantalla completa, pide 120 Hz; registra MiradorPlugin
android/.../MiradorPlugin.java  `buscar`: PCs con Mirador en la red (UDP, como syncDiscover de Mitzi)
docs/capturas/          capturas del README, hechas con el simulador (FORMATO=jpg en scripts/capturas.mjs)
pruebas/                seguridad.test.ts y discord.test.ts (npm test) y resolver.mjs (que Node encuentre los .ts). Las de la
                        fase 0 se borraron: commit 737ccad, ver docs/decisiones.md
docs/pruebas/           listas de pruebas para el autor
```

## Trampas conocidas

- **120 Hz en Huawei**: con «Frecuencia de actualización: Alta», la tablet da 120 Hz solo mientras se toca; a los ~2 s baja a 60. Android sí acepta el pedido; lo anula la capa de Huawei. `setFrameRate` en una superficie aparte no sirvió. Por eso todo depende del tiempo y no de los cuadros.
- **`ws://` desde Capacitor**: con `androidScheme: 'https'` (lo normal) la WebView lo bloquea por contenido mixto. Va `http` + `cleartext`.
- **`systeminformation` en Windows es caro**: `mem()` ~300 ms y `networkStats()` ~1 s (abre PowerShell). Lo que se lee cada segundo usa `os` y `netstat -e` (~40 ms).
- **Probar animaciones en el panel del navegador de Claude**: si la ventana no está a la vista, `requestAnimationFrame` no corre y las tarjetas se quedan invisibles (opacidad 0 de su entrada). No es un error: usar `scripts/capturas.mjs`.
- **`scripts/capturas.mjs`**: la URL no puede ir como argumento (Chromium la toma y Electron se cierra sin aviso) y hay que apagar `CalculateNativeWinOcclusion` o `capturePage` falla con `UnknownVizError`.
- **Cifras**: cada dígito recorta con `clip-path: inset(0 -30%)`, no con `overflow: hidden` (cortaba los lados del «0»).
- **Sensores**: sin administrador LibreHardwareMonitor da 0 (no null) en la CPU; `Lectura.cs` lo trata como «sin dato». «Fullscreen FPS» cuenta también un fondo animado: se muestra solo con la GPU > 15 %. Con el programa de sensores corriendo, `dotnet publish` puede no poder reemplazar el .exe: cerrar el agente antes.
- **La tela del fondo no se redibuja cada cuadro**: un lienzo WebGL a pantalla completa cambiando sin parar le costaba ~7 ms por cuadro a la WebView de Huawei. El shader pinta dos fotos de vez en cuando y CSS las mueve (`Fondo.tsx`). Todo lo que se redibuja solo debe pausarse con `estaPaginando()` mientras se pasa de página.
- **Medir con poca batería engaña**: Huawei ajusta el rendimiento y `gfxinfo` da números muy distintos entre pasadas. Medir con la tablet cargada y repetir.
- **Firewall de Windows**: si la ventana de permiso se cierra sin aceptar (o la red es «Pública»), Windows crea reglas que BLOQUEAN a ese electron.exe; la tablet no entra por Wi-Fi aunque todo lo demás esté bien. Revisar con `Get-NetFirewallApplicationFilter` y usar `scripts/firewall-wifi.ps1`.
- **Pantallas azules jugando (diciembre de 2026)**: con la tarea «Mirador Sensores» activa, la PC se caía con CRITICAL_PROCESS_DIED y sin volcado (el SSD dejaba de responder); con la tarea desactivada, no. No se sabe qué parte era, así que se quitó todo menos la CPU y la GPU: los discos (DiskInfoToolkit los reconocía desde cero cada minuto), la RAM y la placa (PawnIO, en buses que comparte el software de ASUS) y los tiempos de cuadro (ETW). **No volver a activar nada de eso sin que el autor lo pida.** Si algún día hace falta la temperatura del SSD, el commit 909cc03 la lee sin administrador (hoja de salud NVMe por `IOCTL_STORAGE_QUERY_PROPERTY`; `StorageDeviceTemperatureProperty` da error 1117 en este Kingston). PawnIO se carga en cada arranque aunque nadie lo use. Prueba: `docs/pruebas/sensores.md`.
- **Con las temperaturas completas activas**, la tarea «Mirador Sensores» corre con administrador una **copia** en `C:\Program Files\Mirador\sensores` (si corriera desde la carpeta de Mirador, que tu usuario puede cambiar, cualquier programa podría volverse administrador). Al recompilar `sensores/` (o actualizar Mirador) la copia queda vieja: la bandeja ofrece «Actualizar las temperaturas completas…». La copia se cierra sola si ya no existe el original (`--origen` en Program.cs).
- **Canvas que se corre sobre sí mismo** (espectrograma): `drawImage(canvas, -x, 0)` con el modo normal acumula transparencia; usar `globalCompositeOperation = 'copy'`.
- **Listas con desplazamiento propio dentro de una página** necesitan `touch-action: pan-y`: con `auto` el navegador se queda con el gesto horizontal (manda `pointercancel`) y el paginador no se mueve. Pasó en Avisos: no se podía salir de la página.
- **Notificaciones**: `ClearNotifications` no borra nada desde una app sin paquete; `RemoveNotification` (una por una) sí. Y de una app sin registrar en Windows (Mirador en desarrollo, que manda su globo al conectar Claude) solo pedir `AppInfo` lanza NotImplementedException: cada notificación se lee aparte, si no una sola deja a la tablet sin ninguna. Y nunca ocultar algo «borrado» sin confirmar: la página Avisos lo vuelve a mostrar si la PC lo sigue informando a los 3 s.
- **Privacidad al probar**: la página Avisos muestra mensajes reales del autor. Revisarla con `scripts/cdp.mjs` (contar grupos y avisos), no con capturas; para descartar, crear un aviso propio con `ToastNotificationManager` desde PowerShell (ver docs/decisiones.md).
- **Archivos que lee Node desde PowerShell 5.1**: `Set-Content -Encoding utf8` escribe BOM y `JSON.parse` falla (el agente perdería los vínculos). Usar `[IO.File]::WriteAllText(..., UTF8Encoding $false)` o editarlos desde Node. Y los `.ps1` sin BOM se leen como ANSI: sin acentos en textos que importen.
- **Un panel viejo por Wi-Fi no entiende el cifrado**: tras cambiar el protocolo del Wi-Fi hay que reinstalar el APK (por adb inalámbrico basta).
- **Scripts de prueba con rutas de Windows**: escribirlos como archivo, no con heredoc en Git Bash (las `\\` se vuelven `\` y JavaScript las borra). Con PowerShell, `echo`/`printf` también las alteran.
- **El agente vuelve a abrir el ayudante** a los 3 s si se cierra: para recompilar `ayudante/`, cerrar antes el agente (si no, `dotnet publish` encuentra el .dll tomado).
- **Íconos del Shell**: `IShellItemImageFactory` necesita un hilo STA (Iconos.cs abre uno por pedido) y la llamada a `SHCreateItemFromParsingName` va declarada «a mano» (GUID por referencia, puntero crudo).
- **`scripts/capturas.mjs`**: `TAMANO=1180x760` para una sola captura de ese tamaño y `JS="..."` para hacer algo antes (por ejemplo, abrir un botón en el editor).
- **`adb shell input swipe` usa píxeles físicos** (2200 de ancho en la MatePad), no los CSS del panel (1173).
- **Barras que crecen con `scaleX`**: un degradado dentro se encoge con ellas (a 48 °C se veía rojo). Usar un color sólido según el nivel.
- **Datos para diseñar**: `?simulador` en la dirección fuerza los datos inventados (con todas las temperaturas) aunque el agente esté abierto.
- **Gradle**: a veces falla con `Could not move temporary workspace` (antivirus): reintentar.
- **Espectro de una sola app**: NAudio 2.2.1 no trae la «captura de un proceso»; `CapturaDeApp.cs` llama a mano a `ActivateAudioInterfaceAsync` (`VAD\Process_Loopback`, el aviso tiene que ser `IAgileObject`) y el formato se pide (float 48 kHz estéreo + `AutoConvertPcm`), no se lee. El proceso se busca por nombre (Metrolist.Desktop → Metrolist.exe) y se toma el padre: el audio de Chrome o Electron sale de un hijo. Si no se encuentra (Firefox se presenta con un número), se escucha todo.
- **Hooks de Claude**: el agente responde 204 vacío a todo (un JSON sería una decisión para Claude). El POST se rechaza con `Origin`, con otro `Host` o sin `Content-Type: application/json` (ver `recibirEvento` en servidor.ts). Para probar sin tocar tu `~/.claude/settings.json`: `CLAUDE_CONFIG_DIR=<carpeta de prueba>` y mandar eventos a mano con `fetch` (misma forma que los de Claude Code).
- **Límites del plan**: se piden con `get_usage` (`agente/limites.ts`), que necesita la sesión de Claude Code de la terminal (`claude auth login`, aparte de la app). La consulta va sin ajustes ni hooks: con ellos aparecía en la tablet como una sesión nueva. La línea de estado sigue sirviendo si hay una terminal abierta; el agente la reescribe al abrir (`conectar` en claudeCode.ts) porque una prueba en Temp la dejó apuntando a un script que ya no existía.
- **Sonido en la WebView**: el `AudioContext` no suena hasta el primer toque en la pantalla (`lib/sonido.ts` lo despierta ahí); antes, el aviso solo se ve. El sonido de la PC usa ese mismo contexto y se prende con su botón (un toque). Desde `scripts/cdp.mjs` un `.click()` cuenta como toque (`userGesture`). El navegador de la propia PC no puede pedir el sonido: tocaría lo que se está capturando (eco sin fin).
- **Instalador (electron-builder)**: `build.files` deja fuera `node_modules` y agrega a mano los paquetes del agente (`ws`, `systeminformation`, `qrcode-generator`); un import nuevo sin sumarlo ahí rompe la app instalada al abrir (`ERR_MODULE_NOT_FOUND`): lo detecta `scripts/revisar-asar.mjs`. Los `.exe` van en `resources/programas/<programa>/` (desde app.asar no se ejecutan) y cada uno en su carpeta: juntos, LibreHardwareMonitor perdía su `System.Threading.AccessControl`. El ayudante usa `NAudio.Wasapi` + `NAudio.Core`: el paquete `NAudio` completo arrastra WPF y WinForms (185 → 95 MB).
- **Desinstalar / actualizar**: `resources/instalador.nsh` deja `programas/sensores/salir-sensores` (sensores con administrador tiene tomados sus archivos y se cierra solo al verlo) y, al desinstalar de verdad, corre `Mirador.exe --desinstalar` (quita hooks de Claude e inicio con Windows). `app.setAppUserModelId` va antes de todo: la entrada de «Iniciar con Windows» se llama como ese id. Para probar sin tocar tu Claude real: `CLAUDE_CONFIG_DIR=<carpeta de prueba>` al correr el desinstalador.
- **Letras**: la tablet nunca sale a internet (CSP): las busca el agente en lrclib.net (primero `get` exacto con duración; si no, `search` con el título limpio de «(Official Video)» y la duración más parecida, ±5 s). Cada letra trae la clave «título|artista» de su canción: el panel ignora la de otra. Al probar con música real, no capturar ni leer el texto (es de canciones reales): contar líneas y la actual con `scripts/cdp.mjs`. La letra del simulador es inventada. `mask-image` en Chrome 114 va con `-webkit-`.
- **Modos**: Windows no trae forma oficial de cambiar la salida de audio ni «No molestar»: `Sistema.cs` usa `IPolicyConfig` (la de los cambiadores de audio) y el estado WNF `WNF_SHEL_QUIETHOURS_ACTIVE_PROFILE_CHANGED` (0 apagado, 1 encendido). El brillo es por DDC/CI (el monitor tiene que tenerlo activado). Cerrar apps: `taskkill` sin `/F` es como la X (Steam y Discord solo se esconden: para eso está «forzar»); el código 128 es «no estaba abierta». Probar modos sin Electron no se puede (`acciones.js` usa `shell`): correr la prueba con `npx electron <script>`.
- **De quién son los colores**: juego abierto > música > temporada > azul (`useColoresApp` y el tinte de `Fondo.tsx`). Los del juego salen de su ícono (`iconoJuego`, llega después que el juego). `--acento-2` es el inicio de las barras: rojo → verde parece una alarma.
- **La depuración remota (`scripts/cdp.mjs`) solo existe en el APK de prueba**: el de `--release` va cerrado.
- **`sensores/Program.cs` repite los segundos perdidos si la PC se suspende** (los lee todos de golpe al volver). En el agente y el espectro ya se arregló; ahí no, para no cambiar ese programa durante la prueba de las pantallas azules.
- **Metrolist**: su API remota rechaza cualquier pedido con `Origin` y no tiene «me gusta» ni quitar canciones: el me gusta agrega a la lista «Me gusta (Mirador)». Código: MetrolistGroup/Metrolist, `shared/.../remoteapi`.
- **Vite sirve un módulo viejo** después de muchos cambios seguidos con scripts («does not provide an export named…» y se queda en la pantalla de inicio): reiniciar `npm run dev`.
- **Acento desde la portada**: `--acento` está registrada con `@property` (para fundirse), y por eso `getComputedStyle` la da como `rgb(…)`, no `#hex`: para leer colores usar `rgb()` de `musica/colores.ts`.
- **Fondo y precisión**: en la tablet el shader calcula con 16 bits; nada que crezca sin límite (como el tiempo) debe entrar tal cual. Los ángulos se reducen a una vuelta en JavaScript (`fasesDeTela`). Para probar horas de uso al instante: `?tela=20000`.
- **Órdenes a Claude**: con los ajustes de la carpeta cargados, un permiso guardado en `.claude/settings.local.json` hacía que Claude escribiera sin preguntar; por eso `--setting-sources user`, y como así no carga el `CLAUDE.md`, se le pide leerlo con `--append-system-prompt`. El Claude de la terminal tiene su propia sesión (`claude` → `/login`), aparte de la app. Para probar sin cuenta: `CLAUDE_CONFIG_DIR` a una carpeta aparte y `ANTHROPIC_BASE_URL` a un servidor de mentira que conteste con una herramienta.
- **Teclado a pantalla completa**: Android no encoge la WebView y el teclado tapaba el cuadro de texto (319 de 768 px). `hacerSitioAlTeclado` en MainActivity le pone ese margen.
- **La tablet como cámara**: scrcpy trae su propio adb; si corre con el suyo, los dos servidores de adb se tiran uno al otro y la tablet pierde el USB. `camara.ts` le pasa el del SDK en la variable `ADB`. La tablet se busca por modelo (`hola` manda «BTK-W09», igual que `ro.product.model`), porque por USB también está el teléfono. OBS captura la ventana por su título (`TITULO` en camara.ts): si cambia, cambiar docs/obs.md. Al probar, **no capturar ni mirar la ventana** (es la cámara del autor): revisar con el estado de la tarjeta, los procesos y `dumpsys media.camera`.
- **Sin gráfica ni temperaturas (todo en null)**: pasó cuando LibreHardwareMonitor se quedó esperando el candado del bus de la RAM (`Global\Access_SMBUS.HTP.Method`), que tenía tomado otro programa. La RAM ya no se lee. Si la tarea con administrador no manda nada en 15 s (trabada o desactivada), `agente/sensores.ts` abre la copia sin administrador. Para ver quién se traba, abrir cada grupo de LibreHardwareMonitor por separado con un límite de tiempo.
- `dotnet new` sobrescribe `Program.cs`: crear el proyecto antes de escribir el código.
- **adb al prender la PC**: el servidor de adb no está corriendo y `adb devices` (con el límite de 5 s de `usb.ts`) se cortaba antes de que terminara de arrancar, una y otra vez: sin USB después de reiniciar. `usb.ts` lo arranca aparte (`start-server`, suelto). El acceso directo de desarrollo deja lo que escribe el agente en `%LOCALAPPDATA%\Mirador-desarrollo\agente.log`.
- **La tablet no entra por Wi-Fi y tampoco se puede vincular**: tras 10 fallos (firma o código), `servidor.ts` bloquea esa IP 10 minutos, y el bloqueo rechaza también el vínculo por código. Abrir «Vincular por Wi-Fi» en la PC quita los bloqueos (`perdonar`). El motivo de cada rechazo queda en `agente-errores.log` (acceso directo de desarrollo) como «Wi-Fi <ip>: …» o «USB: …». Tocar «Vincular» con la PC sin código cierra con 4006 y no cuenta como fallo. Por USB nunca se cuenta (la IP es 127.0.0.1: bloquearía al navegador).
- **USB y vínculo**: si la tablet firma mal por USB (la PC perdió el vínculo, u otra PC), pide uno nuevo y la PC pregunta. Tras un «No», 10 minutos sin volver a preguntar (cierre 4007). Un APK de antes del protocolo 2 no entra ni por USB: reinstalarlo.
- **Pantalla de la PC**: FFmpeg sale de winget (`agente/pantalla.ts` lo busca en `WinGet\Packages`; `MIRADOR_FFMPEG` fuerza otro). Con las dos gráficas de esta PC, AMF rechaza los cuadros de `ddagrab` directo («SubmitInput() failed with error 18»): pasan por `hwdownload`. En «ultralowlatency» AMF ignora `-g`: el cuadro clave se fuerza (`-force_key_frames`). El monitor virtual es el `output_idx=1` de DXGI (`MIRADOR_PANTALLA` fuerza otro). Se conecta/desconecta con `ChangeDisplaySettingsEx` (`Sistema.MonitorVirtual`), no con la tubería de Virtual Display Driver (con 0 monitores vuelve a crear uno). Desinstalarlo: Administrador de dispositivos → Adaptadores de pantalla → Virtual Display Driver → Desinstalar. No capturar la tablet mientras muestra la PC (se ve lo que hay en tu pantalla): medir con los números de la tarjeta.
- **`Start-Process -WindowStyle Hidden` con Electron** esconde la primera ventana que abre (la pregunta de vincular la tablet quedaba invisible): `abrir-desarrollo.ps1` no lo usa.
- **La app de Claude (de la Microsoft Store) redirige `AppData`** de todo lo que se abre desde su terminal a `%LOCALAPPDATA%\Packages\Claude_pzs8sxrjxfjjc\LocalCache\{Roaming,Local}`, y además lo cierra todo al cerrarse Claude. Un agente abierto desde ahí usa **otra copia** de `%APPDATA%\Mirador` (otros vínculos: la tablet «no existe en esta PC» para el Mirador de verdad) y escribe sus registros en otra `Mirador-desarrollo`. El Android SDK se instaló así: solo `platform-tools` está copiado a la carpeta real (`npm run android` solo funciona desde Claude). Para abrir Mirador desde Claude: `explorer.exe "<escritorio>\Mirador (desarrollo).lnk"`; para leer o cambiar algo de la carpeta real, un `.lnk` a un script abierto con `explorer.exe` (desde la terminal de Claude solo se ve la copia).
- **CPU al 100 % (compilando)**: la red y los discos abren otro programa (netstat, PowerShell) y con la PC saturada eso tardaba segundos; el envío de cada segundo lo esperaba (huecos de 1,7 s). Ahora se leen aparte y se manda lo último (`datos.ts`), y el agente y el ayudante corren con prioridad «por encima de lo normal». Para medir: `scripts/medir-llegadas.mjs`. Una carga lanzada desde la terminal de Claude no sirve: su grupo de procesos la limita (~33 %); lanzarla con un `.lnk` por `explorer.exe`.
- **El sonido se cortaba al pasar de página (por cable y por Wi-Fi: no era la conexión)**: todas las páginas seguían animándose (cifras, barras, vinilo) aunque no se vieran; al deslizar, el hilo principal de la WebView quedaba ocupado ~98 % y los paquetes de sonido (que se descifran y programan ahí) llegaban tarde al colchón de 0,15 s. Ahora las páginas a 2 o más de distancia llevan `.lejos` (`content-visibility: hidden`, en `pintar()` del Paginador) y el colchón crece solo hasta 0,35 s si se vacía. El tiempo del evento `Network.webSocketFrameReceived` de DevTools es el de llegada al panel, no al cable: no sirve para culpar a la red.
- **Eventos de prueba al agente**: el `curl` de Git Bash no llega (sale por el proxy de la terminal); usar `Invoke-WebRequest` de PowerShell.
- `usb.ts` le pone a cada comando de adb un límite propio: si el servidor de adb se cerraba entre la revisión y el comando, adb arrancaba otro, ese se quedaba con la salida y la revisión de cada 3 s se detenía para siempre.
- `adb` está en `%LOCALAPPDATA%\Android\Sdk\platform-tools` (no en el PATH). Capturas de la tablet: `adb exec-out screencap -p`. Fluidez: `adb shell dumpsys gfxinfo io.github.luisnajm26creator.mirador`.

## Forma de trabajar

1. El autor prueba en sus equipos (PC con Windows 11, MatePad 11.5) y reporta con capturas.
2. Antes de entregar: `npm run build`, capturas con `scripts/capturas.mjs` (también `TEMA=light`), abrir el agente, `npm run android -- --install` y una captura de la tablet.
3. Lista de pruebas en `docs/pruebas/`.
4. El autor está aprendiendo: las partes sencillas las escribe él con guía; en las difíciles, explicar qué se hizo y por qué.
