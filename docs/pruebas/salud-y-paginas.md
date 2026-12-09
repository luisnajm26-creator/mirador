# Pruebas: arranque, CPU al 100 %, cambio de página automático y «Salud»

Antes de empezar: el APK nuevo en la tablet y el agente abierto con el acceso directo «Mirador (desarrollo)».

## Arranque con Windows

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | Reinicia la PC y no abras nada | Al entrar a Windows aparece el ícono de Mirador en la bandeja (tarda lo que tarde en compilar si algo cambió) |
| 2 | Después, prende la pantalla de la tablet (conectada por cable o en la misma red) | Ya está recibiendo datos, sin tocar nada en la PC |

## CPU al 100 %

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 3 | Lanza una compilación pesada (o un juego que cargue la CPU) y mira la tablet en Inicio | Los números siguen cambiando cada segundo, sin saltos ni pausas. La red puede llegar con un segundo de atraso |
| 4 | Durante la compilación, mira la música en la tablet | El espectro sigue moviéndose |

## Cambio de página automático

Con la tablet en otra página (por ejemplo Rendimiento) y **sin tocarla por 20 s**:

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 5 | Pon una canción en la PC (estando en pausa o sin música) | La tablet se va a **Música** |
| 6 | Pasa a la siguiente canción | No cambia de página (ya sonaba) |
| 7 | Abre un juego | La tablet se va a **Juego** |
| 8 | Con el juego abierto, pausa y vuelve a poner la música | Se queda en Juego |
| 9 | Pídele algo a Claude | La tablet se va a **IA** |
| 10 | Que Claude te pida un permiso | Se va a **IA** (además del aviso) |
| 11 | Repite el 5 tocando la tablet justo antes | No cambia de página: mientras la usas no se mueve sola |
| 12 | Repite el 5 mientras ves la pantalla de la PC en la tablet | No cambia de página |

## Salud (página Rendimiento, abajo)

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 13 | Mira la tarjeta | «Uso hoy», «Sin pausa», «Encendida» y la temperatura máxima de hoy del procesador y la gráfica. Arriba a la derecha: «Todo en orden» o cuántas cosas revisar |
| 14 | Deja la PC sin tocar 5 min y vuelve | «Sin pausa» vuelve a 0 |
| 15 | Cierra Mirador y ábrelo otra vez | «Uso hoy» y las máximas siguen (se guardan cada minuto) |
| 16 | Al otro día | Todo empieza en 0 |
| 17 | Si un disco tiene menos de 10 % libre | Aparece «Al disco X: le queda N % libre» (rojo con menos de 5 %) |
