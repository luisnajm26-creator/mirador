/**
 * Pruebas de lo que está escrito dos veces (Node en la PC, WebCrypto en la tablet) y tiene que dar
 * los mismos bytes: el cifrado de la conexión, la firma del reto y el vínculo por código. Si un
 * lado cambia y el otro no, la tablet deja de entrar, y sin esto solo se notaba en la tablet.
 * También, que el deck descarte datos malos. Correr con: npm test
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { WebSocketServer } from 'ws'
import * as pc from '../agente/cifrado.ts'
import { normalizarDeck } from '../agente/deck.ts'
import { abrirSobre, acordarLlave, cerrarSobre } from '../agente/emparejar.ts'
import { iniciarVinculos } from '../agente/vinculos.ts'
import * as tablet from '../panel/src/conexion/cifrado.ts'
import { emparejar } from '../panel/src/conexion/emparejar.ts'
import { firmar } from '../panel/src/conexion/vinculo.ts'
import { ajustesDePantalla } from '../shared/protocolo.ts'

const llave = Buffer.alloc(32, 7).toString('base64')
const reto = Buffer.alloc(32, 9).toString('base64')
/** Un Buffer de Node como el ArrayBuffer que recibe la WebView. */
const comoArrayBuffer = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer

test('cifrado: lo de la PC lo lee la tablet y al revés, y un paquete repetido o cambiado se descarta', async () => {
  const enPc = pc.crearSesion(llave, reto)
  const enTablet = await tablet.crearSesion(llave, reto)

  for (const texto of ['{"tipo":"hola"}', 'segundo', 'tercero']) {
    const paquete = enPc.cifrar(pc.TEXTO, texto)
    const claro = await enTablet.descifrar(comoArrayBuffer(paquete))
    assert.equal(new TextDecoder().decode(claro!.datos), texto)
    // el mismo paquete otra vez (alguien lo grabó y lo reenvía): se descarta
    assert.equal(await enTablet.descifrar(comoArrayBuffer(paquete)), null)
  }

  const deTablet = Buffer.from(await enTablet.cifrar(tablet.BINARIO, new Uint8Array([1, 2, 3])))
  const claro = enPc.descifrar(deTablet)
  assert.deepEqual([claro!.tipo, ...claro!.datos], [pc.BINARIO, 1, 2, 3])
  assert.equal(enPc.descifrar(deTablet), null)

  // un byte cambiado en el camino
  const cambiado = Buffer.from(await enTablet.cifrar(tablet.TEXTO, 'tocar'))
  cambiado[20] ^= 1
  assert.equal(enPc.descifrar(cambiado), null)
  // y lo que la PC manda no se puede devolver a la PC (cada dirección tiene su llave)
  assert.equal(enPc.descifrar(enPc.cifrar(pc.TEXTO, 'eco')), null)
})

test('firma del reto: la de la tablet la acepta la PC; con otra llave, no', async () => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'mirador-prueba-'))
  try {
    const vinculos = iniciarVinculos(carpeta)
    const v = vinculos.crear('Tablet de prueba', llave)
    const vinculo = { id: v.id, llave, direcciones: [], puerto: 1, equipo: 'PC' }
    assert.ok(vinculos.comprobar(v.id, reto, await firmar(vinculo, reto)))
    assert.equal(vinculos.comprobar(v.id, reto, await firmar({ ...vinculo, llave: Buffer.alloc(32, 1).toString('base64') }, reto)), null)
    // el archivo se guardó entero y se vuelve a leer igual
    assert.equal(iniciarVinculos(carpeta).existe(v.id), true)
  } finally {
    fs.rmSync(carpeta, { recursive: true, force: true })
  }
})

test('vínculo por código: la tablet y la PC acuerdan la misma llave', async () => {
  const codigo = 'K7QM3XPA'
  let llaveDePc = ''
  // la parte del agente (servidor.ts + alEmparejar de main.ts), sin todo lo demás
  const servidor = new WebSocketServer({ port: 0 })
  servidor.on('connection', ws =>
    ws.on('message', datos => {
      const m = JSON.parse(String(datos))
      const pedido = abrirSobre<{ publica: string }>(codigo, 'pedido', m.sobre)
      const acuerdo = acordarLlave(pedido.publica, codigo)
      llaveDePc = acuerdo.llave
      const respuesta = { publica: acuerdo.publica, id: 'id-1', direcciones: ['10.0.0.2'], puerto: 47200, equipo: 'PC', equipoId: 'pc-1' }
      ws.send(JSON.stringify({ tipo: 'emparejado', sobre: cerrarSobre(codigo, 'respuesta', respuesta) }))
      setTimeout(() => ws.close(4010), 50)
    }),
  )
  await new Promise(listo => servidor.once('listening', listo))
  try {
    const puerto = (servidor.address() as { port: number }).port
    const vinculo = await emparejar('127.0.0.1', puerto, 'k7qm-3xpa', 'Tablet de prueba')
    assert.equal(vinculo.llave, llaveDePc)
    assert.deepEqual(vinculo.direcciones, ['127.0.0.1', '10.0.0.2'])
  } finally {
    servidor.close()
  }
})

test('deck: un botón con datos malos se descarta y uno bueno se queda', () => {
  const modo = (cambio: object) => ({ id: 'm', nombre: 'Modo', accion: { tipo: 'modo', modo: { abrir: [], cerrar: [], ...cambio } } })
  const deck = normalizarDeck({
    columnas: 3,
    filas: 1,
    paginas: [
      {
        botones: [
          { id: 'a', nombre: 'OBS raro', accion: { tipo: 'obs', accion: 'borrar-todo' } },
          { id: 'b', nombre: 'Otro tipo', accion: { tipo: 'formatear' } },
          modo({ cerrar: [{ proceso: '..\\..\\Windows\\x.exe' }, { proceso: 'a*b' }, { proceso: 'Discord' }], energia: { guid: 'no es un guid' } }),
        ],
      },
    ],
  })
  const [a, b, c] = deck!.paginas[0].botones
  assert.equal(a, null)
  assert.equal(b, null)
  assert.ok(c && c.accion.tipo === 'modo')
  assert.deepEqual(
    c.accion.modo.cerrar.map(x => x.proceso),
    ['Discord'],
  )
  assert.equal(c.accion.modo.energia, undefined)
  assert.equal(normalizarDeck({ paginas: [] }), null)
})

test('ajustes de pantalla: lo que venga raro de la tablet no llega a FFmpeg', () => {
  assert.deepEqual(ajustesDePantalla({ modo: 'x', resolucion: '1920x1080; calc', fps: 1000, mbits: '99M' }), { modo: 'ampliar', resolucion: null, fps: 60, mbits: 12 })
  assert.deepEqual(ajustesDePantalla({ modo: 'duplicar', resolucion: '1920x1080', fps: 30, mbits: 6 }), { modo: 'duplicar', resolucion: '1920x1080', fps: 30, mbits: 6 })
  assert.equal(ajustesDePantalla(undefined).fps, 60)
})
