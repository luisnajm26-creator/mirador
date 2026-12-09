import { AhoraSuena } from '../musica/AhoraSuena'
import { Letra } from '../musica/Letra'
import { useColoresMusica } from '../musica/colores'
import { Espectro, Espectrograma, Sonoridad } from '../musica/Visuales'
import { Discos } from '../tarjetas/Discos'
import { Gpu } from '../tarjetas/Gpu'
import { Memoria } from '../tarjetas/Memoria'
import { Procesador } from '../tarjetas/Procesador'
import { Red } from '../tarjetas/Red'
import { Reloj } from '../tarjetas/Reloj'
import { ResumenAvisos, ResumenIA, ResumenModos, ResumenMusica, ResumenPC } from '../tarjetas/Resumen'
import { Salud } from '../tarjetas/Salud'
import { Temperaturas } from '../tarjetas/Temperaturas'

/** Inicio: un vistazo a todo; cada tarjeta lleva a su página. El acomodo lo decide la rejilla en CSS. */
export function Inicio() {
  return (
    <div className="rejilla inicio">
      <Reloj orden={0} />
      <ResumenPC orden={1} />
      <ResumenMusica orden={2} />
      <ResumenAvisos orden={3} />
      <ResumenIA orden={4} />
      <ResumenModos orden={5} />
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

/** Rendimiento: el detalle de la PC, con dos minutos de historia. */
export function Rendimiento() {
  return (
    <div className="rejilla rendimiento">
      <Procesador orden={0} />
      <Gpu orden={1} />
      <Temperaturas orden={2} />
      <Memoria orden={3} />
      <Red orden={4} />
      <Salud orden={5} />
      <Discos orden={6} />
    </div>
  )
}
