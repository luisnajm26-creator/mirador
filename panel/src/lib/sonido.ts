/**
 * El sonido de los avisos de la IA: dos notas suaves hechas con WebAudio (sin archivos de audio).
 * «Terminó» sube (mi → si); «te necesita» repite la misma nota, como un llamado.
 *
 * Los navegadores no dejan sonar nada hasta que la persona toca la página. El contexto de audio
 * se crea y se «despierta» con el primer toque; si todavía no hubo ninguno, el aviso solo se ve.
 */
let contexto: AudioContext | null = null

/** El contexto de audio de toda la app (también lo usa el sonido de la PC, musica/transmision.ts). */
export function obtener() {
  if (!contexto) {
    try {
      contexto = new AudioContext()
    } catch {
      return null
    }
  }
  return contexto
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => void obtener()?.resume().catch(() => {}), { capture: true, passive: true })
}

export function sonarAviso(tipo: 'listo' | 'esperando') {
  const c = obtener()
  if (!c || c.state !== 'running') return
  const notas = tipo === 'listo' ? [659.25, 987.77] : [880, 880]
  notas.forEach((frecuencia, i) => {
    const t = c.currentTime + i * 0.15
    const oscilador = c.createOscillator()
    const volumen = c.createGain()
    oscilador.type = 'sine'
    oscilador.frequency.value = frecuencia
    // entra rápido y se apaga despacio, como una campanita (sin clic al empezar)
    volumen.gain.setValueAtTime(0, t)
    volumen.gain.linearRampToValueAtTime(0.12, t + 0.015)
    volumen.gain.exponentialRampToValueAtTime(0.0001, t + 0.7)
    oscilador.connect(volumen).connect(c.destination)
    oscilador.start(t)
    oscilador.stop(t + 0.75)
  })
}
