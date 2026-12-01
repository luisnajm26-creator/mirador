/**
 * Hace lo que dice un botón del deck. Todo corre como tu usuario (el agente no es administrador).
 * - app: `shell.openPath` abre .exe, accesos directos (.lnk) y carpetas como si les dieras doble clic;
 *   con argumentos se usa `spawn`.
 * - web: solo direcciones http/https (nada de file: ni otras cosas raras).
 * - comando: lo corre cmd.exe; solo existen los comandos que escribiste tú en el editor de la PC.
 * - teclas, volumen y micrófono: el ayudante (C#).
 */
import { spawn } from 'node:child_process'
import { shell } from 'electron'
import type { AccionDeck } from '../shared/protocolo.js'
import type { iniciarAyudante } from './ayudante.js'

/** Parte «--flag "con espacios" otro» en argumentos, respetando las comillas. */
function partirArgumentos(texto: string) {
  return (texto.match(/"[^"]*"|\S+/g) ?? []).map(a => a.replace(/^"|"$/g, ''))
}

export async function ejecutar(accion: AccionDeck, ayudante: ReturnType<typeof iniciarAyudante>) {
  switch (accion.tipo) {
    case 'app': {
      if (!accion.ruta) throw new Error('Falta elegir el programa')
      if (accion.argumentos?.trim()) {
        const hijo = spawn(accion.ruta, partirArgumentos(accion.argumentos), { detached: true, stdio: 'ignore' })
        await new Promise<void>((resolver, rechazar) => {
          hijo.once('spawn', resolver)
          hijo.once('error', e => rechazar(new Error(`No se pudo abrir: ${e.message}`)))
        })
        hijo.unref()
        return
      }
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
