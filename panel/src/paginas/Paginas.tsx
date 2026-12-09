import { historial } from '../estado/historial'
import { usePanel } from '../estado/panel'
import { AhoraSuena } from '../musica/AhoraSuena'
import { Letra } from '../musica/Letra'
import { useColoresMusica } from '../musica/colores'
import { Espectro, Espectrograma, Sonoridad } from '../musica/Visuales'
import { Grafica } from '../seda/Grafica'
import { IconoChip, IconoGpu } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'
import { Discos } from '../tarjetas/Discos'
import { Gpu } from '../tarjetas/Gpu'
import { Memoria } from '../tarjetas/Memoria'
import { Nucleos } from '../tarjetas/Nucleos'
import { Procesador } from '../tarjetas/Procesador'
import { Red } from '../tarjetas/Red'
import { Reloj } from '../tarjetas/Reloj'
import { Salud } from '../tarjetas/Salud'
import { Temperaturas } from '../tarjetas/Temperaturas'

/** Inicio: el resumen. El acomodo (horizontal o vertical) lo decide la rejilla en CSS. */
export function Inicio() {
  return (
    <div className="rejilla inicio">
      <Reloj orden={0} />
      <Procesador orden={1} />
      <Gpu orden={2} />
      <Memoria orden={3} />
      <Red orden={4} />
      <Discos orden={5} />
    </div>
  )
}

/** Música: lo que suena y cómo suena. Los colores salen de la portada (--musica). */
export function Musica() {
  const colores = useColoresMusica()
  return (
    <div className="rejilla musica" style={colores as React.CSSProperties}>
      <AhoraSuena orden={0} />
      <Letra orden={1} />
      <Espectro orden={2} />
      <Espectrograma orden={3} />
      <Sonoridad orden={4} />
    </div>
  )
}

/** Carga y temperatura juntas: las dos van de 0 a 100 (% y °C), así comparten la escala. */
function CargaYTemperatura(props: {
  area: string
  orden: number
  titulo: string
  icono: React.ReactNode
  carga: typeof historial.cpu
  temperatura: typeof historial.cpu
  color: string
  /** si ya llega la temperatura (la de la CPU necesita las temperaturas completas) */
  hayTemperatura: boolean
}) {
  return (
    <Tarjeta area={props.area} orden={props.orden}>
      <Etiqueta icono={props.icono} texto={props.titulo} extra="Últimos 2 min" />
      <div className="leyenda">
        <span style={{ color: `var(${props.color})` }}>Carga %</span>
        {props.hayTemperatura && <span className="color-ambar">Temperatura °C</span>}
      </div>
      <Grafica
        alBorde
        segundos={120}
        tope={100}
        etiqueta={() => '100'}
        lineas={[
          { serie: props.carga, color: props.color },
          { serie: props.temperatura, color: '--ambar', soloLinea: true },
        ]}
      />
    </Tarjeta>
  )
}

/** Rendimiento: más detalle, temperaturas y dos minutos de historia. */
export function Rendimiento() {
  const tempCpu = usePanel(s => s.sistema?.sensores?.cpu.temperatura != null)
  const tempGpu = usePanel(s => s.sistema?.sensores?.gpu?.temperatura != null)
  return (
    <div className="rejilla rendimiento">
      <Nucleos orden={0} />
      <Temperaturas orden={1} />
      <CargaYTemperatura area="cpu2" orden={2} titulo="Procesador" icono={<IconoChip />} carga={historial.cpu} temperatura={historial.cpuTemperatura} color="--acento" hayTemperatura={tempCpu} />
      <CargaYTemperatura area="gpu2" orden={3} titulo="Gráfica" icono={<IconoGpu />} carga={historial.gpu} temperatura={historial.gpuTemperatura} color="--violeta" hayTemperatura={tempGpu} />
      <Salud orden={4} />
    </div>
  )
}
