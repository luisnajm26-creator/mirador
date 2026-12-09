import type { Sistema } from '../../../shared/protocolo'
import { usePanel } from '../estado/panel'
import { calor, type Calor } from '../lib/calor'
import { duracion } from '../lib/formato'
import { Dato } from '../seda/Dato'
import { IconoEscudo } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'

const NOMBRES = { cpu: 'el procesador', gpu: 'la gráfica', puntoCaliente: 'el punto caliente de la gráfica' } as const
const SIN_PAUSA_S = 2 * 3600
const SIN_REINICIAR_S = 7 * 86400

interface Alerta {
  id: string
  nivel: Exclude<Calor, 'fresco'>
  texto: string
}

/**
 * Lo que conviene revisar ahora, de lo más grave a lo menos. Cada regla mira un dato que ya llega:
 * nada de esto le pide algo nuevo a la PC, salvo lo de hoy (`salud`, lo cuenta el agente).
 */
export function alertas(s: Sistema): Alerta[] {
  const lista: Alerta[] = []
  const t = s.sensores
  const ahora = { cpu: t?.cpu.temperatura, gpu: t?.gpu?.temperatura, puntoCaliente: t?.gpu?.puntoCaliente }
  for (const [pieza, grados] of Object.entries(ahora) as [keyof typeof NOMBRES, number | null | undefined][]) {
    if (grados != null && calor(pieza, grados) === 'caliente')
      lista.push({ id: `caliente-${pieza}`, nivel: 'caliente', texto: `Ahora ${NOMBRES[pieza]} está a ${Math.round(grados)} °C.` })
  }
  // las gráficas apagan el ventilador con poca carga; parado y tibia ya no es normal
  if (t?.gpu?.ventilador === 0 && t.gpu.temperatura != null && calor('gpu', t.gpu.temperatura) !== 'fresco')
    lista.push({ id: 'ventilador', nivel: 'caliente', texto: `El ventilador de la gráfica está parado a ${Math.round(t.gpu.temperatura)} °C.` })
  for (const d of s.discos) {
    const libre = 1 - d.usado / d.total
    if (libre < 0.1)
      lista.push({ id: `disco-${d.nombre}`, nivel: libre < 0.05 ? 'caliente' : 'tibio', texto: `Al disco ${d.nombre} le queda ${Math.round(libre * 100)} % libre.` })
  }
  const ram = s.ram.usada / s.ram.total
  if (ram >= 0.9) lista.push({ id: 'ram', nivel: 'tibio', texto: `La memoria está al ${Math.round(ram * 100)} %.` })
  for (const [pieza, c] of Object.entries(s.salud?.calor ?? {}) as [keyof typeof NOMBRES, { maxima: number; caliente: number }][]) {
    if (c.caliente >= 60)
      lista.push({ id: `hoy-${pieza}`, nivel: 'tibio', texto: `Hoy ${NOMBRES[pieza]} pasó ${duracion(c.caliente)} caliente (máx. ${Math.round(c.maxima)} °C).` })
  }
  if (s.salud && s.salud.usoSeguido >= SIN_PAUSA_S)
    lista.push({ id: 'pausa', nivel: 'tibio', texto: `Llevas ${duracion(s.salud.usoSeguido)} sin pausa: descansa la vista unos minutos.` })
  if (s.encendida >= SIN_REINICIAR_S)
    lista.push({ id: 'reiniciar', nivel: 'tibio', texto: `Lleva ${Math.floor(s.encendida / 86400)} días sin reiniciar: reiniciar aplica actualizaciones y libera memoria.` })
  return lista.sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'caliente' ? -1 : 1))
}

/** Seguridad de la PC: lo que hay que revisar y los números de hoy. */
export function Salud({ orden }: { orden: number }) {
  const s = usePanel(st => st.sistema)
  if (!s) return null
  const lista = alertas(s)
  const hoy = s.salud
  const maxima = (p: 'cpu' | 'gpu') => hoy?.calor[p]?.maxima
  return (
    <Tarjeta area="salud" orden={orden}>
      <Etiqueta icono={<IconoEscudo />} texto="Salud" extra={lista.length === 0 ? 'Todo en orden' : `${lista.length} para revisar`} />
      <div className="datos">
        {hoy && <span className="dato"><span className="dato-nombre">Uso hoy</span>{duracion(hoy.usoHoy)}</span>}
        {hoy && (
          <span className="dato" data-calor={hoy.usoSeguido >= SIN_PAUSA_S ? 'tibio' : undefined}>
            <span className="dato-nombre">Sin pausa</span>
            {duracion(hoy.usoSeguido)}
          </span>
        )}
        <span className="dato" data-calor={s.encendida >= SIN_REINICIAR_S ? 'tibio' : undefined}>
          <span className="dato-nombre">Encendida</span>
          {duracion(s.encendida)}
        </span>
        <Dato nombre="Máx. CPU" valor={maxima('cpu')} unidad="°C" calor={maxima('cpu') != null ? calor('cpu', maxima('cpu')!) : undefined} />
        <Dato nombre="Máx. GPU" valor={maxima('gpu')} unidad="°C" calor={maxima('gpu') != null ? calor('gpu', maxima('gpu')!) : undefined} />
      </div>
      <ul className="salud-lista">
        {lista.map(a => (
          <li key={a.id} className="salud-alerta" data-calor={a.nivel}>
            {a.texto}
          </li>
        ))}
      </ul>
    </Tarjeta>
  )
}
