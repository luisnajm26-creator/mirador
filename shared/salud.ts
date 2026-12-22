/**
 * ¿Lo que marca la PC es normal para lo que está haciendo? La misma temperatura dice cosas distintas
 * jugando que en el escritorio, así que cada lectura se juzga con su carga y con si hay un juego.
 *
 * Usa promedios de medio minuto, no el valor del segundo: un Ryzen 7000 sube 20 °C de golpe al abrir
 * un programa y eso no es un problema. Los topes son los de los fabricantes: 95 °C el procesador
 * (ahí se frena solo) y 110 °C el punto caliente de la gráfica.
 */
import type { Sistema } from './protocolo.js'

export type Nivel = 'fresco' | 'tibio' | 'caliente'

/** Promedios del último medio minuto; null si ese dato no llega. */
export interface Medias {
  cpu: number | null
  gpu: number | null
  cpuTemp: number | null
  gpuTemp: number | null
  puntoCaliente: number | null
}
export interface Lectura {
  id: 'cpu' | 'gpu' | 'puntoCaliente'
  nombre: string
  grados: number
  /** 0–1: qué tan cerca está de su tope */
  parte: number
  nivel: Nivel
  /** «Normal jugando», «Alto sin carga»… */
  nota: string
}
export interface Consejo {
  id: string
  nivel: Exclude<Nivel, 'fresco'>
  texto: string
  /** qué hacer */
  accion: string
}

const SIN_PAUSA_S = 2 * 3600
const SIN_REINICIAR_S = 7 * 86400
const tiempo = (s: number) => (s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`)

export function evaluarSalud(s: Sistema, m: Medias, jugando: boolean): { resumen: string; lecturas: Lectura[]; consejos: Consejo[] } {
  const lecturas: Lectura[] = []
  const consejos: Consejo[] = []
  const decir = (id: string, nivel: Consejo['nivel'], texto: string, accion: string) => consejos.push({ id, nivel, texto, accion })
  const normal = (carga: number | null) => (jugando ? 'Normal jugando' : (carga ?? 0) > 60 ? 'Normal con carga' : 'Normal')

  const cpu = m.cpuTemp
  if (cpu != null) {
    const quieto = !jugando && m.cpu != null && m.cpu < 20
    const g = Math.round(cpu)
    let nivel: Nivel = 'fresco'
    let nota = normal(m.cpu)
    if (cpu >= 94) {
      nivel = 'caliente'
      nota = 'En su tope'
      decir('cpu', nivel, `El procesador está en su tope (${g} °C) y baja su velocidad para protegerse.`, 'Cierra lo que no uses. Si se repite, limpia el disipador y revisa que su ventilador gire.')
    } else if (quieto && cpu >= 75) {
      nivel = 'tibio'
      nota = 'Alto sin carga'
      decir('cpu', nivel, `El procesador está a ${g} °C casi sin trabajar.`, 'No es normal: suele ser polvo, el ventilador o la pasta térmica.')
    } else if (cpu >= 88) {
      nivel = 'tibio'
      nota = jugando ? 'Alto, aun jugando' : 'Alto'
      decir('cpu', nivel, `El procesador va alto (${g} °C), pero lo aguanta: su tope es 95 °C.`, 'Si lo ves así seguido, limpia el polvo o mejora el aire del gabinete.')
    }
    lecturas.push({ id: 'cpu', nombre: 'Procesador', grados: cpu, parte: cpu / 95, nivel, nota })
  }

  const gpu = m.gpuTemp
  const punto = m.puntoCaliente
  if (gpu != null) {
    const quieta = !jugando && m.gpu != null && m.gpu < 20
    const g = Math.round(gpu)
    let nivel: Nivel = 'fresco'
    let nota = normal(m.gpu)
    if (gpu >= 95) {
      nivel = 'caliente'
      nota = 'Demasiado alta'
      decir('gpu', nivel, `La gráfica está a ${g} °C, demasiado aun jugando.`, 'Baja los gráficos o limita los FPS, y revisa que sus ventiladores giren.')
    } else if (quieta && gpu >= 65) {
      nivel = 'tibio'
      nota = 'Alta sin carga'
      decir('gpu', nivel, `La gráfica está a ${g} °C casi sin trabajar.`, 'Revisa que sus ventiladores giren y que el gabinete tenga aire.')
    } else if (gpu >= 86) {
      nivel = 'tibio'
      nota = jugando ? 'Alta, aun jugando' : 'Alta'
      decir('gpu', nivel, `La gráfica va alta (${g} °C).`, 'Limitar los FPS del juego es lo que más la enfría.')
    } else if (s.sensores?.gpu?.ventilador === 0 && gpu >= 70) {
      nivel = 'caliente'
      nota = 'Sin ventilador'
      decir('ventilador', nivel, `El ventilador de la gráfica está parado a ${g} °C.`, 'Debería girar: revisa la curva en AMD Software o si algo lo traba.')
    }
    lecturas.push({ id: 'gpu', nombre: 'Gráfica', grados: gpu, parte: gpu / 100, nivel, nota })
  }
  if (punto != null) {
    const p = Math.round(punto)
    let nivel: Nivel = 'fresco'
    let nota = normal(m.gpu)
    if (punto >= 108) {
      nivel = 'caliente'
      nota = 'En su tope'
      decir('punto', nivel, `El punto caliente de la gráfica está en su tope (${p} °C).`, 'Baja los gráficos o limita los FPS.')
    } else if (punto >= 100) {
      nivel = 'tibio'
      nota = 'Alto'
    } else if (gpu != null && punto - gpu > 30) {
      nivel = 'tibio'
      nota = 'Muy por encima'
      decir('punto', nivel, `El punto caliente va ${p - Math.round(gpu)} °C por encima de la gráfica.`, 'Lo normal es menos de 25. Suele ser pasta térmica gastada.')
    }
    lecturas.push({ id: 'puntoCaliente', nombre: 'Punto caliente', grados: punto, parte: punto / 110, nivel, nota })
  }

  // la carga: que la gráfica esté al 99 % jugando es lo que se busca; sin juego, no
  if (!jugando && m.gpu != null && m.gpu >= 80) decir('carga-gpu', 'tibio', `Algo usa la gráfica al ${Math.round(m.gpu)} % sin ningún juego.`, 'Míralo en el Administrador de tareas, en la columna GPU.')
  if (m.cpu != null && m.cpu >= 90)
    decir(
      'carga-cpu',
      'tibio',
      `El procesador va al ${Math.round(m.cpu)} %${jugando ? ' y puede frenar el juego' : ''}.`,
      jugando ? 'Cierra el navegador y lo que corra detrás.' : 'Si no estás compilando o exportando, mira en el Administrador de tareas qué lo usa.',
    )
  const ram = s.ram.usada / Math.max(1, s.ram.total)
  if (ram >= 0.9) decir('ram', 'tibio', `La memoria está al ${Math.round(ram * 100)} %.`, 'Cierra pestañas y programas: al llenarse, todo se traba.')
  const g = s.sensores?.gpu
  if (jugando && g?.memoriaUsada != null && g.memoriaTotal && g.memoriaUsada / g.memoriaTotal >= 0.95)
    decir('vram', 'tibio', 'La memoria de video está llena.', 'Baja la calidad de las texturas para evitar tirones.')

  for (const d of s.discos) {
    const libre = 1 - d.usado / Math.max(1, d.total)
    if (libre < 0.1) decir(`disco-${d.nombre}`, libre < 0.05 ? 'caliente' : 'tibio', `Al disco ${d.nombre} le queda ${Math.round(libre * 100)} % libre.`, 'Un SSD casi lleno se vuelve lento: libera espacio.')
  }
  const nombres = { cpu: 'el procesador', gpu: 'la gráfica', puntoCaliente: 'el punto caliente de la gráfica' }
  for (const [pieza, c] of Object.entries(s.salud?.calor ?? {}) as [keyof typeof nombres, { maxima: number; caliente: number }][])
    if (c.caliente >= 120 && !consejos.some(x => x.id === pieza || (x.id === 'punto' && pieza === 'puntoCaliente')))
      decir(`hoy-${pieza}`, 'tibio', `Hoy ${nombres[pieza]} pasó ${tiempo(c.caliente)} cerca de su tope (${Math.round(c.maxima)} °C).`, 'Si pasa todos los días, toca limpiar el polvo.')
  if (s.salud && s.salud.usoSeguido >= SIN_PAUSA_S) decir('pausa', 'tibio', `Llevas ${tiempo(s.salud.usoSeguido)} sin pausa.`, 'Descansa la vista y estira unos 5 minutos.')
  if (s.encendida >= SIN_REINICIAR_S) decir('reiniciar', 'tibio', `Lleva ${Math.floor(s.encendida / 86400)} días sin reiniciar.`, 'Reiniciar aplica actualizaciones y libera memoria.')

  // sort es estable: dentro de cada nivel queda el orden de arriba (primero lo que calienta)
  consejos.sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'caliente' ? -1 : 1))
  const resumen = consejos.length ? `${consejos.length} para revisar` : jugando ? 'Normal para jugar' : 'Todo en orden'
  return { resumen, lecturas, consejos }
}
