/**
 * La tablet como cámara, con un scrcpy de mentira: qué se le pide y qué pasa cuando se cierra.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { setTimeout as esperar } from 'node:timers/promises'
import { iniciarCamara } from '../agente/camara.ts'

// anota sus argumentos y el adb que le tocó; se cierra solo si existe el archivo «cerrar»
const FALSO = `
const fs = require('node:fs')
fs.writeFileSync(process.argv[2], JSON.stringify({ argumentos: process.argv.slice(3), adb: process.env.ADB }))
setInterval(() => fs.existsSync(process.argv[2] + '.cerrar') && (console.error('ERROR: Device disconnected'), process.exit(1)), 20)
`

async function hasta(listo: () => unknown) {
  for (let i = 0; i < 500 && !listo(); i++) await esperar(10)
  assert.ok(listo(), 'no pasó a tiempo')
}

test('cámara: abre scrcpy con la cámara pedida y, al cerrarse, apaga la cámara virtual', async () => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mirador-camara-'))
  const falso = path.join(carpeta, 'falso.cjs')
  const anotado = path.join(carpeta, 'anotado.json')
  fs.writeFileSync(falso, FALSO)
  const virtual: boolean[] = []
  const camara = iniciarCamara({
    adb: 'C:\\sdk\\adb.exe',
    serie: modelo => (modelo === 'BTK-W09' ? 'SERIE1' : null),
    camaraVirtual: async si => (virtual.push(si), null),
    alCambiar: () => {},
    comando: [process.execPath, falso, anotado],
  })

  // otra tablet (o sin cable): no abre nada
  await camara.encender('Otra', 'frontal')
  assert.equal(camara.estado().activa, false)
  assert.match(camara.estado().aviso!, /por cable/)

  await camara.encender('BTK-W09', 'trasera')
  await hasta(() => fs.existsSync(anotado))
  const { argumentos, adb } = JSON.parse(fs.readFileSync(anotado, 'utf8'))
  assert.deepEqual(argumentos.slice(0, 2), ['-s', 'SERIE1'])
  assert.ok(argumentos.includes('--video-source=camera') && argumentos.includes('--camera-facing=back'))
  assert.equal(adb, 'C:\\sdk\\adb.exe')
  assert.deepEqual(camara.estado(), { activa: true, lado: 'trasera', virtual: true, aviso: null })

  // se desconectó el cable: se apaga sola, con el motivo, y la cámara virtual también
  fs.writeFileSync(anotado + '.cerrar', '')
  await hasta(() => !camara.estado().activa)
  assert.match(camara.estado().aviso!, /Device disconnected/)
  assert.deepEqual(virtual, [true, false])
})
