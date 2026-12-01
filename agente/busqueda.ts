/**
 * Responde a la tablet cuando pregunta en la red «¿dónde hay una PC con Mirador?» (UDP, mismo
 * número de puerto que el WebSocket). Solo dice su id, su nombre y su puerto: nada privado.
 * Así la tablet la encuentra para vincularse sin cable, o si la PC cambió de IP.
 */
import dgram from 'node:dgram'
import { PREGUNTA_UDP, PUERTO, RESPUESTA_UDP } from '../shared/protocolo.js'

export function responderBusquedas(datos: () => { id: string; nombre: string }) {
  const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true })
  socket.on('message', (mensaje, desde) => {
    if (mensaje.toString('utf8') !== PREGUNTA_UDP) return
    const { id, nombre } = datos()
    socket.send(`${RESPUESTA_UDP}${JSON.stringify({ id, nombre, puerto: PUERTO })}`, desde.port, desde.address)
  })
  // si no se puede (puerto ocupado, sin red), se sigue sin búsqueda: las IPs guardadas bastan
  socket.on('error', e => {
    console.warn('Búsqueda por UDP:', e.message)
    socket.close()
  })
  socket.bind(PUERTO)
  return { cerrar: () => socket.close() }
}
