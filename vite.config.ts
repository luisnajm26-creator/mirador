import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CSP } from './shared/csp'

const raiz = path.dirname(fileURLToPath(import.meta.url))
const pkg = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8')) as { version: string }

/**
 * Al compilar, pone la CSP en la página (en Android no hay otra forma de dársela).
 * En desarrollo no: Vite necesita scripts en línea. Igual que en Mitzi.
 */
function politicaDeSeguridad(): Plugin {
  return {
    name: 'mirador-csp',
    apply: 'build',
    transformIndexHtml: html =>
      html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
  }
}

export default defineConfig({
  // el panel vive en panel/; lo compilado va a dist/ (lo usan Capacitor y el agente)
  root: 'panel',
  base: './',
  define: {
    __MIRADOR_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [react(), politicaDeSeguridad()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // WebView de Huawei 114: nada más nuevo que eso
    target: 'chrome110',
  },
  server: {
    port: 5173,
    host: true,
  },
})
