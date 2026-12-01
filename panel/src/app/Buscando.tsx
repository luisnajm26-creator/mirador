import { platform } from '../platform'
import { Tarjeta } from '../seda/Tarjeta'

/** Mientras no ha llegado ningún dato: qué hacer para conectar la tablet. */
export function Buscando({ saliendo }: { saliendo: boolean }) {
  const pasos =
    platform.tipo === 'android'
      ? ['Abre Mirador en la PC (queda en la bandeja).', 'Conecta la tablet por USB con la depuración USB activada.']
      : ['Abre el agente en la PC: npm run agente', 'Esta página se conecta sola en cuanto lo encuentre.']

  return (
    <div className={`buscando ${saliendo ? 'saliendo' : ''}`}>
      <Tarjeta area="auto" orden={0}>
        <div className="radar" aria-hidden="true">
          <span style={{ ['--n' as string]: 0 }} />
          <span style={{ ['--n' as string]: 1 }} />
          <span style={{ ['--n' as string]: 2 }} />
        </div>
        <h1>Buscando tu PC</h1>
        <p>En cuanto la encuentre, aquí aparecen sus datos.</p>
        <ol className="pasos">
          {pasos.map((p, i) => (
            <li key={i}>
              <b>{i + 1}</b>
              {p}
            </li>
          ))}
        </ol>
      </Tarjeta>
    </div>
  )
}
