// Ejecuta JavaScript en el panel de la tablet (depuración remota de su WebView), como en Mitzi.
// Antes: adb forward tcp:9240 localabstract:webview_devtools_remote_<pid de la app>
// Uso: node scripts/cdp.mjs "document.title"
// Cuenta como un toque (userGesture): así un .click() puede prender el sonido de la WebView.
import { WebSocket } from 'ws'

const paginas = await (await fetch('http://127.0.0.1:9240/json')).json()
const pagina = paginas.find(p => p.type === 'page')
if (!pagina) throw new Error('No encontré la página del panel')
const ws = new WebSocket(pagina.webSocketDebuggerUrl)
await new Promise(r => ws.once('open', r))
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: process.argv[2], awaitPromise: true, returnByValue: true, userGesture: true } }))
ws.on('message', d => {
  const m = JSON.parse(d.toString())
  if (m.id !== 1) return
  console.log(JSON.stringify(m.result?.result?.value ?? m.result?.exceptionDetails?.text ?? m.result))
  ws.close()
})
