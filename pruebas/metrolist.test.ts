/** Metrolist y los límites de Claude, contra uno de mentira de cada uno. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { pedirLimites } from '../agente/limites.ts'
import { iniciarMetrolist, LISTA } from '../agente/metrolist.ts'

test('metrolist: me gusta crea la lista la primera vez y después agrega; sin Origin y con la llave', async () => {
  const pedidos: { op: string; datos: any }[] = []
  let suena = { video_id: 'aaaaaaaaaaa', title: 'Una', artists: 'Alguien' }
  let listas: object[] = []
  const servidor = http.createServer((p, r) => {
    let cuerpo = ''
    p.on('data', d => (cuerpo += d))
    p.on('end', () => {
      assert.equal(p.headers.origin, undefined)
      if (p.headers.authorization !== 'Bearer secreta') return void r.writeHead(401).end()
      const op = p.url!.replace('/api/v1/', '')
      pedidos.push({ op, datos: JSON.parse(cuerpo) })
      if (op === 'create_playlist') listas = [{ playlist_id: 'L1', name: LISTA, song_count: 1 }]
      const respuesta: Record<string, unknown> = { now_playing: { song: suena }, list_playlists: listas, get_playlist: { songs: [] } }
      r.end(JSON.stringify(respuesta[op] ?? {}))
    })
  })
  await new Promise<void>(listo => servidor.listen(0, '127.0.0.1', listo))
  let llave = 'mala'
  const m = iniciarMetrolist({ configuracion: () => ({ activo: true, puerto: (servidor.address() as AddressInfo).port, llave }), alCambiar: () => {} })
  try {
    await m.revisar()
    assert.match(m.estado().motivo!, /llave no sirve/)
    llave = 'secreta'
    // pedir las listas ya revisa la conexión: sin nada sonando no la revisa nadie más
    await m.listas()
    assert.deepEqual(m.estado(), { conectado: true, gusta: false })

    await m.meGusta()
    assert.equal(m.estado().gusta, true)
    assert.equal(pedidos.at(-1)!.op, 'create_playlist')
    // otra vez la misma: no se repite en la lista
    await m.meGusta()
    assert.equal(pedidos.filter(p => p.op === 'create_playlist' || p.op === 'add_to_playlist').length, 1)

    suena = { video_id: 'bbbbbbbbbbb', title: 'Otra', artists: 'Alguien' }
    await m.revisar()
    assert.equal(m.estado().gusta, false)
    await m.meGusta()
    assert.deepEqual(pedidos.at(-1), { op: 'add_to_playlist', datos: { playlist_id: 'L1', tracks: [{ video_id: 'bbbbbbbbbbb', title: 'Otra', artist: 'Alguien' }] } })
  } finally {
    servidor.close()
  }
})

test('límites: lee la respuesta de Claude Code y distingue no tener sesión', async () => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mirador-limites-'))
  const falso = path.join(carpeta, 'falso.cjs')
  fs.writeFileSync(
    falso,
    `const r = JSON.parse(process.argv[2])
process.stdin.once('data', d => {
  if (JSON.parse(d).request.subtype !== 'get_usage') process.exit(1)
  console.log('{"type":"system"}')
  console.log(JSON.stringify({ type: 'control_response', response: { subtype: 'success', response: r } }))
})
setInterval(() => {}, 1000)`,
  )
  const con = (r: object) => pedirLimites([process.execPath, falso, JSON.stringify(r)])
  const r = await con({ subscription_type: 'pro', rate_limits: { five_hour: { utilization: 23.5, resets_at: '2026-12-22T20:00:00Z' }, seven_day: null } })
  assert.equal(r!.sesion, true)
  assert.deepEqual(r!.limites!.cincoHoras, { porcentaje: 23.5, reinicia: Date.UTC(2026, 11, 22, 20) })
  assert.equal(r!.limites!.sieteDias, undefined)
  assert.deepEqual(await con({ subscription_type: null, rate_limits: null }), { sesion: false, limites: null })
  assert.equal(await pedirLimites([path.join(carpeta, 'no-existe.exe')]), null)
})
