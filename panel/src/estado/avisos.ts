/**
 * Las notificaciones de la PC en la tablet, los íconos de cada app y el aviso emergente.
 * Solo se muestra emergente lo que llega después de conectarse (no la pila de antes).
 */
import { create } from 'zustand'
import type { EstadoNotificaciones, Notificacion } from '../../../shared/protocolo'
import { platform } from '../platform'

interface EstadoAvisos {
  estado: EstadoNotificaciones | null
  iconos: Record<string, string>
  /** la última que llegó (para el aviso emergente); `vez` reinicia su animación */
  emergente: { notificacion: Notificacion; vez: number } | null
}

export const useAvisos = create<EstadoAvisos>(() => ({ estado: null, iconos: {}, emergente: null }))

let vez = 0

export function recibirNotificaciones(estado: EstadoNotificaciones) {
  const antes = useAvisos.getState().estado
  // la primera lista no es «nueva»: es la que ya había en la PC al conectarse
  if (antes) {
    const conocidas = new Set(antes.lista.map(n => n.id))
    const nueva = estado.lista.filter(n => !conocidas.has(n.id)).sort((a, b) => b.hora - a.hora)[0]
    if (nueva) {
      useAvisos.setState({ emergente: { notificacion: nueva, vez: ++vez } })
      platform.vibrar(true)
    }
  }
  useAvisos.setState({ estado })
}

export function recibirIconoApp(app: string, icono: string) {
  useAvisos.setState(s => ({ iconos: { ...s.iconos, [app]: icono } }))
}

export function cerrarEmergente() {
  useAvisos.setState({ emergente: null })
}
