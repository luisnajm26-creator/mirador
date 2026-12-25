# Pruebas de los arreglos de la auditoría (diciembre de 2026)

Antes de empezar: ayudante recompilado con Mirador cerrado (`npm run ayudante`), agente nuevo abierto (acceso directo «Mirador (desarrollo)») y el APK nuevo en la tablet (`npm run android -- --install`).

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | En Pantalla elige «Duplicar» y 30 fps, empieza a ver la PC y apaga y prende el Wi-Fi de la tablet (sin cable) | Al volver sigue en «Duplicar» y 30 fps |
| 2 | Abre el lanzador de Epic o el de Rockstar | La tablet **no** se va a Juego. Con un juego abierto, sí |
| 3 | Sin cable, desconecta la PC de la red | En unos 15 s la tablet deja de decir «Wi-Fi» y busca la PC. Al reconectarla, vuelve sola |
| 4 | Pídele algo largo a Claude desde la tablet y, en la PC, quita esa carpeta en «Editar el deck…» | La orden se detiene |
| 5 | Enciende un modo del deck, cierra Mirador desde la bandeja y vuelve a abrirlo | El modo sigue encendido. Al tocarlo, todo vuelve a como estaba antes |
| 6 | Reinicia la PC sin internet y conéctalo después (con Discord abierto) | La tarjeta de Discord entra sola en un minuto o poco más |
| 7 | Abre Mirador sin nada sonando y toca Música → Canciones | Salen tus listas de Metrolist |
| 8 | En el deck, un botón con un acceso directo del menú Inicio y argumentos | Abre el programa con esos argumentos |
| 9 | Con la tablet sin vínculo, conéctala por USB y pulsa Enter cuando la PC pregunte | **No** se vincula (y no vuelve a preguntar en 10 minutos; para hacerlo antes, reinicia Mirador o usa «Vincular por Wi-Fi») |
| 10 | Pon canciones que sí tienen letra, pasando rápido de una a otra | Sale la letra de cada una |
| 11 | En la PC: `npm test` | 25 pruebas, todas con ✔ |
