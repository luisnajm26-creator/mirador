/**
 * Los chats de Claude (con archivos inventados) y qué límites del plan siguen valiendo.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { iniciarChats } from '../agente/chats.ts'
import { limitesVigentes } from '../agente/uso.ts'

test('chats: salen tus mensajes, los de Claude y las acciones; lo interno no', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'mirador-chats-'))
  const id = '11111111-2222-3333-4444-555555555555'
  const usuario = (content: unknown, extra = {}) => ({ type: 'user', cwd: 'C:\\Proyectos\\Demo', message: { content }, ...extra })
  const claude = (...content: unknown[]) => ({ type: 'assistant', message: { content } })
  const lineas = [
    usuario('<system-reminder>secreto del sistema</system-reminder>Arregla el botón'),
    usuario('nota interna', { isMeta: true }),
    usuario('<task-notification>algo terminó</task-notification>'),
    claude({ type: 'thinking', thinking: 'pensando en privado' }),
    claude({ type: 'tool_use', name: 'Read', input: { file_path: 'a.ts' } }),
    claude({ type: 'tool_use', name: 'Edit', input: { file_path: 'b.ts' } }),
    usuario([{ type: 'tool_result', content: 'contenido del archivo' }]),
    claude({ type: 'text', text: 'Listo.' }),
    { type: 'custom-title', customTitle: 'El botón' },
  ]
  fs.mkdirSync(path.join(base, 'proyecto'))
  fs.writeFileSync(path.join(base, 'proyecto', `${id}.jsonl`), lineas.map(l => JSON.stringify(l)).join('\n') + '\n{a medias')

  try {
    const chats = iniciarChats(base)
    const [resumen] = await chats.lista()
    assert.equal(resumen.titulo, 'El botón')
    assert.equal(resumen.proyecto, 'Demo')
    assert.deepEqual((await chats.leer(id))!.mensajes, [
      { de: 'tu', texto: 'Arregla el botón' },
      { de: 'accion', texto: 'Editando b.ts', veces: 2 },
      { de: 'claude', texto: 'Listo.' },
    ])
    // para retomarlo hace falta la carpeta donde empezó
    assert.equal(await chats.carpeta(id), 'C:\\Proyectos\\Demo')
    // un id que no es de un chat no abre nada
    assert.equal(await chats.leer('../../secreto'), null)
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('límites: cada porcentaje vale hasta que su ventana se reinicia', () => {
  const limites = { cincoHoras: { porcentaje: 80, reinicia: 1000 }, sieteDias: { porcentaje: 40, reinicia: 9000 }, cuando: 0 }
  assert.deepEqual(limitesVigentes(limites, 500), limites)
  assert.equal(limitesVigentes(limites, 2000)!.cincoHoras, undefined)
  assert.equal(limitesVigentes(limites, 2000)!.sieteDias!.porcentaje, 40)
  assert.equal(limitesVigentes(limites, 10_000), null)
})
