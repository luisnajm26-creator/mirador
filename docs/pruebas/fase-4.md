# Pruebas de la fase 4: deck

Antes de empezar: en la PC `npm run build` (o, con las temperaturas completas activas, `npx tsc -b`, `npx vite build`, `npx tsc -p agente/tsconfig.json` y `npm run ayudante`), abre el agente (`npm run agente`) e instala el panel (`npm run android -- --install`). El deck es la tercera página: Inicio → Música → **Deck** → Rendimiento.

## En la tablet

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | Ve a la página Deck | Botones de inicio: volumen (− / silenciar / +), Micrófono, Escritorio, Captura, Administrador de tareas, Explorador (con su ícono de carpeta) y Bloquear PC. Entran escalonados |
| 2 | Toca **Subir volumen** | Vibra, se hunde y regresa con rebote; sube el volumen de Windows 5 %; los botones de volumen muestran el % nuevo y la palomita verde aparece y se va |
| 3 | Toca **Silenciar** dos veces | La primera: se queda encendido (azul) y los de volumen dicen «silencio». La segunda: vuelve a la normalidad |
| 4 | Silencia el sonido desde Windows (no desde la tablet) | En la tablet, «Silenciar» se enciende solo: el estado es el real |
| 5 | Toca **Micrófono** | El micrófono de Windows se silencia y el botón se queda rojo con el ícono tachado; otra vez lo activa |
| 6 | Toca **Escritorio** | Windows muestra el escritorio (Win+D) |
| 7 | Toca **Captura** | Aparece la herramienta de recortes (Win+Shift+S) |
| 8 | Toca **Explorador** | Se abre el Explorador de archivos |
| 9 | Toca un botón con la PC apagada o el agente cerrado | A los 8 s se sacude, sello rojo «!» y abajo un aviso: «… : La PC no respondió» |

## En la PC: ventana «Editar el deck»

Ícono de Mirador en la bandeja → **Editar el deck…** (o `npm run agente -- --editor`).

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 10 | Haz clic en un hueco «+» | A la derecha: «Botón nuevo» con los seis tipos |
| 11 | Elige **Abrir programa** → «Elegir…» → un acceso directo del menú Inicio (Discord, Steam…) | Toma el nombre y el ícono grande del programa. En la tablet aparece al momento (arriba dice «Guardado») |
| 12 | Toca ese botón en la tablet | Se abre el programa en la PC |
| 13 | Nuevo **Atajo de teclado**: marca Ctrl, haz clic en «aprieta una tecla» y aprieta una tecla | Se ve el atajo armado (por ejemplo «Ctrl» «M»). «Probar» lo manda |
| 14 | Nuevo **Página web** con una dirección sin https | El campo se pone rojo y avisa; con https:// funciona y abre el navegador |
| 15 | Nuevo **Comando**: `explorer.exe shell:Downloads` → «Probar» | Se abre la carpeta Descargas. «Listo: funcionó.» |
| 16 | Cambia el color y el nombre de un botón | La tablet lo muestra igual en un instante |
| 17 | Arrastra un botón a otro lugar | Se mueve (o intercambia lugar); la tablet también |
| 18 | «+» junto a las páginas, ponle nombre | En la tablet aparecen pestañas arriba del deck |
| 19 | Rejilla 4 × 2 con más de 8 botones en una página | Avisa que no caben y no cambia nada |
| 20 | Cierra el editor y vuelve a abrirlo | Todo sigue ahí (se guarda en `deck.json` de la carpeta de datos del agente) |
