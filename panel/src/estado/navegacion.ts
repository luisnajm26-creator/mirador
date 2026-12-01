/**
 * Pedir que el paginador vaya a una página desde cualquier parte (por ejemplo, el aviso
 * emergente o el contador de notificaciones llevan a «Avisos»). `vez` hace que el mismo pedido
 * dos veces seguidas también se cumpla.
 */
import { create } from 'zustand'

export const useNavegacion = create<{ pedido: { id: string; vez: number } | null }>(() => ({ pedido: null }))

let vez = 0
export function irAPagina(id: string) {
  useNavegacion.setState({ pedido: { id, vez: ++vez } })
}
