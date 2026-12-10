/**
 * La pantalla de la PC en la tablet (prueba, como Spacedesk). FFmpeg captura el monitor con la
 * gráfica (Desktop Duplication: `ddagrab`) y lo comprime en H.264 con el codificador de AMD (AMF);
 * aquí el chorro se corta en cuadros y se entregan uno por uno.
 * - Cada cuadro empieza con un AUD (00 00 00 01 09): un cuadro termina donde empieza el siguiente.
 *   Por eso cada uno sale cuando llega el que sigue (1/60 s más de retraso).
 * - Un cuadro clave (IDR, con su SPS) por segundo: si la tablet se atrasa o entra tarde, espera el
 *   próximo y sigue desde ahí (un video H.264 no se puede retomar desde un cuadro cualquiera).
 * - FFmpeg solo corre mientras algún panel quiere ver la pantalla.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import type { AjustesPantalla } from '../shared/protocolo.js'

const AUD = Buffer.from([0, 0, 0, 1, 9])

/**
 * Un programa instalado con winget (su carpeta no está en el PATH del agente hasta reiniciar
 * sesión): <paquete>*\<versión>\<ruta>. null si no está.
 */
export function deWinget(paquete: string, ...ruta: string[]) {
  const paquetes = path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet', 'Packages')
  try {
    for (const p of fs.readdirSync(paquetes).filter(n => n.startsWith(paquete))) {
      for (const version of fs.readdirSync(path.join(paquetes, p))) {
        const exe = path.join(paquetes, p, version, ...ruta)
        if (fs.existsSync(exe)) return exe
      }
    }
  } catch {
    // sin winget
  }
  return null
}

const encontrarFfmpeg = () => process.env.MIRADOR_FFMPEG || deWinget('Gyan.FFmpeg', 'bin', 'ffmpeg.exe') || 'ffmpeg'

/** Las resoluciones que ofrece Virtual Display Driver (en su archivo de ajustes); ninguna si no está. */
export function resolucionesVirtuales() {
  try {
    const xml = fs.readFileSync('C:\\VirtualDisplayDriver\\vdd_settings.xml', 'utf8')
    return [...new Set([...xml.matchAll(/<width>(\d+)<\/width>\s*<height>(\d+)<\/height>/g)].map(m => `${m[1]}x${m[2]}`))]
  } catch {
    return []
  }
}

/** Si el cuadro trae una porción IDR (tipo 5): desde ahí se puede empezar a ver. */
export function esClave(cuadro: Buffer) {
  for (let i = 0; i + 3 < cuadro.length; i++) if (cuadro[i] === 0 && cuadro[i + 1] === 0 && cuadro[i + 2] === 1 && (cuadro[i + 3] & 31) === 5) return true
  return false
}

/**
 * `monitorVirtual`: conecta o desconecta el monitor de Virtual Display Driver (lo hace el ayudante)
 * y dice si quedó conectado. Solo está conectado mientras alguien ve la pantalla ampliada:
 * desconectado no gasta nada. Al duplicar, o si no está instalado, se captura el monitor principal.
 * shortcut: el virtual se captura como el segundo de DXGI (output_idx=1 en esta PC); con dos
 * monitores de verdad más el virtual habría que elegir por nombre. MIRADOR_PANTALLA=<número> fuerza uno.
 */
export function iniciarPantalla(alCuadro: (cuadro: Buffer, clave: boolean) => void, monitorVirtual: (si: boolean, resolucion: string | null) => Promise<boolean>) {
  let hijo: ChildProcess | null = null
  let pedido: AjustesPantalla | null = null
  let virtual = false
  // los cambios van uno por uno: conectar el monitor tarda y mientras se puede pedir otra cosa
  let cola = Promise.resolve()

  function cerrar() {
    const proceso = hijo
    hijo = null
    proceso?.kill()
  }

  function abrir(ajustes: AjustesPantalla) {
    const { fps, mbits } = ajustes
    const exe = encontrarFfmpeg()
    // prettier-ignore
    const argumentos = [
      '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', `ddagrab=output_idx=${Number(process.env.MIRADOR_PANTALLA ?? (virtual ? 1 : 0))}:framerate=${fps}`,
      // shortcut: los cuadros pasan por la memoria normal antes de comprimir (con las dos gráficas de
      // esta PC, AMF rechazaba los de ddagrab directo: «SubmitInput() failed with error 18»); cuesta
      // CPU. Para quitarlo: crear el codificador en la misma gráfica que el monitor
      '-vf', 'hwdownload,format=bgra,format=nv12',
      '-c:v', 'h264_amf', '-usage', 'ultralowlatency', '-quality', 'speed', '-rc', 'cbr', '-b:v', `${mbits}M`, '-bf', '0',
      // AMF en «ultralowlatency» no hace caso de -g: el cuadro clave de cada segundo se fuerza
      '-force_key_frames', 'expr:gte(t,n_forced*1)', '-forced_idr', '1', '-header_spacing', String(fps), '-aud', '1', '-async_depth', '1',
      '-flush_packets', '1', '-f', 'h264', '-',
    ]
    const proceso = spawn(exe, argumentos, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    hijo = proceso
    let resto: Buffer = Buffer.alloc(0)
    proceso.stdout!.on('data', (d: Buffer) => {
      resto = resto.length ? Buffer.concat([resto, d]) : d
      let inicio = resto.indexOf(AUD)
      if (inicio < 0) return
      let siguiente: number
      while ((siguiente = resto.indexOf(AUD, inicio + AUD.length)) >= 0) {
        const cuadro = resto.subarray(inicio, siguiente)
        alCuadro(cuadro, esClave(cuadro))
        inicio = siguiente
      }
      resto = resto.subarray(inicio)
    })
    proceso.stderr!.on('data', d => console.warn('[ffmpeg]', String(d).trim()))
    proceso.on('error', e => console.warn(`Pantalla: no se pudo abrir FFmpeg (${exe}): ${e.message}`))
    proceso.on('exit', codigo => {
      // lo cerramos nosotros (otros ajustes, o ya nadie mira)
      if (hijo !== proceso) return
      hijo = null
      console.warn(`Pantalla: FFmpeg terminó (código ${codigo}); se vuelve a abrir en 3 s`)
      setTimeout(() => pedido === ajustes && !hijo && abrir(ajustes), 3000)
    })
  }

  return {
    /** Con qué ajustes mandar la pantalla; null: ya nadie la mira. */
    activar(ajustes: AjustesPantalla | null) {
      // se llama por cualquier cambio en los paneles: solo importa si cambió lo pedido
      if (JSON.stringify(ajustes) === JSON.stringify(pedido)) return cola
      pedido = ajustes
      cola = cola
        .then(async () => {
          if (pedido !== ajustes) return
          cerrar()
          // primero el monitor y después FFmpeg
          const ampliar = ajustes?.modo === 'ampliar'
          const conectado = await monitorVirtual(ampliar, ajustes?.resolucion ?? null)
          virtual = ampliar && conectado
          if (ajustes && pedido === ajustes) abrir(ajustes)
        })
        .catch(e => console.warn('Pantalla:', e))
      return cola
    },
  }
}
