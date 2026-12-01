# Pruebas de la fase 3: música

Antes de empezar: en la PC `npm run ayudante` (o `npm run build`), abre el agente con `npm run agente` e instala el panel con `npm run android -- --install`. La música se pasa a la página del medio: desliza una vez a la izquierda desde Inicio.

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | Sin música abierta en la PC, ve a **Música** | «No suena nada», con la portada vacía y una nota |
| 2 | Pon una canción en Metrolist, Spotify, YouTube Music o el navegador | Aparecen el nombre de la app, la portada, el título, el artista y el álbum. El vinilo sale de detrás de la portada y gira |
| 3 | Mira el fondo | La tela se tiñe despacio con los colores de la portada; el botón grande y la barra de avance también toman su color |
| 4 | Mira la barra de avance | El tiempo avanza solo, segundo a segundo, y la barra se llena parejo |
| 5 | Toca el botón grande (pausa) | La música se pausa en la PC; el ícono cambia girando, el vinilo se guarda y deja de girar, y el tinte del fondo se va |
| 6 | Toca otra vez | Vuelve a sonar desde el mismo punto |
| 7 | Toca **siguiente** y **anterior** | Cambia la canción en la PC; la portada nueva entra con un desvanecido y el texto vuelve a entrar |
| 8 | Toca un punto de la barra de avance | La canción salta a ese punto (si la app lo permite; si no, la barra no reacciona) |
| 9 | Mira **Espectro estéreo** con música | Barras hacia arriba (canal izquierdo) y hacia abajo (derecho), suben rápido y bajan suave, con marquitas que caen |
| 10 | Mira **Espectrograma** | Una tela que corre a la izquierda: graves abajo, agudos arriba; las notas se ven como franjas y los golpes como líneas verticales |
| 11 | Mira **Sonoridad** | Un número en dB (por ejemplo −18), dos medidores I/D que se mueven con la música y la gráfica de los últimos 30 s |
| 12 | Sube y baja el volumen de la app (no el de Windows) | La sonoridad y el espectro suben y bajan con ella |
| 13 | Cambia la salida de audio (audífonos ↔ bocinas) | En unos 3 s el espectro vuelve a moverse con la salida nueva |
| 14 | Pausa y espera | El espectro baja a cero y se queda quieto; no se traba nada |
| 15 | Gira la tablet a vertical | La tarjeta de la canción arriba, el espectro a lo ancho y abajo espectrograma y sonoridad |
| 16 | Administrador de tareas de Windows | «MiradorAyudante» usa poco (unos 80 MB y casi nada de CPU) |
| 17 | Pausa la canción y juega (o abre un video sin pasar por el control de medios) | El espectro, el espectrograma y la sonoridad se quedan quietos aunque el juego suene; al darle play a la canción vuelven a moverse |
| 18 | Pon música y juega al mismo tiempo; baja el volumen de la canción a cero en su app | El espectro sigue solo a la canción: con su volumen en cero se queda quieto aunque el juego suene |
| 19 | Cambia de app de música (de Metrolist a YouTube en el navegador, por ejemplo) | En 1 o 2 s el espectro sigue a la app nueva. En la salida del agente: «audio: escuchando solo a …» |
