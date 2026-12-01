// Captura el panel en una ventana real de Electron puesta fuera de la pantalla, para revisar el
// diseño en tamaño de tablet (horizontal y vertical) sin depender de nada más.
// Uso (con `npm run dev` abierto):   npx electron scripts/capturas.mjs
// Variables opcionales: URL (http://localhost:5173), CARPETA (capturas), ESPERA_MS (9000).
// Deja horizontal.png y vertical.png (área útil de la MatePad 11.5: 1173×768 y 768×1173).
//
// Lecciones (las dos costaron un rato):
// - La URL no puede ir como argumento: Chromium la toma como suya y Electron se cierra sin decir nada.
// - Fuera de la pantalla, Windows da la ventana por tapada y deja de dibujarla (capturePage
//   falla con UnknownVizError). Se apaga ese cálculo, igual que en gif-hoja.mjs de Mitzi.
import { app, BrowserWindow, nativeTheme } from 'electron'
import fs from 'node:fs'
import path from 'node:path'

app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')
// TEMA=light o TEMA=dark (si no, el de Windows)
if (process.env.TEMA) nativeTheme.themeSource = process.env.TEMA

const url = process.env.URL || 'http://localhost:5173'
const carpeta = path.resolve(process.env.CARPETA || 'capturas')
const ESPERA_MS = Number(process.env.ESPERA_MS || 9000)
const PAGINAS = Number(process.env.PAGINAS || 3)
// TAMANO=1180x760: una sola captura de ese tamaño (por ejemplo, la ventana del editor del deck)
const tamanos = process.env.TAMANO ? { ventana: process.env.TAMANO.split('x').map(Number) } : { horizontal: [1173, 768], vertical: [768, 1173] }

// sin esto, al cerrar la primera ventana Electron da por terminada la app
app.on('window-all-closed', () => {})

app.whenReady().then(async () => {
  try {
    fs.mkdirSync(carpeta, { recursive: true })
    for (const [nombre, [w, h]] of Object.entries(tamanos)) {
      const ventana = new BrowserWindow({
        x: -w - 400,
        y: 0,
        width: w,
        height: h,
        useContentSize: true,
        show: true,
        frame: false,
        skipTaskbar: true,
        focusable: false,
        webPreferences: { backgroundThrottling: false },
      })
      await ventana.loadURL(url)
      await new Promise(r => setTimeout(r, ESPERA_MS))
      // JS="...": algo que hacer antes de capturar (por ejemplo, abrir un botón en el editor)
      if (process.env.JS) {
        await ventana.webContents.executeJavaScript(process.env.JS)
        await new Promise(r => setTimeout(r, 1200))
      }
      // FORMATO=jpg: más liviano (para el README)
      const jpg = process.env.FORMATO === 'jpg'
      const guardar = async sufijo => {
        const archivo = path.join(carpeta, `${nombre}${sufijo}.${jpg ? 'jpg' : 'png'}`)
        const imagen = await ventana.webContents.capturePage()
        fs.writeFileSync(archivo, jpg ? imagen.toJPEG(86) : imagen.toPNG())
        console.log(archivo)
      }
      await guardar('')
      // las demás páginas: flecha derecha (el paginador la escucha)
      for (let pagina = 2; pagina <= PAGINAS; pagina++) {
        ventana.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Right' })
        await new Promise(r => setTimeout(r, 2500))
        await guardar(`-${pagina}`)
      }
      ventana.destroy()
    }
  } catch (e) {
    console.error('No se pudo capturar:', e)
  }
  app.quit()
})
