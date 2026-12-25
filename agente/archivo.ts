/**
 * Leer y guardar los .json del agente (deck, vínculos, ajustes, juegos) sin perderlos.
 * - Guardar: primero a un archivo aparte y luego `rename`, que lo reemplaza de una vez. Si la PC se
 *   apaga a la mitad, queda entero el de antes (escribir directo lo dejaba a medias, y al arrancar
 *   se usaban los valores de fábrica: el deck de fábrica se guardaba encima del tuyo).
 * - Leer: si el archivo no existe, null (primera vez). Si existe pero no se entiende, se aparta como
 *   «<nombre>.roto» antes de seguir con los de fábrica: así el siguiente guardado no lo pisa y se
 *   puede rescatar a mano.
 * - Si existe pero Windows no lo deja leer (lo tiene tomado un antivirus o un respaldo), se insiste
 *   1 s y, si sigue igual, se lanza el error: seguir con los de fábrica los guardaría encima.
 */
import fs from 'node:fs'
import path from 'node:path'

function leerTexto(archivo: string) {
  for (let intento = 1; ; intento++) {
    try {
      return fs.readFileSync(archivo, 'utf8')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
      if (intento === 10) throw new Error(`No se pudo leer ${archivo}: ${(e as Error).message}`)
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100) // esperar 100 ms sin async
    }
  }
}

export function leerJson<T>(archivo: string, convertir: (datos: unknown) => T | null): T | null {
  const texto = leerTexto(archivo)
  if (texto === null) return null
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
