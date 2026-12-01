# Pruebas de la fase 1: esqueleto y diseño *Seda*

Antes de empezar:
- En la tablet: **Ajustes → Pantalla y brillo → Frecuencia de actualización → Alta**.
- En la PC, abre el agente: `npm run agente` (queda un ícono azul en la bandeja de Windows).
- Conecta la tablet por USB con la depuración USB activada.
- Instala el panel: `npm run android -- --install`.

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | Abre **Mirador** en la tablet | Pantalla de inicio perla: el lente azul aparece, el punto crece y las letras de «Mirador» suben una tras otra. Se desvanece y entran las tarjetas escalonadas, sin saltos |
| 2 | Mira la píldora de arriba a la derecha | Punto verde con «USB · N ms» (pocos ms) |
| 3 | Mira las tarjetas de Inicio | Hora, fecha y cuánto lleva encendida tu PC; tu procesador (Ryzen 5 7600X) con su %, 12 barritas y gráfica; memoria (31.2 GB); red (bajada y subida); disco C: |
| 4 | Abre algo pesado en la PC (un juego, compilar) | El % del procesador rueda como contador, las barritas y la gráfica suben. La gráfica se desliza sin parar, no a saltos |
| 5 | Espera a que cambie el minuto | Los dígitos del reloj ruedan; la línea de los segundos vuelve a empezar sin vaciarse hacia atrás |
| 6 | Desliza el dedo a la izquierda | Pasa a **Rendimiento** siguiendo el dedo (120 Hz mientras tocas). Al soltar, la página llega sola a su lugar. Los puntos de abajo cambian |
| 7 | Desliza rápido y corto | Aun así cambia de página (cuenta la velocidad del dedo), y nunca se salta más de una |
| 8 | En la primera página, jala hacia la derecha | Se resiste como liga y regresa |
| 9 | Gira la tablet a vertical | Las tarjetas se reacomodan en columna; nada se corta |
| 10 | Cambia la tablet a modo oscuro (o claro) | El panel cambia a modo noche (o perla), también la tela del fondo |
| 11 | Desconecta el cable USB | La píldora pasa a «Reconectando…» en ámbar y las tarjetas se apagan, pero se quedan |
| 12 | Vuelve a conectar el cable | En unos segundos regresa a verde y los datos siguen |
| 13 | En la PC, clic en el ícono de la bandeja | El menú dice qué panel está conectado («BTK-W09 · USB · N ms») y la tablet USB |
| 14 | Menú de la bandeja → «Abrir el panel en el navegador» | Abre el mismo panel en el navegador, con «Navegador» en la píldora (después de `npm run build`) |
| 15 | Deja la tablet sin tocarla 5 minutos | La pantalla no se apaga |
| 16 | Menú de la bandeja → «Salir» | La tablet pasa a «Reconectando…»; al abrir el agente otra vez, vuelve sola |

Si algo falla, manda una captura de la tablet y, si puedes, el texto del menú de la bandeja.
