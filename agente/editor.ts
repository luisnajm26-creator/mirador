/**
 * La ventana «Editar el deck» (en la PC). Carga el panel compilado que sirve el agente, en modo
 * editor (#editor), con un puente (preload.cts) para leer y guardar el deck, elegir programas y
 * probar botones.
 *
 * Cuidado con este puente: puede guardar comandos que la PC ejecuta. Por eso:
 * - cada llamada se acepta solo si viene de la página del agente (http://localhost:47200),
 * - la ventana no puede navegar a ninguna otra parte ni abrir ventanas nuevas,
 * - aislamiento de contexto y sandbox encendidos.
 */
import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { PUERTO, type BotonDeck } from '../shared/protocolo.js'
import type { iniciarAyudante } from './ayudante.js'
import { appsAbiertas, planesDeEnergia } from './modos.js'
import { normalizarDeck, type iniciarDeck } from './deck.js'

const ORIGEN = `http://localhost:${PUERTO}`

export function prepararEditor(opciones: {
  raiz: string
  deck: ReturnType<typeof iniciarDeck>
  ayudante: ReturnType<typeof iniciarAyudante>
  alGuardar: () => void
  /** «Probar» un botón: lo mismo que tocarlo en la tablet (un modo se enciende o se apaga) */
  probar: (boton: BotonDeck) => Promise<void>
  /** las carpetas donde la tablet puede darle órdenes a Claude */
  ordenes: { carpetas: () => string[]; cambiar: (carpetas: string[]) => void }
  /** la conexión con OBS (sin la contraseña: solo si hay una) y guardarla */
  obs: {
    leer: () => { activo: boolean; puerto: number; hayContrasena: boolean; automatica: boolean; estado: unknown }
    guardar: (c: { activo: boolean; puerto: number; contrasena?: string | null; automatica: boolean }) => void
  }
  /** la conexión con Metrolist (sin la llave: solo si hay una) y guardarla */
  metrolist: {
    leer: () => { activo: boolean; puerto: number; hayLlave: boolean; estado: unknown }
    guardar: (c: { activo: boolean; puerto: number; llave?: string }) => Promise<void>
  }
  /** la conexión con Discord (sin el secreto: solo si hay uno) y guardarla */
  discord: {
    leer: () => { activo: boolean; id: string; haySecreto: boolean; estado: unknown }
    guardar: (c: { activo: boolean; id: string; secreto?: string; autorizar: boolean }) => void
  }
}) {
  let ventana: BrowserWindow | null = null

  const deConfianza = (e: IpcMainInvokeEvent) => {
    const url = e.senderFrame?.url ?? ''
    if (!url.startsWith(ORIGEN + '/')) throw new Error('Pedido de una página que no es el editor')
  }
  const manejar = <T>(canal: string, fn: (e: IpcMainInvokeEvent, ...args: never[]) => T) =>
    ipcMain.handle(canal, (e, ...args) => {
      deConfianza(e)
      return fn(e, ...(args as never[]))
    })

  manejar('deck:leer', () => opciones.deck.actual())
  manejar('deck:guardar', (_e, deck: unknown) => {
    const limpio = normalizarDeck(deck)
    if (!limpio) throw new Error('Deck inválido')
    opciones.deck.guardar(limpio)
    opciones.alGuardar()
    return true
  })
  manejar('deck:probar', async (_e, boton: unknown) => {
    // la misma revisión que al guardar: se prueba exactamente lo que se guardaría
    const limpio = normalizarDeck({ paginas: [{ botones: [boton] }] })?.paginas[0].botones[0]
    if (!limpio) return { ok: false, error: 'Botón inválido' }
    try {
      await opciones.probar(limpio)
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  })
  // para armar un modo: las salidas de audio, los planes de energía y las apps abiertas ahora
  manejar('deck:sistema', async () => {
    const [sistema, planes, apps] = await Promise.all([
      opciones.ayudante.sistema().catch(() => null),
      planesDeEnergia().catch(() => []),
      appsAbiertas(),
    ])
    return { salidas: sistema?.salidas ?? [], brillo: sistema?.brillo ?? null, volumen: sistema?.volumen ?? null, planes, apps }
  })
  manejar('ordenes:leer', () => opciones.ordenes.carpetas())
  // la carpeta se elige en la ventana de Windows: la página nunca manda una ruta
  manejar('ordenes:agregar', async () => {
    const r = await dialog.showOpenDialog(ventana!, { title: 'Elige una carpeta donde Claude pueda trabajar', properties: ['openDirectory'] })
    if (!r.canceled) opciones.ordenes.cambiar([...new Set([...opciones.ordenes.carpetas(), r.filePaths[0]])])
    return opciones.ordenes.carpetas()
  })
  manejar('ordenes:quitar', (_e, carpeta: unknown) => {
    opciones.ordenes.cambiar(opciones.ordenes.carpetas().filter(c => c !== carpeta))
    return opciones.ordenes.carpetas()
  })
  manejar('obs:leer', () => opciones.obs.leer())
  manejar('obs:guardar', (_e, c: { activo: unknown; puerto: unknown; contrasena?: unknown; automatica: unknown }) => {
    const puerto = Number(c?.puerto)
    if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) throw new Error('Puerto inválido')
    opciones.obs.guardar({
      activo: c.activo === true,
      puerto,
      // undefined: no cambiar la que había; null o «»: sin contraseña
      contrasena: c.contrasena === undefined ? undefined : typeof c.contrasena === 'string' && c.contrasena ? c.contrasena.slice(0, 200) : null,
      automatica: c.automatica !== false,
    })
    return opciones.obs.leer()
  })
  manejar('metrolist:leer', () => opciones.metrolist.leer())
  manejar('metrolist:guardar', async (_e, c: { activo: unknown; puerto: unknown; llave?: unknown }) => {
    const puerto = Number(c?.puerto)
    if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) throw new Error('Puerto inválido')
    // sin llave: no cambiar la que había
    await opciones.metrolist.guardar({ activo: c.activo === true, puerto, llave: typeof c.llave === 'string' && c.llave.trim() ? c.llave.trim().slice(0, 200) : undefined })
    return opciones.metrolist.leer()
  })
  manejar('discord:leer', () => opciones.discord.leer())
  manejar('discord:guardar', (_e, c: { activo: unknown; id: unknown; secreto?: unknown; autorizar?: unknown }) => {
    const id = String(c?.id ?? '').trim()
    if (id && !/^\d{15,25}$/.test(id)) throw new Error('El ID de la aplicación son solo números')
    opciones.discord.guardar({
      activo: c.activo === true,
      id,
      // undefined: no cambiar el que había
      secreto: typeof c.secreto === 'string' && c.secreto ? c.secreto.trim().slice(0, 200) : undefined,
      autorizar: c.autorizar === true,
    })
    return opciones.discord.leer()
  })
  manejar('deck:elegir-programa', async () => {
    const r = await dialog.showOpenDialog(ventana!, {
      title: 'Elige un programa o acceso directo',
      // los accesos directos del menú Inicio funcionan mejor para apps de la Tienda de Windows
      defaultPath: path.join(process.env.APPDATA ?? '', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
      filters: [
        { name: 'Programas y accesos directos', extensions: ['exe', 'lnk', 'url', 'bat', 'cmd'] },
        { name: 'Todo', extensions: ['*'] },
      ],
      properties: ['openFile', 'dontAddToRecent'],
    })
    return r.canceled ? null : r.filePaths[0]
  })
  manejar('deck:elegir-imagen', async () => {
    const r = await dialog.showOpenDialog(ventana!, {
      title: 'Elige una imagen para el botón',
      filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
      properties: ['openFile'],
    })
    if (r.canceled) return null
    const archivo = r.filePaths[0]
    if (fs.statSync(archivo).size > 2 * 1024 * 1024) throw new Error('La imagen pesa más de 2 MB')
    const ext = path.extname(archivo).slice(1).toLowerCase().replace('jpg', 'jpeg')
    return `data:image/${ext};base64,${fs.readFileSync(archivo).toString('base64')}`
  })
  manejar('deck:icono', (_e, ruta: string) => opciones.ayudante.icono(String(ruta)))

  return {
    abrir() {
      if (ventana) {
        ventana.show()
        ventana.focus()
        return
      }
      ventana = new BrowserWindow({
        width: 1180,
        height: 760,
        minWidth: 900,
        minHeight: 600,
        title: 'Mirador · Deck',
        icon: path.join(opciones.raiz, 'resources', 'icono.png'),
        backgroundColor: '#e7e9ee',
        autoHideMenuBar: true,
        webPreferences: {
          preload: path.join(opciones.raiz, 'dist-agente', 'agente', 'preload.cjs'),
          contextIsolation: true,
          sandbox: true,
          nodeIntegration: false,
        },
      })
      // nada de navegar fuera ni abrir ventanas nuevas
      ventana.webContents.on('will-navigate', e => e.preventDefault())
      ventana.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      ventana.on('closed', () => (ventana = null))
      void ventana.loadURL(`${ORIGEN}/#editor`)
      // para revisar el editor sin mirarlo (desarrollo): MIRADOR_CAPTURA=<archivo.png>
      const captura = process.env.MIRADOR_CAPTURA
      if (captura)
        ventana.webContents.once('did-finish-load', () =>
          setTimeout(async () => fs.writeFileSync(captura, (await ventana!.webContents.capturePage()).toPNG()), 3000),
        )
    },
  }
}
