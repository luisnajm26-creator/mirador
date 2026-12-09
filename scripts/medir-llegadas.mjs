// Mide cada cuánto le llegan los datos a la tablet: escucha los mensajes del WebSocket
// (el de «sistema» sale cada segundo) con la depuración remota de la WebView, sin tocar el panel.
// Antes: adb forward tcp:9240 localabstract:webview_devtools_remote_<pid de la app>
// Uso: node scripts/medir-llegadas.mjs [segundos=30]
import { WebSocket } from 'ws'

const segundos = Number(process.argv[2] ?? 30)
const paginas = await (await fetch('http://127.0.0.1:9240/json')).json()
const pagina = paginas.find(p => p.type === 'page')
if (!pagina) throw new Error('No encontré la página del panel')
const ws = new WebSocket(pagina.webSocketDebuggerUrl)
await new Promise(r => ws.once('open', r))
ws.send(JSON.stringify({ id: 1, method: 'Network.enable' }))

// van cifrados (binarios): el de «sistema» es el único grande (más de 1000 caracteres en base64);
// el ping, el espectro y los demás son chicos
const llegadas = []
ws.on('message', d => {
  const m = JSON.parse(d.toString())
  if (m.method === 'Network.webSocketFrameReceived' && m.params.response.payloadData.length > 1000)
    llegadas.push(m.params.timestamp * 1000)
})
await new Promise(r => setTimeout(r, segundos * 1000))
ws.close()

const huecos = llegadas.slice(1).map((t, i) => t - llegadas[i])
const orden = [...huecos].sort((a, b) => a - b)
const p = q => Math.round(orden[Math.min(orden.length - 1, Math.floor(q * orden.length))] ?? 0)
console.log(`${llegadas.length} mensajes en ${segundos} s · entre uno y otro: mediana ${p(0.5)} ms, p95 ${p(0.95)} ms, máximo ${p(1)} ms`)
console.log(`huecos de más de 1,5 s: ${huecos.filter(h => h > 1500).length}`)
