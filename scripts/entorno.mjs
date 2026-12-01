// Busca las herramientas de Android en esta computadora (sin Android Studio). Viene de Mitzi.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const win = process.platform === 'win32'

export function buscarJava() {
  if (process.env.JAVA_HOME && fs.existsSync(process.env.JAVA_HOME)) return process.env.JAVA_HOME
  const base = win ? 'C:\\Program Files\\Microsoft' : '/usr/lib/jvm'
  const jdk = fs.existsSync(base) && fs.readdirSync(base).find(d => /jdk-?21/.test(d))
  if (jdk) return path.join(base, jdk)
  throw new Error('No encontré Java 21. Instálalo (por ejemplo, Microsoft OpenJDK 21) o define JAVA_HOME.')
}

export function buscarSdk() {
  const candidatos = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    win ? path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk') : null,
    path.join(os.homedir(), 'Android', 'Sdk'),
  ]
  const sdk = candidatos.find(p => p && fs.existsSync(p))
  if (!sdk) throw new Error('No encontré el Android SDK. Instálalo o define ANDROID_HOME.')
  return sdk
}

// La llave de firma de Android (npm run llave): fuera del repositorio, en ~/.mirador/
export const carpetaLlave = path.join(os.homedir(), '.mirador')
export const propiedadesLlave = process.env.MIRADOR_LLAVE || path.join(carpetaLlave, 'llave.properties')

export const version = () => JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8')).version
