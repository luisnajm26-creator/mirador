/**
 * Vincular una tablet sin cable, con el código que muestra la PC (ver el paso a paso en
 * shared/protocolo.ts). Este es el lado de la PC, con el crypto de Node; el de la tablet es
 * panel/src/conexion/emparejar.ts, con WebCrypto. Los dos deben dar los mismos bytes.
 */
import crypto from 'node:crypto'
import {
  ALFABETO_CODIGO,
  EMPAREJAR_SAL,
  EMPAREJAR_VUELTAS,
  LARGO_CODIGO,
  limpiarCodigo,
  VINCULO_INFO,
  type Sobre,
} from '../shared/protocolo.js'

/** Un código nuevo de 8 caracteres (32^8: más de un billón de posibilidades). */
export function codigoNuevo() {
  return [...crypto.randomBytes(LARGO_CODIGO)].map(b => ALFABETO_CODIGO[b % ALFABETO_CODIGO.length]).join('')
}

/** La llave del sobre, a partir del código. PBKDF2 con muchas vueltas: probar códigos al azar es lento. */
const llaveDelCodigo = (codigo: string) => crypto.pbkdf2Sync(limpiarCodigo(codigo), EMPAREJAR_SAL, EMPAREJAR_VUELTAS, 32, 'sha256')

/** `clase` va dentro de lo cifrado (como dato adicional): una respuesta no se puede reenviar como pedido. */
export function cerrarSobre(codigo: string, clase: 'pedido' | 'respuesta', datos: unknown): Sobre {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', llaveDelCodigo(codigo), iv)
  c.setAAD(Buffer.from(clase))
  const cifrado = Buffer.concat([c.update(JSON.stringify(datos)), c.final(), c.getAuthTag()])
  return { iv: iv.toString('base64'), datos: cifrado.toString('base64') }
}

/** Lanza un error si el código no es el correcto (o el sobre fue alterado). */
export function abrirSobre<T>(codigo: string, clase: 'pedido' | 'respuesta', sobre: Sobre): T {
  const todo = Buffer.from(String(sobre.datos), 'base64')
  if (todo.length < 17) throw new Error('Sobre vacío')
  const d = crypto.createDecipheriv('aes-256-gcm', llaveDelCodigo(codigo), Buffer.from(String(sobre.iv), 'base64'))
  d.setAAD(Buffer.from(clase))
  d.setAuthTag(todo.subarray(todo.length - 16))
  const claro = Buffer.concat([d.update(todo.subarray(0, todo.length - 16)), d.final()])
  return JSON.parse(claro.toString()) as T
}

/**
 * Del lado de la PC: con la parte pública de la tablet, crea su propio par de un solo uso y
 * calcula la llave del vínculo (ECDH P-256 + HKDF con el código como sal). Devuelve la llave y
 * la parte pública de la PC para mandársela a la tablet.
 */
export function acordarLlave(publicaTablet: string, codigo: string) {
  const par = crypto.createECDH('prime256v1')
  const publica = par.generateKeys().toString('base64')
  const compartido = par.computeSecret(Buffer.from(publicaTablet, 'base64'))
  const llave = Buffer.from(crypto.hkdfSync('sha256', compartido, Buffer.from(limpiarCodigo(codigo)), VINCULO_INFO, 32)).toString('base64')
  return { llave, publica }
}
