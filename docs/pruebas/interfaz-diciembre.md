# Pruebas: juego, salud, canciones, límites y fechas

Dos cosas se conectan una sola vez en la PC:

- **Metrolist** (canciones y me gusta): en Metrolist, Ajustes → API remota (Remote API) → enciéndela y agrega un cliente «Mirador». Copia la llave en: ícono de Mirador → Editar el deck… → sección Metrolist → Guardar. Debe decir «Conectado».
- **Límites del plan**: en una terminal, `claude auth login`, y entra con tu cuenta.

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | Desliza hasta el final | El orden es… IA, Juego, Pantalla, Rendimiento |
| 2 | Abre un juego | En unos segundos sale su ícono en Juego, en Inicio y arriba, y toda la app toma sus colores. En Música, la canción conserva los suyos |
| 3 | Cierra el juego | Vuelven los colores de la música o, sin música, los de Navidad |
| 4 | Rendimiento → Salud, en el escritorio y luego jugando | Las notas cambian («Normal» / «Normal jugando»). Los números son el promedio de medio minuto: no brincan |
| 5 | Salud, con un avance que revisar | Dice qué pasa y qué hacer |
| 6 | Música → Canciones → una lista → una canción | Suena esa y siguen las de abajo. «Aleatorio» revuelve la lista |
| 7 | Busca una canción y tócala | Suena |
| 8 | Toca el corazón | Se llena, y en Metrolist aparece la lista «Me gusta (Mirador)» con la canción. Quitarla se hace en Metrolist |
| 9 | IA → Límites del plan, unos 2 minutos después de iniciar sesión | Los porcentajes, a cuánto llegas a este ritmo y cuándo se reinician. Se actualizan solos |
| 10 | Mira el fondo | Luces arriba y nieve cayendo detrás de las tarjetas. En «Hoy», la fecha y cuántos días faltan |
| 11 | En Música, abre los controles (arriba a la derecha) → «Fijar Música», deja la tablet 20 s sin tocarla y pídele algo a Claude en la PC | Se queda en Música, con una chinche en el dock. Arriba sigue saliendo lo que hace Claude |
| 12 | Con Música fijada, desliza a otra página; luego cierra y abre Mirador | Con el dedo sí cambias de página. Al abrir, empieza en Música |
| 13 | Con Música fijada, ve a otra página y abre los controles → «Fijar …» | La chinche se pasa a esa página. Sirve en todas |
| 14 | En la página fijada, controles → «…: fijada» | Se suelta: la tablet vuelve a cambiar sola |

Para ver otra fecha en el navegador (con `npm run dev`): `http://localhost:5173/?simulador&fecha=2027-09-15`.
