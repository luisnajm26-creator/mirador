/**
 * Cifrado del Wi-Fi en la tablet (el par de agente/cifrado.ts, con WebCrypto). Mismo formato:
 * [12 bytes al azar][mensaje cifrado con AES-256-GCM + 16 de sello]; adentro, el primer byte dice
 * qué es (0 = JSON, 1 = binario). La llave de la conexión sale de la del vínculo y del reto (HKDF):
 * la tablet y la PC la calculan cada una por su lado.
 */
import { SESION_INFO } from '../../../shared/protocolo'
import { aBytes } from './vinculo'

export const TEXTO = 0
export const BINARIO = 1

export type Sesion = Awaited<ReturnType<typeof crearSesion>>

export async function crearSesion(llaveVinculo: string, reto: string) {
  const base = await crypto.subtle.importKey('raw', aBytes(llaveVinculo), 'HKDF', false, ['deriveKey'])
  const llave = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: aBytes(reto), info: new TextEncoder().encode(SESION_INFO) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  return {
    async cifrar(tipo: number, datos: string | Uint8Array) {
      const cuerpo = typeof datos === 'string' ? new TextEncoder().encode(datos) : datos
      const claro = new Uint8Array(1 + cuerpo.length)
      claro[0] = tipo
      claro.set(cuerpo, 1)
      const iv = crypto.getRandomValues(new Uint8Array(12))
      // WebCrypto devuelve el cifrado con el sello al final: el mismo orden que Node
      const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, llave, claro))
      const paquete = new Uint8Array(12 + cifrado.length)
      paquete.set(iv)
      paquete.set(cifrado, 12)
      return paquete
    },
    /** null si no se pudo (llave distinta o paquete alterado). */
    async descifrar(paquete: ArrayBuffer): Promise<{ tipo: number; datos: Uint8Array } | null> {
      const p = new Uint8Array(paquete)
      if (p.length < 12 + 16 + 1) return null
      try {
        const claro = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: p.subarray(0, 12) }, llave, p.subarray(12)))
        return { tipo: claro[0], datos: claro.subarray(1) }
      } catch {
        return null
      }
    },
  }
}
