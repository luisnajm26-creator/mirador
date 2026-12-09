# Estructura del panel

Mirador no es un conjunto de pantallas sueltas: es **un marco** que siempre está, y **páginas** dentro de él. Antes de agregar algo, decide cuál de estas piezas es.

## Las piezas

| Pieza | Qué es | Cuándo usarla | Dónde |
|---|---|---|---|
| **Página** | Una pantalla completa a la que se llega deslizando o desde el dock | Un tema entero (Música, Juego) | `PAGINAS` en `app/App.tsx` |
| **Tarjeta** | Un bloque dentro de una página. Con `ir`, tocarla lleva a otra | Un dato o un grupo de controles de ese tema | `seda/Tarjeta.tsx` |
| **Dock** | Los íconos de abajo, con número o punto | Llegar a una página con un toque y saber si hay algo ahí | `app/Paginador.tsx`, `app/Insignia.tsx` |
| **Isla** | La píldora oscura de arriba | Algo que está pasando **ahora** en otra página | `app/Isla.tsx` |
| **Controles rápidos** | La hoja del botón de arriba | Lo que se quiere tocar desde cualquier página | `app/Controles.tsx` |
| **Hoja** | Un panel encima de la página, con X | Ver algo en detalle o ajustar algo sin irse | `seda/Hoja.tsx` |
| **Aviso emergente** | Baja 5 s y se va | Algo que **acaba de** pasar | `avisos/Emergente.tsx` |

## Reglas

1. **Un dato tiene una sola casa.** Su detalle va en una página; en las demás, como mucho un resumen que lleva a ella.
2. **La isla nunca repite lo que ya se ve** (`useNavegacion().pagina`). Como mucho dos a la vez en horizontal y una en vertical, en orden: la IA te necesita, juego, pantalla, la IA trabaja, música.
3. **Lo de todos los días va en los controles rápidos**, no en un botón del deck. El deck («Modos y atajos») es para lo tuyo: modos, programas, atajos.
4. **Nada global cuesta en reposo**: sin animaciones infinitas, y solo `transform`/`opacity`.
5. Cada dominio tiene su store en `estado/`; el marco y las páginas leen de ahí. Nadie le pasa datos a otro.

## Inicio y Rendimiento

**Inicio** es el centro: una tarjeta de resumen por tema (`tarjetas/Resumen.tsx`), y tocarla lleva a su página. **Rendimiento** es la casa de los datos de la PC: ahí va el detalle y la historia.

## Para agregar una página

1. Su componente y su entrada en `PAGINAS` (id, título, ícono, contenido).
2. Si puede tener «algo pendiente», su número en `app/Insignia.tsx`.
3. Si puede estar pasando algo mientras miras otra, su pieza en `app/Isla.tsx`.
4. Si vale la pena verla de un vistazo, su resumen en `tarjetas/Resumen.tsx`.
