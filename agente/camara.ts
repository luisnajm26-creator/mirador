/**
 * La tablet como cámara de la PC. scrcpy (de winget) abre la cámara de la tablet por el cable y la
 * muestra en una ventana; OBS captura esa ventana y, con su cámara virtual, Windows la ve como una
 * cámara más (Discord, Meet, Zoom). Mirador abre y cierra scrcpy y enciende la cámara virtual.
 *
 * - scrcpy trae su propio adb: se le pasa el del Android SDK (variable ADB), si no los dos
 *   servidores de adb se cerrarían uno al otro y la tablet perdería el USB.
 * - La ventana tiene que quedar abierta (puede quedar detrás de otras, no minimizada): de ahí la
 *   toma OBS.
 * - Sigue encendida aunque la tablet pierda la conexión con Mirador un momento (una llamada no se
 *   corta por eso): se apaga desde la tablet, al cerrar la ventana o al desconectar el cable.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import type { EstadoCamara, LadoCamara } from '../shared/protocolo.js'
import { deWinget } from './pantalla.js'

/** El título lo busca OBS para capturar la ventana: no cambiarlo sin cambiar la guía (docs/obs.md). */
export const TITULO = 'Mirador - camara'

const ARGUMENTOS = [
  '--video-source=camera',
  // la más grande en 16:9 hasta 1920 de ancho (la de la tablet es 4:3 y se vería con franjas)
  '--camera-ar=16:9',
  '--max-size=1920',
  '--camera-fps=30',
  '--no-audio',
  `--window-title=${TITULO}`,
  '--window-width=480',
]

export function iniciarCamara(opciones: {
  /** el adb del Android SDK (null: el que traiga scrcpy) */
  adb: string | null
  /** la serie USB de la tablet con ese modelo, si está conectada por cable */
  serie: (modelo: string) => string | null
  /** encender o apagar la cámara virtual de OBS; el motivo si no se pudo */
  camaraVirtual: (si: boolean) => Promise<string | null>
  alCambiar: (e: EstadoCamara) => void
  /** solo para las pruebas: qué correr en vez de scrcpy */
  comando?: string[]
}) {
  let proceso: ChildProcess | null = null
  let estado: EstadoCamara = { activa: false, lado: 'frontal', virtual: false, aviso: null }
  const cambiar = (c: Partial<EstadoCamara>) => opciones.alCambiar((estado = { ...estado, ...c }))

  const matar = (p: ChildProcess) => {
    // scrcpy deja su adb corriendo como hijo: se cierra el árbol entero
    if (process.platform === 'win32' && p.pid) spawnSync('taskkill', ['/T', '/F', '/PID', String(p.pid)], { windowsHide: true })
    else p.kill()
  }

  async function encender(modelo: string, lado: LadoCamara) {
    const serie = opciones.serie(modelo)
    // shortcut: solo por cable (usb.ts no sigue las tablets del adb inalámbrico); agregarlo si se pide
    if (!serie) return cambiar({ activa: false, virtual: false, aviso: 'Conecta la tablet por cable: la cámara va por USB.' })
    const anterior = proceso
    proceso = null
    if (anterior) matar(anterior)

    const [programa, ...antes] = opciones.comando ?? [deWinget('Genymobile.scrcpy', 'scrcpy.exe') ?? 'scrcpy']
    const p = spawn(programa, [...antes, '-s', serie, ...ARGUMENTOS, `--camera-facing=${lado === 'frontal' ? 'front' : 'back'}`], {
      env: opciones.adb ? { ...process.env, ADB: opciones.adb } : process.env,
    })
    proceso = p
    let errores = ''
    p.stderr?.on('data', d => (errores = (errores + d).slice(-400)))
    p.stdout?.resume()
    p.on('error', e => (errores = `No se pudo abrir scrcpy (instálalo con winget install Genymobile.scrcpy): ${e.message}`))
    p.on('close', () => {
      if (proceso !== p) return // la apagaste o cambiaste de lado
      proceso = null
      const error = errores.match(/ERROR: (.+)/g)?.pop()?.replace('ERROR: ', '')
      void apagarVirtual(error ? `scrcpy se cerró: ${error.slice(0, 200)}` : null)
    })

    cambiar({ activa: true, lado, aviso: null })
    if (estado.virtual) return // ya estaba encendida (solo cambió de lado)
    const motivo = await opciones.camaraVirtual(true)
    if (proceso !== p) return
    const porque = motivo === 'Sin configurar' ? 'conéctalo en Editar el deck… → OBS' : motivo
    cambiar({ virtual: !motivo, aviso: motivo && `La imagen solo está en la ventana de la PC: para que Discord la vea falta OBS. ${porque}.` })
  }

  async function apagarVirtual(aviso: string | null) {
    cambiar({ activa: false, virtual: false, aviso })
    await opciones.camaraVirtual(false)
  }

  return {
    estado: () => estado,
    encender,
    apagar() {
      const p = proceso
      proceso = null
      if (p) matar(p)
      if (p || estado.activa) void apagarVirtual(null)
    },
  }
}
