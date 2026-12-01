/**
 * Abre el ayudante (C#, sin administrador) como proceso hijo y habla con él por su entrada y
 * salida estándar, una línea JSON por mensaje. Si se cae, lo vuelve a abrir.
 * Fase 3: música, portada, espectro y controles.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { BANDAS, ESPECTRO, type AccionMusica, type Musica } from '../shared/protocolo.js'

export interface EventosAyudante {
  musica(m: Musica): void
  portada(p: { id: string; mime: string; datos: string }): void
  /** ya armado en el formato binario del protocolo (131 bytes) */
  espectro(cuadro: Buffer): void
}

export function iniciarAyudante(raiz: string, eventos: EventosAyudante) {
  const exe = path.join(raiz, 'dist-ayudante', 'MiradorAyudante.exe')
  let hijo: ChildProcess | null = null
  let cerrando = false
  let espectroActivo = false

  const enviar = (m: object) => {
    if (hijo?.stdin?.writable) hijo.stdin.write(JSON.stringify(m) + '\n')
  }

  function abrir() {
    if (cerrando || !fs.existsSync(exe)) return
    hijo = spawn(exe, [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    readline.createInterface({ input: hijo.stdout! }).on('line', linea => {
      let m: { tipo?: string; [k: string]: unknown }
      try {
        m = JSON.parse(linea)
      } catch {
        return
      }
      if (m.tipo === 'musica') {
        const { tipo: _tipo, ...datos } = m
        eventos.musica(datos as unknown as Musica)
      } else if (m.tipo === 'portada') {
        eventos.portada(m as unknown as { id: string; mime: string; datos: string })
      } else if (m.tipo === 'espectro') {
        const izquierda = Buffer.from(String(m.izquierda), 'base64')
        const derecha = Buffer.from(String(m.derecha), 'base64')
        const nivel = m.nivel as [number, number]
        if (izquierda.length !== BANDAS || derecha.length !== BANDAS) return
        const cuadro = Buffer.alloc(1 + 2 * BANDAS + 2)
        cuadro[0] = ESPECTRO
        izquierda.copy(cuadro, 1)
        derecha.copy(cuadro, 1 + BANDAS)
        cuadro[1 + 2 * BANDAS] = nivel[0]
        cuadro[2 + 2 * BANDAS] = nivel[1]
        eventos.espectro(cuadro)
      }
    })
    hijo.stderr!.on('data', d => console.warn('[ayudante]', String(d).trim()))
    hijo.on('exit', () => {
      hijo = null
      if (!cerrando) setTimeout(abrir, 3000)
    })
    // al volver a abrirse, recupera el estado del espectro
    if (espectroActivo) enviar({ tipo: 'espectro', activo: true })
  }
  abrir()

  return {
    disponible: () => fs.existsSync(exe),
    controlar(accion: AccionMusica, posicion?: number) {
      enviar({ tipo: 'control', accion, posicion })
    },
    /** El espectro solo se calcula mientras hay paneles mirando. */
    espectro(activo: boolean) {
      if (activo === espectroActivo) return
      espectroActivo = activo
      enviar({ tipo: 'espectro', activo })
    },
    cerrar() {
      cerrando = true
      hijo?.stdin?.end()
      setTimeout(() => hijo?.kill(), 1000)
    },
  }
}
