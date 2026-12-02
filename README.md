# Mirador

Convierte una tablet en un panel junto a tu PC: el rendimiento y las temperaturas, la música que suena, un deck de botones al estilo Stream Deck, las notificaciones de Windows y lo que hace Claude (u otras IAs), todo en un solo lugar. Con animaciones fluidas (hasta 120 Hz) y un diseño suave de tarjetas sobre una tela en movimiento.

![Inicio: reloj, procesador, gráfica, memoria, red y discos](docs/capturas/inicio.jpg)

| Música | Deck |
|---|---|
| ![Portada con vinilo, controles, espectro estéreo, espectrograma y sonoridad](docs/capturas/musica.jpg) | ![Botones de volumen, micrófono, atajos, programas y comandos](docs/capturas/deck.jpg) |
| **Avisos** | **Modo noche** |
| ![Notificaciones de Windows agrupadas por app](docs/capturas/avisos.jpg) | ![La página Música en modo noche](docs/capturas/musica-noche.jpg) |
| **IA** | |
| ![Sesiones de Claude con sus pasos, uso de tokens y límites del plan](docs/capturas/ia.jpg) | |

*(Capturas con el simulador: los datos son inventados.)*

## Qué hace

- **Inicio y Rendimiento**: procesador, gráfica (con FPS en juegos), memoria, red, discos, temperaturas y ventiladores, con gráficas en vivo.
- **Música**: lo que suena en Windows (Spotify, YouTube Music, el navegador…), con portada, vinilo, controles, **letra sincronizada** (de [lrclib.net](https://lrclib.net)), espectro estéreo, espectrograma y sonoridad. El espectro escucha solo a la app de la música. Los colores salen de la portada.
- **Deck**: botones que armas en la PC (abrir programas y webs, atajos de teclado, volumen, micrófono y comandos) y tocas en la tablet.
- **Avisos**: las notificaciones de Windows, agrupadas por app, con aviso emergente; se pueden descartar y silenciar apps.
- **IA**: las sesiones de Claude Code en la PC (qué pediste, qué está haciendo, su lista de pasos), un aviso con sonido cuando termina o te necesita, los tokens de la semana por modelo y los límites del plan. Se conecta desde la bandeja («Conectar Claude Code»); otras IAs pueden avisar con un `POST` a `http://127.0.0.1:47200/ia/evento`. Solo mira: la tablet nunca le manda nada a una IA.
- **Conexión por USB o Wi-Fi**: por Wi-Fi la tablet se vincula una vez (por cable o con un código/QR que muestra la PC) y todo viaja cifrado.

![Editor del deck en la PC](docs/capturas/editor.jpg)

## Cómo funciona

- **Agente** (Windows): una app en la bandeja que lee los datos de la PC y atiende a la tablet. Lo acompañan dos programas pequeños en C#: el **ayudante** (música, audio, teclas, volumen, notificaciones) y **sensores** (temperaturas, con permiso de administrador si lo activas).
- **Panel** (Android, o cualquier navegador de la misma PC): la pantalla que ves en la tablet.

La tablet nunca manda órdenes libres: solo pide «el botón con este id» o «pausa», y la PC hace lo que tiene guardado. Por Wi-Fi, antes de ver nada, la tablet firma un reto con la llave de su vínculo; después, cada conexión usa su propia llave (AES-256-GCM).

## Instalarlo

En [Releases](https://github.com/luisnajm26-creator/mirador/releases): `Mirador-Setup-x.y.z.exe` para la PC (Windows 10/11, no pide administrador ni .NET) y `Mirador-x.y.z.apk` para la tablet (Android 7 o más nuevo). Abre Mirador en la PC (queda en la bandeja y arranca con Windows), abre la app en la tablet y vincúlala con el código que muestra la PC (bandeja → «Vincular una tablet por Wi-Fi…»). Windows puede avisar que el instalador no está firmado: «Más información» → «Ejecutar de todas formas».

## Compilarlo

Requisitos: Windows 11, Node 24, .NET 8, y para el APK, Java 21 y el Android SDK.

```
npm install
npm run build                   # panel, agente, ayudante y sensores
npm run agente                  # abre el agente en la bandeja
npm run android -- --install    # compila e instala el panel en la tablet conectada por USB
```

Para diseñar sin la PC: `npm run dev` y abre http://localhost:5173/?simulador (datos inventados).

## Créditos

- Hecho con ayuda de Claude (Anthropic): el autor define la idea, el diseño y las pruebas.
- La idea visual se inspira en el fondo «Cosmo Media Player» de cosmolabs; no usa nada de su código ni de sus imágenes.
- Letras Nunito y Outfit (SIL Open Font License), React, Vite, Electron, Capacitor, ws, systeminformation, zustand y qrcode-generator (MIT), jsQR (Apache-2.0).
- LibreHardwareMonitorLib (MPL-2.0) para los sensores y NAudio (MIT) para el audio.

## Licencia

MIT. Ver [LICENSE](LICENSE).
