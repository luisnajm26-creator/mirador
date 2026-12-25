/**
 * Hace lo que dice un botón del deck. Todo corre como tu usuario (el agente no es administrador).
 * - app: `shell.openPath` abre .exe, accesos directos (.lnk) y carpetas como si les dieras doble clic;
 *   con argumentos se usa `spawn`, que solo sabe abrir .exe: de un acceso directo se saca su programa,
 *   y un .bat lo abre cmd.exe.
 * - web: solo direcciones http/https (nada de file: ni otras cosas raras).
 * - comando: lo corre cmd.exe; solo existen los comandos que escribiste tú en el editor de la PC.
 * - teclas, volumen y micrófono: el ayudante (C#).
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { shell } from 'electron'
import type { AccionDeck } from '../shared/protocolo.js'
import type { iniciarAyudante } from './ayudante.js'

/** Los argumentos van tal cual (el programa los parte, como al abrirlo desde Windows). */
async function abrirConArgumentos(ruta: string, argumentos: string) {
  let programa = ruta
  let cwd: string | undefined
  if (/\.lnk$/i.test(ruta)) {
    const acceso = shell.readShortcutLink(ruta)
    if (!acceso.target) throw new Error('Este acceso directo no acepta argumentos: elige el .exe del programa')
    programa = acceso.target
    argumentos = `${acceso.args ?? ''} ${argumentos}`.trim()
    if (acceso.cwd && fs.existsSync(acceso.cwd)) cwd = acceso.cwd
  }
  if (/\.(bat|cmd)$/i.test(programa)) {
    argumentos = `/d /s /c ""${programa}" ${argumentos}"`
    programa = 'cmd.exe'
  }
  try {
    await new Promise<void>((resolver, rechazar) => {
      const hijo = spawn(programa, [argumentos], { argv0: `"${programa}"`, cwd, detached: true, stdio: 'ignore', windowsVerbatimArguments: true })
      hijo.once('spawn', resolver)
      hijo.once('error', rechazar)
      hijo.unref()
    })
  } catch (e) {
    throw new Error(`No se pudo abrir ${programa} con argumentos: ${e instanceof Error ? e.message : e}`)
  }
}

export async function ejecutar(accion: AccionDeck, ayudante: ReturnType<typeof iniciarAyudante>) {
  switch (accion.tipo) {
    case 'app': {
      if (!accion.ruta) throw new Error('Falta elegir el programa')
      if (accion.argumentos?.trim()) return abrirConArgumentos(accion.ruta, accion.argumentos)
      const error = await shell.openPath(accion.ruta)
      if (error) throw new Error(error)
      return
    }
    case 'web': {
      const url = new URL(accion.url)
      if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Solo direcciones http o https')
      await shell.openExternal(url.href)
      return
    }
    case 'comando': {
      if (!accion.comando.trim()) throw new Error('El comando está vacío')
      // /d: sin AutoRun; /s /c: tal cual lo escribiste. Sin ventana, salvo que lo pidas
      const hijo = spawn('cmd.exe', ['/d', '/s', '/c', accion.comando], {
        detached: !!accion.ventana,
        stdio: 'ignore',
        windowsHide: !accion.ventana,
        windowsVerbatimArguments: true,
      })
      await new Promise<void>((resolver, rechazar) => {
        hijo.once('spawn', resolver)
        hijo.once('error', e => rechazar(new Error(`No se pudo correr: ${e.message}`)))
      })
      hijo.unref()
      return
    }
    case 'atajo':
      return ayudante.teclas(accion.teclas)
    case 'volumen':
      return ayudante.volumen(accion.accion)
    case 'microfono':
      return ayudante.microfono()
  }
}
