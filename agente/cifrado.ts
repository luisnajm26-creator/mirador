/**
 * Cifrado del Wi-Fi (el par de este archivo en la tablet es panel/src/conexion/cifrado.ts).
 *
 * Al entrar por Wi-Fi, la tablet firma un reto con la llave de su vínculo. Con esa misma llave y
 * ese reto, cada lado calcula por su cuenta la llave de la conexión (HKDF-SHA256): nunca viaja.
 * Desde ahí, cada mensaje va como  [12 bytes al azar][mensaje cifrado con AES-256-GCM + 16 de sello].
 * El sello hace que un mensaje cambiado en el camino se descarte. Adentro, el primer byte dice
 * qué es: 0 = JSON, 1 = binario (el espectro).
 */
import crypto from 'node:crypto'
import { SESION_INFO } from '../shared/protocolo.js'

export const TEXTO = 0
export const BINARIO = 1

export function crearSesion(llaveVinculo: string, reto: string) {
  const llave = Buffer.from(crypto.hkdfSync('sha256', Buffer.from(llaveVinculo, 'base64'), Buffer.from(reto, 'base64'), SESION_INFO, 32))
  return {
    cifrar(tipo: number, datos: Buffer | string) {
      const iv = crypto.randomBytes(12)
      const c = crypto.createCipheriv('aes-256-gcm', llave, iv)
      const cuerpo = Buffer.concat([c.update(Buffer.from([tipo])), c.update(typeof datos === 'string' ? Buffer.from(datos) : datos), c.final()])
      return Buffer.concat([iv, cuerpo, c.getAuthTag()])
    },
    /** null si no se pudo (llave distinta o mensaje alterado). */
    descifrar(paquete: Buffer): { tipo: number; datos: Buffer } | null {
      if (paquete.length < 12 + 16 + 1) return null
      try {
        const d = crypto.createDecipheriv('aes-256-gcm', llave, paquete.subarray(0, 12))
        d.setAuthTag(paquete.subarray(paquete.length - 16))
        const claro = Buffer.concat([d.update(paquete.subarray(12, paquete.length - 16)), d.final()])
        return { tipo: claro[0], datos: claro.subarray(1) }
      } catch {
        return null
      }
    },
  }
}
