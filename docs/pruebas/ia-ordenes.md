# Pruebas: darle órdenes a Claude desde la tablet

**Antes (una sola vez):** en la PC abre una terminal, escribe `claude` y dentro `/login`. Mirador usa ese Claude (el de la terminal), con tu mismo plan.

Crea una carpeta vacía para probar, por ejemplo `Documentos\Prueba Claude`.

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | PC: ícono de Mirador → **Editar el deck…** → abajo, **Órdenes a Claude** → «Agregar carpeta…» → la de prueba | La carpeta aparece en la lista |
| 2 | Tablet, página IA | El botón de abajo ahora dice **Chats y órdenes** |
| 3 | Tócalo, escribe «crea un archivo hola.txt que diga hola» y **Enviar** | Se abre un chat nuevo y dice «Claude está trabajando…» |
| 4 | Espera | Sale **Claude pide permiso**, con un sonido: se ve el archivo y lo que le va a escribir |
| 5 | Toca **No** | El archivo no se crea y Claude contesta que no pudo |
| 6 | En el mismo chat: «inténtalo otra vez» → **Permitir** | `hola.txt` aparece en la carpeta |
| 7 | Toca el cuadro para escribir | La app se encoge y el cuadro queda arriba del teclado |
| 8 | Dicta una orden con el micrófono del teclado | El texto aparece en el cuadro y se manda igual |
| 9 | Manda una orden, pásate a Música y espera a que pida permiso | La pregunta sale encima de Música |
| 10 | Pide algo largo («explícame cada archivo de la carpeta») y toca **Parar** | Deja de trabajar y vuelve el cuadro |
| 11 | Abre un chat de **otra** carpeta (que no agregaste) y escríbele | Dice que la carpeta de ese chat no está entre las elegidas |
| 12 | PC: quita la carpeta | En la tablet, en lugar del cuadro, sale cómo volver a activarlo |

## Cómo está protegido

- Sin carpetas elegidas en la PC, está apagado.
- Solo la tablet vinculada; el panel abierto en el navegador de la PC no puede.
- Claude siempre pregunta antes de cambiar algo o correr un comando, aunque en esa carpeta tuvieras permisos guardados. Leer archivos de la carpeta sí lo hace sin preguntar.
- Si no contestas en 5 minutos, es que no.
