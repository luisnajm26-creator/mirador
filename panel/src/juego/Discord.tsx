/**
 * La tarjeta Discord de la página Juego: silenciarte y ensordecerte, quién está en tu canal de voz
 * y un botón para traer Discord al frente en la PC. Se configura en la PC (editor del deck).
 */
import type { AccionDiscord } from '../../../shared/protocolo'
import { useError } from '../app/Controles'
import { accionDiscord } from '../conexion/cliente'
import { useJuego } from '../estado/juego'
import { platform } from '../platform'
import { IconoAltavoz, IconoMicrofono, IconoMicrofonoApagado, IconoSilencio } from '../seda/Iconos'
import { Etiqueta, Tarjeta } from '../seda/Tarjeta'

const tocar = (a: AccionDiscord) => {
  platform.vibrar()
  accionDiscord(a)
}

export function TarjetaDiscord() {
  const d = useJuego(s => s.discord)
  const error = useError(id => id.startsWith('discord:'))
  return (
    <Tarjeta area="discord" orden={2} className="t-discord">
      <Etiqueta icono={<IconoMicrofono />} texto="Discord" extra={d?.conectado ? (d.canal?.nombre ?? 'Sin canal') : undefined} />
      {d?.conectado ? (
        <>
          <div className="discord-botones">
            <button className="discord-boton" aria-pressed={d.silenciado} onClick={() => tocar('silenciar')}>
              {d.silenciado ? <IconoMicrofonoApagado /> : <IconoMicrofono />}
              {d.silenciado ? 'Silenciado' : 'Micrófono'}
            </button>
            <button className="discord-boton" aria-pressed={d.ensordecido} onClick={() => tocar('ensordecer')}>
              {d.ensordecido ? <IconoSilencio /> : <IconoAltavoz />}
              {d.ensordecido ? 'Ensordecido' : 'Audio'}
            </button>
          </div>
          {d.canal ? (
            <ul className="discord-gente">
              {d.canal.personas.map(p => (
                <li key={p.id}>
                  <span>{p.nombre}</span>
                  {p.silenciado && <IconoMicrofonoApagado />}
                  {p.ensordecido && <IconoSilencio />}
                </li>
              ))}
            </ul>
          ) : (
            <div className="juego-nada">
              <span>No estás en un canal de voz.</span>
            </div>
          )}
        </>
      ) : (
        <div className="juego-nada">
          <b>Sin conectar</b>
          <span>{d?.motivo && d.motivo !== 'Sin configurar' ? d.motivo : 'Configúralo en la PC: «Editar el deck…» → Discord.'}</span>
        </div>
      )}
      {error && <p className="rapidos-error">{error}</p>}
      <button className="discord-ir" onClick={() => tocar('abrir')}>
        Ir a Discord
      </button>
    </Tarjeta>
  )
}
