/**
 * Ajustes del agente que se guardan (ajustes.json en su carpeta de datos):
 * - las apps cuyas notificaciones no se mandan a la tablet (en Windows siguen apareciendo normal),
 * - el id fijo de esta PC (para que la tablet la reconozca aunque cambie de IP),
 * - si ya se configuró «Iniciar con Windows» la primera vez (para no volver a ponerlo si lo quitaste),
 * - si se buscan las letras de las canciones en lrclib.net (sí, salvo que lo apagues),
 * - la conexión con OBS: puerto, contraseña (cifrada por Windows con safeStorage: en el archivo no
 *   se puede leer) y si la repetición se enciende sola al jugar.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

interface Ajustes {
  equipoId: string
  silenciadas: { app: string; nombre: string }[]
  inicioConfigurado?: boolean
  letras?: boolean
  obs?: { activo: boolean; puerto: number; contrasenaCifrada: string | null; automatica: boolean }
}

export function iniciarAjustes(carpeta: string) {
  const archivo = path.join(carpeta, 'ajustes.json')
  let ajustes: Ajustes = { equipoId: '', silenciadas: [] }
  try {
    const leido = JSON.parse(fs.readFileSync(archivo, 'utf8')) as Partial<Ajustes>
    if (Array.isArray(leido.silenciadas)) ajustes.silenciadas = leido.silenciadas.filter(s => s && typeof s.app === 'string')
    if (typeof leido.equipoId === 'string') ajustes.equipoId = leido.equipoId
    if (leido.inicioConfigurado === true) ajustes.inicioConfigurado = true
    if (leido.letras === false) ajustes.letras = false
    const o = leido.obs
    if (o && typeof o === 'object')
      ajustes.obs = {
        activo: o.activo === true,
        puerto: Number.isInteger(o.puerto) && o.puerto > 0 && o.puerto < 65536 ? o.puerto : 4455,
        contrasenaCifrada: typeof o.contrasenaCifrada === 'string' ? o.contrasenaCifrada : null,
        automatica: o.automatica !== false,
      }
  } catch {
    // primera vez
  }
  const guardar = () => {
    fs.mkdirSync(carpeta, { recursive: true })
    fs.writeFileSync(archivo, JSON.stringify(ajustes, null, 2))
  }
  if (!ajustes.equipoId) {
    ajustes.equipoId = crypto.randomUUID()
    guardar()
  }
  return {
    equipoId: () => ajustes.equipoId,
    inicioConfigurado: () => ajustes.inicioConfigurado === true,
    letras: () => ajustes.letras !== false,
    obs: () => ajustes.obs ?? { activo: false, puerto: 4455, contrasenaCifrada: null, automatica: true },
    cambiarObs(obs: NonNullable<Ajustes['obs']>) {
      ajustes = { ...ajustes, obs }
      guardar()
    },
    cambiarLetras(si: boolean) {
      ajustes = { ...ajustes, letras: si }
      guardar()
    },
    marcarInicioConfigurado() {
      ajustes = { ...ajustes, inicioConfigurado: true }
      guardar()
    },
    /** Al desinstalar: si se vuelve a instalar, arranca con Windows otra vez. */
    olvidarInicioConfigurado() {
      ajustes = { ...ajustes, inicioConfigurado: false }
      guardar()
    },
    silenciadas: () => ajustes.silenciadas,
    silenciar(app: string, nombre: string) {
      if (ajustes.silenciadas.some(s => s.app === app)) return
      ajustes = { ...ajustes, silenciadas: [...ajustes.silenciadas, { app: app.slice(0, 300), nombre: nombre.slice(0, 80) }] }
      guardar()
    },
    mostrar(app: string) {
      ajustes = { ...ajustes, silenciadas: ajustes.silenciadas.filter(s => s.app !== app) }
      guardar()
    },
  }
}
