/**
 * Ajustes del agente que se guardan (ajustes.json en su carpeta de datos). Por ahora: las apps
 * cuyas notificaciones no se mandan a la tablet (en Windows siguen apareciendo normal).
 */
import fs from 'node:fs'
import path from 'node:path'

interface Ajustes {
  silenciadas: { app: string; nombre: string }[]
}

export function iniciarAjustes(carpeta: string) {
  const archivo = path.join(carpeta, 'ajustes.json')
  let ajustes: Ajustes = { silenciadas: [] }
  try {
    const leido = JSON.parse(fs.readFileSync(archivo, 'utf8')) as Partial<Ajustes>
    if (Array.isArray(leido.silenciadas)) ajustes.silenciadas = leido.silenciadas.filter(s => s && typeof s.app === 'string')
  } catch {
    // primera vez
  }
  const guardar = () => {
    fs.mkdirSync(carpeta, { recursive: true })
    fs.writeFileSync(archivo, JSON.stringify(ajustes, null, 2))
  }
  return {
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
