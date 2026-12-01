import { create } from 'zustand'
import type { Equipo, Sistema } from '../../../shared/protocolo'
import { leerVinculo } from '../conexion/vinculo'

/**
 * - buscando: todavía no hay agente (o se perdió; los últimos datos se quedan, en gris)
 * - conectada: datos reales de la PC
 * - simulador: datos inventados, para diseñar en el navegador sin la PC
 */
export type EstadoConexion = 'buscando' | 'conectada' | 'simulador'

interface PanelEstado {
  conexion: EstadoConexion
  /** por dónde llegó la conexión actual (o la última) */
  via: 'usb' | 'navegador' | 'wifi' | null
  /** ida y vuelta con el agente, en ms */
  latencia: number | null
  equipo: Equipo | null
  sistema: Sistema | null
  /** IPs de la PC si hay vínculo para el Wi-Fi (null: nunca se conectó por USB) */
  vinculo: string[] | null
}

export const usePanel = create<PanelEstado>(() => ({
  conexion: 'buscando',
  via: null,
  latencia: null,
  equipo: null,
  sistema: null,
  vinculo: leerVinculo()?.direcciones ?? null,
}))
