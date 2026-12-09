// Mide qué se traba en la tablet mientras se pasa de página: los bloqueos del hilo principal (donde
// también se descifran los mensajes y se programa el sonido) y los silencios del sonido de la PC.
// Antes: adb forward tcp:9240 localabstract:webview_devtools_remote_<pid de la app>, y el sonido de la
// PC prendido en la tablet. Uso: node scripts/medir-cortes.mjs [deslizadas=6]
// Desliza con adb (en píxeles físicos: 2200 de ancho en la MatePad acostada).
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { WebSocket } from 'ws'

const veces = Number(process.argv[2] ?? 6)
const adb = path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools', 'adb.exe')
const pagina = (await (await fetch('http://127.0.0.1:9240/json')).json()).find(p => p.type === 'page')
const ws = new WebSocket(pagina.webSocketDebuggerUrl)
await new Promise(r => ws.once('open', r))
let n = 0
const evaluar = expresion =>
  new Promise(listo => {
    const id = ++n
    const alLlegar = d => {
      const m = JSON.parse(d.toString())
      if (m.id !== id) return
      ws.off('message', alLlegar)
      listo(m.result?.result?.value)
    }
    ws.on('message', alLlegar)
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expresion, awaitPromise: true, returnByValue: true } }))
  })

// en la página: tareas largas, y cada paquete de sonido que se programa (para ver los huecos)
await evaluar(`(() => {
  const m = (window.__cortes = { largas: [], huecos: [], paquetes: 0, adelanto: [] })
  new PerformanceObserver(l => l.getEntries().forEach(e => m.largas.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] })
  if (!window.__inicioOriginal) {
    window.__inicioOriginal = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (cuando, ...resto) {
      const c = this.context, mm = window.__cortes
      if (mm && this.buffer) {
        mm.paquetes++
        const ahora = performance.now()
        if (mm.ultimo) mm.huecoProceso = Math.max(mm.huecoProceso ?? 0, ahora - mm.ultimo)
        mm.ultimo = ahora
        mm.adelanto.push(cuando - c.currentTime)
        if (mm.fin !== undefined && cuando > mm.fin + 0.002) mm.huecos.push(Math.round((cuando - Math.max(mm.fin, 0)) * 1000))
        mm.fin = cuando + this.buffer.duration
      }
      return window.__inicioOriginal.call(this, cuando, ...resto)
    }
  }
})()`)

// con 0 deslizadas: 10 s quieta, para comparar
if (veces === 0) await new Promise(r => setTimeout(r, 10_000))
// y cuándo llega cada mensaje a la red de la tablet (antes de que el panel lo toque)
const llegadas = []
ws.on('message', d => {
  const m = JSON.parse(d.toString())
  if (m.method === 'Network.webSocketFrameReceived') llegadas.push(m.params.timestamp * 1000)
})
await evaluar('0')
ws.send(JSON.stringify({ id: 999, method: 'Network.enable' }))
for (let i = 0; i < veces; i++) {
  // ida y vuelta: a la derecha y a la izquierda, 250 ms cada una, como con la mano
  const [desde, hasta] = i % 2 === 0 ? [1800, 400] : [400, 1800]
  execFileSync(adb, ['shell', 'input', 'swipe', String(desde), '700', String(hasta), '700', '250'])
  await new Promise(r => setTimeout(r, 1200))
}
const r = await evaluar(`(() => { const m = window.__cortes; const a = [...m.adelanto].sort((x, y) => x - y); return { largas: m.largas, huecos: m.huecos, paquetes: m.paquetes, huecoProceso: Math.round(m.huecoProceso ?? 0), colchonMinimo: Math.round((a[0] ?? 0) * 1000) } })()`)
ws.close()
console.log(`${veces} deslizadas · tareas largas (ms): ${r.largas.join(', ') || 'ninguna'}`)
const huecoRed = Math.round(Math.max(0, ...llegadas.slice(1).map((x, i) => x - llegadas[i])))
console.log(`mayor hueco entre mensajes: en la red ${huecoRed} ms · al procesarlos ${r.huecoProceso} ms`)
console.log(`sonido: ${r.paquetes} paquetes, silencios (ms): ${r.huecos.join(', ') || 'ninguno'}, colchón mínimo ${r.colchonMinimo} ms`)
