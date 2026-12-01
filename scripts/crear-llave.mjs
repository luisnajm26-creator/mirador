// Crea, una sola vez, la llave con la que se firma Mirador para Android. Viene de Mitzi.
// Uso: npm run llave
//
// Android solo instala una actualización encima de otra si las dos están firmadas con la misma
// llave: así nadie más puede publicar «actualizaciones» de tu Mirador. La llave se guarda FUERA del
// repositorio (en ~/.mirador/) y nunca se sube a GitHub.
// HAZ UN RESPALDO de esa carpeta (una USB, tu nube): si la pierdes, ya no podrás publicar
// actualizaciones que se instalen encima de las anteriores.
import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { buscarJava, carpetaLlave, propiedadesLlave, win } from './entorno.mjs'

const jks = path.join(carpetaLlave, 'mirador-release.jks')
if (fs.existsSync(jks) || fs.existsSync(propiedadesLlave)) {
  console.log(`\nYa tienes una llave en ${carpetaLlave}. No se crea otra (cambiarla rompería las actualizaciones).\n`)
  process.exit(0)
}

fs.mkdirSync(carpetaLlave, { recursive: true })
// contraseña larga y al azar: solo la usan los scripts, queda guardada junto a la llave
const contrasena = crypto.randomBytes(24).toString('base64url')
const keytool = path.join(buscarJava(), 'bin', win ? 'keytool.exe' : 'keytool')
execFileSync(
  keytool,
  [
    '-genkeypair', '-keystore', jks, '-storetype', 'PKCS12', '-alias', 'mirador',
    '-keyalg', 'RSA', '-keysize', '4096', '-validity', '36500',
    '-storepass', contrasena, '-keypass', contrasena,
    '-dname', 'CN=Luis Angel Lopez, O=Mirador',
  ],
  { stdio: 'inherit' },
)
fs.writeFileSync(
  propiedadesLlave,
  [`storeFile=${jks.replace(/\\/g, '/')}`, `storePassword=${contrasena}`, 'keyAlias=mirador', `keyPassword=${contrasena}`, ''].join('\n'),
)

console.log(`
Llave creada en ${carpetaLlave}
  - mirador-release.jks   (la llave)
  - llave.properties      (su contraseña)

IMPORTANTE: copia esa carpeta a un lugar seguro (una USB o tu nube personal).
No la subas a GitHub ni se la pases a nadie. Si la pierdes, las próximas versiones
no se podrán instalar encima de las que ya tengan los demás.

La primera vez, la app de prueba que ya tienes en la tablet (firmada con otra llave) hay que
desinstalarla antes de instalar la nueva; después se vuelve a vincular sola por USB.
`)
