// Para correr las pruebas con Node directamente sobre los .ts (Node 24 les quita los tipos solo).
// Falta una cosa: el agente importa «./x.js» (así lo pide tsc) y el panel «./x» sin extensión
// (así lo pide Vite), pero en disco está «x.ts». Este gancho prueba con «.ts» cuando no encuentra.
import { registerHooks } from 'node:module'

registerHooks({
  resolve(especificador, contexto, siguiente) {
    // fuera de Electron no hay `shell`: cada prueba pone el suyo en globalThis.shellDePrueba
    if (especificador === 'electron') return { url: 'data:text/javascript,export const shell = globalThis.shellDePrueba', shortCircuit: true }
    try {
      return siguiente(especificador, contexto)
    } catch (error) {
      if (!especificador.startsWith('.')) throw error
      for (const otro of [especificador.replace(/\.js$/, '.ts'), especificador + '.ts']) {
        try {
          return siguiente(otro, contexto)
        } catch {}
      }
      throw error
    }
  },
})
