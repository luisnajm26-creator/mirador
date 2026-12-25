/**
 * Conexión por USB: cada 3 s busca tablets con depuración USB y les hace `adb reverse`,
 * para que en la tablet «localhost:47200» llegue a este agente (a su puerto del cable,
 * PUERTO_USB). Así no hace falta Wi-Fi ni escribir ninguna dirección.
 */
import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { PUERTO_USB } from '../shared/protocolo.js'

const ejecutar = promisify(execFile)
/** La app de la tablet (el `appId` de capacitor.config). */
const ACTIVIDAD = 'io.github.luisnajm26creator.mirador/.MainActivity'

export interface Tablet {
  serie: string
  modelo: string
}

/** adb viene con el Android SDK; si no está, el USB no se usa (el Wi-Fi llega en la fase 6). */
export function encontrarAdb(): string | null {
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

  // El límite de execFile mata a adb, pero la promesa espera a que se cierre su salida: si adb
  // arrancó un servidor nuevo (alguien cerró el de antes entre la revisión y el comando), el
  // servidor se queda con ella y la promesa no terminaba nunca; la revisión de cada 3 s se
  // detenía para siempre (sin USB hasta reiniciar Mirador). Por eso un límite propio, aparte.
  const correr = (args: string[]) =>
    Promise.race([
      ejecutar(adb!, args, { windowsHide: true, timeout: 5000 }).then(r => r.stdout),
      new Promise<never>((_, fallar) => setTimeout(() => fallar(new Error(`adb ${args.join(' ')}: sin respuesta`)), 6000)),
    ])

  // Al prender la PC el servidor de adb no está corriendo. «adb devices» lo arranca solo, pero
  // tarda más de los 5 s del límite: el comando se cortaba a la mitad, el arranque con él, y así
  // cada 3 s, para siempre (la tablet no entraba por USB después de reiniciar). Por eso se arranca
  // aparte, suelto (detached, sin salida: no hay nada que esperar) y sin límite de tiempo.
  let ultimoArranque = 0
  function arrancarServidor() {
    if (Date.now() - ultimoArranque < 30_000) return
    ultimoArranque = Date.now()
    try {
      const p = spawn(adb!, ['start-server'], { detached: true, stdio: 'ignore', windowsHide: true })
      p.on('error', () => {})
      p.unref()
    } catch {
      // sin adb no hay USB; queda el Wi-Fi
    }
  }

  // ¿Ya escucha el servidor de adb? Si no, «adb devices» lo arrancaría él mismo, y ese servidor se
  // queda con la salida del comando abierta: Node esperaría para siempre y no se volvería a revisar.
  const puertoAdb = Number(process.env.ANDROID_ADB_SERVER_PORT) || 5037
  const servidorListo = () =>
    new Promise<boolean>(listo => {
      const s = net.connect(puertoAdb, '127.0.0.1')
      s.setTimeout(1000, () => (s.destroy(), listo(false)))
      s.once('connect', () => (s.destroy(), listo(true)))
      s.once('error', () => listo(false))
    })

  async function revisar() {
    try {
      if (!(await servidorListo())) {
        arrancarServidor()
        throw new Error('adb todavía no escucha')
      }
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
        // «--list» da líneas «UsbFfs tcp:47200 tcp:47201»; uno viejo (47200 → 47200) se reemplaza
        const reversas = await correr(['-s', serie, 'reverse', '--list'])
        if (!reversas.includes(`tcp:${puerto} tcp:${PUERTO_USB}`)) await correr(['-s', serie, 'reverse', `tcp:${puerto}`, `tcp:${PUERTO_USB}`])
        if (!modelos.has(serie)) modelos.set(serie, (await correr(['-s', serie, 'shell', 'getprop', 'ro.product.model'])).trim())
        nuevas.push({ serie, modelo: modelos.get(serie) || serie })
      }
      const cambio = nuevas.map(t => t.serie).join() !== tablets.map(t => t.serie).join()
      // recién conectada (o ya conectada al abrir Mirador): se prende la pantalla y se abre la app.
      // Con PIN o patrón, la app queda detrás del bloqueo: eso lo quita la persona, no el agente
      for (const t of nuevas)
        if (!tablets.some(v => v.serie === t.serie)) {
          try {
            await correr(['-s', t.serie, 'shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'])
            await correr(['-s', t.serie, 'shell', 'am', 'start', '-n', ACTIVIDAD])
          } catch {
            // sin la app instalada o la tablet ocupada: el USB sigue igual
          }
        }
      tablets = nuevas
      if (cambio) alCambiar()
    } catch {
      // adb ocupado, sin servidor o la tablet se desconectó a la mitad: se reintenta en el
      // siguiente ciclo (y, si el servidor se cayó, se vuelve a arrancar)
      arrancarServidor()
    }
    reloj = setTimeout(revisar, 3000)
  }

  if (adb) {
    arrancarServidor()
    // le da un momento al servidor antes de la primera revisión
    reloj = setTimeout(revisar, 1500)
  }

  return {
    disponible: adb !== null,
    tablets: () => tablets,
    /**
     * Al salir, quita el reverse de cada tablet. Si queda apuntando a un puerto donde ya nadie
     * escucha, el servidor de adb deja de responder a todos (también al próximo Mirador) hasta
     * reiniciarlo (lo documenta PhoneBox en su AdbReverse.cs). Espera 2 s como mucho: no detiene la salida.
     */
    parar() {
      clearTimeout(reloj)
      if (!adb) return Promise.resolve()
      const quitar = Promise.allSettled(tablets.map(t => correr(['-s', t.serie, 'reverse', '--remove', `tcp:${puerto}`])))
      return Promise.race([quitar, new Promise(listo => setTimeout(listo, 2000))]).then(() => undefined)
    },
  }
}
