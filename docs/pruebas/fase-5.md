# Pruebas de la fase 5: notificaciones (y Wi-Fi cifrado)

Antes de empezar: compila (`npx tsc -b`, `npx vite build`, `npx tsc -p agente/tsconfig.json`, `npm run ayudante`), abre el agente e instala el panel. Avisos es la cuarta página: Inicio → Música → Deck → **Avisos** → Rendimiento.

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | Abre Mirador en la tablet | Arriba, junto a la conexión, una campana con el número de notificaciones que tiene Windows |
| 2 | Toca la campana | Lleva a **Avisos**: tarjetas por app (la más reciente primero) con su ícono o su inicial de color, título, texto y «hace N min» |
| 3 | Pide que alguien te mande un WhatsApp (o cualquier app que avise en Windows) | En 1–2 s baja un aviso desde arriba en la página donde estés, vibra, y se va a los 5 s. El número de la campana sube |
| 4 | Toca el aviso emergente | Lleva a Avisos |
| 5 | Toca la ✕ de una notificación | Se desliza y desaparece; también se quita del centro de actividades de Windows |
| 6 | Toca la campana tachada de una app | Esa app desaparece de la tablet y abajo dice «Silenciadas en la tablet: …». En Windows sigue apareciendo normal |
| 7 | Toca la app silenciada (abajo) | Vuelve a aparecer con sus notificaciones |
| 8 | «Borrar todas» | Todas se van con animación y el centro de actividades de Windows queda vacío. **Ojo: borra de verdad** |
| 9 | Sin notificaciones | Una campana grande y «Sin notificaciones» |
| 10 | Desconecta el USB (usa Wi-Fi) | Todo sigue igual: ahora el Wi-Fi va cifrado. Si en la tablet aparece «Reconectando…» sin volver, vuelve a conectar por USB una vez (renueva el vínculo) |
