# Pruebas del Wi-Fi y de la fluidez

Antes de empezar: agente abierto en la PC (`npm run agente`) y el panel nuevo instalado. Si Windows pregunta si Mirador puede usar la red, acepta. Si la tablet no entra por Wi-Fi, corre como administrador `scripts\firewall-wifi.ps1 -Programa <ruta de electron.exe>` (ver CLAUDE.md).

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 | Con la tablet por USB, abre Mirador | La primera vez, la PC pregunta «¿Vincular la tablet «BTK-W09»?»: **Vincular**. Luego «USB · N ms» y el menú de la bandeja dice «Wi-Fi: BTK-W09 (en 192.168.1.151)» |
| 2 | Desconecta el cable | En unos segundos la píldora pasa a ámbar («Reconectando…») y luego a verde con **«Wi-Fi · N ms»**. Los datos siguen |
| 3 | Pon música y toca pausa / siguiente | Funciona igual que por cable |
| 4 | Cierra Mirador en la tablet y ábrelo sin cable | Arranca y se conecta solo por Wi-Fi |
| 5 | Apaga el Wi-Fi de la tablet un momento y vuelve a prenderlo | «Reconectando…» y después vuelve sola |
| 6 | Vuelve a conectar el cable | Sigue por Wi-Fi; si se corta el Wi-Fi, entra por USB |
| 7 | Bandeja → «Olvidar las tablets vinculadas por Wi-Fi» | La tablet sin cable se queda en «Reconectando…» (ya no puede entrar). Al conectarla por USB, la PC vuelve a preguntar si se vincula |
| 8 | Deja el panel quieto en Inicio y en Música | La tela del fondo se mueve muy despacio y sin saltos; nada se traba |
| 9 | Pasa de página varias veces | El deslizamiento va suave; durante el paso las gráficas se quedan quietas un instante (es a propósito) |
| 10 | Con música sonando | El fondo se tiñe suave con el color de la portada; en pausa, el tinte se va |
| 11 | Repite 8 y 9 con la tablet bien cargada | Debería sentirse más fluido que con poca batería (Huawei baja el rendimiento) |
