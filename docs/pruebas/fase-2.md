# Pruebas de la fase 2: temperaturas, gráfica (GPU) y gráficas en primer plano

Antes de empezar: en la PC `npm run build` (compila también el programa de sensores), abre el agente con `npm run agente` e instala el panel con `npm run android -- --install`.

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | Abre Mirador en la tablet | En Inicio hay seis tarjetas: Hoy, Procesador, **Gráfica**, Memoria, Red y Discos |
| 2 | Mira la tarjeta Gráfica | «RX 5700 XT» arriba; carga en %, píldoras con temperatura (en verde si está fresca), W y VRAM («3.1 / 8 GB») |
| 3 | Mira cualquier gráfica | Llega de orilla a orilla de la tarjeta, con brillo, relleno de color y un punto que late en el valor actual. Arriba a la derecha dice hasta cuánto llega la escala («50 %») |
| 4 | Pon a trabajar la CPU (compilar, un juego) | La escala del procesador sube sola y suave (25 → 50 → 100 %), sin saltos |
| 5 | Abre un juego en pantalla completa | En la tarjeta Gráfica aparecen los **FPS** en grande (solo si la GPU trabaja más del 15 %) |
| 6 | Desliza a Rendimiento | Tarjeta **Temperaturas** con la gráfica y su punto caliente, y el aviso de cómo activar las demás. Abajo, «Ventiladores» |
| 7 | En la PC, clic en el ícono de Mirador → «Activar todas las temperaturas… (pide permiso una vez)» | Windows pide permiso de administrador; acepta. Al ratito el menú dice «Temperaturas: todas» |
| 8 | Mira la tablet | Procesador: píldoras de °C y W. Memoria: su temperatura. Temperaturas: procesador, gráfica, punto caliente, RAM y tu SSD (KINGSTON); ventiladores de la placa con sus rpm. El aviso desaparece |
| 9 | Rendimiento → Procesador y Gráfica «Últimos 2 min» | Dos líneas: la carga (azul o violeta, con relleno) y la temperatura (ámbar, solo línea), las dos de 0 a 100 |
| 10 | Pon la CPU al máximo un rato | La temperatura pasa de verde a ámbar (75 °C) y a rojo (88 °C), en la píldora y en la barra |
| 11 | Reinicia la PC y abre el agente | Las temperaturas completas vuelven solas (la tarea corre al iniciar sesión, sin volver a pedir permiso) |
| 12 | Menú → «Quitar las temperaturas completas…» | Pide permiso; vuelve a «solo la gráfica» y reaparece el aviso en la tablet |
| 13 | Administrador de tareas de Windows | «MiradorSensores» usa poco (alrededor de 55 MB y casi nada de CPU) |
