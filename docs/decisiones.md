# Decisiones de la fase 0

Pruebas desechables en `pruebas/fase0/` para saber, antes de construir, qué funciona de verdad en esta PC (Ryzen 5 7600X, RX 5700 XT, Windows 11) y en la MatePad 11.5 (BTK-W09, Android 12, WebView de Huawei 114). Fecha: 2026-11-30.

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

## Notas

- La latencia «ida y vuelta» de la prueba 1 no sirve: los relojes de la PC y la tablet están desfasados ~4,4 s. En la app hay que medirla con un ping que vaya y vuelva, sin comparar relojes.
- `dotnet new` sobrescribe `Program.cs` si ya existe: crear el proyecto antes de escribir el código.
- La primera compilación con Gradle falló al mover su caché (`Could not move temporary workspace`), casi seguro el antivirus. Al reintentar compiló.
- Windows puede preguntar si Node puede usar la red: hay que aceptar en «Redes privadas» para que la tablet entre por Wi-Fi.
