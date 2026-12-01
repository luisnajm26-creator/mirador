/**
 * Ajustes del agente que se guardan (ajustes.json en su carpeta de datos):
 * - las apps cuyas notificaciones no se mandan a la tablet (en Windows siguen apareciendo normal),
 * - el id fijo de esta PC (para que la tablet la reconozca aunque cambie de IP).
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

interface Ajustes {
  equipoId: string
  silenciadas: { app: string; nombre: string }[]
}

export function iniciarAjustes(carpeta: string) {
  const archivo = path.join(carpeta, 'ajustes.json')
  let ajustes: Ajustes = { equipoId: '', silenciadas: [] }
  try {
    const leido = JSON.parse(fs.readFileSync(archivo, 'utf8')) as Partial<Ajustes>
    if (Array.isArray(leido.silenciadas)) ajustes.silenciadas = leido.silenciadas.filter(s => s && typeof s.app === 'string')
    if (typeof leido.equipoId === 'string') ajustes.equipoId = leido.equipoId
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
