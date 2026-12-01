// Compila el panel para Android y deja el APK en release/. Viene de Mitzi.
// Uso: npm run android                (APK de prueba)
//      npm run android -- --install   (además lo instala en la tablet conectada por USB y lo abre)
//      npm run android -- --release   (la versión para publicar, firmada con tu llave: npm run llave)
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { buscarJava, buscarSdk, propiedadesLlave, raiz, version, win } from './entorno.mjs'

const publicar = process.argv.includes('--release')
if (publicar && !fs.existsSync(propiedadesLlave)) {
  console.error('\nFalta tu llave de firma. Créala una sola vez con:  npm run llave\n')
  process.exit(1)
}

const correr = (cmd, opciones = {}) => execSync(cmd, { stdio: 'inherit', cwd: raiz, ...opciones })

const java = buscarJava()
const sdk = buscarSdk()
// Gradle lee la ruta del SDK de local.properties (no se sube a git)
fs.writeFileSync(path.join(raiz, 'android', 'local.properties'), `sdk.dir=${sdk.replace(/\\/g, '\\\\').replace(/:/g, '\\:')}\n`)
const env = { ...process.env, JAVA_HOME: java, ANDROID_HOME: sdk }

correr('npx tsc -b')
correr('npx vite build')
correr('npx cap sync android')
const tarea = publicar ? 'assembleRelease' : 'assembleDebug'
correr(win ? `.\\gradlew.bat ${tarea}` : `./gradlew ${tarea}`, { cwd: path.join(raiz, 'android'), env })

const tipo = publicar ? 'release' : 'debug'
const apk = path.join(raiz, 'android', 'app', 'build', 'outputs', 'apk', tipo, `app-${tipo}.apk`)
const salida = path.join(raiz, 'release', publicar ? `Mirador-${version()}.apk` : `Mirador-${version()}-prueba.apk`)
fs.mkdirSync(path.dirname(salida), { recursive: true })
fs.copyFileSync(apk, salida)
console.log(`\nAPK listo: ${path.relative(raiz, salida)}`)

if (process.argv.includes('--install')) {
  const adb = path.join(sdk, 'platform-tools', win ? 'adb.exe' : 'adb')
  // con la tablet por USB y también por Wi-Fi (adb inalámbrico), adb no sabe a cuál: se prefiere el cable
  const conectados = execSync(`"${adb}" devices`).toString().split('\n').slice(1)
    .map(l => l.trim().split('\t'))
    .filter(([, estado]) => estado === 'device')
    .map(([serie]) => serie)
  const serie = conectados.find(s => !s.includes(':')) ?? conectados[0]
  const cual = serie ? `-s ${serie}` : ''
  correr(`"${adb}" ${cual} install -r "${salida}"`)
  correr(`"${adb}" ${cual} shell am start -n io.github.luisnajm26creator.mirador/.MainActivity`)
}
