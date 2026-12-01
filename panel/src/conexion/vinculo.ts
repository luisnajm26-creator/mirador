/**
 * El vínculo para el Wi-Fi, guardado en la tablet. Se recibe por USB y se usa para firmar el
 * reto de la PC cuando no hay cable (ver shared/protocolo.ts → Vinculo).
 */
import { FIRMA_PREFIJO, type Vinculo } from '../../../shared/protocolo'

const CLAVE = 'mirador.vinculo'

export function leerVinculo(): Vinculo | null {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Vinculo | null
    return v && typeof v.llave === 'string' && Array.isArray(v.direcciones) ? v : null
  } catch {
    return null
  }
}

export function guardarVinculo(v: Vinculo) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(v))
  } catch {
    // sin almacenamiento: el Wi-Fi no funcionará, pero el USB sí
  }
}

export const aBytes = (b64: string) => Uint8Array.from(atob(b64), c => c.charCodeAt(0))
const aBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))

/** La firma del reto: HMAC-SHA256 con la llave del vínculo. La llave nunca sale de la tablet. */
export async function firmar(v: Vinculo, reto: string) {
  const llave = await crypto.subtle.importKey('raw', aBytes(v.llave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const firma = await crypto.subtle.sign('HMAC', llave, new TextEncoder().encode(FIRMA_PREFIJO + reto))
  return aBase64(new Uint8Array(firma))
}
