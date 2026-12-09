# Conectar Mirador con Discord

Con esto, desde la tablet puedes silenciarte, ensordecerte y ver quién está en tu canal de voz. Se hace una sola vez y tarda unos 5 minutos. El botón «Ir a Discord» funciona aunque no lo configures.

## Por qué hace falta una «aplicación»

Discord solo deja controlar tu voz a una aplicación registrada. Creas una tuya, gratis, y como eres su dueño no necesita que Discord la apruebe.

## Pasos

1. En el navegador, entra a <https://discord.com/developers/applications> con tu cuenta.
2. **New Application** → ponle `Mirador` → acepta las condiciones → **Create**.
3. En el menú de la izquierda, **OAuth2**.
4. En **Redirects**, **Add Redirect**, escribe `http://localhost` y toca **Save Changes**.
5. Copia el **Client ID**.
6. En **Client Secret**, **Reset Secret** y cópialo. Es como una contraseña: no lo compartas ni lo pegues en un chat.
7. En la PC, ícono de Mirador → **Editar el deck…** → sección **Discord** → marca «Conectar con Discord», pega los dos y toca **Guardar y autorizar**.
8. Discord abre una ventana pidiendo permiso: **Autorizar**.

La sección debe decir **Conectado**, y la tarjeta Discord de la tablet (página Juego) cobra vida.

## Si algo falla

| Dice | Qué revisar |
|---|---|
| Discord está cerrado | Abre la app de escritorio de Discord (en el navegador no sirve) |
| Discord rechazó los datos | El Client ID, el Client Secret y que `http://localhost` esté guardado en «Redirects» |
| Falta autorizar | Toca «Guardar y autorizar» otra vez y acepta la ventana de Discord |
| No aparece la ventana de permiso, o da error de permisos | En el portal, **App Testers**: agrega tu propia cuenta y acepta la invitación del correo |

## Ojo

Es una regla de Discord: si te silencias desde la tablet y Mirador se cierra, Discord vuelve a como estabas antes, o sea que **tu micrófono se puede volver a abrir**. Si vas a cerrar Mirador estando en una llamada, silénciate desde Discord.

El secreto y la llave se guardan en `ajustes.json`, cifrados por Windows. A la tablet solo le llegan tu estado, el nombre del canal y los nombres de quienes están en él.
