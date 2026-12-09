/**
 * Por dónde va el panel, para la capa que está en todas las páginas:
 * - `pagina`: la que se ve (la publica el paginador). La isla de arriba la usa para no repetir lo
 *   que ya está en pantalla.
 * - `pedido`: pedir que el paginador vaya a una página desde cualquier parte (el aviso emergente,
 *   la isla). `vez` hace que el mismo pedido dos veces seguidas también se cumpla.
 * - `controles`: si está abierta la hoja de controles rápidos.
 */
import { create } from 'zustand'

export const useNavegacion = create<{ pagina: string; pedido: { id: string; vez: number } | null; controles: boolean }>(() => ({
  pagina: 'inicio',
  pedido: null,
  controles: false,
}))

let vez = 0
export function irAPagina(id: string) {
  useNavegacion.setState({ pedido: { id, vez: ++vez }, controles: false })
}

export function mostrarControles(controles: boolean) {
  useNavegacion.setState({ controles })
}
