/**
 * Lo que hacen las IAs en la PC (sesiones de Claude y otras) y cuánto se ha usado Claude.
 * Llega solo de la PC; la tablet no le manda nada a ninguna IA.
 */
import { create } from 'zustand'
import type { AvisoIA, SesionIA, UsoIA } from '../../../shared/protocolo'
import { sonarAviso } from '../lib/sonido'
import { platform } from '../platform'
import { mostrarAvisoIA } from './avisos'

export const useIA = create<{ sesiones: SesionIA[]; uso: UsoIA | null }>(() => ({ sesiones: [], uso: null }))

export function recibirSesionesIA(sesiones: SesionIA[]) {
  useIA.setState({ sesiones })
}

export function recibirUsoIA(uso: UsoIA) {
  useIA.setState({ uso })
}

export function recibirAvisoIA(aviso: AvisoIA) {
  mostrarAvisoIA(aviso)
  sonarAviso(aviso.tipo)
  platform.vibrar(aviso.tipo === 'esperando')
}
