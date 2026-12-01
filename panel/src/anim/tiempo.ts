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
