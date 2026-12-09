/**
 * Cifrado de la conexión en la tablet (el par de agente/cifrado.ts, con WebCrypto; allá está
 * explicado). Mismo formato: [12 bytes de IV: 6 en cero + contador de 6][cifrado AES-256-GCM +
 * 16 de sello]; adentro, el primer byte dice qué es (0 = JSON, 1 = binario). Las dos llaves (una
 * por dirección) salen de la del vínculo y del reto (HKDF): la tablet y la PC las calculan cada
 * una por su lado.
 */
import { SESION_INFO } from '../../../shared/protocolo'
import { aBytes } from './vinculo'

export const TEXTO = 0
export const BINARIO = 1

export type Sesion = Awaited<ReturnType<typeof crearSesion>>

export async function crearSesion(llaveVinculo: string, reto: string) {
  const base = await crypto.subtle.importKey('raw', aBytes(llaveVinculo), 'HKDF', false, ['deriveKey'])
  const derivar = (quien: 'pc' | 'tablet', uso: KeyUsage) =>
    crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: aBytes(reto), info: new TextEncoder().encode(`${SESION_INFO}|${quien}`) },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      [uso],
    )
  const salida = await derivar('tablet', 'encrypt')
  const entrada = await derivar('pc', 'decrypt')
  let enviados = 0
  let ultimoRecibido = 0
  return {
    // los mensajes se cifran y descifran en fila (las colas de cliente.ts): el contador sigue ese orden
    async cifrar(tipo: number, datos: string | Uint8Array) {
      const cuerpo = typeof datos === 'string' ? new TextEncoder().encode(datos) : datos
      const claro = new Uint8Array(1 + cuerpo.length)
      claro[0] = tipo
      claro.set(cuerpo, 1)
      const iv = new Uint8Array(12)
      const n = ++enviados
      // DataView no tiene enteros de 6 bytes: 2 altos + 4 bajos
      new DataView(iv.buffer).setUint16(6, Math.floor(n / 2 ** 32))
      new DataView(iv.buffer).setUint32(8, n >>> 0)
      // WebCrypto devuelve el cifrado con el sello al final: el mismo orden que Node
      const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, salida, claro))
      const paquete = new Uint8Array(12 + cifrado.length)
      paquete.set(iv)
      paquete.set(cifrado, 12)
      return paquete
    },
    /** null si no se pudo (llave distinta, paquete alterado o repetido). */
    async descifrar(paquete: ArrayBuffer): Promise<{ tipo: number; datos: Uint8Array } | null> {
      const p = new Uint8Array(paquete)
      if (p.length < 12 + 16 + 1) return null
      const vista = new DataView(paquete)
      const contador = vista.getUint16(6) * 2 ** 32 + vista.getUint32(8)
      if (contador <= ultimoRecibido) return null
      try {
        const claro = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: p.subarray(0, 12) }, entrada, p.subarray(12)))
        ultimoRecibido = contador
        return { tipo: claro[0], datos: claro.subarray(1) }
      } catch {
        return null
      }
    },
  }
}
