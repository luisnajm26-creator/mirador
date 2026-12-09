/**
 * Los chats de Claude que se están leyendo. La PC los manda solo cuando se piden.
 */
import { create } from 'zustand'
import type { Chat, ResumenChat } from '../../../shared/protocolo'

interface EstadoChats {
  abierta: boolean
  /** el chat abierto; null: la lista */
  id: string | null
  /** null: todavía no llega */
  lista: ResumenChat[] | null
  /** la última respuesta (chat null: la PC no lo encontró) */
  respuesta: { id: string; chat: Chat | null } | null
}

export const useChats = create<EstadoChats>(() => ({ abierta: false, id: null, lista: null, respuesta: null }))

export const abrirChats = () => useChats.setState({ abierta: true, id: null })
export const verChat = (id: string) => useChats.setState({ abierta: true, id })
export const cerrarChats = () => useChats.setState({ abierta: false })
export const recibirChats = (lista: ResumenChat[]) => useChats.setState({ lista })
export const recibirChat = (id: string, chat: Chat | null) => useChats.setState({ respuesta: { id, chat } })
