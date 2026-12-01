import { Capacitor } from '@capacitor/core'
import { PUERTO } from '../../../shared/protocolo'
import type { Platform } from './types'

export type { Platform } from './types'

/** `?simulador` en la dirección: datos inventados aunque el agente esté abierto (para diseñar) */
export const forzarSimulador = new URLSearchParams(location.search).has('simulador')
const pideSimulador = forzarSimulador

function crearAndroid(): Platform {
  // el modelo viene en el user agent: «… Android 12; BTK-W09 Build/…»
  const modelo = navigator.userAgent.match(/Android [\d.]+; ([^;)]+?)(?: Build|\))/)?.[1]?.trim()
  return {
    tipo: 'android',
    nombre: modelo || 'Tablet',
    via: 'usb',
    // con `adb reverse`, el localhost de la tablet es el de la PC
    direcciones: () => [`ws://localhost:${PUERTO}`],
    permiteSimulador: pideSimulador,
  }
}

function crearWeb(): Platform {
  // si el panel lo sirve el agente, se habla con ese mismo servidor; si no (Vite), con el de la PC
  const servidoPorElAgente = location.port === String(PUERTO)
  return {
    tipo: 'web',
    nombre: 'Navegador',
    via: 'navegador',
    direcciones: () => [servidoPorElAgente ? `ws://${location.host}` : `ws://localhost:${PUERTO}`],
    permiteSimulador: import.meta.env.DEV || pideSimulador,
  }
}

export const platform: Platform = Capacitor.getPlatform() === 'android' ? crearAndroid() : crearWeb()
