/**
 * Vincular sin cable, del lado de la tablet (WebCrypto). El par de agente/emparejar.ts: los dos
 * deben dar los mismos bytes. Paso a paso en shared/protocolo.ts (EMPAREJAR_*).
 */
import {
  CIERRE,
  EMPAREJAR_SAL,
  EMPAREJAR_VUELTAS,
  leerMensaje,
  limpiarCodigo,
  VINCULO_INFO,
  type DeAgente,
  type Sobre,
  type Vinculo,
} from '../../../shared/protocolo'
import { aBytes } from './vinculo'

const aBase64 = (b: Uint8Array) => btoa(String.fromCharCode(...b))
const texto = (t: string) => new TextEncoder().encode(t)

/** La llave del sobre a partir del código (PBKDF2, las mismas vueltas que en la PC). */
async function llaveDelCodigo(codigo: string) {
  const base = await crypto.subtle.importKey('raw', texto(limpiarCodigo(codigo)), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: texto(EMPAREJAR_SAL), iterations: EMPAREJAR_VUELTAS },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

async function cerrarSobre(llave: CryptoKey, clase: 'pedido' | 'respuesta', datos: unknown): Promise<Sobre> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: texto(clase) }, llave, texto(JSON.stringify(datos))))
  return { iv: aBase64(iv), datos: aBase64(cifrado) }
}

async function abrirSobre<T>(llave: CryptoKey, clase: 'pedido' | 'respuesta', sobre: Sobre): Promise<T> {
  const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: aBytes(sobre.iv), additionalData: texto(clase) }, llave, aBytes(sobre.datos))
  return JSON.parse(new TextDecoder().decode(claro)) as T
}

/**
 * Se conecta a la PC en `host`, se vincula con `codigo` y devuelve el vínculo (para guardarlo).
 * Lanza un error con un mensaje para mostrar si algo falla.
 */
export async function emparejar(host: string, puerto: number, codigo: string, dispositivo: string): Promise<Vinculo> {
  const llaveSobre = await llaveDelCodigo(codigo)
  // mi par de llaves de un solo uso; solo la parte pública sale de aquí
  const par = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits'])) as CryptoKeyPair
  const publica = aBase64(new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey)))
  const sobre = await cerrarSobre(llaveSobre, 'pedido', { publica, dispositivo })

  const respuesta = await new Promise<Sobre>((resolver, rechazar) => {
    const ws = new WebSocket(`ws://${host}:${puerto}`)
    const plazo = setTimeout(() => {
      ws.close()
      rechazar(new Error('La PC no respondió. ¿Está abierto Mirador y en la misma red?'))
    }, 8000)
    // la PC primero manda un reto (para los ya vinculados); se responde con el sobre
    ws.onopen = () => ws.send(JSON.stringify({ tipo: 'emparejar', sobre }))
    ws.onmessage = e => {
      if (typeof e.data !== 'string') return
      const m = leerMensaje<DeAgente>(e.data)
      if (m?.tipo === 'emparejado') {
        clearTimeout(plazo)
        resolver(m.sobre)
      }
    }
    ws.onclose = e => {
      clearTimeout(plazo)
      if (e.code === CIERRE.codigoIncorrecto) rechazar(new Error('El código no es el correcto, o ya venció. Revisa el que muestra la PC.'))
      else if (e.code === CIERRE.sinCodigo) rechazar(new Error('La PC no está mostrando un código. En la PC: ícono de Mirador → «Vincular una tablet por Wi-Fi…».'))
      else if (e.code !== CIERRE.vinculada) rechazar(new Error('No se pudo hablar con la PC.'))
    }
    ws.onerror = () => {
      clearTimeout(plazo)
      rechazar(new Error('No se pudo conectar con la PC. ¿Está en la misma red?'))
    }
  })

  const datos = await abrirSobre<{ publica: string; id: string; direcciones: string[]; puerto: number; equipo: string; equipoId: string }>(llaveSobre, 'respuesta', respuesta)
  // la llave del vínculo: ECDH con la parte pública de la PC + HKDF con el código como sal
  const otra = await crypto.subtle.importKey('raw', aBytes(datos.publica), { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const compartido = await crypto.subtle.deriveBits({ name: 'ECDH', public: otra }, par.privateKey, 256)
  const base = await crypto.subtle.importKey('raw', compartido, 'HKDF', false, ['deriveBits'])
  const llave = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: texto(limpiarCodigo(codigo)), info: texto(VINCULO_INFO) }, base, 256)
  return {
    id: datos.id,
    llave: aBase64(new Uint8Array(llave)),
    // primero la IP por la que se llegó (sabemos que funciona)
    direcciones: [host, ...datos.direcciones.filter(d => d !== host)],
    puerto: datos.puerto,
    equipo: datos.equipo,
    equipoId: datos.equipoId,
  }
}
