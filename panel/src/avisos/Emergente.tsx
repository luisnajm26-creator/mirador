/**
 * El aviso emergente: cuando llega una notificación nueva, baja desde arriba en cualquier
 * página, se queda 5 s y se va. Al tocarlo se abre en grande. Los de la IA (Claude terminó o te
 * necesita) usan el mismo y llevan a «IA».
 */
import { useEffect } from 'react'
import { abrirDetalle, cerrarEmergente, useAvisos } from '../estado/avisos'
import { irAPagina } from '../estado/navegacion'
import { IconoIA } from '../seda/Iconos'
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
  if (emergente.tipo === 'ia') {
    const a = emergente.aviso
    return (
      <button
        key={emergente.vez}
        className="emergente emergente-ia"
        data-tipo={a.tipo}
        onClick={() => {
          irAPagina('ia')
          cerrarEmergente()
        }}
      >
        <span className="emergente-ia-icono">
          <IconoIA />
        </span>
        <span className="emergente-texto">
          <span className="emergente-app">{a.proyecto ? `${a.fuente} · ${a.proyecto}` : a.fuente}</span>
          <b>{a.tipo === 'listo' ? 'Terminó' : 'Te necesita'}</b>
          <span className="emergente-cuerpo">{a.texto}</span>
        </span>
      </button>
    )
  }
  const n = emergente.notificacion
  return (
    // la clave nueva en cada aviso reinicia la animación (aunque uno llegue antes de que se vaya el otro)
    <button
      key={emergente.vez}
      className="emergente"
      onClick={() => {
        abrirDetalle(n)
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
