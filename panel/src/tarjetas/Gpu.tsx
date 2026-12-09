import { historial } from '../estado/historial'
import { usePanel } from '../estado/panel'
import { calor } from '../lib/calor'
import { Cifra } from '../seda/Cifra'
import { Dato } from '../seda/Dato'
import { Grafica } from '../seda/Grafica'
import { IconoGpu } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'

/** La tarjeta gráfica: carga, temperatura, punto caliente, VRAM, consumo y FPS si hay un juego. */
export function Gpu({ orden }: { orden: number }) {
  const gpu = usePanel(s => s.sistema?.sensores?.gpu)
  const hayDatos = usePanel(s => s.sistema !== null)
  if (!hayDatos) return null

  if (!gpu) {
    return (
      <Tarjeta area="gpu" orden={orden}>
        <Etiqueta icono={<IconoGpu />} texto="Gráfica" />
        <p className="aviso">Esperando al programa de sensores. Si no aparece, compílalo en la PC con npm run sensores.</p>
      </Tarjeta>
    )
  }

  // «AMD Radeon RX 5700 XT» → «RX 5700 XT» (la marca ya se adivina)
  const nombre = gpu.nombre.replace(/^(AMD Radeon|NVIDIA GeForce|Intel\(R\)|Intel)\s+/i, '')
  const vramGb = gpu.memoriaUsada != null ? gpu.memoriaUsada / 1024 : null

  return (
    <Tarjeta area="gpu" orden={orden}>
      <Etiqueta icono={<IconoGpu />} texto="Gráfica" extra={nombre} />
      <div className="fila-numero">
        <span className="numero numero-grande">
          <Cifra texto={String(Math.round(gpu.carga ?? 0))} />
          <span className="unidad">%</span>
        </span>
        {/* «Fullscreen FPS» cuenta lo que esté en pantalla completa, también un fondo animado
            (Wallpaper Engine marcaba 30 sin ningún juego): solo se muestra si la GPU trabaja de verdad */}
        {gpu.fps != null && (gpu.carga ?? 0) >= 15 && (
          <span className="fps">
            <span className="numero numero-medio">
              <Cifra texto={String(Math.round(gpu.fps))} />
            </span>
            <span className="fps-nombre">FPS</span>
          </span>
        )}
      </div>
      <div className="datos">
        <Dato valor={gpu.temperatura} unidad="°C" calor={gpu.temperatura != null ? calor('gpu', gpu.temperatura) : undefined} />
        <Dato valor={gpu.potencia} unidad="W" />
        <Dato valor={vramGb} unidad={gpu.memoriaTotal ? `/ ${Math.round(gpu.memoriaTotal / 1024)} GB` : 'GB'} decimales={1} />
      </div>
      {/* carga y temperatura van de 0 a 100 (% y °C): comparten la escala */}
      <div className="leyenda">
        <span style={{ color: 'var(--violeta)' }}>Carga %</span>
        {gpu.temperatura != null && <span className="color-ambar">Temperatura °C</span>}
      </div>
      <Grafica
        alBorde
        segundos={120}
        tope={100}
        etiqueta={() => '100'}
        lineas={[
          { serie: historial.gpu, color: '--violeta' },
          { serie: historial.gpuTemperatura, color: '--ambar', soloLinea: true },
        ]}
      />
    </Tarjeta>
  )
}
