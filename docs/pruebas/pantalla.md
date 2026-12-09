# Pruebas de la pantalla de la PC en la tablet (prueba)

Antes de empezar: agente nuevo abierto en la PC (acceso directo «Mirador (desarrollo)»), el APK nuevo en la tablet y **la tablet cargada** (con poca batería Huawei baja el rendimiento y los números no sirven). Necesita FFmpeg (winget `Gyan.FFmpeg`) y, para la segunda pantalla, Virtual Display Driver.

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | Sin ver la pantalla, abre Configuración de Windows → Pantalla | Solo está tu monitor: el virtual está desconectado |
| 2 | En la tablet, página Pantalla, toca «Ver la pantalla de la PC» | En unos segundos aparece un escritorio vacío a la derecha de tu monitor (2200×1440) y la tablet lo muestra; arriba dice ~60 fps y menos de 100 ms |
| 3 | Arrastra una ventana hacia la derecha, fuera de tu monitor | Aparece en la tablet |
| 4 | Toca «Pantalla completa» | El video se funde y tapa toda la tablet, sin la píldora de arriba |
| 5 | En pantalla completa, desliza a los lados | No cambia de página |
| 6 | Toca la pantalla | Sale de pantalla completa, con un fundido |
| 7 | Toca «Dejar de ver» | En un par de segundos el monitor virtual desaparece de Windows y la ventana del punto 3 regresa a tu monitor |
| 8 | Ve la pantalla otra vez y, mientras, cierra la app de la tablet (o quita el cable y apaga el Wi-Fi) | El monitor virtual también se desconecta |
| 9 | Ve la pantalla y sal de Mirador desde la bandeja | El monitor virtual se desconecta |
| 10 | Con la pantalla a la vista, pasa de página varias veces | El deslizamiento sigue suave |
| 11 | Abre el panel en el navegador de la PC (`http://localhost:47200`) | El botón dice «Ábrela desde la tablet» y no se puede tocar |
| 12 | Si las letras se ven muy chicas en la tablet | En Configuración → Pantalla, elige el monitor virtual y pon la escala en 150 % (Windows la recuerda) |
