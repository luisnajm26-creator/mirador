/**
 * La tela del fondo.
 *
 * Primera versión: un shader WebGL dibujando la tela 120 veces por segundo. Medido en la tablet
 * (Huawei, WebView 114): solo por tener ese lienzo WebGL a pantalla completa cambiando sin parar,
 * cada cuadro tardaba 20 ms en vez de 13, y el panel se sentía trabado.
 *
 * Ahora el shader solo pinta «fotos» de la tela, de vez en cuando, en dos capas. El movimiento lo
 * hace CSS: las dos capas se desplazan y agrandan muy despacio, y la de arriba se funde con la de
 * abajo (solo transform y opacity: lo hace el compositor casi gratis). Cada vez que una capa queda
 * invisible se vuelve a pintar con la tela más adelante, así el dibujo nunca se repite.
 * El tinte de la portada es una capa de color encima, que entra y sale suave.
 *
 * El tiempo de la tela no entra al shader tal cual. Antes sí, y a las horas el fondo se veía
 * torcido y con escalones (reporte del autor): en la tablet el shader calcula con números de
 * 16 bits (`mediump`), y con un tiempo de cientos los ángulos de sin() avanzaban a saltos.
 * Ahora JavaScript (que calcula con 64 bits) reduce cada ángulo a una sola vuelta (módulo 2π) y
 * el shader recibe números chicos: la tela es la misma, pero nunca se deforma.
 */
import { useEffect, useRef } from 'react'
import { useJuego } from '../estado/juego'
import { useMusica } from '../estado/musica'
import { Temporada, useTemporada } from '../temporada/Temporada'

const VERTICES = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`

const PIXELES = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
// los ángulos que cambian con el tiempo, ya reducidos a una vuelta (ver fasesDeTela)
uniform vec4 uFaseA;
uniform float uFaseB;
uniform vec3 uSombra;
uniform vec3 uBase;
uniform vec3 uBrillo;

// altura de la tela: varias ondas que se tuercen entre sí
// (uFaseA = t·0.9, t·0.6, t·0.7, t·0.45 y uFaseB = t·0.3, cada uno módulo 2π)
float tela(vec2 p) {
  float a = sin(p.x * 1.25 + sin(p.y * 1.6 + uFaseA.x) * 1.15 + uFaseA.y);
  float b = sin(p.y * 2.1 - p.x * 0.75 + sin(p.x * 1.05 - uFaseA.z) * 1.3 - uFaseA.w);
  float c = sin((p.x + p.y) * 0.85 + uFaseB);
  return a * 0.55 + b * 0.32 + c * 0.25;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y * 2.1;
  p = mat2(0.86, -0.5, 0.5, 0.86) * p; // pliegues en diagonal

  // la normal sale de cuánto cambia la altura alrededor: con ella se calcula la luz
  float e = 0.03;
  float h = tela(p);
  float hx = tela(p + vec2(e, 0.0)) - h;
  float hy = tela(p + vec2(0.0, e)) - h;
  vec3 n = normalize(vec3(-hx / e, -hy / e, 1.7));
  vec3 luz = normalize(vec3(-0.45, 0.6, 0.75));
  float difusa = clamp(dot(n, luz), 0.0, 1.0);
  float brillo = pow(clamp(dot(reflect(-luz, n), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 14.0);

  vec3 color = mix(uSombra, uBase, smoothstep(0.3, 1.0, difusa));
  color += uBrillo * brillo * 0.5;
  color *= mix(0.95, 1.03, smoothstep(1.5, 0.0, length(uv - vec2(0.25, 0.9))));
  // un poco de ruido para que el degradado no haga escalones
  float r = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  color += (r - 0.5) / 160.0;
  gl_FragColor = vec4(color, 1.0);
}
`

const COLORES = {
  perla: { sombra: [0.72, 0.745, 0.79], base: [0.955, 0.96, 0.97], brillo: [1, 1, 1] },
  noche: { sombra: [0.035, 0.04, 0.055], base: [0.16, 0.18, 0.22], brillo: [0.32, 0.37, 0.48] },
}

/** Qué fracción de la resolución se pinta (la tela es suave y además se estira con CSS). */
const ESCALA = 0.3
/** Lo que dura un fundido completo de la capa de arriba (entrar y salir), en ms. Igual que en CSS. */
const RESPIRO_MS = 28_000
/** Cuánto avanza la tela entre una foto y la siguiente (en segundos del shader). */
const PASO_TELA = 9

/**
 * Los ángulos de la tela en el momento `t`, cada uno reducido a [0, 2π): sin() da lo mismo, y el
 * shader (16 bits en la tablet) nunca recibe números grandes. El resto se calcula aquí con 64 bits.
 */
export function fasesDeTela(t: number): [number, number, number, number, number] {
  const vuelta = 2 * Math.PI
  const s = t * 0.055
  return [s * 0.9, s * 0.6, s * 0.7, s * 0.45, s * 0.3].map(x => ((x % vuelta) + vuelta) % vuelta) as [number, number, number, number, number]
}

function compilar(gl: WebGLRenderingContext, tipo: number, fuente: string) {
  const s = gl.createShader(tipo)!
  gl.shaderSource(s, fuente)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
  return s
}

/** Prepara el shader en un lienzo aparte (que no se ve) y devuelve una función para pintar una foto. */
function crearPintor() {
  const lienzo = document.createElement('canvas')
  const gl = lienzo.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true })
  if (!gl) return null
  const programa = gl.createProgram()!
  gl.attachShader(programa, compilar(gl, gl.VERTEX_SHADER, VERTICES))
  gl.attachShader(programa, compilar(gl, gl.FRAGMENT_SHADER, PIXELES))
  gl.linkProgram(programa)
  gl.useProgram(programa)
  // un triángulo que cubre toda la pantalla
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const p = gl.getAttribLocation(programa, 'p')
  gl.enableVertexAttribArray(p)
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
  const u = (n: string) => gl.getUniformLocation(programa, n)

  /** Pinta la tela en el momento `t` y la copia al lienzo `destino` (2D). */
  return (destino: HTMLCanvasElement, t: number, noche: boolean) => {
    const w = Math.max(1, Math.round(innerWidth * devicePixelRatio * ESCALA))
    const h = Math.max(1, Math.round(innerHeight * devicePixelRatio * ESCALA))
    lienzo.width = destino.width = w
    lienzo.height = destino.height = h
    gl.viewport(0, 0, w, h)
    const c = noche ? COLORES.noche : COLORES.perla
    gl.uniform2f(u('uRes'), w, h)
    const f = fasesDeTela(t)
    gl.uniform4f(u('uFaseA'), f[0], f[1], f[2], f[3])
    gl.uniform1f(u('uFaseB'), f[4])
    gl.uniform3fv(u('uSombra'), c.sombra)
    gl.uniform3fv(u('uBase'), c.base)
    gl.uniform3fv(u('uBrillo'), c.brillo)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    destino.getContext('2d')!.drawImage(lienzo, 0, 0)
  }
}

export function Fondo() {
  const abajo = useRef<HTMLCanvasElement>(null)
  const arriba = useRef<HTMLCanvasElement>(null)
  const tinte = useRef<HTMLDivElement>(null)

  // las dos fotos de la tela y su renovación
  useEffect(() => {
    let pintar: ReturnType<typeof crearPintor> = null
    try {
      pintar = crearPintor()
    } catch (e) {
      console.warn('Fondo sin WebGL:', e)
    }
    if (!pintar) return // queda el degradado de CSS
    const oscuro = matchMedia('(prefers-color-scheme: dark)')
    // arranca en un punto con forma bonita, no en t = 0. Gancho de desarrollo: ?tela=<t> arranca
    // en otro momento (por ejemplo, el de muchas horas encendida) sin esperar
    let t = Number(new URLSearchParams(location.search).get('tela')) || 40
    const pintarAmbas = () => {
      pintar!(abajo.current!, t, oscuro.matches)
      pintar!(arriba.current!, t + PASO_TELA, oscuro.matches)
    }
    pintarAmbas()
    abajo.current!.parentElement!.classList.add('listo')

    // la capa de arriba "respira" (CSS: aparece y desaparece cada RESPIRO_MS). Cuando está
    // invisible se repinta ella; cuando está entera (tapa la de abajo), se repinta la de abajo.
    // Así ningún cambio se ve de golpe.
    let siguienteArriba = true
    const renovar = () => {
      const animacion = arriba.current?.getAnimations().find(a => (a as CSSAnimation).animationName === 'respirar')
      const fase = animacion ? ((Number(animacion.currentTime) || 0) % RESPIRO_MS) / RESPIRO_MS : 0
      // 0 (o 1) = arriba invisible; 0.5 = arriba entera
      const arribaInvisible = fase < 0.15 || fase > 0.85
      const arribaEntera = fase > 0.35 && fase < 0.65
      t += PASO_TELA
      if (siguienteArriba && arribaInvisible) {
        pintar!(arriba.current!, t, oscuro.matches)
        siguienteArriba = false
      } else if (!siguienteArriba && arribaEntera) {
        pintar!(abajo.current!, t, oscuro.matches)
        siguienteArriba = true
      } else t -= PASO_TELA
    }
    const reloj = setInterval(renovar, 2000)
    // al cambiar entre claro y oscuro, las dos de una vez (ahí sí se nota, pero es una vez)
    oscuro.addEventListener('change', pintarAmbas)
    // si cambia el tamaño (girar la tablet), se repintan a la medida nueva
    let espera: ReturnType<typeof setTimeout>
    const alGirar = () => {
      clearTimeout(espera)
      espera = setTimeout(pintarAmbas, 200)
    }
    addEventListener('resize', alGirar)
    return () => {
      clearInterval(reloj)
      oscuro.removeEventListener('change', pintarAmbas)
      removeEventListener('resize', alGirar)
    }
  }, [])

  // el tinte: el del juego abierto, el de la portada mientras suena, o el de la temporada
  const juego = useJuego(s => s.paleta?.principal)
  const portada = useMusica(s => (s.musica.activa && s.musica.estado === 'reproduciendo' ? s.paleta?.principal : undefined))
  const temporada = useTemporada()
  const color = juego ?? portada ?? temporada?.acento[0]
  useEffect(() => {
    // sin color, se queda el último mientras se desvanece (la transición la hace CSS)
    if (color) tinte.current?.style.setProperty('--tinte', color)
  }, [color])

  return (
    <div className="fondo" aria-hidden="true">
      <canvas ref={abajo} className="fondo-capa fondo-abajo" />
      <canvas ref={arriba} className="fondo-capa fondo-arriba" />
      <div ref={tinte} className={`fondo-tinte ${color ? 'activo' : ''}`} />
      <Temporada />
    </div>
  )
}
