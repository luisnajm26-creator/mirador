/**
 * Pantalla de inicio (está en index.html para verse desde el primer instante). Igual que en
 * Mitzi: se va cuando la app ya pintó, pero no antes de que termine su animación.
 */

/** Lo que tarda la animación del nombre (desde que se abre la app). */
const MINIMO_MS = 1500
/** Por si algo tarda de más: la app nunca se queda tapada. */
const MAXIMO_MS = 6000

let ida = false
let avisar: () => void
/** Se cumple cuando la pantalla de inicio ya se fue: recién ahí entran las tarjetas. */
export const inicioTerminado = new Promise<void>(r => (avisar = r))

export function ocultarInicio() {
  if (ida) return
  ida = true
  const el = document.getElementById('inicio')
  if (!el) return avisar()
  setTimeout(
    () => {
      el.classList.add('fuera')
      // las tarjetas empiezan a entrar mientras la pantalla de inicio se desvanece
      setTimeout(avisar, 250)
      setTimeout(() => el.remove(), 700)
    },
    Math.max(0, MINIMO_MS - performance.now()),
  )
}

/** Espera a que el cuadro ya esté pintado (dos cuadros) antes de destapar. */
export function ocultarInicioTrasPintar() {
  requestAnimationFrame(() => requestAnimationFrame(ocultarInicio))
}

setTimeout(ocultarInicio, MAXIMO_MS)
