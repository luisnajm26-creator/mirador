/**
 * Los chats de Claude que se están leyendo (la PC los manda solo cuando se piden) y las órdenes.
 */
import { create } from 'zustand'
import type { Chat, EstadoOrdenes, ResumenChat } from '../../../shared/protocolo'
import { sonarAviso } from '../lib/sonido'

interface EstadoChats {
  abierta: boolean
  /** el chat abierto; null: la lista */
  id: string | null
  /** null: todavía no llega */
  lista: ResumenChat[] | null
  /** la última respuesta (chat null: la PC no lo encontró) */
  respuesta: { id: string; chat: Chat | null } | null
  /** null: este panel no puede dar órdenes (el navegador de la PC) */
  ordenes: EstadoOrdenes | null
  /** se mandó una orden sin chat: cuando Claude diga cuál es, se abre */
  esperandoChat: boolean
}

export const useChats = create<EstadoChats>(() => ({ abierta: false, id: null, lista: null, respuesta: null, ordenes: null, esperandoChat: false }))

export const abrirChats = () => useChats.setState({ abierta: true, id: null, esperandoChat: false })
export const verChat = (id: string) => useChats.setState({ abierta: true, id })
export const cerrarChats = () => useChats.setState({ abierta: false })
export const recibirChats = (lista: ResumenChat[]) => useChats.setState({ lista })
export const recibirChat = (id: string, chat: Chat | null) => useChats.setState({ respuesta: { id, chat } })

export function recibirOrdenes(ordenes: EstadoOrdenes | null) {
  const { ordenes: antes, esperandoChat } = useChats.getState()
  if (ordenes?.permiso && ordenes.permiso.id !== antes?.permiso?.id) sonarAviso('esperando')
  useChats.setState({ ordenes })
  if (!esperandoChat || !ordenes) return
  if (ordenes.trabajando && ordenes.chat) useChats.setState({ id: ordenes.chat, esperandoChat: false })
  else if (ordenes.error) useChats.setState({ esperandoChat: false })
}
