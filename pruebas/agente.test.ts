/** Piezas sueltas del agente: los .json, las letras, abrir programas y los modos. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { iniciarAjustes } from '../agente/ajustes.ts'
import { leerJson } from '../agente/archivo.ts'
import { iniciarLetras } from '../agente/letras.ts'
import type { Letra, Musica } from '../shared/protocolo.ts'

const carpetaNueva = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mirador-agente-'))
async function hasta(listo: () => unknown) {
  for (let i = 0; i < 300 && !listo(); i++) await new Promise(r => setTimeout(r, 10))
  assert.ok(listo(), 'no pasó a tiempo')
}

test('ajustes: si Windows no deja leer el archivo un momento, no se pierde', t => {
  const carpeta = carpetaNueva()
  const archivo = path.join(carpeta, 'ajustes.json')
  const id = iniciarAjustes(carpeta).equipoId()
  const antes = fs.readFileSync(archivo, 'utf8')
  const leer = fs.readFileSync
  let fallos = 2
  t.mock.method(fs, 'readFileSync', ((...a: Parameters<typeof leer>) => {
    if (fallos-- > 0) throw Object.assign(new Error('ocupado'), { code: 'EBUSY' })
    return leer(...a)
  }) as typeof leer)
  assert.equal(iniciarAjustes(carpeta).equipoId(), id)
  // ocupado sin parar: lanza el error y no escribe nada encima
  fallos = Infinity
  assert.throws(() => iniciarAjustes(carpeta), /No se pudo leer/)
  t.mock.restoreAll()
  assert.equal(fs.readFileSync(archivo, 'utf8'), antes)
  assert.equal(leerJson(path.join(carpeta, 'no-existe.json'), d => d), null)
})

test('letras: si la duración correcta llega después que el título, se vuelve a buscar', async t => {
  const pedidas: string[] = []
  t.mock.method(globalThis, 'fetch', (async (url: string) => {
    const u = new URL(url)
    const duracion = u.searchParams.get('duration')
    pedidas.push(duracion ?? 'texto')
    if (u.pathname.endsWith('/get')) return duracion === '200' ? Response.json({ duration: 200, syncedLyrics: '[00:01.00] la la' }) : new Response('', { status: 404 })
    return Response.json([])
  }) as typeof fetch)
  let letra: Letra | null = null
  const letras = iniciarLetras(carpetaNueva(), { cambio: l => (letra = l), activas: () => true })
  const suena = (titulo: string, duracion: number) =>
    letras.alCambiarMusica({ activa: true, titulo, artista: 'Alguien', album: '', duracion } as Musica)

  suena('Una', 341) // todavía la duración de la anterior
  await hasta(() => letra?.estado === 'sin-letra')
  suena('Una', 200)
  await hasta(() => letra?.estado === 'sincronizada')
  const cuantas = pedidas.length
  suena('Una', 201.5) // ya tiene letra: no se busca más
  assert.equal(pedidas.length, cuantas)

  // la duración cambia mientras se busca: gana la última
  suena('Otra', 341)
  suena('Otra', 200)
  await hasta(() => letra?.estado === 'sincronizada')
  await new Promise(r => setTimeout(r, 50))
  assert.equal(letra!.estado, 'sincronizada')

  // una transmisión en vivo, cuya duración crece sin parar, no llena de pedidos a lrclib
  pedidas.length = 0
  for (let i = 0; i < 20; i++) suena('En vivo', 1000 + i * 5)
  await hasta(() => letra?.estado === 'sin-letra')
  assert.equal(pedidas.filter(p => p !== 'texto').length, 3)
})

test('abrir un programa con argumentos: .exe, acceso directo y .bat en carpetas con espacios', { skip: process.platform !== 'win32' }, async () => {
  const carpeta = path.join(carpetaNueva(), 'con espacios')
  fs.mkdirSync(carpeta)
  const guion = path.join(carpeta, 'guion.cjs')
  fs.writeFileSync(guion, `require('node:fs').writeFileSync(process.argv[2], JSON.stringify({ args: process.argv.slice(3), cwd: process.cwd() }))`)
  const bat = path.join(carpeta, 'prueba.bat')
  fs.writeFileSync(bat, `@"${process.execPath}" "${guion}" %*\r\n`)
  Object.assign(globalThis, {
    shellDePrueba: {
      readShortcutLink: (ruta: string) => (ruta.includes('tienda') ? { target: '' } : { target: process.execPath, args: `"${guion}"`, cwd: carpeta }),
    },
  })
  const { ejecutar } = await import('../agente/acciones.ts')
  const probar = async (ruta: string, previos: string) => {
    const salida = path.join(carpeta, `${Math.random()}.json`)
    await ejecutar({ tipo: 'app', ruta, argumentos: `${previos}"${salida}" --perfil="Uno Dos" tres` }, null as never)
    await hasta(() => fs.existsSync(salida) && fs.readFileSync(salida, 'utf8'))
    return JSON.parse(fs.readFileSync(salida, 'utf8'))
  }
  const esperados = ['--perfil=Uno Dos', 'tres']
  assert.deepEqual((await probar(process.execPath, `"${guion}" `)).args, esperados)
  assert.deepEqual((await probar(bat, '')).args, esperados)
  assert.deepEqual(await probar('C:\\menu\\app.lnk', ''), { args: esperados, cwd: carpeta })
  await assert.rejects(ejecutar({ tipo: 'app', ruta: 'C:\\menu\\tienda.lnk', argumentos: '-x' }, null as never), /elige el \.exe/)
  await assert.rejects(ejecutar({ tipo: 'app', ruta: guion, argumentos: '-x' }, null as never), /No se pudo abrir/)
})

test('modos: el encendido sobrevive a un reinicio y se puede apagar', async () => {
  const { iniciarModos } = await import('../agente/modos.ts')
  const archivo = path.join(carpetaNueva(), 'modo.json')
  const pc = { volumen: 30 }
  const ayudante = {
    sistema: async () => ({ salidas: [], salida: null, volumen: pc.volumen, brillo: null, noMolestar: null }),
    volumenFijar: async (v: number) => void (pc.volumen = v),
  } as never
  const modo = { cerrar: [], abrir: [], salida: null, volumen: 80, noMolestar: null, energia: null, brillo: null } as never
  await iniciarModos({ ayudante, archivo, alCambiar: () => {} }).tocar('juego', modo)
  assert.equal(pc.volumen, 80)

  // «reinicio»: otro iniciarModos con el mismo archivo. Sin plan de energía: apagar no debe tocar el de esta PC
  const guardado = JSON.parse(fs.readFileSync(archivo, 'utf8'))
  fs.writeFileSync(archivo, JSON.stringify({ ...guardado, antes: { ...guardado.antes, energia: null } }))
  let activo: string | null = null
  const modos = iniciarModos({ ayudante, archivo, alCambiar: a => (activo = a) })
  assert.equal(activo, 'juego')
  await modos.tocar('juego', modo)
  assert.equal(pc.volumen, 30)
  assert.equal(activo, null)
  assert.equal(JSON.parse(fs.readFileSync(archivo, 'utf8')).activo, null)
})
