// Prepara una versión de Mirador para GitHub Releases. Viene de Mitzi.
//   1. el instalador de Windows   release/Mirador-Setup-x.y.z.exe
//   2. el APK firmado             release/Mirador-x.y.z.apk
//   3. SHA256SUMS.txt             la huella de cada archivo, para comprobar que no cambió
//
// Uso:
//   npm version minor --no-git-tag-version   sube el número (patch = arreglos, minor = novedades)
//   docs/versiones/x.y.z.md                   las novedades de esa versión (opcional)
//   npm run publicar                          arma los archivos en release/
//   npm run publicar -- --subir               además crea la versión en GitHub (queda pública) con `gh`
import { execSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { propiedadesLlave, raiz, version } from './entorno.mjs'

const correr = cmd => execSync(cmd, { stdio: 'inherit', cwd: raiz })
const v = version()
const carpeta = path.join(raiz, 'release')

if (!fs.existsSync(propiedadesLlave)) {
  console.error('\nFalta tu llave de firma de Android. Créala una sola vez con:  npm run llave\n')
  process.exit(1)
}

correr('npm test')
correr('npm run instalador')
correr('node scripts/android.mjs --release')

const archivos = [`Mirador-Setup-${v}.exe`, `Mirador-${v}.apk`]
for (const f of archivos) if (!fs.existsSync(path.join(carpeta, f))) throw new Error(`No se generó ${f}`)
const huellas = archivos.map(f => `${crypto.createHash('sha256').update(fs.readFileSync(path.join(carpeta, f))).digest('hex')}  ${f}`)
fs.writeFileSync(path.join(carpeta, 'SHA256SUMS.txt'), huellas.join('\n') + '\n')

console.log(`\nVersión ${v} lista en release/:\n  ${[...archivos, 'SHA256SUMS.txt'].join('\n  ')}\n`)

const adjuntos = [...archivos, 'SHA256SUMS.txt'].map(f => `"release/${f}"`).join(' ')
// novedades escritas a mano; si no hay, las arma GitHub con los commits
const notas = path.join(raiz, 'docs', 'versiones', `${v}.md`)
const notasArg = fs.existsSync(notas) ? `--notes-file "${path.relative(raiz, notas)}"` : '--generate-notes'
const comando = `gh release create v${v} ${adjuntos} --title "Mirador ${v}" ${notasArg}`
if (process.argv.includes('--subir')) {
  correr(comando)
  console.log('\nPublicada en GitHub.\n')
} else {
  console.log(`Para publicarla (queda pública en GitHub):\n  npm run publicar -- --subir\no a mano:\n  ${comando}\n`)
}
