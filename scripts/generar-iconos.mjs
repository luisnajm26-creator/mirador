// Genera los íconos de Mirador a partir de los SVG de resources/ (igual que en Mitzi):
//   icono-fondo.svg + icono-frente.svg   las dos capas del ícono adaptable de Android
//   bandeja.svg                          el ícono de la bandeja de Windows
// El ícono completo (panel/public/icono.svg, la pestaña del navegador) junta las dos capas.
// Uso: npm run iconos
import { app, BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const leer = nombre => fs.readFileSync(path.join(raiz, 'resources', nombre), 'utf8')
const fondo = leer('icono-fondo.svg')
const frente = leer('icono-frente.svg')
const bandeja = leer('bandeja.svg')

/** Lo de adentro de un <svg> (sus capas, sin la etiqueta de afuera). */
const adentro = svg => svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
// ícono completo: las dos capas recortadas como las muestra Android (sin el margen de 18 dp)
const completo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="14 14 80 80">
  <defs><clipPath id="borde"><rect x="14" y="14" width="80" height="80" rx="18"/></clipPath></defs>
  <g clip-path="url(#borde)">${adentro(fondo)}${adentro(frente)}</g>
</svg>
`

/** Dibuja un SVG a `px` píxeles con Chromium y devuelve el PNG. */
async function dibujar(ventana, svg, px, redondo = false) {
  const html = `<!doctype html><html><body style="margin:0;background:transparent">
    <img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width="${px}" height="${px}"
      style="display:block;${redondo ? 'border-radius:50%' : ''}"></body></html>`
  ventana.setContentSize(px, px)
  await ventana.loadURL(`data:text/html;base64,${Buffer.from(html).toString('base64')}`)
  await new Promise(r => setTimeout(r, 120))
  const imagen = await ventana.webContents.capturePage({ x: 0, y: 0, width: px, height: px })
  return imagen.resize({ width: px, height: px, quality: 'best' }).toPNG()
}

app.whenReady().then(async () => {
  const ventana = new BrowserWindow({ show: false, frame: false, transparent: true, useContentSize: true, webPreferences: { offscreen: true } })
  const escribir = (archivo, datos) => {
    fs.mkdirSync(path.dirname(archivo), { recursive: true })
    fs.writeFileSync(archivo, datos)
  }

  escribir(path.join(raiz, 'panel', 'public', 'icono.svg'), completo)

  // bandeja: 16 px y @2x/@3x para pantallas con escala (Electron elige solo)
  escribir(path.join(raiz, 'resources', 'bandeja.png'), await dibujar(ventana, bandeja, 16))
  escribir(path.join(raiz, 'resources', 'bandeja@2x.png'), await dibujar(ventana, bandeja, 32))
  escribir(path.join(raiz, 'resources', 'bandeja@3x.png'), await dibujar(ventana, bandeja, 48))
  escribir(path.join(raiz, 'resources', 'icono.png'), await dibujar(ventana, completo, 512))

  // Android: ícono clásico (48 dp) y las dos capas del adaptable (108 dp), si ya existe android/
  const res = path.join(raiz, 'android', 'app', 'src', 'main', 'res')
  if (fs.existsSync(res)) {
    const densidades = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
    for (const [nombre, escala] of Object.entries(densidades)) {
      const dir = path.join(res, `mipmap-${nombre}`)
      escribir(path.join(dir, 'ic_launcher.png'), await dibujar(ventana, completo, 48 * escala))
      escribir(path.join(dir, 'ic_launcher_round.png'), await dibujar(ventana, completo, 48 * escala, true))
      escribir(path.join(dir, 'ic_launcher_foreground.png'), await dibujar(ventana, frente, 108 * escala))
      escribir(path.join(dir, 'ic_launcher_background.png'), await dibujar(ventana, fondo, 108 * escala))
    }
  }
  console.log('Íconos generados')
  app.quit()
})
