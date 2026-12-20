# OBS con Mirador

Una sola vez. Con esto funcionan desde la tablet los botones de OBS de la página **Juego** (guardar clip, repetición, grabar) y la **cámara de la tablet** de la página **Pantalla**.

Los nombres de los menús son los de OBS en español (versión 30 o más nueva; tienes la 33).

## 1. Dejar que Mirador hable con OBS

1. En OBS: **Herramientas → Ajustes del servidor WebSocket**.
2. Marca **Habilitar servidor WebSocket**. Deja el puerto en 4455.
3. **Mostrar información de conexión** → copia la **contraseña**.
4. En la PC: ícono de Mirador → **Editar el deck…** → sección **OBS** → marca «Conectar con OBS», pega la contraseña y **Guardar**. Debe decir «Conectado» en verde.

## 2. Grabación y repetición con la mejor calidad para esta PC

Pensado para esta PC: RX 5700 XT, Ryzen 5 7600X, 32 GB de RAM, monitor 1920×1080 a 144 Hz y un solo SSD NVMe.

**Por qué estos números:**
- Se graba con la **gráfica** (el codificador de AMD), no con el procesador: así el juego casi no pierde FPS.
- **CQP** («calidad constante»): cada cuadro sale con la misma calidad, y las escenas quietas pesan poco. Con «bitrate fijo», una escena con mucho movimiento (explosiones, girar rápido) se ve borrosa.
- La RX 5700 XT no tiene «cuadros B» en H.264 (lo dice el registro de OBS). Por eso el QP va un poco más bajo (más calidad) que en otras gráficas.
- **H.264** y no H.265: los clips se ven en Discord, WhatsApp y cualquier reproductor. H.265 pesa la mitad, pero muchos no lo reproducen.
- **60 fps** y no 144: un video a 144 fps pesa más del doble y casi nadie lo ve así (YouTube y Discord llegan a 60).

### Ajustes → Salida

Arriba, **Modo de salida: Avanzado**. El modo «Simple» no deja elegir lo de abajo.

**Pestaña Grabación**

| Opción | Valor |
|---|---|
| Tipo | Estándar |
| Ruta | `C:\Users\Luis\Videos` |
| Formato | **MP4 híbrido** (si OBS o la PC se cierran de golpe, el video no se pierde) |
| Pistas de audio | **1, 2 y 3** (ver «Audio» más abajo) |
| Codificador de video | **AMD HW H.264 (AVC)** |
| Reescalar salida | sin marcar |
| Control de frecuencia | **CQP** |
| CQP | **18** (más bajo = mejor y más pesado; 20 si te falta espacio) |
| Intervalo de fotogramas clave | **2 s** |
| Preajuste | **Calidad** |
| Perfil | **High** |

**Pestaña Audio**: **Pista 1** a 320 kbps; **Pistas 2 y 3** a 192.

**Pestaña Búfer de repetición**

| Opción | Valor |
|---|---|
| Habilitar el búfer de repetición | marcado |
| Tiempo máximo de repetición | **120 s** (240 si quieres clips más largos) |
| Memoria máxima | **4000 MB** |

Tenías 240 s con **512 MB** como máximo. Con esta calidad, 512 MB alcanzan para menos de un minuto: el clip salía mucho más corto de lo que pedías. Con 32 GB de RAM, 4000 MB no se notan.

### Ajustes → Video

| Opción | Valor |
|---|---|
| Resolución base (lienzo) | 1920×1080 |
| Resolución de salida (escalada) | 1920×1080 |
| Valores comunes de FPS | **60** |

### Ajustes → Avanzado

- **Prioridad del proceso: Por encima de lo normal**: con el juego usando todo el procesador, OBS no se queda atrás.
- Formato de color **NV12**, espacio **709**, rango **Parcial**: ya los tienes así, no los cambies.
- Búfer de repetición → **Prefijo del nombre**: `Clip`, para distinguir los clips de las grabaciones.

### Ajustes → Atajos

En **Búfer de repetición → Guardar repetición**, ponle una tecla que ningún juego use (tienes el **1 del teclado numérico**; Ctrl + Shift + F10 ya prende y apaga el búfer). El botón de la tablet (página Juego) guarda igual.

### Audio en pistas separadas

Así, al editar, puedes bajar a tus amigos o quitarte tú sin tocar el juego.

1. En el **Mezclador de audio**, el engrane de cualquier fuente → **Propiedades avanzadas de audio**.
2. Marca las pistas así:

| Fuente | Pista 1 | Pista 2 | Pista 3 |
|---|---|---|---|
| Audio del escritorio (juego y Discord) | ✓ | ✓ | |
| Micrófono | ✓ | | ✓ |

La pista 1 lleva todo junto: es la que oyes al abrir el video en cualquier reproductor.

### Para capturar el juego

- Usa **Captura de juego**, no «Captura de pantalla»: pesa menos y no graba las notificaciones de Windows.
- En sus **Propiedades**, deja **sin marcar «Capturar audio»**: el juego ya entra por «Audio del escritorio». Con las dos, el mismo sonido se graba dos veces con unos milisegundos de diferencia y se oye metálico, como dentro de un tubo.
- **Si el video se traba cuando el juego usa la gráfica al 100 %**: abre OBS como administrador (clic derecho en su acceso directo → Propiedades → Compatibilidad → «Ejecutar este programa como administrador»). Tu registro de OBS dice «GPU priority setup failed (not admin?)»: sin administrador, Windows no le da prioridad en la gráfica. Windows te pedirá permiso cada vez que lo abras.

### Cuánto espacio ocupa

A 1080p60 con CQP 18, una hora de juego son entre 20 y 35 GB, según cuánto se mueva la imagen. Tienes 120 GB libres en C: unas 4 horas. Los clips de 2 minutos pesan menos de 1 GB.

### Repetición automática

Si en el editor de Mirador dejas marcado «Encender la repetición al abrir un juego», Mirador la prende sola al detectar un juego y la apaga al cerrarlo.

## 3. Escena «Cámara de la tablet»

1. En la tablet, página **Pantalla** → **Usar como cámara**. En la PC se abre una ventana chica llamada **Mirador - camara**. Déjala abierta mientras sigues.
2. En OBS, en **Escenas**, toca **+** y llámala `Cámara de la tablet`.
3. En **Fuentes** de esa escena: **+ → Captura de ventana** → nombre `Tablet`.
   - **Ventana**: `[scrcpy.exe]: Mirador - camara`.
   - **Método de captura**: «Windows 10 (1903 y posterior)». Así sigue capturando aunque la ventana quede detrás de otras.
   - **Prioridad de coincidencia de ventana**: «El título de la ventana debe coincidir».
4. Clic derecho en la fuente → **Transformar → Ajustar a la pantalla**.

La ventana de la cámara puede quedar detrás de todo, pero **no la minimices**: minimizada, OBS deja de recibir imagen.

## 4. Que la cámara virtual saque solo esa escena

Así Discord o Meet ven siempre tu cámara, aunque en OBS estés mostrando otra escena (el juego).

1. En **Controles**, junto a **Iniciar cámara virtual**, toca el **engrane**.
2. **Tipo de salida: Escena** → `Cámara de la tablet` → **Aceptar**.

No tienes que tocar «Iniciar cámara virtual»: Mirador la enciende al usar la cámara y la apaga al terminar. Si tú la encendiste antes, Mirador la deja encendida.

En Discord: **Ajustes de usuario → Voz y video → Cámara → OBS Virtual Camera**. En Meet o Zoom, igual: elige «OBS Virtual Camera».

## 5. Para hacer stream: el juego con tu cámara encima

1. Escena nueva, por ejemplo `Stream`.
2. **+ → Captura de juego** («Capturar cualquier aplicación a pantalla completa» o el juego específico).
3. **+ → Agregar existente → Tablet** (la misma fuente del paso 3; no se crea otra).
4. Achica la cámara y ponla en una esquina. Para recortarla, arrastra los bordes con **Alt** apretado.

Lo que transmites o grabas sale de esta escena, y la cámara virtual sigue sacando `Cámara de la tablet`: no se cruzan.

## Si algo no sale

| Pasa | Qué revisar |
|---|---|
| La tarjeta dice «falta OBS» | OBS cerrado, o el paso 1 sin hacer |
| En Discord la cámara se ve negra | La ventana de la cámara está minimizada o cerrada, o el paso 4 apunta a otra escena |
| «Conecta la tablet por cable» | La cámara va solo por USB; conéctala y espera a que la PC la vea (el ícono de Mirador lo dice) |
| El audio de los videos se oye metálico o con eco | «Capturar audio» marcado en la Captura de juego (ver «Para capturar el juego») |
| La imagen sale de lado o al revés | Avísame con una foto de cómo se ve: se corrige en scrcpy |
