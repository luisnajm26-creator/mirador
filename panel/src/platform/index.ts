import { Capacitor, registerPlugin } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { PUERTO } from '../../../shared/protocolo'
import { leerVinculo } from '../conexion/vinculo'
import type { PcEncontrada, Platform } from './types'

export type { PcEncontrada, Platform } from './types'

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
    // primero el cable (con `adb reverse`, el localhost de la tablet es el de la PC) y luego,
    // si ya hay vínculo, la PC por Wi-Fi en cada una de sus IPs
    direcciones: () => [`ws://localhost:${PUERTO}`, ...(leerVinculo()?.direcciones ?? []).map(ip => `ws://${ip}:${PUERTO}`)],
    permiteSimulador: pideSimulador,
    // el vibrador de Android directo (no usa servicios de Google: sirve en Huawei)
    vibrar: fuerte => void Haptics.impact({ style: fuerte ? ImpactStyle.Medium : ImpactStyle.Light }).catch(() => {}),
    buscarPcs: async () => (await PluginMirador.buscar({ puerto: PUERTO })).pcs,
  }
}

/** El plugin nativo (android/…/MiradorPlugin.java). */
const PluginMirador = registerPlugin<{ buscar(o: { puerto: number }): Promise<{ pcs: PcEncontrada[] }> }>('Mirador')

function crearWeb(): Platform {
  // si el panel lo sirve el agente, se habla con ese mismo servidor; si no (Vite), con el de la PC
  const servidoPorElAgente = location.port === String(PUERTO)
  return {
    tipo: 'web',
    nombre: 'Navegador',
    via: 'navegador',
    direcciones: () => [servidoPorElAgente ? `ws://${location.host}` : `ws://localhost:${PUERTO}`],
    permiteSimulador: import.meta.env.DEV || pideSimulador,
    vibrar: () => {},
  }
}

export const platform: Platform = Capacitor.getPlatform() === 'android' ? crearAndroid() : crearWeb()
