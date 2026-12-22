/**
 * La tablet se va sola a la página que conviene: empieza a sonar música → Música, se abre un
 * juego → Juego, le pides algo a una IA (o te necesita) → IA.
 *
 * Nunca mientras la estás usando (si la tocaste en los últimos 20 s), ni mientras ves la pantalla
 * de la PC, ni con una página fijada (Controles → Fijar), ni con el simulador. Y lo que llega justo al conectar no cuenta: es el estado que ya
 * había, no algo que acaba de pasar.
 */
import { usePantalla } from '../pantalla/video'
import { useIA } from './ia'
import { useJuego } from './juego'
import { useMusica } from './musica'
import { irAPagina, useNavegacion } from './navegacion'
import { usePanel } from './panel'

const QUIETO_MS = 20_000
const TRAS_CONECTAR_MS = 4_000

export function iniciarCambioAutomatico() {
  let tocada = -Infinity
  window.addEventListener('pointerdown', () => (tocada = performance.now()), { capture: true, passive: true })

  let conectada = -Infinity
  usePanel.subscribe((s, antes) => {
    if (s.conexion !== antes.conexion) conectada = performance.now()
  })

  const ir = (pagina: string) => {
    const t = performance.now()
    if (usePanel.getState().conexion !== 'conectada' || t - conectada < TRAS_CONECTAR_MS) return
    if (t - tocada < QUIETO_MS || usePantalla.getState().activo || useNavegacion.getState().fijada) return
    irAPagina(pagina)
  }

  // música: de nada o en pausa a sonando (no a cada canción nueva: eso ya pasa en la misma página).
  // Con un juego abierto no: la música de fondo no debe sacarte de la página del juego
  useMusica.subscribe((s, antes) => {
    const suena = s.musica.activa && s.musica.estado === 'reproduciendo'
    const sonaba = antes.musica.activa && antes.musica.estado === 'reproduciendo'
    if (suena && !sonaba && !useJuego.getState().juego) ir('musica')
  })

  useJuego.subscribe((s, antes) => {
    if (s.juego && s.juego.pid !== antes.juego?.pid) ir('juego')
  })

  // IA: una sesión que empieza a trabajar con un pedido nuevo, o que pasa a esperarte
  useIA.subscribe((s, antes) => {
    const previas = new Map(antes.sesiones.map(x => [x.id, x]))
    const cambio = s.sesiones.some(x => {
      const p = previas.get(x.id)
      if (x.estado === 'esperando') return p?.estado !== 'esperando'
      return x.estado === 'trabajando' && !!x.pedido && (p?.estado !== 'trabajando' || p.pedido !== x.pedido)
    })
    if (cambio) ir('ia')
  })
}
