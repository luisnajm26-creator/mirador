// Copia las letras del panel a panel/public/fonts/ (se corre solo al instalar: npm install).
// Así la pantalla de inicio y el panel las cargan desde el primer instante, sin cambiar de letra
// a la mitad. Van con su licencia (OFL), que pide acompañar las copias con su texto.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const destino = path.join(raiz, 'panel', 'public', 'fonts')
fs.mkdirSync(destino, { recursive: true })

const letras = [
  { paquete: '@fontsource-variable/nunito', archivo: 'nunito-latin-wght-normal.woff2', nombre: 'nunito' },
  { paquete: '@fontsource-variable/outfit', archivo: 'outfit-latin-wght-normal.woff2', nombre: 'outfit' },
]
for (const { paquete, archivo, nombre } of letras) {
  const carpeta = path.join(raiz, 'node_modules', ...paquete.split('/'))
  fs.copyFileSync(path.join(carpeta, 'files', archivo), path.join(destino, `${nombre}.woff2`))
  fs.copyFileSync(path.join(carpeta, 'LICENSE'), path.join(destino, `${nombre}-OFL.txt`))
}
console.log('Letras copiadas a panel/public/fonts/')
