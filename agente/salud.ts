/**
 * Lo de hoy para la tarjeta «Salud»: cuánto se usó la PC (y sin pausa), la temperatura más alta de
 * cada pieza y cuánto tiempo estuvo caliente. Se cuenta cada segundo aunque no haya tablet mirando
 * (al encenderla ya está el día completo) y se guarda cada minuto: cerrar Mirador no lo borra.
 */
import { powerMonitor } from 'electron'
import path from 'node:path'
import { calor } from '../shared/calor.js'
import type { SaludPC, Sensores } from '../shared/protocolo.js'
import { guardarJson, leerJson } from './archivo.js'

const ACTIVO_S = 120 // sin teclado ni mouse por más de 2 min: ya no cuenta como uso
const PAUSA_S = 300 // 5 min sin tocar nada: el «sin pausa» vuelve a cero

const hoy = () => new Date().toLocaleDateString('sv') // AAAA-MM-DD, en la hora local

export function iniciarSalud(carpeta: string) {
  const archivo = path.join(carpeta, 'salud.json')
  const vacio = (): SaludPC => ({ usoHoy: 0, usoSeguido: 0, calor: {} })
  const guardado = leerJson(archivo, d => {
    const x = d as { fecha?: unknown; salud?: SaludPC }
    return typeof x.fecha === 'string' && typeof x.salud?.usoHoy === 'number' ? { fecha: x.fecha, salud: x.salud } : null
  })
  let fecha = hoy()
  let salud = guardado?.fecha === fecha ? guardado.salud : vacio()
  let vueltas = 0

  return {
    /**
     * Una vez por segundo, con la última lectura de los sensores. `jugando`: con un juego delante
     * cuenta como uso, porque Windows no ve el control (solo teclado y mouse).
     */
    contar(sensores: Sensores | null, jugando: boolean) {
      if (hoy() !== fecha) {
        fecha = hoy()
        salud = { ...vacio(), usoSeguido: salud.usoSeguido } // pasar la medianoche usando la PC no es una pausa
      }
      const quieto = jugando ? 0 : powerMonitor.getSystemIdleTime()
      if (quieto < ACTIVO_S) salud.usoHoy++
      salud.usoSeguido = quieto >= PAUSA_S ? 0 : salud.usoSeguido + 1

      const piezas = { cpu: sensores?.cpu.temperatura, gpu: sensores?.gpu?.temperatura, puntoCaliente: sensores?.gpu?.puntoCaliente }
      for (const [pieza, grados] of Object.entries(piezas) as [keyof SaludPC['calor'], number | null | undefined][]) {
        if (grados == null || grados <= 0) continue // 0 = sin dato (sensores sin administrador)
        const c = (salud.calor[pieza] ??= { maxima: grados, caliente: 0 })
        c.maxima = Math.max(c.maxima, grados)
        if (calor(pieza, grados) === 'caliente') c.caliente++
      }

      if (++vueltas % 60 === 0) this.guardar()
    },
    actual: () => salud,
    guardar() {
      try {
        guardarJson(archivo, { fecha, salud })
      } catch (e) {
        console.warn('No se pudo guardar salud.json:', e)
      }
    },
  }
}
