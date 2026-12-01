# Pruebas de la fase 7: la sección IA

Antes de empezar: compila e instala (ver CLAUDE.md) y abre el agente.

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | En la tablet, desliza hasta **IA** (entre Avisos y Rendimiento) | «Ninguna sesión ahora» y, como todavía no está conectado: «En la PC: ícono de Mirador → Conectar Claude Code». A la derecha, **Uso de Claude** con tus tokens de hoy y las barras de 7 días |
| 2 | En la PC: ícono de Mirador → **Conectar Claude Code (sección IA)** | Globo «Listo…». El menú ahora dice «Claude Code: conectado». En `%USERPROFILE%\.claude\` aparece `settings.json.antes-de-mirador` (la copia de antes) |
| 3 | Abre una sesión **nueva** de Claude Code (las que ya estaban abiertas pueden no ver los hooks) y pídele algo | En la tablet aparece la sesión con el nombre de la carpeta, «Trabajando», lo que pediste y lo que está haciendo («Leyendo…», «Editando…») cambiando con animación |
| 4 | Pídele algo con varios pasos (que use su lista de tareas) | Aparece «Pasos» con la barra verde; cada paso se marca con palomita al terminarlo |
| 5 | Que te pida un permiso (un comando, por ejemplo) | La sesión se pone ámbar, «Te necesita», con el mensaje; baja un aviso emergente con un sonido (si ya tocaste la pantalla alguna vez) y la tablet vibra |
| 6 | Que termine su turno | Verde, «Terminó», con su último mensaje; aviso «Terminó» con una campanita que sube. Al tocar el aviso lleva a la página IA |
| 7 | Cierra la sesión de Claude | Desaparece de la lista |
| 8 | Usa `claude` en la terminal (con tu plan Pro/Max) | Abajo en la terminal se ve «Opus · contexto 34 % · 5 h 23 % · semana 41 %», y en la tablet **Límites del plan** muestra esas dos barras y cuándo se reinician |
| 9 | Espera 30 s después de una respuesta | El número de tokens de hoy sube (rueda la cifra) |
| 10 | Gira la tablet a vertical | Sesiones arriba a lo ancho; Uso y Límites lado a lado abajo |
| 11 | Bandeja → **Desconectar Claude Code** | Los hooks de Mirador se quitan; lo demás de tu `settings.json` queda igual. Las sesiones nuevas ya no aparecen |
| 12 | Con el agente cerrado, usa Claude Code normal | Claude funciona igual (sin trabas ni esperas) |
