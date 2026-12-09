/**
 * Tablets vinculadas para conectarse por Wi-Fi. Cada una tiene una llave secreta que se le dio
 * por el cable USB. Se guardan en la carpeta de datos del agente (vinculos.json), nunca en el repo.
 */
import crypto from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import { FIRMA_PREFIJO } from '../shared/protocolo.js'
import { guardarJson, leerJson } from './archivo.js'

export interface Vinculo {
  id: string
  /** nombre de la tablet («BTK-W09») */
  nombre: string
  /** 32 bytes en base64 */
  llave: string
  creado: string
}

/** IPs de esta PC en la red local (sin las internas ni las 169.254 que Windows inventa sin red). */
export function direccionesLocales() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i): i is os.NetworkInterfaceInfo => !!i && i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
    .map(i => i.address)
}

export function iniciarVinculos(carpeta: string) {
  const archivo = path.join(carpeta, 'vinculos.json')
  // primera vez: sin vínculos
  let vinculos: Vinculo[] =
    leerJson(archivo, d => (Array.isArray(d) ? (d as Vinculo[]).filter(v => v && typeof v.id === 'string' && typeof v.llave === 'string') : null)) ?? []
  const guardar = () => guardarJson(archivo, vinculos)

  return {
    lista: () => vinculos.map(v => v.nombre),
    existe: (id: string) => vinculos.some(v => v.id === id),
    /** Por USB: si la tablet ya tiene vínculo, el mismo (con su nombre al día); si no, uno nuevo. */
    obtener(id: string | undefined, nombre: string) {
      let v = id ? vinculos.find(x => x.id === id) : undefined
      if (!v) {
        v = { id: crypto.randomUUID(), nombre, llave: crypto.randomBytes(32).toString('base64'), creado: new Date().toISOString() }
        vinculos.push(v)
      } else v.nombre = nombre
      guardar()
      return v
    },
    /** Vínculo nuevo con una llave ya acordada (el emparejamiento por código). */
    crear(nombre: string, llave: string) {
      const v: Vinculo = { id: crypto.randomUUID(), nombre: nombre.slice(0, 60), llave, creado: new Date().toISOString() }
      vinculos.push(v)
      guardar()
      return v
    },
    /** Por Wi-Fi: ¿esta firma corresponde a este reto con la llave del vínculo `id`? */
    comprobar(id: string, reto: string, firma: string) {
      const v = vinculos.find(x => x.id === id)
      if (!v) return null
      const esperada = crypto.createHmac('sha256', Buffer.from(v.llave, 'base64')).update(FIRMA_PREFIJO + reto).digest()
      const recibida = Buffer.from(String(firma), 'base64')
      // comparación en tiempo constante: no deja adivinar la firma byte a byte midiendo tiempos
      return recibida.length === esperada.length && crypto.timingSafeEqual(recibida, esperada) ? v : null
    },
    olvidarTodos() {
      vinculos = []
      guardar()
    },
  }
}
