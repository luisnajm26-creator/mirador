/**
 * La tela del fondo: un shader WebGL con pliegues que se mueven despacio y una luz que les
 * saca brillo. Se dibuja a un tercio de la resolución y el navegador la estira (la tela es
 * suave, no se nota) para que cueste poco a 120 Hz. Si no hay WebGL, queda un degradado.
 */
import { useEffect, useRef } from 'react'
import { ahora } from '../anim/tiempo'

const VERTICES = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`

const PIXELES = `
precision mediump float;
uniform vec2 uRes;
uniform float uT;
uniform vec3 uSombra;
uniform vec3 uBase;
uniform vec3 uBrillo;

// altura de la tela: varias ondas que se tuercen entre sí
float tela(vec2 p, float t) {
  float a = sin(p.x * 1.25 + sin(p.y * 1.6 + t * 0.9) * 1.15 + t * 0.6);
  float b = sin(p.y * 2.1 - p.x * 0.75 + sin(p.x * 1.05 - t * 0.7) * 1.3 - t * 0.45);
  float c = sin((p.x + p.y) * 0.85 + t * 0.3);
  return a * 0.55 + b * 0.32 + c * 0.25;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y * 2.1;
  p = mat2(0.86, -0.5, 0.5, 0.86) * p; // pliegues en diagonal
  float t = uT * 0.055;

  // la normal sale de cuánto cambia la altura alrededor: con ella se calcula la luz
  float e = 0.03;
  float h = tela(p, t);
  float hx = tela(p + vec2(e, 0.0), t) - h;
  float hy = tela(p + vec2(0.0, e), t) - h;
  vec3 n = normalize(vec3(-hx / e, -hy / e, 1.7));
  vec3 luz = normalize(vec3(-0.45, 0.6, 0.75));
  float difusa = clamp(dot(n, luz), 0.0, 1.0);
  float brillo = pow(clamp(dot(reflect(-luz, n), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 14.0);

  vec3 color = mix(uSombra, uBase, smoothstep(0.3, 1.0, difusa));
  color += uBrillo * brillo * 0.5;
  // más luz arriba a la izquierda, un poco menos en la esquina contraria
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

/** Qué fracción de la resolución se dibuja. */
const ESCALA = 0.34

function compilar(gl: WebGLRenderingContext, tipo: number, fuente: string) {
  const s = gl.createShader(tipo)!
  gl.shaderSource(s, fuente)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
  return s
}

export function Fondo() {
  const lienzo = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = lienzo.current!
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false })
    if (!gl) return // queda el degradado de CSS

    let programa: WebGLProgram
    try {
      programa = gl.createProgram()!
      gl.attachShader(programa, compilar(gl, gl.VERTEX_SHADER, VERTICES))
      gl.attachShader(programa, compilar(gl, gl.FRAGMENT_SHADER, PIXELES))
      gl.linkProgram(programa)
      gl.useProgram(programa)
    } catch (e) {
      console.warn('Fondo sin WebGL:', e)
      return
    }

    // un triángulo que cubre toda la pantalla
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const p = gl.getAttribLocation(programa, 'p')
    gl.enableVertexAttribArray(p)
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)

    const uRes = gl.getUniformLocation(programa, 'uRes')
    const uT = gl.getUniformLocation(programa, 'uT')
    const uSombra = gl.getUniformLocation(programa, 'uSombra')
    const uBase = gl.getUniformLocation(programa, 'uBase')
    const uBrillo = gl.getUniformLocation(programa, 'uBrillo')

    const oscuro = matchMedia('(prefers-color-scheme: dark)')
    const ponerColores = () => {
      const c = oscuro.matches ? COLORES.noche : COLORES.perla
      gl.uniform3fv(uSombra, c.sombra)
      gl.uniform3fv(uBase, c.base)
      gl.uniform3fv(uBrillo, c.brillo)
    }
    ponerColores()
    oscuro.addEventListener('change', ponerColores)

    const medir = () => {
      const w = Math.max(1, Math.round(innerWidth * devicePixelRatio * ESCALA))
      const h = Math.max(1, Math.round(innerHeight * devicePixelRatio * ESCALA))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        gl.viewport(0, 0, w, h)
        gl.uniform2f(uRes, w, h)
      }
    }

    let cuadro = 0
    // arranca en un punto con forma bonita, no en t = 0
    const inicio = ahora() - 40_000
    const dibujar = () => {
      medir()
      gl.uniform1f(uT, (ahora() - inicio) / 1000)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      cuadro = requestAnimationFrame(dibujar)
    }
    cuadro = requestAnimationFrame(dibujar)
    // cuando aparece la tela, el degradado de CSS que estaba detrás se desvanece
    canvas.classList.add('listo')

    return () => {
      cancelAnimationFrame(cuadro)
      oscuro.removeEventListener('change', ponerColores)
    }
  }, [])

  return (
    <div className="fondo" aria-hidden="true">
      <canvas ref={lienzo} />
    </div>
  )
}
