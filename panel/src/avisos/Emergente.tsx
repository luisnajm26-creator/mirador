/**
 * El aviso emergente: cuando llega una notificación nueva, baja desde arriba en cualquier
 * página, se queda 5 s y se va. Al tocarlo lleva a «Avisos».
 */
import { useEffect } from 'react'
import { cerrarEmergente, useAvisos } from '../estado/avisos'
import { irAPagina } from '../estado/navegacion'
import { IconoDeApp } from './IconoDeApp'

const DURA_MS = 5000

export function Emergente() {
  const emergente = useAvisos(s => s.emergente)

  useEffect(() => {
    if (!emergente) return
    const reloj = setTimeout(cerrarEmergente, DURA_MS)
    return () => clearTimeout(reloj)
  }, [emergente])

  if (!emergente) return null
  const n = emergente.notificacion
  return (
    // la clave nueva en cada aviso reinicia la animación (aunque uno llegue antes de que se vaya el otro)
    <button
      key={emergente.vez}
      className="emergente"
      onClick={() => {
        irAPagina('avisos')
        cerrarEmergente()
      }}
    >
      <IconoDeApp app={n.app} nombre={n.nombre} tam={40} />
      <span className="emergente-texto">
        <span className="emergente-app">{n.nombre}</span>
        <b>{n.titulo || n.nombre}</b>
        {n.texto && <span className="emergente-cuerpo">{n.texto}</span>}
      </span>
    </button>
  )
}
