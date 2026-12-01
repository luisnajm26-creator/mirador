// Prueba desechable de la fase 0: un "agente" mínimo que recibe los eventos de Claude Code.
// Escucha solo en 127.0.0.1 (nadie de la red puede mandarle nada) y anota cada evento.
import http from 'node:http';
import fs from 'node:fs';

const archivo = new URL('./eventos.jsonl', import.meta.url);
fs.writeFileSync(archivo, '');

http.createServer((pedido, respuesta) => {
  let cuerpo = '';
  pedido.on('data', (trozo) => (cuerpo += trozo));
  pedido.on('end', () => {
    try {
      const e = JSON.parse(cuerpo);
      // Guardamos solo lo que el panel necesitaría, no el contenido completo
      const resumen = {
        llego: new Date().toISOString(),
        evento: e.hook_event_name,
        sesion: e.session_id?.slice(0, 8),
        herramienta: e.tool_name,
        campos: Object.keys(e),
        camposEntrada: e.tool_input ? Object.keys(e.tool_input) : undefined,
      };
      fs.appendFileSync(archivo, JSON.stringify(resumen) + '\n');
    } catch {
      fs.appendFileSync(archivo, JSON.stringify({ error: 'no era JSON', largo: cuerpo.length }) + '\n');
    }
    respuesta.writeHead(204).end();
  });
}).listen(47200, '127.0.0.1', () => console.log('escuchando en 127.0.0.1:47200'));
