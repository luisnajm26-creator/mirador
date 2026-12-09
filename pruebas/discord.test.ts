/**
 * La conexión con Discord contra un Discord de mentira (una tubería local): autorizar, leer el
 * canal y silenciarse. No toca tu Discord ni sale a internet.
 */
import assert from 'node:assert/strict'
import net from 'node:net'
import { test } from 'node:test'
import { iniciarDiscord, type LlaveDiscord } from '../agente/discord.ts'
import type { EstadoDiscord } from '../shared/protocolo.ts'

function paquete(operacion: number, datos: unknown) {
  const cuerpo = Buffer.from(JSON.stringify(datos))
  const cabeza = Buffer.alloc(8)
  cabeza.writeInt32LE(operacion, 0)
  cabeza.writeInt32LE(cuerpo.length, 4)
  return Buffer.concat([cabeza, cuerpo])
}

test('autoriza, lee el canal y silencia', async () => {
  const tuberia = `\\\\?\\pipe\\mirador-prueba-discord-${process.pid}`
  const pedidos: { cmd: string; args: any }[] = []
  let mute = false
  const falso = net.createServer(s => {
    s.on('data', d => {
      // en la prueba cada pedido llega entero (puede venir más de uno junto)
      for (let i = 0; i < d.length; ) {
        const operacion = d.readInt32LE(i)
        const largo = d.readInt32LE(i + 4)
        const m = JSON.parse(d.subarray(i + 8, i + 8 + largo).toString())
        i += 8 + largo
        if (operacion === 0) {
          // la respuesta partida en dos: el cliente tiene que juntarla
          const listo = paquete(1, { cmd: 'DISPATCH', evt: 'READY', data: {} })
          s.write(listo.subarray(0, 5))
          setTimeout(() => s.write(listo.subarray(5)), 10)
          continue
        }
        pedidos.push({ cmd: m.cmd, args: m.args })
        if (m.cmd === 'SET_VOICE_SETTINGS') mute = m.args.mute
        const data =
          m.cmd === 'AUTHORIZE'
            ? { code: 'codigo-de-prueba' }
            : m.cmd === 'GET_VOICE_SETTINGS'
              ? { mute, deaf: false }
              : m.cmd === 'GET_SELECTED_VOICE_CHANNEL'
                ? { id: '1', name: 'General', voice_states: [{ nick: 'Ana', user: { id: '7' }, voice_state: { self_deaf: true } }] }
                : {}
        s.write(paquete(1, { cmd: m.cmd, nonce: m.nonce, data }))
      }
    })
  })
  await new Promise<void>(r => falso.listen(tuberia, r))

  let llave: LlaveDiscord | null = null
  let ultimo: EstadoDiscord | null = null
  const discord = iniciarDiscord({
    configuracion: () => ({ activo: true, id: '123', secreto: 'secreto-de-prueba', llave }),
    guardarLlave: l => (llave = l),
    alCambiar: e => (ultimo = e),
    tuberias: [tuberia + '-no-existe', tuberia],
    red: async () => new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_in: 604800 })),
  })
  const esperar = async (listo: () => boolean) => {
    for (let i = 0; i < 200 && !listo(); i++) await new Promise(r => setTimeout(r, 10))
    assert.ok(listo(), `no llegó: ${JSON.stringify(ultimo)}`)
  }

  try {
    discord.autorizar()
    await esperar(() => !!ultimo?.conectado)
    assert.equal(llave!.acceso, 'a')
    assert.deepEqual(ultimo!.canal, { nombre: 'General', personas: [{ id: '7', nombre: 'Ana', silenciado: true, ensordecido: true }] })
    assert.equal(ultimo!.silenciado, false)

    await discord.accion('silenciar')
    assert.deepEqual(pedidos.find(p => p.cmd === 'SET_VOICE_SETTINGS')?.args, { mute: true })
    assert.equal(ultimo!.silenciado, true)
  } finally {
    discord.cerrar()
    falso.close()
  }
})
