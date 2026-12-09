import { useEffect, useState } from 'react'
import { Emergente } from '../avisos/Emergente'
import { PaginaAvisos } from '../avisos/PaginaAvisos'
import { iniciarConexion } from '../conexion/cliente'
import { Vincular } from '../vincular/Vincular'
import { useColoresApp } from '../musica/colores'
import { PaginaDeck } from '../deck/PaginaDeck'
import { PaginaIA } from '../ia/PaginaIA'
import { PaginaJuego } from '../juego/PaginaJuego'
import { PaginaPantalla } from '../pantalla/PaginaPantalla'
import { iniciarCambioAutomatico } from '../estado/automatico'
import { usePanel } from '../estado/panel'
import { Inicio, Musica, Rendimiento } from '../paginas/Paginas'
import { platform } from '../platform'
import { Fondo } from '../seda/Fondo'
import { Arriba } from './Arriba'
import { Buscando } from './Buscando'
import { inicioTerminado, ocultarInicioTrasPintar } from './inicio'
import { Paginador } from './Paginador'

/** Mantiene algo montado un rato después de ocultarlo, para que se desvanezca en vez de desaparecer. */
function usePresencia(visible: boolean, ms: number) {
  const [montado, setMontado] = useState(visible)
  const [saliendo, setSaliendo] = useState(false)
  useEffect(() => {
    if (visible) {
      setMontado(true)
      setSaliendo(false)
      return
    }
    setSaliendo(true)
    const reloj = setTimeout(() => setMontado(false), ms)
    return () => clearTimeout(reloj)
  }, [visible, ms])
  return { montado, saliendo }
}

const PAGINAS = [
  { id: 'inicio', titulo: 'Inicio', contenido: <Inicio /> },
  { id: 'musica', titulo: 'Música', contenido: <Musica /> },
  { id: 'deck', titulo: 'Deck', contenido: <PaginaDeck /> },
  { id: 'avisos', titulo: 'Avisos', contenido: <PaginaAvisos /> },
  { id: 'ia', titulo: 'IA', contenido: <PaginaIA /> },
  { id: 'juego', titulo: 'Juego', contenido: <PaginaJuego /> },
  { id: 'rendimiento', titulo: 'Rendimiento', contenido: <Rendimiento /> },
  { id: 'pantalla', titulo: 'Pantalla', contenido: <PaginaPantalla /> },
]

export function App() {
  // el contenido entra cuando la pantalla de inicio se va (así sus animaciones se ven)
  const [listo, setListo] = useState(false)
  const hayDatos = usePanel(s => s.sistema !== null)
  const sinPC = usePanel(s => s.conexion === 'buscando')
  const buscando = usePresencia(listo && !hayDatos, 500)
  const colores = useColoresApp()

  useEffect(() => {
    iniciarConexion(platform)
    iniciarCambioAutomatico()
    ocultarInicioTrasPintar()
    void inicioTerminado.then(() => setListo(true))
  }, [])

  return (
    <>
      <Fondo />
      {listo && (
        // sin PC pero con datos viejos: se quedan en pantalla, apagados
        <div className={`app ${sinPC && hayDatos ? 'apagado' : ''}`} style={colores as React.CSSProperties}>
          <Arriba />
          {hayDatos && <Paginador paginas={PAGINAS} />}
          {buscando.montado && <Buscando saliendo={buscando.saliendo} />}
          <Emergente />
          <Vincular />
        </div>
      )}
    </>
  )
}
