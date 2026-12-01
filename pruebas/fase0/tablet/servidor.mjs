// Prueba desechable de la fase 0: hace de "agente" y le manda a la tablet lo mismo que mandará la app real:
// un espectro de 64 bandas 60 veces por segundo (binario) y datos de sensores 2 veces por segundo (JSON).
// La tablet contesta cada segundo con lo que midió (cuadros por segundo, tirones, mensajes, latencia).
import { WebSocketServer } from 'ws';
import fs from 'node:fs';

const PUERTO = 47201;
const archivo = new URL('./resultados.jsonl', import.meta.url);
fs.writeFileSync(archivo, '');

const servidor = new WebSocketServer({ host: '0.0.0.0', port: PUERTO });
console.log(`escuchando en el puerto ${PUERTO}`);

servidor.on('connection', (ws, pedido) => {
  const desde = pedido.socket.remoteAddress;
  console.log(`conectó: ${desde}`);
  let fase = 0;

  // 60 espectros por segundo; el reloj de Windows no es exacto, así que corregimos sobre la marcha
  const inicio = performance.now();
  let n = 0;
  const espectro = Buffer.alloc(64);
  const latido = () => {
    if (ws.readyState !== ws.OPEN) return;
    fase += 0.05;
    for (let b = 0; b < 64; b++) {
      const base = Math.exp(-((b - 14) ** 2) / 120) * 200;
      espectro[b] = Math.max(0, Math.min(255, base * (0.6 + 0.4 * Math.sin(fase * 3 + b * 0.4)) + Math.random() * 30));
    }
    ws.send(espectro);
    n++;
    const siguiente = inicio + (n * 1000) / 60;
    setTimeout(latido, Math.max(0, siguiente - performance.now()));
  };
  latido();

  const sensores = setInterval(() => {
    ws.send(JSON.stringify({ tipo: 'sensores', cpu: 20 + Math.random() * 30, temp: 55 + Math.random() * 5, enviado: Date.now() }));
  }, 500);

  ws.on('message', (datos, binario) => {
    if (binario) return;
    const m = JSON.parse(datos.toString());
    if (m.tipo === 'estadistica') {
      const linea = { desde, ...m };
      fs.appendFileSync(archivo, JSON.stringify(linea) + '\n');
      console.log(`${m.modo.padEnd(5)} ${String(m.fps).padStart(3)} cps · peor cuadro ${m.p99} ms · tirones ${m.tirones} · ${m.msgs} msj/s · ida y vuelta ${m.rtt} ms`);
    }
  });
  ws.on('close', () => { clearInterval(sensores); console.log(`se fue: ${desde}`); });
});
