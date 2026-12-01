/**
 * Colores de una portada (viene de Mitzi: k-means en OKLab sobre una versión chiquita de la
 * imagen). Se usan para teñir la tela del fondo y para el color de la música.
 */
import { clamp, labToLch, lchToHex, rgbToOklab, toLch, type Lab } from './color'

export interface Paleta {
  /** el color más vivo y representativo */
  principal: string
  /** un segundo color distinto del primero */
  secundario: string
  oscuro: string
  claro: string
}

interface Grupo {
  lab: Lab
  cuenta: number
}

const LADO = 48

export function paletaDeImagen(imagen: CanvasImageSource): Paleta | null {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = LADO
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(imagen, 0, 0, LADO, LADO)
  const { data } = ctx.getImageData(0, 0, LADO, LADO)

  const puntos: Lab[] = []
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    puntos.push(rgbToOklab([data[i] / 255, data[i + 1] / 255, data[i + 2] / 255]))
  }
  if (puntos.length < 16) return null

  const total = puntos.length
  const grupos = kmeans(puntos, 6)
    .filter(g => g.cuenta > 0)
    .map(g => ({ ...g, lch: labToLch(g.lab), parte: g.cuenta / total }))

  // el principal: con color y con presencia, sin ser casi blanco o casi negro
  const viveza = (x: (typeof grupos)[number]) => (x.lch.c + 0.015) * Math.sqrt(x.parte) * (x.lch.l > 0.22 && x.lch.l < 0.92 ? 1 : 0.35)
  const porViveza = [...grupos].sort((a, b) => viveza(b) - viveza(a))
  const principal = porViveza[0]
  const distanciaTono = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b))
  const secundario =
    porViveza.find(x => x !== principal && x.parte > 0.04 && (distanciaTono(x.lch.h, principal.lch.h) > 35 || Math.abs(x.lch.l - principal.lch.l) > 0.25)) ??
    porViveza[1] ??
    principal
  const importantes = grupos.filter(x => x.parte > 0.05)
  const oscuro = [...importantes].sort((a, b) => a.lch.l - b.lch.l)[0] ?? principal
  const claro = [...importantes].sort((a, b) => b.lch.l - a.lch.l)[0] ?? principal

  return {
    principal: lchToHex(principal.lch),
    secundario: lchToHex(secundario.lch),
    oscuro: lchToHex({ ...oscuro.lch, l: Math.min(oscuro.lch.l, 0.3) }),
    claro: lchToHex({ ...claro.lch, l: Math.max(claro.lch.l, 0.85) }),
  }
}

/**
 * El color de la música para dibujar (espectro, botón, barra): el tono de la portada con una
 * luz y una viveza que siempre se leen bien sobre las tarjetas, en perla y en noche.
 * Una portada casi gris da un color casi gris: se le sube la viveza.
 */
export function coloresDeMusica(p: Paleta, noche: boolean) {
  const a = toLch(p.principal)
  const b = toLch(p.secundario)
  const vivo = (c: number) => clamp(Math.max(c, 0.09), 0.09, 0.2)
  return {
    musica: lchToHex({ l: noche ? 0.7 : 0.58, c: vivo(a.c), h: a.h }),
    musica2: lchToHex({ l: noche ? 0.8 : 0.72, c: vivo(b.c) * 0.8, h: b.h }),
  }
}

function kmeans(puntos: Lab[], k: number): Grupo[] {
  // inicio sin azar: el punto medio y luego los más lejanos
  const centros: Lab[] = [puntos[Math.floor(puntos.length / 2)]]
  const d2 = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
  while (centros.length < k) {
    let mejor = puntos[0]
    let mejorD = -1
    for (const p of puntos) {
      const d = Math.min(...centros.map(c => d2(p, c)))
      if (d > mejorD) {
        mejorD = d
        mejor = p
      }
    }
    centros.push(mejor)
  }
  const asignado = new Array<number>(puntos.length).fill(0)
  for (let vuelta = 0; vuelta < 8; vuelta++) {
    for (let i = 0; i < puntos.length; i++) {
      let bi = 0
      let bd = Infinity
      for (let j = 0; j < centros.length; j++) {
        const d = d2(puntos[i], centros[j])
        if (d < bd) {
          bd = d
          bi = j
        }
      }
      asignado[i] = bi
    }
    const sumas = centros.map(() => [0, 0, 0, 0])
    puntos.forEach((p, i) => {
      const s = sumas[asignado[i]]
      s[0] += p[0]
      s[1] += p[1]
      s[2] += p[2]
      s[3]++
    })
    sumas.forEach((s, j) => {
      if (s[3]) centros[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]
    })
  }
  const cuentas = centros.map(() => 0)
  asignado.forEach(a => cuentas[a]++)
  return centros.map((lab, j) => ({ lab, cuenta: cuentas[j] }))
}
