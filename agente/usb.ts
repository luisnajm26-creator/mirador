/**
 * Conexión por USB: cada 3 s busca tablets con depuración USB y les hace `adb reverse`,
 * para que en la tablet «localhost:47200» llegue a este agente. Así no hace falta Wi-Fi
 * ni escribir ninguna dirección.
 */
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

const ejecutar = promisify(execFile)

export interface Tablet {
  serie: string
  modelo: string
}

/** adb viene con el Android SDK; si no está, el USB no se usa (el Wi-Fi llega en la fase 6). */
function encontrarAdb(): string | null {
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb'
  const candidatos = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.platform === 'win32' ? path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk') : null,
    path.join(os.homedir(), 'Android', 'Sdk'),
  ]
    .filter((c): c is string => !!c)
    .map(c => path.join(c, 'platform-tools', exe))
  return candidatos.find(c => fs.existsSync(c)) ?? null
}

export function vigilarUsb(puerto: number, alCambiar: () => void) {
  // MIRADOR_SIN_USB=1: no conecta por cable, para probar el Wi-Fi con la tablet enchufada
  const adb = process.env.MIRADOR_SIN_USB ? null : encontrarAdb()
  let tablets: Tablet[] = []
  const modelos = new Map<string, string>()
  let reloj: ReturnType<typeof setTimeout> | undefined

  const correr = async (args: string[]) => (await ejecutar(adb!, args, { windowsHide: true, timeout: 5000 })).stdout

  async function revisar() {
    try {
      const salida = await correr(['devices'])
      // líneas «<serie>\tdevice»; «unauthorized» = falta aceptar la depuración en la tablet
      const series = salida
        .split(/\r?\n/)
        .map(l => l.trim().split('\t'))
        // las conectadas por adb inalámbrico («192.168.1.35:5555») no: esas deben probar el Wi-Fi de verdad
        .filter(([serie, estado]) => estado === 'device' && !serie.includes(':'))
        .map(([serie]) => serie)

      const nuevas: Tablet[] = []
      for (const serie of series) {
        const reversas = await correr(['-s', serie, 'reverse', '--list'])
        if (!reversas.includes(`tcp:${puerto}`)) await correr(['-s', serie, 'reverse', `tcp:${puerto}`, `tcp:${puerto}`])
        if (!modelos.has(serie)) modelos.set(serie, (await correr(['-s', serie, 'shell', 'getprop', 'ro.product.model'])).trim())
        nuevas.push({ serie, modelo: modelos.get(serie) || serie })
      }
      const cambio = nuevas.map(t => t.serie).join() !== tablets.map(t => t.serie).join()
      tablets = nuevas
      if (cambio) alCambiar()
    } catch {
      // adb ocupado o la tablet se desconectó a la mitad: se reintenta en el siguiente ciclo
    }
    reloj = setTimeout(revisar, 3000)
  }

  if (adb) void revisar()

  return {
    disponible: adb !== null,
    tablets: () => tablets,
    parar: () => clearTimeout(reloj),
  }
}
