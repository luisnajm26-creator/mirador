/**
 * Vincular por Wi-Fi, sin cable. La PC muestra un código (y un QR): ícono de Mirador →
 * «Vincular una tablet por Wi-Fi…». Aquí se elige la PC (la tablet las busca en la red) y se
 * escribe el código, o se escanea el QR con la cámara.
 */
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { formatoCodigo, LARGO_CODIGO, leerQr, limpiarCodigo, PUERTO } from '../../../shared/protocolo'
import { emparejar } from '../conexion/emparejar'
import { guardarVinculo } from '../conexion/vinculo'
import { usePanel } from '../estado/panel'
import { platform, type PcEncontrada } from '../platform'
import { IconoCerrar, IconoPalomita } from '../seda/Iconos'
import { reconectarAhora } from '../conexion/cliente'

export const useVincular = create<{ abierto: boolean }>(() => ({ abierto: false }))
export const abrirVincular = () => useVincular.setState({ abierto: true })
const cerrar = () => useVincular.setState({ abierto: false })

type Paso = { tipo: 'elegir' } | { tipo: 'codigo'; host: string; nombre: string } | { tipo: 'camara' } | { tipo: 'vinculando'; nombre: string } | { tipo: 'listo'; nombre: string }

/** Cámara + jsQR: busca un QR de Mirador en lo que ve la cámara (como en Mitzi). */
function Camara(props: { alEncontrar(texto: string): void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  // en una referencia: si el efecto dependiera de la función, la cámara se reiniciaría en cada dibujo
  const alEncontrar = useRef(props.alEncontrar)
  alEncontrar.current = props.alEncontrar
  useEffect(() => {
    let flujo: MediaStream | null = null
    let reloj: ReturnType<typeof setTimeout> | undefined
    let parado = false
    const lienzo = document.createElement('canvas')
    const ctx = lienzo.getContext('2d', { willReadFrequently: true })
    ;(async () => {
      try {
        // jsQR se carga solo cuando se abre la cámara
        const [{ default: jsQR }, medio] = await Promise.all([
          import('jsqr'),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }),
        ])
        flujo = medio
        if (parado || !video.current) return
        video.current.srcObject = medio
        await video.current.play()
        const mirar = () => {
          if (parado) return
          const v = video.current
          if (v && ctx && v.videoWidth) {
            // más chico se decodifica más rápido; el QR ocupa buena parte de la imagen
            const escala = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight))
            lienzo.width = Math.round(v.videoWidth * escala)
            lienzo.height = Math.round(v.videoHeight * escala)
            ctx.drawImage(v, 0, 0, lienzo.width, lienzo.height)
            const imagen = ctx.getImageData(0, 0, lienzo.width, lienzo.height)
            const hallado = jsQR(imagen.data, imagen.width, imagen.height, { inversionAttempts: 'dontInvert' })
            if (hallado && leerQr(hallado.data)) return alEncontrar.current(hallado.data)
          }
          reloj = setTimeout(mirar, 180)
        }
        mirar()
      } catch (e) {
        const nombre = e instanceof DOMException ? e.name : ''
        setError(nombre === 'NotAllowedError' ? 'Mirador no tiene permiso para usar la cámara. Puedes darlo en los ajustes de la tablet, o escribir el código.' : 'No se pudo abrir la cámara. Escribe el código que muestra la PC.')
      }
    })()
    return () => {
      parado = true
      clearTimeout(reloj)
      flujo?.getTracks().forEach(t => t.stop())
    }
  }, [])
  return error ? <p className="vincular-error">{error}</p> : <video ref={video} className="vincular-video" playsInline muted />
}

export function Vincular() {
  const abierto = useVincular(s => s.abierto)
  const [paso, setPaso] = useState<Paso>({ tipo: 'elegir' })
  const [pcs, setPcs] = useState<PcEncontrada[] | null>(null)
  const [codigo, setCodigo] = useState('')
  const [ipManual, setIpManual] = useState('')
  const [error, setError] = useState<string | null>(null)

  const buscar = async () => {
    setPcs(null)
    setPcs((await platform.buscarPcs?.()) ?? [])
  }
  useEffect(() => {
    if (!abierto) return
    setPaso({ tipo: 'elegir' })
    setCodigo('')
    setError(null)
    void buscar()
  }, [abierto])

  /** Vincula con la primera dirección que responda. */
  const vincular = async (hosts: string[], nombre: string, conCodigo: string) => {
    setError(null)
    setPaso({ tipo: 'vinculando', nombre })
    let ultimo: Error | null = null
    for (const host of hosts) {
      try {
        const v = await emparejar(host, PUERTO, conCodigo, platform.nombre)
        guardarVinculo(v)
        usePanel.setState({ vinculo: v.direcciones })
        platform.vibrar(true)
        setPaso({ tipo: 'listo', nombre: v.equipo })
        reconectarAhora()
        setTimeout(cerrar, 2200)
        return
      } catch (e) {
        ultimo = e instanceof Error ? e : new Error(String(e))
        // un código equivocado no se arregla probando otra IP
        if (ultimo.message.includes('código')) break
      }
    }
    setError(ultimo?.message ?? 'No se pudo vincular')
    setPaso(hosts.length === 1 ? { tipo: 'codigo', host: hosts[0], nombre } : { tipo: 'elegir' })
  }

  if (!abierto) return null
  const limpio = limpiarCodigo(codigo).slice(0, LARGO_CODIGO)

  return (
    <div className="vincular-fondo" onClick={e => e.target === e.currentTarget && cerrar()}>
      <section className="tarjeta vincular">
        <header className="vincular-cabeza">
          <h2>Vincular por Wi-Fi</h2>
          <button className="aviso-cerrar" onClick={cerrar} aria-label="Cerrar">
            <IconoCerrar />
          </button>
        </header>

        {paso.tipo === 'elegir' && (
          <>
            <p className="vincular-ayuda">En la PC: ícono de Mirador → «Vincular una tablet por Wi-Fi…». Aparece un código y un QR.</p>
            <div className="vincular-pcs">
              {pcs === null ? (
                <div className="vincular-buscando">Buscando PCs con Mirador en tu red…</div>
              ) : pcs.length === 0 ? (
                <div className="vincular-buscando">No encontré ninguna. ¿Está abierto Mirador en la PC y la tablet en el mismo Wi-Fi?</div>
              ) : (
                pcs.map(pc => (
                  <button key={pc.id + pc.host} className="vincular-pc" onClick={() => setPaso({ tipo: 'codigo', host: pc.host, nombre: pc.nombre })}>
                    <span className="marca-lente" />
                    <b>{pc.nombre}</b>
                    <span className="detalle">{pc.host}</span>
                  </button>
                ))
              )}
            </div>
            <div className="vincular-fila">
              <button className="boton-editor" onClick={() => void buscar()}>
                Buscar otra vez
              </button>
              {!!navigator.mediaDevices?.getUserMedia && (
                <button className="boton-editor principal" onClick={() => setPaso({ tipo: 'camara' })}>
                  Escanear el QR
                </button>
              )}
            </div>
            <div className="vincular-fila">
              <input className="vincular-ip" value={ipManual} onChange={e => setIpManual(e.target.value.trim())} placeholder="o escribe la IP de la PC" inputMode="decimal" />
              <button className="boton-editor" disabled={!/^\d{1,3}(\.\d{1,3}){3}$/.test(ipManual)} onClick={() => setPaso({ tipo: 'codigo', host: ipManual, nombre: ipManual })}>
                Seguir
              </button>
            </div>
            {error && <p className="vincular-error">{error}</p>}
          </>
        )}

        {paso.tipo === 'codigo' && (
          <>
            <p className="vincular-ayuda">
              Escribe el código que muestra <b>{paso.nombre}</b>.
            </p>
            <input
              className="vincular-codigo"
              value={formatoCodigo(limpio)}
              onChange={e => setCodigo(e.target.value)}
              placeholder="XXXX-XXXX"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
            />
            {error && <p className="vincular-error">{error}</p>}
            <div className="vincular-fila">
              <button className="boton-editor" onClick={() => setPaso({ tipo: 'elegir' })}>
                Atrás
              </button>
              <button className="boton-editor principal" disabled={limpio.length !== LARGO_CODIGO} onClick={() => void vincular([paso.host], paso.nombre, limpio)}>
                Vincular
              </button>
            </div>
          </>
        )}

        {paso.tipo === 'camara' && (
          <>
            <p className="vincular-ayuda">Apunta la cámara al QR que muestra la PC.</p>
            <Camara
              alEncontrar={texto => {
                const qr = leerQr(texto)!
                void vincular(qr.direcciones, 'tu PC', qr.codigo)
              }}
            />
            <div className="vincular-fila">
              <button className="boton-editor" onClick={() => setPaso({ tipo: 'elegir' })}>
                Atrás
              </button>
            </div>
          </>
        )}

        {paso.tipo === 'vinculando' && <div className="vincular-buscando">Vinculando con {paso.nombre}…</div>}

        {paso.tipo === 'listo' && (
          <div className="vincular-listo">
            <span className="vincular-palomita">
              <IconoPalomita />
            </span>
            <b>Vinculada con {paso.nombre}</b>
            <span className="detalle">Ya se conecta por Wi-Fi, sin cable.</span>
          </div>
        )}
      </section>
    </div>
  )
}
