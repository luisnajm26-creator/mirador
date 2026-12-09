# Pruebas del instalador (versión 1.1.0)

Antes de empezar: cierra el agente de desarrollo (si no, los dos chocan en el puerto 47200) y arma el instalador con `npm run instalador`.

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | Abre `release\Mirador-Setup-1.1.0.exe` | Pregunta dónde instalar (por defecto, solo para tu usuario, sin pedir administrador). Windows puede avisar que no está firmado: «Más información» → «Ejecutar de todas formas» |
| 2 | Termina la instalación | Mirador se abre solo: ícono azul en la bandeja. En el menú Inicio aparece «Mirador» |
| 3 | Bandeja → menú | Todo igual que en desarrollo. «Iniciar con Windows» está marcado |
| 4 | Conecta la tablet por USB | Si no estaba vinculada, la PC pregunta si se vincula (**Vincular**). Se conecta («USB · 2 ms») |
| 5 | Pon música y abre la página Música | Portada, controles y espectro (el ayudante viene dentro, con su propio .NET) |
| 6 | Bandeja → «Vincular una tablet por Wi-Fi…» | Sale la ventana con el código y el QR |
| 7 | Reinicia la PC | Mirador arranca solo y la tablet se conecta |
| 8 | Vuelve a correr el instalador (actualizar) con Mirador abierto | Lo cierra, instala y lo vuelve a abrir; si tenías «todas las temperaturas», siguen funcionando; si el programa de sensores cambió, la bandeja ofrece «Actualizar las temperaturas completas…» |
| 9 | Configuración → Aplicaciones → Mirador → Desinstalar | Se borra; ya no arranca con Windows; si estaba conectado Claude Code, sus hooks de Mirador se quitan (lo demás de tu settings.json queda igual) |
| 10 | Antes de desinstalar, si activaste «todas las temperaturas»: bandeja → «Quitar las temperaturas completas…» | La tarea programada se quita (el desinstalador no puede: necesita administrador) |
