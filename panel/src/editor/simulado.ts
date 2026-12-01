/**
 * Un puente de mentira para diseñar el editor en el navegador, sin el agente (solo en desarrollo,
 * con `?simulador#editor`). Guarda en memoria y «prueba» siempre bien.
 */
import type { Deck } from '../../../shared/protocolo'

export function puenteSimulado() {
  const id = () => crypto.randomUUID()
  let deck: Deck = {
    columnas: 5,
    filas: 3,
    paginas: [
      {
        id: id(),
        nombre: 'Principal',
        botones: [
          { id: id(), nombre: 'Bajar volumen', accion: { tipo: 'volumen', accion: 'bajar' } },
          { id: id(), nombre: 'Silenciar', accion: { tipo: 'volumen', accion: 'silenciar' } },
          { id: id(), nombre: 'Subir volumen', accion: { tipo: 'volumen', accion: 'subir' } },
          { id: id(), nombre: 'Micrófono', accion: { tipo: 'microfono' }, color: '#ef4d5a' },
          { id: id(), nombre: 'Escritorio', accion: { tipo: 'atajo', teclas: ['win', 'd'] } },
          { id: id(), nombre: 'Captura', accion: { tipo: 'atajo', teclas: ['win', 'shift', 's'] }, color: '#8d6bff' },
          { id: id(), nombre: 'Explorador', accion: { tipo: 'app', ruta: 'C:\\Windows\\explorer.exe' }, color: '#f0a020' },
          { id: id(), nombre: 'YouTube', accion: { tipo: 'web', url: 'https://www.youtube.com' }, color: '#ef4d5a' },
          { id: id(), nombre: 'Bloquear PC', accion: { tipo: 'comando', comando: 'rundll32.exe user32.dll,LockWorkStation' }, color: '#22b07d' },
          ...Array(6).fill(null),
        ],
      },
    ],
  }
  return {
    leer: async () => structuredClone(deck),
    guardar: async (d: Deck) => {
      deck = d
      return true
    },
    probar: async () => ({ ok: true }),
    elegirPrograma: async () => null,
    elegirImagen: async () => null,
    icono: async () => null,
  }
}
