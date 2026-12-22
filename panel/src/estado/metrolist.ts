/** Metrolist: tus listas y las canciones que se están viendo en la hoja «Canciones». */
import { create } from 'zustand'
import type { Cancion, EstadoMetrolist, ListaMusica } from '../../../shared/protocolo'

export const useMetrolist = create<{
  estado: EstadoMetrolist
  abierta: boolean
  listas: ListaMusica[] | null
  /** lo que se pidió: el id de una lista o lo buscado; null: se ven las listas */
  de: string | null
  /** el nombre de la lista, o null si es una búsqueda */
  titulo: string | null
  /** null: cargando */
  canciones: Cancion[] | null
  error: string | null
}>(() => ({ estado: { conectado: false, motivo: 'Sin configurar', gusta: false }, abierta: false, listas: null, de: null, titulo: null, canciones: null, error: null }))

export const recibirMetrolist = (estado: EstadoMetrolist) => useMetrolist.setState({ estado })
export const recibirListasMusica = (listas: ListaMusica[], error?: string) => useMetrolist.setState({ listas, error: error ?? null })
export function recibirCanciones(de: string, canciones: Cancion[], error?: string) {
  // si ya se pidió otra cosa, esta respuesta llegó tarde
  if (useMetrolist.getState().de === de) useMetrolist.setState({ canciones, error: error ?? null })
}
export const cerrarCanciones = () => useMetrolist.setState({ abierta: false })
