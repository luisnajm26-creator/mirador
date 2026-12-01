// Compila el panel para Android y deja el APK en release/. Viene de Mitzi.
// Uso: npm run android                (APK de prueba)
//      npm run android -- --install   (además lo instala en la tablet conectada por USB y lo abre)
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { buscarJava, buscarSdk, raiz, version, win } from './entorno.mjs'

const correr = (cmd, opciones = {}) => execSync(cmd, { stdio: 'inherit', cwd: raiz, ...opciones })

const java = buscarJava()
const sdk = buscarSdk()
// Gradle lee la ruta del SDK de local.properties (no se sube a git)
fs.writeFileSync(path.join(raiz, 'android', 'local.properties'), `sdk.dir=${sdk.replace(/\\/g, '\\\\').replace(/:/g, '\\:')}\n`)
const env = { ...process.env, JAVA_HOME: java, ANDROID_HOME: sdk }

correr('npx tsc -b')
correr('npx vite build')
correr('npx cap sync android')
correr(win ? '.\\gradlew.bat assembleDebug' : './gradlew assembleDebug', { cwd: path.join(raiz, 'android'), env })

const apk = path.join(raiz, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
const salida = path.join(raiz, 'release', `Mirador-${version()}-prueba.apk`)
fs.mkdirSync(path.dirname(salida), { recursive: true })
fs.copyFileSync(apk, salida)
console.log(`\nAPK listo: ${path.relative(raiz, salida)}`)

if (process.argv.includes('--install')) {
  const adb = path.join(sdk, 'platform-tools', win ? 'adb.exe' : 'adb')
  correr(`"${adb}" install -r "${salida}"`)
  correr(`"${adb}" shell am start -n io.github.luisnajm26creator.mirador/.MainActivity`)
}
