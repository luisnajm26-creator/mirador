# Mirador

Panel para la tablet: monitoreo de la PC, música, deck de botones, notificaciones y, después, una sección para Claude y otras IAs. Un **agente** en la PC (Electron, en la bandeja) le manda datos a un **panel** (React + Vite, empaquetado con Capacitor para Android) por WebSocket. Se hizo con ayuda de Claude: el autor define la idea, el diseño y las pruebas. Este archivo es el mapa del proyecto.

El plan completo por fases está en el plan aprobado (fase 0 a 8). Hecho: **fase 0** (pruebas de que se puede, `docs/decisiones.md`), **fase 1** (esqueleto, diseño *Seda*, USB), **fase 2** (temperaturas, GPU y gráficas en primer plano) y **fase 3** (música: canción, portada, controles, espectro, espectrograma, sonoridad). Lo siguiente: 4 (deck), 5 (notificaciones), 6 (Wi-Fi con vínculo cifrado), 7 (IA). Pendiente opcional: letras sincronizadas.

## Reglas

- **Español** en respuestas, comentarios y commits. Los comentarios explican el porqué.
- **Sin servicios de Google**: la tablet es una Huawei MatePad 11.5 (BTK-W09, Android 12, WebView de Huawei **114**). Nada de Firebase, Play Services, etc. Antes de usar una API reciente de JS o CSS, revisar que exista en Chrome 114 (polyfills en `panel/src/lib/polyfills.ts`).
- **Fluidez**: animaciones que dependen del tiempo (`anim/tiempo.ts`), y en cada cuadro solo `transform`/`opacity`. Nada aparece ni desaparece de golpe.
- **Seguridad**: el agente escucha solo en `127.0.0.1` y revisa el `Origin` de cada WebSocket. El panel nunca manda comandos libres: en la fase 4 mandará acciones por id y el agente solo ejecuta las de su lista.
- El diseño se **inspira** en el fondo Cosmo Media Player (cosmolabs-kr/Wallpaper), que no tiene licencia: no se copia nada de su código ni de sus imágenes.
- Repo público (cuando se publique la versión 1) `luisnajm26-creator/mirador`, MIT, con correo noreply. Commits con la línea `Co-Authored-By` de Claude.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | El panel en el navegador (Vite, puerto 5173). Sin agente, a los 2,5 s usa el **simulador** (datos inventados) |
| `npm run agente` | Compila y abre el agente (ícono azul en la bandeja). Para no chocar con otra copia: `npx electron . --user-data-dir=<carpeta aparte>` |
| `npm run build` | `tsc -b` + `vite build` (→ `dist/`) + compila el agente (→ `dist-agente/`) + `npm run sensores` |
| `npm run ayudante` | Compila el ayudante (C#, .NET 8, sin administrador: música y espectro) en `dist-ayudante/`. El agente lo abre solo |
| `npm run sensores` | Compila el programa de sensores (C#, .NET 8) en `dist-sensores/`. Probar una lectura: `dist-sensores\MiradorSensores.exe --una` |
| `npm run android` | Compila, `cap sync` y `gradlew assembleDebug`; deja `release/Mirador-<versión>-prueba.apk`. Con `-- --install` lo instala por USB y lo abre |
| `npm run iconos` | Regenera los íconos (bandeja, Android, favicon) desde `resources/*.svg` |
| `npx electron scripts/capturas.mjs` | Capturas del panel a tamaño de la tablet (horizontal y vertical, ambas páginas). Variables: `URL`, `CARPETA`, `ESPERA_MS`, `TEMA=light\|dark` |

`postinstall` copia las letras (Nunito y Outfit, OFL) a `panel/public/fonts/` y baja el binario de Electron.

## Mapa del código

```
shared/protocolo.ts     mensajes agente ↔ panel (DeAgente, DePanel), PUERTO 47200, PROTOCOLO
shared/csp.ts           CSP del panel (connect-src: solo el agente)
agente/                 main.ts (bandeja, ciclo de 1 s), servidor.ts (HTTP + WebSocket, orígenes),
                        datos.ts (CPU/RAM con os, red con netstat -e, discos con systeminformation),
                        usb.ts (adb reverse automático), sensores.ts (tubería con el programa de sensores,
                        lo abre sin administrador o corre la tarea), tarea-sensores.ps1 (crea/quita la tarea)
                        ayudante.ts (abre el ayudante y traduce sus mensajes; el espectro a binario)
ayudante/               C#, sin administrador, hijo del agente (stdin/stdout JSON): Musica.cs (SMTC, portada,
                        controles), Audio.cs (loopback NAudio, FFT, 64 bandas por canal y nivel, 60/s), Salida.cs
sensores/               programa en C# con LibreHardwareMonitorLib: Program.cs (bucle y tubería),
                        Lectura.cs (qué sensores se eligen; nombres = Sensores de shared/protocolo.ts)
panel/index.html        pantalla de inicio (dentro del HTML para verse al instante)
panel/src/
  app/                  App, Paginador (muelle + arrastre), Arriba (píldora de conexión), Buscando, inicio.ts
  conexion/             cliente.ts (reconexión, ping/pong), simulador.ts
  estado/               panel.ts (zustand), historial.ts (series, fuera de React; cada una con su periodo),
                        musica.ts (canción y portada en zustand; espectro y sonoridad fuera de React)
  musica/               AhoraSuena (portada, vinilo, avance, controles), Visuales (espectro, espectrograma,
                        sonoridad), colores.ts (--musica/--musica-2 desde la portada)
  lib/paleta.ts         colores de una portada (de Mitzi), lib/color.ts (OKLab, de Mitzi)
  seda/                 seda.css + tarjetas.css (tokens, rejillas), Fondo (shader de tela), Cifra (dígitos
                        que ruedan), Grafica (canvas), Tarjeta/Etiqueta/Barra, Iconos
  tarjetas/             Reloj, Procesador, Gpu, Memoria, Red, Discos, Nucleos, Temperaturas
  lib/calor.ts          límites de temperatura por pieza (fresco, tibio, caliente)
  paginas/Paginas.tsx   Inicio, Música y Rendimiento (en ese orden)
  platform/             web o android: direcciones del agente y si se permite el simulador
android/.../MainActivity.java   pantalla encendida, pantalla completa, pide 120 Hz
pruebas/fase0/          pruebas desechables (C#, Capacitor, hooks); ver docs/decisiones.md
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
- **Con las temperaturas completas activas**, la tarea «Mirador Sensores» corre con administrador y tiene tomado `dist-sensores/`: `npm run build` falla al copiarlo. Si `sensores/` no cambió, compilar lo demás por separado; si cambió, «Quitar las temperaturas completas» en la bandeja, compilar y volver a activar.
- **Canvas que se corre sobre sí mismo** (espectrograma): `drawImage(canvas, -x, 0)` con el modo normal acumula transparencia; usar `globalCompositeOperation = 'copy'`.
- **`adb shell input swipe` usa píxeles físicos** (2200 de ancho en la MatePad), no los CSS del panel (1173).
- **Barras que crecen con `scaleX`**: un degradado dentro se encoge con ellas (a 48 °C se veía rojo). Usar un color sólido según el nivel.
- **Datos para diseñar**: `?simulador` en la dirección fuerza los datos inventados (con todas las temperaturas) aunque el agente esté abierto.
- **Gradle**: a veces falla con `Could not move temporary workspace` (antivirus): reintentar.
- `dotnet new` sobrescribe `Program.cs`: crear el proyecto antes de escribir el código.
- `adb` está en `%LOCALAPPDATA%\Android\Sdk\platform-tools` (no en el PATH). Capturas de la tablet: `adb exec-out screencap -p`. Fluidez: `adb shell dumpsys gfxinfo io.github.luisnajm26creator.mirador`.

## Forma de trabajar

1. El autor prueba en sus equipos (PC con Windows 11, MatePad 11.5) y reporta con capturas.
2. Antes de entregar: `npm run build`, capturas con `scripts/capturas.mjs` (también `TEMA=light`), abrir el agente, `npm run android -- --install` y una captura de la tablet.
3. Lista de pruebas en `docs/pruebas/`.
4. El autor está aprendiendo: las partes sencillas las escribe él con guía; en las difíciles, explicar qué se hizo y por qué.
