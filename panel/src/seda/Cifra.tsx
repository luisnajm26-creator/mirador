/**
 * Un número cuyos dígitos ruedan al cambiar, como un contador mecánico.
 * Cada dígito es una tira vertical «0123456789» dentro de una ventana de 1em de alto; para
 * mostrar el 7 la tira sube 7 lugares. Solo cambia `transform`, así que lo hace la GPU.
 */
const TIRA = '0123456789'.split('')

function Digito({ d }: { d: number }) {
  return (
    <span className="digito">
      <span className="digito-tira" style={{ transform: `translateY(${-d * 10}%)` }}>
        {TIRA.map(n => (
          <span key={n}>{n}</span>
        ))}
      </span>
    </span>
  )
}

export function Cifra({ texto }: { texto: string }) {
  const letras = [...texto]
  return (
    <span className="cifra" aria-label={texto}>
      {letras.map((c, i) => {
        // la clave cuenta desde la derecha: si el número pasa de 9 a 10, las unidades siguen
        // siendo el mismo dígito y ruedan, en vez de que todo aparezca de nuevo
        const clave = letras.length - i
        return /\d/.test(c) ? (
          <Digito key={`d${clave}`} d={Number(c)} />
        ) : (
          <span key={`s${clave}`} className="cifra-signo">
            {c}
          </span>
        )
      })}
    </span>
  )
}
