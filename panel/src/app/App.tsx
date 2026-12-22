import { useEffect, useState } from 'react'
import { usePresencia } from '../lib/presencia'
import { IconoCampana, IconoIA, IconoInicio, IconoMando, IconoMedidor, IconoNota, IconoPantalla, IconoRejilla } from '../seda/Iconos'
import { DetalleAviso } from '../avisos/Detalle'
import { HojaChats } from '../ia/Chats'
import { HojaPermiso } from '../ia/Permiso'
import { HojaPantalla } from '../pantalla/Ajustes'
import { Emergente } from '../avisos/Emergente'
import { PaginaAvisos } from '../avisos/PaginaAvisos'
import { iniciarConexion } from '../conexion/cliente'
import { Vincular } from '../vincular/Vincular'
import { HojaCanciones } from '../musica/Canciones'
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
import { Controles } from './Controles'
import { inicioTerminado, ocultarInicioTrasPintar } from './inicio'
import { Paginador } from './Paginador'

const PAGINAS = [
  { id: 'inicio', titulo: 'Inicio', icono: <IconoInicio />, contenido: <Inicio /> },
  { id: 'musica', titulo: 'Música', icono: <IconoNota />, contenido: <Musica /> },
  { id: 'deck', titulo: 'Modos y atajos', icono: <IconoRejilla />, contenido: <PaginaDeck /> },
  { id: 'avisos', titulo: 'Avisos', icono: <IconoCampana />, contenido: <PaginaAvisos /> },
  { id: 'ia', titulo: 'IA', icono: <IconoIA />, contenido: <PaginaIA /> },
  { id: 'juego', titulo: 'Juego', icono: <IconoMando />, contenido: <PaginaJuego /> },
  { id: 'pantalla', titulo: 'Pantalla', icono: <IconoPantalla />, contenido: <PaginaPantalla /> },
  { id: 'rendimiento', titulo: 'Rendimiento', icono: <IconoMedidor />, contenido: <Rendimiento /> },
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
          <Controles paginas={PAGINAS} />
          <DetalleAviso />
          <HojaPantalla />
          <HojaChats />
          <HojaCanciones />
          <HojaPermiso />
          <Emergente />
          <Vincular />
        </div>
      )}
    </>
  )
}
