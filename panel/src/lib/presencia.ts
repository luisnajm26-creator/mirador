import { useEffect, useState } from 'react'

/** Mantiene algo montado un rato después de ocultarlo, para que se desvanezca en vez de desaparecer. */
export function usePresencia(visible: boolean, ms: number) {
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
