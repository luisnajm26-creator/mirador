/** Lo que el panel decide solo: la salud según lo que haces, el ritmo del plan y las fechas. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CINCO_HORAS, proyectar } from '../panel/src/lib/limites.ts'
import { cuentaRegresiva, pascua, temporadaDe } from '../panel/src/temporada/fechas.ts'
import type { Sistema } from '../shared/protocolo.ts'
import { evaluarSalud } from '../shared/salud.ts'

const PC = { cpu: { carga: 0, nucleos: [] }, ram: { usada: 8, total: 32 }, red: { bajada: 0, subida: 0 }, discos: [], encendida: 60, sensores: null } satisfies Sistema
const medias = (cpu: number, cpuTemp: number, gpu: number, gpuTemp: number, puntoCaliente = gpuTemp + 12) => ({ cpu, cpuTemp, gpu, gpuTemp, puntoCaliente })
const ids = (r: ReturnType<typeof evaluarSalud>) => r.consejos.map(c => c.id)

test('salud: lo mismo es normal jugando y raro sin hacer nada', () => {
  const jugando = evaluarSalud(PC, medias(55, 78, 99, 80), true)
  assert.deepEqual(ids(jugando), [])
  assert.equal(jugando.resumen, 'Normal para jugar')
  assert.ok(jugando.lecturas.every(l => l.nota === 'Normal jugando'))

  assert.deepEqual(ids(evaluarSalud(PC, medias(5, 78, 3, 70), false)), ['cpu', 'gpu'])
  assert.deepEqual(ids(evaluarSalud(PC, medias(30, 60, 95, 75), false)), ['carga-gpu'])
})

test('salud: el tope del procesador va primero; sin sensores no inventa lecturas', () => {
  const r = evaluarSalud({ ...PC, ram: { usada: 31, total: 32 } }, medias(97, 95, 99, 80), true)
  assert.deepEqual(ids(r), ['cpu', 'carga-cpu', 'ram'])
  assert.equal(r.consejos[0].nivel, 'caliente')
  assert.deepEqual(evaluarSalud(PC, { cpu: null, gpu: null, cpuTemp: null, gpuTemp: null, puntoCaliente: null }, false), { resumen: 'Todo en orden', lecturas: [], consejos: [] })
})

test('límites: avisa si a este ritmo se acaba antes de reiniciarse', () => {
  const ahora = Date.UTC(2026, 11, 22, 12)
  const con = (porcentaje: number, pasado: number) => proyectar({ porcentaje, reinicia: ahora + CINCO_HORAS * (1 - pasado) }, CINCO_HORAS, ahora)
  assert.deepEqual(con(30, 0.5), { alFinal: 60, seAcaba: null })
  // 80 % a la mitad: el resto (20 %) dura un cuarto de lo que ya pasó
  assert.deepEqual(con(80, 0.5), { alFinal: 160, seAcaba: ahora + (CINCO_HORAS * 0.5) / 4 })
  assert.equal(con(5, 0.02), null)
  assert.equal(proyectar({ porcentaje: 50, reinicia: null }, CINCO_HORAS, ahora), null)
})

test('fechas de México: las fijas, las que se mueven y la cuenta regresiva', () => {
  const de = (a: number, m: number, d: number) => temporadaDe(new Date(a, m - 1, d, 23, 30))?.id
  assert.equal(de(2026, 12, 22), 'posadas')
  assert.equal(de(2026, 12, 12), 'guadalupe')
  assert.equal(de(2026, 12, 31), 'anio-nuevo')
  assert.equal(de(2027, 1, 2), 'anio-nuevo')
  assert.equal(de(2027, 1, 6), 'reyes')
  assert.equal(de(2027, 1, 20), undefined)
  assert.equal(de(2027, 9, 15), 'independencia')
  assert.equal(de(2027, 11, 2), 'muertos')
  assert.equal(pascua(2027).toDateString(), new Date(2027, 2, 28).toDateString())
  assert.equal(pascua(2025).toDateString(), new Date(2025, 3, 20).toDateString())
  assert.equal(de(2027, 3, 26), 'semana-santa')
  assert.equal(de(2027, 6, 20), 'padre') // tercer domingo
  assert.equal(cuentaRegresiva(new Date(2026, 11, 22)), 'Faltan 3 días para Navidad')
  assert.equal(cuentaRegresiva(new Date(2026, 11, 31)), 'Mañana es Año Nuevo')
})
