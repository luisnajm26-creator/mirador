/**
 * La página Deck: los botones en su rejilla (columnas × filas, como en el editor de la PC), con
 * pestañas si hay varias páginas de botones. La rejilla guarda su proporción y se acomoda al
 * espacio que haya, en horizontal y en vertical.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import { useDeck } from '../estado/deck'
import { Tarjeta } from '../seda/Tarjeta'
import { BotonDeck } from './BotonDeck'

/** Un aviso abajo cuando un botón falla, con el motivo (3,5 s). */
function AvisoDeError() {
  const deck = useDeck(s => s.deck)
  const resultados = useDeck(s => s.resultados)
  const [aviso, setAviso] = useState<{ texto: string; vez: number } | null>(null)

  useEffect(() => {
    let ultimo: { id: string; vez: number; error?: string } | null = null
    for (const [id, r] of Object.entries(resultados)) if (r.estado === 'error' && (!ultimo || r.vez > ultimo.vez)) ultimo = { id, vez: r.vez, error: r.error }
    if (!ultimo || ultimo.vez === aviso?.vez) return
    const nombre = deck?.paginas.flatMap(p => p.botones).find(b => b?.id === ultimo!.id)?.nombre ?? 'Botón'
    setAviso({ texto: `${nombre}: ${ultimo.error ?? 'no se pudo'}`, vez: ultimo.vez })
    const reloj = setTimeout(() => setAviso(null), 3500)
    return () => clearTimeout(reloj)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultados])

  return aviso ? (
    <div className="deck-aviso" key={aviso.vez}>
      {aviso.texto}
    </div>
  ) : null
}

export function PaginaDeck() {
  const deck = useDeck(s => s.deck)
  const [elegida, setElegida] = useState(0)

  if (!deck) {
    return (
      <div className="rejilla deck-vacio">
        <Tarjeta area="auto" orden={0}>
          <h2>Deck</h2>
          <p className="aviso">Esperando los botones de la PC…</p>
        </Tarjeta>
      </div>
    )
  }

  const indice = Math.min(elegida, deck.paginas.length - 1)
  const pagina = deck.paginas[indice]
  const vacia = pagina.botones.every(b => !b)

  return (
    <div className="deck">
      {deck.paginas.length > 1 && (
        <div className="deck-pestanas">
          {deck.paginas.map((p, i) => (
            <button key={p.id} className={i === indice ? 'activa' : ''} onClick={() => setElegida(i)}>
              {p.nombre}
            </button>
          ))}
        </div>
      )}
      <div className="deck-area">
        {/* la clave nueva al cambiar de pestaña hace que los botones entren otra vez, escalonados */}
        <div className="deck-rejilla" key={pagina.id} style={{ '--c': deck.columnas, '--f': deck.filas } as CSSProperties}>
          {pagina.botones.map((b, i) => (b ? <BotonDeck key={b.id} boton={b} orden={i} /> : <span key={`h${i}`} className="boton-hueco" />))}
        </div>
        {vacia && <p className="deck-pista">Esta página no tiene botones. Agrégalos en la PC: ícono de Mirador → «Editar el deck…»</p>}
      </div>
      <AvisoDeError />
    </div>
  )
}
