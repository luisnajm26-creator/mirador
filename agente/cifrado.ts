/**
 * Cifrado de la conexión con la tablet (el par de este archivo es panel/src/conexion/cifrado.ts).
 *
 * Al entrar (por Wi-Fi o por USB), la tablet firma un reto con la llave de su vínculo. Con esa misma
 * llave y ese reto, cada lado calcula por su cuenta dos llaves (HKDF-SHA256), una para cada
 * dirección: nunca viajan. Desde ahí, cada mensaje va como
 *   [12 bytes de IV: 6 en cero + contador de 6][mensaje cifrado con AES-256-GCM + 16 de sello].
 * - El sello hace que un mensaje cambiado en el camino se descarte.
 * - El contador sube en cada mensaje y quien recibe descarta uno igual o menor al último: alguien en
 *   medio de la red no puede repetir un mensaje grabado (por ejemplo, un toque del deck).
 * - Con una llave por dirección, un mismo IV nunca se usa dos veces con la misma llave (lo que
 *   rompería AES-GCM): la PC y la tablet cuentan cada una desde 1.
 * Adentro, el primer byte dice qué es: 0 = JSON, 1 = binario (el espectro).
 */
import crypto from 'node:crypto'
import { SESION_INFO } from '../shared/protocolo.js'

export const TEXTO = 0
export const BINARIO = 1

export function crearSesion(llaveVinculo: string, reto: string) {
  const derivar = (quien: 'pc' | 'tablet') =>
    Buffer.from(crypto.hkdfSync('sha256', Buffer.from(llaveVinculo, 'base64'), Buffer.from(reto, 'base64'), `${SESION_INFO}|${quien}`, 32))
  const salida = derivar('pc')
  const entrada = derivar('tablet')
  let enviados = 0
  let ultimoRecibido = 0
  return {
    cifrar(tipo: number, datos: Buffer | string) {
      const iv = Buffer.alloc(12)
      iv.writeUIntBE(++enviados, 6, 6)
      const c = crypto.createCipheriv('aes-256-gcm', salida, iv)
      const cuerpo = Buffer.concat([c.update(Buffer.from([tipo])), c.update(typeof datos === 'string' ? Buffer.from(datos) : datos), c.final()])
      return Buffer.concat([iv, cuerpo, c.getAuthTag()])
    },
    /** null si no se pudo (llave distinta, mensaje alterado o repetido). */
    descifrar(paquete: Buffer): { tipo: number; datos: Buffer } | null {
      if (paquete.length < 12 + 16 + 1) return null
      const contador = paquete.readUIntBE(6, 6)
      if (contador <= ultimoRecibido) return null
      try {
        const d = crypto.createDecipheriv('aes-256-gcm', entrada, paquete.subarray(0, 12))
        d.setAuthTag(paquete.subarray(paquete.length - 16))
        const claro = Buffer.concat([d.update(paquete.subarray(12, paquete.length - 16)), d.final()])
        // solo después del sello: un paquete inventado con un contador alto no debe mover la cuenta
        ultimoRecibido = contador
        return { tipo: claro[0], datos: claro.subarray(1) }
      } catch {
        return null
      }
    },
  }
}
