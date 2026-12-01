/**
 * El reloj de las animaciones. Todo lo que se mueve pregunta la hora aquí, así se puede
 * congelar para revisar capturas: en la consola, `__mirador.congelar(true)`.
 * Las animaciones dependen del tiempo, no de contar cuadros: a 60 o a 120 Hz se mueven
 * a la misma velocidad, solo que con más o menos cuadros.
 */
let congelado = false
let horaCongelada = 0

export function ahora() {
  return congelado ? horaCongelada : performance.now()
}

export function estaCongelado() {
  return congelado
}

/**
 * Mientras se pasa de página, lo que se redibuja solo (la tela del fondo, las gráficas, el
 * espectro) se detiene un momento: así toda la potencia va al deslizamiento, que es lo que se
 * nota. Medido en la tablet: dibujar todo a la vez dejaba el 90 % de los cuadros en 13–16 ms,
 * el doble de lo que cabe a 120 Hz.
 */
let paginando = false
export const estaPaginando = () => paginando
export function marcarPaginando(si: boolean) {
  paginando = si
}

function congelar(si: boolean) {
  congelado = si
  horaCongelada = performance.now()
  document.documentElement.classList.toggle('congelado', si)
}

declare global {
  interface Window {
    __mirador?: { congelar: (si: boolean) => void }
  }
}
window.__mirador = { congelar }
