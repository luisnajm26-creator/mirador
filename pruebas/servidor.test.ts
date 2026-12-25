/**
 * La puerta del agente: quién entra y quién no, contra el servidor de verdad en otros puertos.
 */
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import net, { type AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { WebSocket } from 'ws'
import { crearSesion } from '../agente/cifrado.ts'
import { iniciarServidor } from '../agente/servidor.ts'
import { direccionesLocales, iniciarVinculos } from '../agente/vinculos.ts'
import { FIRMA_PREFIJO, PUERTO } from '../shared/protocolo.ts'

const APP = 'http://localhost'

async function puertoLibre() {
  const s = net.createServer()
  await new Promise<void>(r => s.listen(0, '127.0.0.1', r))
  const { port } = s.address() as AddressInfo
  await new Promise(r => s.close(r))
  return port
}

async function abrir() {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mirador-servidor-'))
  fs.writeFileSync(path.join(carpeta, 'index.html'), 'el panel')
  const vinculos = iniciarVinculos(carpeta)
  const puertos = { red: await puertoLibre(), usb: await puertoLibre() }
  const eventos: unknown[] = []
  const fallas: string[] = []
  const nada = () => {}
  const opciones = {
    carpetaPanel: carpeta,
    version: '0',
    equipo: { nombre: 'PC' },
    vinculos,
    puertos,
    alCambiar: nada,
    alFallar: (m: string) => fallas.push(m),
    deckVisible: () => ({ paginas: [] }),
    metrolist: { estado: () => ({ conectado: false, gusta: false }) },
    ordenes: { estado: () => ({}) },
    estadoCamara: () => ({}),
    estadoIA: () => ({ sesiones: [], uso: null }),
    confirmarVinculo: async () => false,
    equipoId: 'x',
    alEmparejar: () => 'sin-codigo',
    alClaude: (d: unknown) => eventos.push(d),
  } as unknown as Parameters<typeof iniciarServidor>[0]
  const servidor = iniciarServidor(opciones)
  await new Promise(r => setTimeout(r, 100))
  return { servidor, opciones, puertos, vinculos, eventos, fallas }
}

/** Manda un pedido tal cual (fetch arregla las direcciones raras) y devuelve el código de la respuesta. */
const pedir = (host: string, puerto: number, cabeza: string, cuerpo = '') =>
  new Promise<number>((bien, mal) => {
    const s = net.connect(puerto, host, () => s.write(`${cabeza}\r\nConnection: close\r\nContent-Length: ${cuerpo.length}\r\n\r\n${cuerpo}`))
    let r = ''
    s.on('data', d => (r += d))
    s.on('error', mal)
    s.on('close', () => bien(Number(r.split(' ')[1])))
  })

/** Se conecta y junta lo que llega hasta que se cierra o pasa un momento. */
function conectar(puerto: number, origin: string | undefined, alReto?: (ws: WebSocket, reto: string) => void) {
  return new Promise<{ tipos: string[]; binarios: Buffer[]; entro: boolean }>(listo => {
    const r = { tipos: [] as string[], binarios: [] as Buffer[], entro: true }
    const ws = new WebSocket(`ws://127.0.0.1:${puerto}`, { origin })
    ws.on('message', (d: Buffer, binario) => {
      if (binario) return void r.binarios.push(d)
      const m = JSON.parse(d.toString())
      r.tipos.push(m.tipo)
      if (m.tipo === 'reto') alReto?.(ws, m.reto)
    })
    ws.on('error', () => (r.entro = false))
    ws.on('close', () => listo(r))
    setTimeout(() => ws.terminate(), 400)
  })
}

test('http: una dirección rota no tumba el agente, y desde la red no se ve nada', async () => {
  const { servidor, puertos, eventos } = await abrir()
  try {
    const { red } = puertos
    assert.equal(await pedir('127.0.0.1', red, 'GET // HTTP/1.1\r\nHost: x'), 400)
    assert.equal(await pedir('127.0.0.1', red, 'GET / HTTP/1.1\r\nHost: x'), 200)
    assert.notEqual(await pedir('127.0.0.1', red, 'GET /..%2f..%2fpackage.json HTTP/1.1\r\nHost: x'), 200)

    const evento = `POST /claude HTTP/1.1\r\nHost: 127.0.0.1:${PUERTO}\r\nContent-Type: application/json`
    assert.equal(await pedir('127.0.0.1', red, evento, '{"a":1}'), 204)
    assert.equal(await pedir('127.0.0.1', red, `${evento}\r\nOrigin: https://otra.com`, '{"a":2}'), 403)
    assert.equal(await pedir('127.0.0.1', red, evento.replace(`127.0.0.1:${PUERTO}`, 'otra.com'), '{"a":3}'), 403)
    assert.deepEqual(eventos, [{ a: 1 }])

    // por la IP de la red (si esta PC tiene una), ni el panel ni los eventos
    const [ip] = direccionesLocales()
    if (ip) {
      assert.equal(await pedir(ip, red, 'GET / HTTP/1.1\r\nHost: x'), 403)
      assert.equal(await pedir(ip, red, evento, '{"a":4}'), 403)
    }
  } finally {
    servidor.cerrar()
  }
})

test('websocket: el navegador de la PC entra; una página ajena no; la tablet, solo si firma', async () => {
  const { servidor, puertos, vinculos } = await abrir()
  try {
    assert.ok((await conectar(puertos.red, `http://localhost:${PUERTO}`)).tipos.includes('hola'))
    assert.equal((await conectar(puertos.red, 'https://otra.com')).entro, false)
    assert.equal((await conectar(puertos.usb, `http://localhost:${PUERTO}`)).entro, false)

    const v = vinculos.crear('Tablet', crypto.randomBytes(32).toString('base64'))
    const firmar = (llave: string) => (ws: WebSocket, reto: string) =>
      ws.send(JSON.stringify({ tipo: 'respuesta', id: v.id, firma: crypto.createHmac('sha256', Buffer.from(llave, 'base64')).update(FIRMA_PREFIJO + reto).digest('base64') }))

    // sin firmar o firmando con otra llave: solo el reto, ningún dato
    assert.deepEqual(await conectar(puertos.usb, APP), { tipos: ['reto'], binarios: [], entro: true })
    assert.deepEqual(await conectar(puertos.usb, APP, firmar(crypto.randomBytes(32).toString('base64'))), { tipos: ['reto'], binarios: [], entro: true })

    let sesion: ReturnType<typeof crearSesion>
    const buena = await conectar(puertos.usb, APP, (ws, reto) => {
      sesion = crearSesion(v.llave, reto)
      firmar(v.llave)(ws, reto)
    })
    assert.deepEqual(buena.tipos, ['reto'], 'después de firmar nada va sin cifrar')
    assert.ok(buena.binarios.length > 0)
    assert.ok(sesion!)
  } finally {
    servidor.cerrar()
  }
})

test('puerto ocupado: avisa el motivo en vez de tumbar el agente', async () => {
  const { servidor, opciones, puertos, fallas } = await abrir()
  const segundo = iniciarServidor(opciones)
  try {
    await new Promise(r => setTimeout(r, 200))
    assert.equal(fallas.length, 2)
    assert.match(fallas.join(), new RegExp(`puerto ${puertos.red}`))
  } finally {
    segundo.cerrar()
    servidor.cerrar()
  }
})
