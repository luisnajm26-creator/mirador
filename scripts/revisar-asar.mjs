// Después de armar el instalador: revisa que app.asar lleve todos los paquetes de npm que importa
// el agente. Los «files» de package.json dejan fuera node_modules (el panel ya va empaquetado por
// Vite) y se agregan a mano solo los del agente; si alguien agrega un import y no lo suma ahí, la
// app instalada se rompe al abrir (pasó con qrcode-generator: «ERR_MODULE_NOT_FOUND»).
import asar from '@electron/asar'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const archivoAsar = path.join(raiz, 'release', 'win-unpacked', 'resources', 'app.asar')
const contenido = new Set(asar.listPackage(archivoAsar, { isPack: false }).map(r => r.replace(/\\/g, '/')))

// los imports «sueltos» (no relativos, no node:, no electron) del agente ya compilado
const paquetes = new Set()
const revisar = carpeta => {
  for (const e of fs.readdirSync(carpeta, { withFileTypes: true })) {
    const ruta = path.join(carpeta, e.name)
    if (e.isDirectory()) revisar(ruta)
    else if (/\.(c|m)?js$/.test(e.name)) {
      for (const m of fs.readFileSync(ruta, 'utf8').matchAll(/(?:from\s+|import\(\s*|require\(\s*)['"]([^'".][^'"]*)['"]/g)) {
        const nombre = m[1].startsWith('@') ? m[1].split('/').slice(0, 2).join('/') : m[1].split('/')[0]
        if (!nombre.startsWith('node:') && nombre !== 'electron') paquetes.add(nombre)
      }
    }
  }
}
revisar(path.join(raiz, 'dist-agente'))

const faltan = [...paquetes].filter(p => !contenido.has(`/node_modules/${p}/package.json`))
if (faltan.length) {
  console.error(`\nAl instalador le faltan paquetes que usa el agente: ${faltan.join(', ')}`)
  console.error('Agrégalos a "build.files" en package.json (como "node_modules/<paquete>/**/*").\n')
  process.exit(1)
}
console.log(`app.asar lleva los paquetes del agente: ${[...paquetes].sort().join(', ')}`)
