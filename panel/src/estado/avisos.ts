/**
 * Las notificaciones de la PC en la tablet, los íconos de cada app y el aviso emergente.
 * Solo se muestra emergente lo que llega después de conectarse (no la pila de antes).
 * El mismo aviso emergente sirve para la IA («Claude terminó», «te necesita»).
 */
import { create } from 'zustand'
import type { AvisoIA, EstadoNotificaciones, Notificacion } from '../../../shared/protocolo'
import { platform } from '../platform'
import { useDeck } from './deck'

interface EstadoAvisos {
  estado: EstadoNotificaciones | null
  iconos: Record<string, string>
  /** el aviso abierto en grande (avisos/Detalle.tsx) */
  detalle: Notificacion | null
  /** los que se están yendo con su animación */
  saliendo: Set<number>
  /** la última que llegó (para el aviso emergente); `vez` reinicia su animación */
  emergente: ({ tipo: 'notificacion'; notificacion: Notificacion } | { tipo: 'ia'; aviso: AvisoIA }) & { vez: number } | null
}

export const useAvisos = create<EstadoAvisos>(() => ({ estado: null, iconos: {}, emergente: null, detalle: null, saliendo: new Set() }))

export const abrirDetalle = (n: Notificacion) => useAvisos.setState({ detalle: n })
export const cerrarDetalle = () => useAvisos.setState({ detalle: null })

let vez = 0

export function recibirNotificaciones(estado: EstadoNotificaciones) {
  const antes = useAvisos.getState().estado
  // la primera lista no es «nueva»: es la que ya había en la PC al conectarse
  if (antes) {
    const conocidas = new Set(antes.lista.map(n => n.id))
    const nueva = estado.lista.filter(n => !conocidas.has(n.id)).sort((a, b) => b.hora - a.hora)[0]
    // con un modo en «No molestar» llegan a la página Avisos, pero sin aviso emergente ni vibración
    if (nueva && !useDeck.getState().modo.noMolestar) {
      useAvisos.setState({ emergente: { tipo: 'notificacion', notificacion: nueva, vez: ++vez } })
      platform.vibrar(true)
    }
  }
  useAvisos.setState({ estado })
}

export function recibirIconoApp(app: string, icono: string) {
  useAvisos.setState(s => ({ iconos: { ...s.iconos, [app]: icono } }))
}

export function mostrarAvisoIA(aviso: AvisoIA) {
  useAvisos.setState({ emergente: { tipo: 'ia', aviso, vez: ++vez } })
}

export function cerrarEmergente() {
  useAvisos.setState({ emergente: null })
}
