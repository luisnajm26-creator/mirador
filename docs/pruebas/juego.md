# Pruebas de la página Juego, OBS y los discos

Antes de empezar: abre Mirador con el acceso directo «Mirador (desarrollo)» del escritorio y, en el ícono de la bandeja, «Activar todas las temperaturas…» (pide permiso). La tablet necesita el APK de prueba más nuevo (`npm run android -- --install`).

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | Espera un minuto con todas las temperaturas activas | En Rendimiento aparece la temperatura del disco (el Kingston) |
| 2 | Conecta una memoria USB y ábrela en Rufus (o formátala desde Windows) | Rufus no dice que la memoria está en uso por otro proceso. La temperatura del disco se queda en su último valor |
| 3 | Abre un juego de Steam o Epic | En unos segundos, la página Juego muestra su nombre (el del juego, no «UnrealGame» ni el del .exe), «En pantalla», «0 min esta vez» y el ping |
| 4 | Juega un rato con el juego en DirectX | La tarjeta de FPS dice «Con tiempos de cuadro»: FPS, «1 % más lento», el tiempo de cuadro y el peor, y la gráfica se mueve |
| 5 | Cambia a otra ventana (Alt+Tab) sin cerrar el juego | Dice «En segundo plano» y el juego sigue en la tarjeta |
| 6 | Cierra el juego | A los pocos segundos: «Nada por ahora». Si lo vuelves a abrir el mismo día, «Hoy» suma lo de antes |
| 7 | Instala OBS (28 o más nuevo): Herramientas → Ajustes del servidor WebSocket → activar. Ajustes → Salida → activar «Búfer de repetición» | — |
| 8 | En la PC: «Editar el deck…» → sección OBS: activa, pon la contraseña de OBS y guarda | Dice «Conectado». En la tablet, la tarjeta OBS muestra los botones |
| 9 | Con «Encender la repetición al abrir un juego» activado, abre un juego | En OBS se enciende el búfer de repetición; al cerrar el juego se apaga |
| 10 | Toca «Guardar clip» en la tablet | Vibra, la onda se ve, y en la carpeta de grabaciones de OBS aparece el clip. Abajo dice «Último clip: hace un momento» |
| 11 | Toca «Grabar» y luego otra vez | OBS empieza y termina de grabar; el botón se pone rojo mientras graba |
| 12 | Cierra OBS | La tarjeta dice que OBS está cerrado; al volver a abrirlo se conecta solo |
| 13 | Pon una contraseña equivocada en el editor | Avisa que la contraseña no es la correcta |
| 14 | En el deck agrega un botón tipo **OBS** («Guardar clip») | Funciona igual que el de la página Juego |
