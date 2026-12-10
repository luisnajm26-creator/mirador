# OBS con Mirador

Una sola vez. Con esto funcionan desde la tablet los botones de OBS de la página **Juego** (guardar clip, repetición, grabar) y la **cámara de la tablet** de la página **Pantalla**.

Los nombres de los menús son los de OBS en español (versión 30 o más nueva; tienes la 33).

## 1. Dejar que Mirador hable con OBS

1. En OBS: **Herramientas → Ajustes del servidor WebSocket**.
2. Marca **Habilitar servidor WebSocket**. Deja el puerto en 4455.
3. **Mostrar información de conexión** → copia la **contraseña**.
4. En la PC: ícono de Mirador → **Editar el deck…** → sección **OBS** → marca «Conectar con OBS», pega la contraseña y **Guardar**. Debe decir «Conectado» en verde.

## 2. Repetición instantánea (para guardar clips)

1. **Ajustes → Salida → Búfer de repetición** → marca **Habilitar el búfer de repetición**.
2. «Tiempo máximo de repetición»: lo que quieres que dure cada clip (30 s está bien).
3. Si en el editor dejas marcado «Encender la repetición al abrir un juego», Mirador la prende sola al detectar un juego y la apaga al cerrarlo.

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
| La imagen sale de lado o al revés | Avísame con una foto de cómo se ve: se corrige en scrcpy |
