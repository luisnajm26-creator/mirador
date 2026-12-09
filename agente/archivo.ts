/**
 * Leer y guardar los .json del agente (deck, vínculos, ajustes, juegos) sin perderlos.
 * - Guardar: primero a un archivo aparte y luego `rename`, que lo reemplaza de una vez. Si la PC se
 *   apaga a la mitad, queda entero el de antes (escribir directo lo dejaba a medias, y al arrancar
 *   se usaban los valores de fábrica: el deck de fábrica se guardaba encima del tuyo).
 * - Leer: si el archivo no existe, null (primera vez). Si existe pero no se entiende, se aparta como
 *   «<nombre>.roto» antes de seguir con los de fábrica: así el siguiente guardado no lo pisa y se
 *   puede rescatar a mano.
 */
import fs from 'node:fs'
import path from 'node:path'

export function leerJson<T>(archivo: string, convertir: (datos: unknown) => T | null): T | null {
  let texto: string
  try {
    texto = fs.readFileSync(archivo, 'utf8')
  } catch {
    return null
  }
  let datos: T | null = null
  try {
    datos = convertir(JSON.parse(texto))
  } catch {}
  if (datos === null) {
    try {
      fs.renameSync(archivo, archivo + '.roto')
    } catch {}
    console.warn(`${archivo} no se pudo leer: quedó como «${path.basename(archivo)}.roto» y se usan los valores de fábrica`)
  }
  return datos
}

export function guardarJson(archivo: string, datos: unknown) {
  fs.mkdirSync(path.dirname(archivo), { recursive: true })
  const temporal = archivo + '.tmp'
  fs.writeFileSync(temporal, JSON.stringify(datos, null, 2))
  fs.renameSync(temporal, archivo)
}
