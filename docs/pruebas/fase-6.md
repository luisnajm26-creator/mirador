# Pruebas de la fase 6: vincular sin cable y encontrar la PC

Antes de empezar: compila e instala (ver CLAUDE.md). Si la búsqueda no encuentra la PC, corre como administrador `scripts\firewall-wifi.ps1 -Programa <ruta de electron.exe>` (ahora abre también la búsqueda por UDP).

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | En la PC: ícono de Mirador → **Vincular una tablet por Wi-Fi…** | Ventana con un código de 8 caracteres (por ejemplo «K7QM-3XPA»), su QR, la IP de la PC y «El código vale 9:59» bajando |
| 2 | En la tablet (sin cable): toca la píldora de conexión de arriba (o «Vincular por Wi-Fi» en la pantalla de búsqueda) | Se abre «Vincular por Wi-Fi» y aparece tu PC en la lista (la tablet la busca sola en la red) |
| 3 | Toca tu PC y escribe un código **equivocado** | «El código no es el correcto, o ya venció» |
| 4 | Escribe el código correcto → Vincular | Palomita verde «Vinculada con …»; en la PC la ventana dice «… quedó vinculada» y se cierra sola. La tablet se conecta por Wi-Fi |
| 5 | Repite desde el paso 1 pero toca **Escanear el QR** | Pide permiso de cámara la primera vez; al ver el QR se vincula sola |
| 6 | En la ventana de la PC, espera 10 minutos sin vincular | «El código ya no vale. Pasaron 10 minutos.» |
| 7 | Escribe 5 códigos equivocados seguidos | A los 5, el código deja de valer (hay que pedir uno nuevo) |
| 8 | Cierra la ventana de la PC antes de vincular | El código deja de valer |
| 9 | Cambia la IP de la PC (reinicia el módem o cambia de Wi-Fi a cable) | La tablet se queda en «Reconectando…» unos segundos, la vuelve a encontrar sola y se conecta |
| 10 | Bandeja → «Olvidar las tablets vinculadas por Wi-Fi» | La tablet ya no puede entrar por Wi-Fi hasta volver a vincularse |
