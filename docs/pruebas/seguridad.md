# Pruebas de los arreglos de seguridad (auditoría)

Antes de empezar: agente nuevo abierto en la PC (acceso directo «Mirador (desarrollo)») y el APK nuevo instalado en la tablet (`npm run android -- --install`). El panel viejo ya no entra: cambió el protocolo.

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | Conecta la tablet por USB | Si ya estaba vinculada: «USB · N ms», sin preguntar nada. Si no: la PC muestra «¿Vincular la tablet «BTK-W09»?» |
| 2 | Bandeja → «Olvidar las tablets vinculadas por Wi-Fi», con el cable puesto | La tablet se desconecta y la PC pregunta «¿Vincular la tablet…?». Elige **No** |
| 3 | Espera un minuto | La tablet no entra y la PC **no** vuelve a preguntar (durante 10 minutos). En `%LOCALAPPDATA%\Mirador-desarrollo\agente-errores.log`: «USB: en la PC no se aceptó el vínculo de BTK-W09» |
| 4 | Cierra el agente y vuelve a abrirlo con el acceso directo | La PC pregunta otra vez. Elige **Vincular** | 
| 5 | Mira la tablet | Entra por USB en pocos segundos; la bandeja dice «Wi-Fi: BTK-W09 (en …)» |
| 6 | Quita el cable | Pasa a «Wi-Fi · N ms». Deck, música y avisos funcionan igual |
| 7 | Toca un botón del deck varias veces seguidas, por Wi-Fi | Cada toque hace lo suyo una sola vez |
| 8 | Con la ventana «Vincular por Wi-Fi» de la PC **cerrada**, en la tablet: Vincular por Wi-Fi → elige tu PC → escribe cualquier código | Mensaje: «La PC no está mostrando un código…». Repetirlo 12 veces no bloquea la tablet: sigue entrando por Wi-Fi |
| 9 | Si tenías «todas las temperaturas» activadas | La bandeja ofrece «Actualizar las temperaturas completas… (pide permiso)». Acéptalo: las temperaturas siguen y en `C:\Program Files\Mirador\sensores` está el programa |
| 10 | Con las temperaturas completas activas, corre `npm run build` | Ya no falla al copiar `dist-sensores` (la tarea corre la copia de Program Files) |
| 11 | Bandeja → «Quitar las temperaturas completas…» | Se quita la tarea y la carpeta `C:\Program Files\Mirador` |
| 12 | En el editor del deck, «Probar» un botón | Funciona igual que antes |
| 13 | En la PC, abre `http://localhost:47200/%E0%A4%A` en el navegador | Página en blanco (error 400). El agente sigue abierto, sin ventana de error |
| 14 | En la PC: `npm test` | 4 pruebas, todas con ✔ |
