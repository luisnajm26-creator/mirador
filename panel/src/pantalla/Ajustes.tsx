/**
 * Los ajustes de la pantalla de la PC, en una hoja: ampliar o duplicar, resolución, cuadros por
 * segundo y calidad. Se aplican al tocar; si se está viendo, el video cambia en un par de segundos.
 */
import type { AjustesPantalla } from '../../../shared/protocolo'
import { ajustarPantalla } from '../conexion/cliente'
import { usePanel } from '../estado/panel'
import { platform } from '../platform'
import { Hoja } from '../seda/Hoja'
import { usePantalla } from './video'

const cerrar = () => usePantalla.setState({ ajustando: false })
const pixeles = (r: string) => r.split('x').reduce((total, n) => total * Number(n), 1)

function Ajuste<T extends string | number>(p: { nombre: string; valor: T; opciones: [T, string][]; alElegir: (v: T) => void; apagado?: boolean; nota?: string }) {
  return (
    <div className={`ajuste ${p.apagado ? 'apagado' : ''}`}>
      <h3>{p.nombre}</h3>
      <div className="ajuste-opciones" role="radiogroup" aria-label={p.nombre}>
        {p.opciones.map(([v, texto]) => (
          <button
            key={v}
            role="radio"
            aria-checked={v === p.valor}
            disabled={p.apagado}
            onClick={() => {
              platform.vibrar()
              p.alElegir(v)
            }}
          >
            {texto}
          </button>
        ))}
      </div>
      {p.nota && <p>{p.nota}</p>}
    </div>
  )
}

export function HojaPantalla() {
  // cada dato por separado: el resto del store cambia cada segundo mientras se ve el video
  const abierta = usePantalla(s => s.ajustando)
  const a = usePantalla(s => s.ajustes)
  const resoluciones = usePanel(s => s.equipo?.resoluciones) ?? []
  // sin elegir, la PC usa la más grande
  const mayor = [...resoluciones].sort((x, y) => pixeles(y) - pixeles(x))[0]
  const cambiar = (cambio: Partial<AjustesPantalla>) => ajustarPantalla(cambio)

  return (
    <Hoja abierta={abierta} titulo="Ajustes de pantalla" alCerrar={cerrar}>
      <Ajuste
        nombre="Modo"
        valor={a.modo}
        opciones={[
          ['ampliar', 'Ampliar'],
          ['duplicar', 'Duplicar'],
        ]}
        alElegir={modo => cambiar({ modo })}
        nota={
          a.modo === 'duplicar'
            ? 'Ves lo mismo que en tu monitor.'
            : resoluciones.length
              ? 'La tablet es un monitor más, a la derecha del tuyo.'
              : 'La PC no tiene el monitor virtual: se verá duplicada.'
        }
      />
      {resoluciones.length > 0 && (
        <Ajuste
          nombre="Resolución"
          valor={a.resolucion ?? mayor}
          opciones={resoluciones.map(r => [r, r.replace('x', ' × ')])}
          alElegir={resolucion => cambiar({ resolucion })}
          apagado={a.modo === 'duplicar'}
        />
      )}
      <Ajuste
        nombre="Cuadros por segundo"
        valor={a.fps}
        opciones={[
          [30, '30'],
          [60, '60'],
        ]}
        alElegir={fps => cambiar({ fps })}
      />
      <Ajuste
        nombre="Calidad"
        valor={a.mbits}
        opciones={[
          [6, 'Ligera'],
          [12, 'Normal'],
          [20, 'Alta'],
        ]}
        alElegir={mbits => cambiar({ mbits })}
        nota="Si se traba por Wi-Fi, prueba «Ligera»."
      />
    </Hoja>
  )
}
