import { create } from 'zustand'
import type { Equipo, Sistema } from '../../../shared/protocolo'

/**
 * - buscando: todavía no hay agente (o se perdió; los últimos datos se quedan, en gris)
 * - conectada: datos reales de la PC
 * - simulador: datos inventados, para diseñar en el navegador sin la PC
 */
export type EstadoConexion = 'buscando' | 'conectada' | 'simulador'

interface PanelEstado {
  conexion: EstadoConexion
  /** ida y vuelta con el agente, en ms */
  latencia: number | null
  equipo: Equipo | null
  sistema: Sistema | null
}

export const usePanel = create<PanelEstado>(() => ({
  conexion: 'buscando',
  latencia: null,
  equipo: null,
  sistema: null,
}))
