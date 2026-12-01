// Compila los dos programas en C# (ayudante y sensores) para el instalador, en dist-programas/.
//
// En desarrollo (npm run ayudante / sensores) usan el .NET 8 instalado en esta PC. Para otras PCs
// van «autocontenidos»: traen .NET adentro y funcionan aunque no lo tengan.
//
// Cada uno en su carpeta. Se probó juntarlos en una sola para no llevar .NET dos veces, pero no
// sirve: LibreHardwareMonitor (sensores) trae su propia versión de System.Threading.AccessControl y
// al publicar el segundo programa se quedaba la del otro (sensores no arrancaba).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const salida = path.join(raiz, 'dist-programas')
fs.rmSync(salida, { recursive: true, force: true })

const peso = carpeta => fs.readdirSync(carpeta, { recursive: true }).reduce((s, f) => s + (fs.statSync(path.join(carpeta, String(f))).isFile() ? fs.statSync(path.join(carpeta, String(f))).size : 0), 0)

for (const [proyecto, exe] of [
  ['ayudante', 'MiradorAyudante.exe'],
  ['sensores', 'MiradorSensores.exe'],
]) {
  const carpeta = path.join(salida, proyecto)
  console.log(`\n· ${proyecto}`)
  execFileSync('dotnet', ['publish', proyecto, '-c', 'Release', '-r', 'win-x64', '--self-contained', 'true', '-o', carpeta, '-v', 'q', '-nologo'], {
    cwd: raiz,
    stdio: 'inherit',
  })
  if (!fs.existsSync(path.join(carpeta, exe))) throw new Error(`No se generó ${exe}`)
  console.log(`  ${(peso(carpeta) / 1024 ** 2).toFixed(0)} MB`)
}
console.log('\nListo: dist-programas/\n')
