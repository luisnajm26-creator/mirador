/**
 * Las órdenes a Claude desde la tablet, contra un claude de mentira que pide un permiso.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { setTimeout as esperar } from 'node:timers/promises'
import { iniciarOrdenes } from '../agente/ordenes.ts'

const FALSO = `
const fs = require('node:fs')
const di = m => process.stdout.write(JSON.stringify(m) + '\\n')
require('node:readline').createInterface({ input: process.stdin })
  .on('line', l => {
    const m = JSON.parse(l)
    if (m.type === 'user') {
      fs.writeFileSync('argumentos.json', JSON.stringify(process.argv))
      di({ type: 'system', subtype: 'init', session_id: 'nuevo' })
      di({ type: 'control_request', request_id: 'r1', request: { subtype: 'can_use_tool', tool_name: 'Bash', input: { command: 'echo hola' } } })
    } else {
      fs.writeFileSync('respuesta.json', l)
      di({ type: 'result', is_error: false, session_id: 'nuevo' })
    }
  })
  .on('close', () => process.exit(0))
`

async function hasta(listo: () => unknown) {
  for (let i = 0; i < 500 && !listo(); i++) await esperar(10)
  assert.ok(listo(), 'no pasó a tiempo')
}

test('órdenes: solo en las carpetas elegidas, y cada permiso espera tu respuesta', async () => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mirador-ordenes-'))
  const falso = path.join(carpeta, 'falso.cjs')
  fs.writeFileSync(falso, FALSO)
  const ordenes = iniciarOrdenes({
    carpetas: () => [carpeta],
    carpetaDeChat: async id => (id === 'de-fuera' ? os.homedir() : null),
    ocupado: id => id === 'ocupado',
    alCambiar: () => {},
    comando: [process.execPath, falso],
  })

  for (const [destino, motivo] of [
    [{ carpeta: os.homedir() }, /no está entre las elegidas/],
    [{ chat: 'de-fuera' }, /no está entre las elegidas/],
    [{ chat: 'inventado' }, /ya no existe/],
    [{ chat: 'ocupado' }, /trabajando en la PC/],
  ] as const) {
    await ordenes.mandar('hola', destino)
    assert.match(ordenes.estado().error!, motivo)
    assert.equal(ordenes.estado().trabajando, false)
  }

  for (const [permitir, esperado] of [[false, 'deny'], [true, 'allow']] as const) {
    await ordenes.mandar('hola', { carpeta })
    await hasta(() => ordenes.estado().permiso)
    assert.deepEqual(ordenes.estado().permiso, { id: 'r1', herramienta: 'Bash', detalle: 'command: echo hola' })
    assert.equal(ordenes.estado().chat, 'nuevo')
    ordenes.responder('r1', permitir)
    await hasta(() => !ordenes.estado().trabajando)
    const respuesta = JSON.parse(fs.readFileSync(path.join(carpeta, 'respuesta.json'), 'utf8')).response.response
    assert.equal(respuesta.behavior, esperado)
    assert.equal(ordenes.estado().error, null)
  }

  const argumentos: string[] = JSON.parse(fs.readFileSync(path.join(carpeta, 'argumentos.json'), 'utf8'))
  assert.equal(argumentos[argumentos.indexOf('--permission-mode') + 1], 'manual')
  assert.equal(argumentos[argumentos.indexOf('--setting-sources') + 1], 'user')
})

test('órdenes: quitar la carpeta en la PC para la orden que trabaja en ella', async () => {
  const [una, otra] = ['a', 'b'].map(() => fs.mkdtempSync(path.join(os.tmpdir(), 'mirador-ordenes-')))
  const falso = path.join(una, 'falso.cjs')
  fs.writeFileSync(falso, FALSO)
  let carpetas = [una, otra]
  const ordenes = iniciarOrdenes({ carpetas: () => carpetas, carpetaDeChat: async () => null, ocupado: () => false, alCambiar: () => {}, comando: [process.execPath, falso] })
  await ordenes.mandar('hola', { carpeta: una })
  await hasta(() => ordenes.estado().permiso)
  carpetas = [una]
  ordenes.revisar()
  assert.equal(ordenes.estado().trabajando, true, 'se quitó otra carpeta: sigue')
  carpetas = [otra]
  ordenes.revisar()
  assert.equal(ordenes.estado().trabajando, false)
  assert.equal(ordenes.estado().permiso, null)
})
