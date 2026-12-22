/**
 * Por dónde va el panel, para la capa que está en todas las páginas:
 * - `pagina`: la que se ve (la publica el paginador). La isla de arriba la usa para no repetir lo
 *   que ya está en pantalla.
 * - `pedido`: pedir que el paginador vaya a una página desde cualquier parte (el aviso emergente,
 *   la isla). `vez` hace que el mismo pedido dos veces seguidas también se cumpla.
 * - `controles`: si está abierta la hoja de controles rápidos.
 * - `fijada`: la página de la que la tablet no se va sola (automatico.ts). Con el dedo sí se puede
 *   ir a otra. Se guarda en la tablet y también es la página con la que abre.
 */
import { create } from 'zustand'

const CLAVE_FIJADA = 'mirador.fijada'

export const useNavegacion = create<{
  pagina: string
  pedido: { id: string; vez: number } | null
  controles: boolean
  fijada: string | null
}>(() => ({
  pagina: 'inicio',
  pedido: null,
  controles: false,
  fijada: localStorage.getItem(CLAVE_FIJADA),
}))

/** Fija una página, o la suelta con null. */
export function fijarPagina(fijada: string | null) {
  if (fijada) localStorage.setItem(CLAVE_FIJADA, fijada)
  else localStorage.removeItem(CLAVE_FIJADA)
  useNavegacion.setState({ fijada })
}

let vez = 0
export function irAPagina(id: string) {
  useNavegacion.setState({ pedido: { id, vez: ++vez }, controles: false })
}

export function mostrarControles(controles: boolean) {
  useNavegacion.setState({ controles })
}
