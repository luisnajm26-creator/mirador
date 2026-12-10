/**
 * La tablet como cámara de la PC: lo que dice el agente (null: todavía nada).
 */
import { create } from 'zustand'
import type { EstadoCamara } from '../../../shared/protocolo'

export const useCamara = create<{ camara: EstadoCamara | null }>(() => ({ camara: null }))
export const recibirCamara = (camara: EstadoCamara) => useCamara.setState({ camara })
