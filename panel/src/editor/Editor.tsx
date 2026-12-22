/**
 * Editor del deck: se abre en una ventana de la PC (agente → «Editar el deck…»). Es el mismo
 * panel en modo editor, con un puente al agente (window.miradorEditor, ver agente/preload.cts).
 *
 * Aquí sí se ven las acciones (rutas, comandos): esta página solo existe en la PC. Cada cambio
 * se guarda solo (medio segundo después) y la tablet se actualiza al momento.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ACCIONES_OBS, type AccionDeck, type BotonDeck, type Deck, type EstadoDiscord, type EstadoMetrolist, type EstadoObs, type ModoDeck, type TipoBoton } from '../../../shared/protocolo'
import { IconoDelTipo } from '../deck/BotonDeck'
import { etiquetaTecla, MODIFICADORES, teclaDeEvento } from './teclas'

interface ApiEditor {
  leer(): Promise<Deck>
  guardar(deck: Deck): Promise<boolean>
  probar(boton: BotonDeck): Promise<{ ok: boolean; error?: string }>
  elegirPrograma(): Promise<string | null>
  elegirImagen(): Promise<string | null>
  icono(ruta: string): Promise<string | null>
  /** para armar un modo: salidas de audio, planes de energía, apps abiertas, brillo y volumen de ahora */
  sistema(): Promise<DatosSistema>
  /** las carpetas donde la tablet puede darle órdenes a Claude; todas devuelven la lista que queda */
  ordenesLeer(): Promise<string[]>
  ordenesAgregar(): Promise<string[]>
  ordenesQuitar(carpeta: string): Promise<string[]>
  /** la conexión con OBS (la contraseña nunca vuelve: solo si hay una) */
  obsLeer(): Promise<ConfigObs>
  obsGuardar(c: { activo: boolean; puerto: number; contrasena?: string | null; automatica: boolean }): Promise<ConfigObs>
  /** la conexión con Metrolist (la llave nunca vuelve: solo si hay una) */
  metrolistLeer(): Promise<ConfigMetrolist>
  metrolistGuardar(c: { activo: boolean; puerto: number; llave?: string }): Promise<ConfigMetrolist>
  /** la conexión con Discord (el secreto nunca vuelve: solo si hay uno) */
  discordLeer(): Promise<ConfigDiscord>
  discordGuardar(c: { activo: boolean; id: string; secreto?: string; autorizar: boolean }): Promise<ConfigDiscord>
}

interface ConfigMetrolist {
  activo: boolean
  puerto: number
  hayLlave: boolean
  estado: EstadoMetrolist
}

interface ConfigDiscord {
  activo: boolean
  id: string
  haySecreto: boolean
  estado: EstadoDiscord
}

interface ConfigObs {
  activo: boolean
  puerto: number
  hayContrasena: boolean
  automatica: boolean
  estado: EstadoObs
}

interface DatosSistema {
  salidas: { id: string; nombre: string; predeterminada: boolean }[]
  planes: { guid: string; nombre: string; activo: boolean }[]
  apps: { proceso: string; nombre: string }[]
  brillo: number | null
  volumen: number | null
}
declare global {
  interface Window {
    miradorEditor?: ApiEditor
  }
}

const TIPOS: { tipo: TipoBoton; nombre: string; detalle: string }[] = [
  { tipo: 'app', nombre: 'Abrir programa', detalle: 'Un .exe o un acceso directo' },
  { tipo: 'web', nombre: 'Abrir página web', detalle: 'En tu navegador' },
  { tipo: 'atajo', nombre: 'Atajo de teclado', detalle: 'Ctrl, Shift, Alt, Win y una tecla' },
  { tipo: 'volumen', nombre: 'Volumen', detalle: 'Subir, bajar o silenciar' },
  { tipo: 'microfono', nombre: 'Micrófono', detalle: 'Silenciarlo o activarlo' },
  { tipo: 'comando', nombre: 'Comando', detalle: 'Lo que escribas, con cmd.exe' },
  { tipo: 'modo', nombre: 'Modo', detalle: 'Gamer, trabajo, película: apps, audio, energía…' },
  { tipo: 'obs', nombre: 'OBS', detalle: 'Guardar un clip, repetición o grabar' },
]

const COLORES = ['#3a7afe', '#8d6bff', '#ef4d5a', '#f0a020', '#22b07d', '#14b8c4', '#ec4899', '#64748b']

const accionNueva = (tipo: TipoBoton): AccionDeck =>
  tipo === 'app'
    ? { tipo, ruta: '' }
    : tipo === 'web'
      ? { tipo, url: 'https://' }
      : tipo === 'atajo'
        ? { tipo, teclas: [] }
        : tipo === 'volumen'
          ? { tipo, accion: 'subir' }
          : tipo === 'microfono'
            ? { tipo }
            : tipo === 'comando'
              ? { tipo, comando: '' }
              : tipo === 'obs'
                ? { tipo, accion: 'guardar' }
                : { tipo: 'modo', modo: { abrir: [], cerrar: [] } }

const nombreNuevo: Record<TipoBoton, string> = {
  app: 'Programa',
  web: 'Página web',
  atajo: 'Atajo',
  volumen: 'Subir volumen',
  microfono: 'Micrófono',
  comando: 'Comando',
  modo: 'Modo',
  obs: 'Guardar clip',
}

/** «C:\…\Discord.lnk» → «Discord» */
const nombreDeRuta = (ruta: string) => ruta.split(/[\\/]/).pop()?.replace(/\.(exe|lnk|url|bat|cmd)$/i, '') ?? 'Programa'

// ---------- piezas ----------

/** La conexión con OBS (Herramientas → Ajustes del servidor WebSocket en OBS). */
function SeccionObs({ api }: { api: ApiEditor }) {
  const [config, setConfig] = useState<ConfigObs | null>(null)
  const [contrasena, setContrasena] = useState('')
  const [guardando, setGuardando] = useState(false)
  useEffect(() => {
    void api.obsLeer().then(setConfig)
    // el estado de la conexión cambia solo (OBS se abre o se cierra): se vuelve a leer cada 3 s
    const reloj = setInterval(() => void api.obsLeer().then(c => setConfig(x => (x ? { ...x, estado: c.estado } : c))), 3000)
    return () => clearInterval(reloj)
  }, [api])
  if (!config) return null

  const guardar = async (cambios: Partial<{ activo: boolean; puerto: number; automatica: boolean }>, nueva?: string | null) => {
    setGuardando(true)
    try {
      setConfig(
        await api.obsGuardar({
          activo: cambios.activo ?? config.activo,
          puerto: cambios.puerto ?? config.puerto,
          automatica: cambios.automatica ?? config.automatica,
          contrasena: nueva,
        }),
      )
      if (nueva !== undefined) setContrasena('')
    } finally {
      setGuardando(false)
    }
  }
  const e = config.estado
  return (
    <div className="seccion-obs">
      <h2>OBS</h2>
      <p className="campo-ayuda">
        En OBS (28 o más nuevo): <b>Herramientas → Ajustes del servidor WebSocket</b> → «Activar servidor WebSocket». Ahí están el puerto y la contraseña («Mostrar información de
        conexión»). Para guardar clips, activa también <b>Ajustes → Salida → Búfer de repetición</b>.
      </p>
      <label className="casilla">
        <input type="checkbox" checked={config.activo} onChange={x => void guardar({ activo: x.target.checked })} />
        Conectar con OBS
      </label>
      {config.activo && (
        <>
          <Campo etiqueta="Puerto">
            <input type="number" min={1} max={65535} value={config.puerto} onChange={x => void guardar({ puerto: Number(x.target.value) || 4455 })} />
          </Campo>
          <Campo etiqueta="Contraseña" ayuda={config.hayContrasena ? 'Ya hay una guardada (cifrada por Windows). Escribe otra solo para cambiarla.' : 'Si en OBS desactivaste la autenticación, déjala vacía.'}>
            <div className="fila">
              <input type="password" value={contrasena} onChange={x => setContrasena(x.target.value)} placeholder={config.hayContrasena ? '••••••••' : 'La de OBS'} />
              <button type="button" className="boton-editor" disabled={guardando || !contrasena} onClick={() => void guardar({}, contrasena)}>
                Guardar
              </button>
            </div>
          </Campo>
          <label className="casilla">
            <input type="checkbox" checked={config.automatica} onChange={x => void guardar({ automatica: x.target.checked })} />
            Encender la repetición al abrir un juego (y apagarla al cerrarlo)
          </label>
          <p className={`obs-estado ${e.conectado ? 'bien' : ''}`}>
            {e.conectado ? `Conectado${e.repeticion ? ' · repetición encendida' : ''}${e.grabando ? ' · grabando' : ''}` : (e.motivo ?? 'Sin conexión')}
          </p>
        </>
      )}
    </div>
  )
}

/** La conexión con Metrolist, para elegir canciones y dar me gusta desde la tablet. */
function SeccionMetrolist({ api }: { api: ApiEditor }) {
  const [config, setConfig] = useState<ConfigMetrolist | null>(null)
  const [llave, setLlave] = useState('')
  useEffect(() => void api.metrolistLeer().then(setConfig), [api])
  if (!config) return null

  const guardar = async (cambios: { activo?: boolean; puerto?: number; llave?: string }) => {
    setConfig(await api.metrolistGuardar({ activo: cambios.activo ?? config.activo, puerto: cambios.puerto ?? config.puerto, llave: cambios.llave }))
    if (cambios.llave) setLlave('')
  }
  const e = config.estado
  return (
    <div className="seccion-obs">
      <h2>Metrolist</h2>
      <p className="campo-ayuda">
        Para elegir canciones y darles me gusta desde la tablet. En Metrolist (14.2 o más nuevo): <b>Ajustes → API remota</b> (Remote API) → enciéndela y agrega un cliente llamado
        «Mirador». Te da una llave: cópiala aquí. No hace falta permitir la red: solo la usa esta PC.
      </p>
      <label className="casilla">
        <input type="checkbox" checked={config.activo} onChange={x => void guardar({ activo: x.target.checked })} />
        Conectar con Metrolist
      </label>
      {config.activo && (
        <>
          <Campo etiqueta="Puerto">
            <input type="number" min={1} max={65535} value={config.puerto} onChange={x => void guardar({ puerto: Number(x.target.value) || 8765 })} />
          </Campo>
          <Campo etiqueta="Llave" ayuda={config.hayLlave ? 'Ya hay una guardada (cifrada por Windows). Pega otra solo para cambiarla.' : undefined}>
            <div className="fila">
              <input type="password" value={llave} onChange={x => setLlave(x.target.value)} placeholder={config.hayLlave ? '••••••••' : 'La que te dio Metrolist'} />
              <button type="button" className="boton-editor" disabled={!llave.trim() && !config.hayLlave} onClick={() => void guardar({ llave: llave.trim() || undefined })}>
                {llave.trim() ? 'Guardar' : 'Probar'}
              </button>
            </div>
          </Campo>
          <p className={`obs-estado ${e.conectado ? 'bien' : ''}`}>{e.conectado ? 'Conectado' : (e.motivo ?? 'Sin conexión')}</p>
        </>
      )}
    </div>
  )
}

/** La conexión con Discord, con una aplicación propia del portal de desarrolladores (docs/discord.md). */
function SeccionDiscord({ api }: { api: ApiEditor }) {
  const [config, setConfig] = useState<ConfigDiscord | null>(null)
  const [id, setId] = useState('')
  const [secreto, setSecreto] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    void api.discordLeer().then(c => {
      setConfig(c)
      setId(c.id)
    })
    const reloj = setInterval(() => void api.discordLeer().then(setConfig), 2000)
    return () => clearInterval(reloj)
  }, [api])
  if (!config) return null

  const guardar = async (activo: boolean, autorizar: boolean) => {
    setError('')
    try {
      setConfig(await api.discordGuardar({ activo, id: id.trim(), secreto: secreto || undefined, autorizar }))
      setSecreto('')
    } catch (e) {
      // Electron antepone «Error invoking remote method…: Error: »
      setError(String(e).replace(/^.*Error: /, ''))
    }
  }
  const e = config.estado
  return (
    <div className="seccion-obs">
      <h2>Discord</h2>
      <p className="campo-ayuda">
        Para silenciarte desde la tablet y ver quién está en tu canal. Una sola vez: en <b>discord.com/developers/applications</b> → «New Application». En <b>OAuth2</b> copia el
        «Client ID» y el «Client Secret», y en «Redirects» agrega <b>http://localhost</b> y guarda.
      </p>
      <label className="casilla">
        <input type="checkbox" checked={config.activo} onChange={x => void guardar(x.target.checked, false)} />
        Conectar con Discord
      </label>
      {config.activo && (
        <>
          <Campo etiqueta="Client ID">
            <input inputMode="numeric" value={id} onChange={x => setId(x.target.value)} />
          </Campo>
          <Campo etiqueta="Client Secret" ayuda={config.haySecreto ? 'Ya hay uno guardado (cifrado por Windows). Escribe otro solo para cambiarlo.' : undefined}>
            <input type="password" value={secreto} onChange={x => setSecreto(x.target.value)} placeholder={config.haySecreto ? '••••••••' : ''} />
          </Campo>
          <button type="button" className="boton-editor" disabled={!id.trim() || (!secreto && !config.haySecreto)} onClick={() => void guardar(true, true)}>
            Guardar y autorizar
          </button>
          <p className={`obs-estado ${e.conectado && !error ? 'bien' : ''}`}>{error || (e.conectado ? 'Conectado' : (e.motivo ?? 'Conectando…'))}</p>
        </>
      )}
    </div>
  )
}

/** Dónde puede trabajar Claude cuando se lo pides desde la tablet (agente/ordenes.ts). */
function SeccionOrdenes({ api }: { api: ApiEditor }) {
  const [carpetas, setCarpetas] = useState<string[] | null>(null)
  useEffect(() => {
    void api.ordenesLeer().then(setCarpetas)
  }, [api])
  if (!carpetas) return null
  return (
    <div className="seccion-obs">
      <h2>Órdenes a Claude</h2>
      <p className="campo-ayuda">
        Desde la tablet vinculada podrás pedirle cosas a Claude, <b>solo dentro de estas carpetas</b>. Cada vez que quiera cambiar algo o correr un comando te lo pregunta en la tablet.
        Sin carpetas, está apagado.
      </p>
      {carpetas.map(c => (
        <div className="fila" key={c}>
          <span className="campo-ayuda carpeta-claude">{c}</span>
          <button type="button" className="boton-editor" onClick={() => void api.ordenesQuitar(c).then(setCarpetas)}>
            Quitar
          </button>
        </div>
      ))}
      <button type="button" className="boton-editor" onClick={() => void api.ordenesAgregar().then(setCarpetas)}>
        Agregar carpeta…
      </button>
    </div>
  )
}

/** Un valor de 0 a 100 que el modo puede cambiar o dejar como esté. */
function Deslizador(props: { etiqueta: string; valor: number | undefined; inicial: number; poner: (v: number | undefined) => void; ayuda?: ReactNode }) {
  const { valor } = props
  return (
    <Campo etiqueta={props.etiqueta} ayuda={props.ayuda}>
      <div className="fila modo-deslizador">
        <label className="casilla">
          <input type="checkbox" checked={valor != null} onChange={e => props.poner(e.target.checked ? props.inicial : undefined)} />
          Cambiar
        </label>
        <input type="range" min={0} max={100} value={valor ?? props.inicial} disabled={valor == null} onChange={e => props.poner(Number(e.target.value))} />
        <span className="modo-valor">{valor != null ? `${valor} %` : 'No cambia'}</span>
      </div>
    </Campo>
  )
}

/** Un modo: qué abre, qué cierra, y cómo deja el audio, «No molestar», la energía y el brillo. */
function EditorModo(props: { boton: BotonDeck; modo: ModoDeck; cambiar: (b: BotonDeck) => void; api: ApiEditor }) {
  const { boton, modo: m, cambiar, api } = props
  const poner = (cambios: Partial<ModoDeck>) => cambiar({ ...boton, accion: { tipo: 'modo', modo: { ...m, ...cambios } } })
  const [datos, setDatos] = useState<DatosSistema | null>(null)
  useEffect(() => {
    let vivo = true
    api
      .sistema()
      .then(d => vivo && setDatos(d))
      .catch(() => vivo && setDatos({ salidas: [], planes: [], apps: [], brillo: null, volumen: null }))
    return () => {
      vivo = false
    }
  }, [api])

  return (
    <>
      <p className="campo-ayuda">
        Tócalo en la tablet para encenderlo y otra vez para apagarlo: la salida de audio, el volumen, «No molestar», la energía y el brillo vuelven a como estaban. Lo que no marques
        aquí, no se toca.
      </p>

      <Campo etiqueta="Abrir estos programas">
        <ul className="modo-lista">
          {m.abrir.map((a, i) => (
            <li key={i}>
              <span title={a.ruta}>{a.nombre}</span>
              <button type="button" className="modo-quitar" onClick={() => poner({ abrir: m.abrir.filter((_, j) => j !== i) })}>
                Quitar
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="boton-editor"
          onClick={async () => {
            const ruta = await api.elegirPrograma()
            if (ruta) poner({ abrir: [...m.abrir, { ruta, nombre: nombreDeRuta(ruta) }] })
          }}
        >
          Agregar programa…
        </button>
      </Campo>

      <Campo etiqueta="Cerrar estos programas" ayuda="Se les pide que se cierren, como con la X. «Forzar» los cierra aunque no quieran (Steam o Discord solo se esconden): se pierde lo que no hayas guardado.">
        <ul className="modo-lista">
          {m.cerrar.map((c, i) => (
            <li key={c.proceso}>
              <span>{c.nombre}</span>
              <label className="casilla">
                <input type="checkbox" checked={!!c.forzar} onChange={e => poner({ cerrar: m.cerrar.map((x, j) => (j === i ? { ...x, forzar: e.target.checked } : x)) })} />
                Forzar
              </label>
              <button type="button" className="modo-quitar" onClick={() => poner({ cerrar: m.cerrar.filter((_, j) => j !== i) })}>
                Quitar
              </button>
            </li>
          ))}
        </ul>
        <select
          value=""
          onChange={e => {
            const app = datos?.apps.find(x => x.proceso === e.target.value)
            if (app && !m.cerrar.some(c => c.proceso === app.proceso)) poner({ cerrar: [...m.cerrar, { proceso: app.proceso, nombre: app.nombre }] })
          }}
        >
          <option value="">{datos ? 'Agregar una de las apps abiertas ahora…' : 'Buscando las apps abiertas…'}</option>
          {datos?.apps.map(a => (
            <option key={a.proceso} value={a.proceso}>
              {a.nombre === a.proceso ? a.nombre : `${a.nombre} (${a.proceso})`}
            </option>
          ))}
        </select>
      </Campo>

      <Campo etiqueta="Salida de audio">
        <select
          value={m.salida?.id ?? ''}
          onChange={e => {
            const s = datos?.salidas.find(x => x.id === e.target.value)
            poner({ salida: s ? { id: s.id, nombre: s.nombre } : undefined })
          }}
        >
          <option value="">No cambiar</option>
          {m.salida && datos && !datos.salidas.some(s => s.id === m.salida!.id) && <option value={m.salida.id}>{m.salida.nombre} (no está conectada)</option>}
          {datos?.salidas.map(s => (
            <option key={s.id} value={s.id}>
              {s.nombre}
            </option>
          ))}
        </select>
      </Campo>
      <Deslizador etiqueta="Volumen" valor={m.volumen} inicial={datos?.volumen ?? 50} poner={v => poner({ volumen: v })} />

      <Campo etiqueta="Energía" ayuda="«Alto rendimiento» para jugar; «Equilibrado» para lo demás.">
        <select
          value={m.energia?.guid ?? ''}
          onChange={e => {
            const p = datos?.planes.find(x => x.guid === e.target.value)
            poner({ energia: p ? { guid: p.guid, nombre: p.nombre } : undefined })
          }}
        >
          <option value="">No cambiar</option>
          {datos?.planes.map(p => (
            <option key={p.guid} value={p.guid}>
              {p.nombre}
            </option>
          ))}
        </select>
      </Campo>
      <Deslizador
        etiqueta="Brillo del monitor"
        valor={m.brillo}
        inicial={datos?.brillo ?? 70}
        poner={v => poner({ brillo: v })}
        ayuda={datos && datos.brillo === null ? 'Tu monitor no deja cambiar el brillo desde la PC: activa DDC/CI en su menú.' : undefined}
      />

      <label className="casilla">
        <input type="checkbox" checked={!!m.noMolestar} onChange={e => poner({ noMolestar: e.target.checked || undefined })} />
        «No molestar»: Windows no muestra avisos, y la tablet tampoco (ni suena)
      </label>
    </>
  )
}

function Campo(props: { etiqueta: string; ayuda?: ReactNode; children: ReactNode }) {
  return (
    <label className="campo">
      <span className="campo-etiqueta">{props.etiqueta}</span>
      {props.children}
      {props.ayuda && <span className="campo-ayuda">{props.ayuda}</span>}
    </label>
  )
}

/** El botón como se ve en la tablet (sin tocarlo de verdad). */
function Vista(props: { boton: BotonDeck; elegido: boolean }) {
  const { boton } = props
  const detalle = boton.accion.tipo === 'volumen' ? boton.accion.accion : undefined
  return (
    <span className={`boton-deck vista ${props.elegido ? 'elegido' : ''}`} style={{ '--c': boton.color ?? 'var(--acento)' } as CSSProperties}>
      <span className="boton-cuerpo">
        <span className={`boton-icono ${boton.icono ? 'con-imagen' : ''}`}>
          {boton.icono ? <img src={boton.icono} alt="" draggable={false} /> : <IconoDelTipo boton={{ tipo: boton.accion.tipo, detalle }} audio={null} />}
        </span>
        <span className="boton-nombre">{boton.nombre || 'Sin nombre'}</span>
      </span>
    </span>
  )
}

/** Captura un atajo: casillas para los modificadores y un campo que escucha la tecla. */
function EditorAtajo(props: { teclas: string[]; cambiar: (teclas: string[]) => void }) {
  const mods = props.teclas.filter(t => (MODIFICADORES as readonly string[]).includes(t))
  const tecla = props.teclas.find(t => !(MODIFICADORES as readonly string[]).includes(t)) ?? ''
  const armar = (m: string[], t: string) => props.cambiar([...MODIFICADORES.filter(x => m.includes(x)), ...(t ? [t] : [])])

  return (
    <>
      <Campo etiqueta="Teclas que se aprietan juntas">
        <div className="mods">
          {MODIFICADORES.map(m => (
            <button
              key={m}
              type="button"
              className={`chip ${mods.includes(m) ? 'activo' : ''}`}
              onClick={() => armar(mods.includes(m) ? mods.filter(x => x !== m) : [...mods, m], tecla)}
            >
              {etiquetaTecla(m)}
            </button>
          ))}
          <span className="mas">+</span>
          <input
            className="captura"
            readOnly
            value={tecla ? etiquetaTecla(tecla) : ''}
            placeholder="aprieta una tecla"
            onKeyDown={e => {
              e.preventDefault()
              const t = teclaDeEvento(e)
              if (!t) return
              // si la apretaste con Ctrl/Shift/Alt, también se marcan
              const nuevos = new Set(mods)
              if (e.ctrlKey) nuevos.add('ctrl')
              if (e.shiftKey) nuevos.add('shift')
              if (e.altKey) nuevos.add('alt')
              armar([...nuevos], t)
            }}
          />
        </div>
      </Campo>
      <div className="atajo-vista">
        {props.teclas.length ? props.teclas.map(t => <kbd key={t}>{etiquetaTecla(t)}</kbd>) : <span className="campo-ayuda">Todavía no hay teclas</span>}
      </div>
      <p className="campo-ayuda">Windows no deja mandar Win+L ni teclas a ventanas de administrador (como el Administrador de tareas). Para bloquear la PC, usa un comando.</p>
    </>
  )
}

/** Lo que se configura según el tipo de botón. */
function EditorAccion(props: { boton: BotonDeck; cambiar: (b: BotonDeck) => void; api: ApiEditor }) {
  const { boton, cambiar, api } = props
  const a = boton.accion
  const conAccion = (accion: AccionDeck) => cambiar({ ...boton, accion })

  switch (a.tipo) {
    case 'app':
      return (
        <>
          <Campo etiqueta="Programa" ayuda="Para apps de la Tienda de Windows, elige su acceso directo del menú Inicio.">
            <div className="fila">
              <input value={a.ruta} readOnly placeholder="Sin elegir" title={a.ruta} />
              <button
                type="button"
                className="boton-editor"
                onClick={async () => {
                  const ruta = await api.elegirPrograma()
                  if (!ruta) return
                  const icono = await api.icono(ruta)
                  cambiar({
                    ...boton,
                    accion: { ...a, ruta },
                    nombre: !boton.nombre || boton.nombre === nombreNuevo.app ? nombreDeRuta(ruta) : boton.nombre,
                    icono: icono ?? boton.icono,
                  })
                }}
              >
                Elegir…
              </button>
            </div>
          </Campo>
          <Campo etiqueta="Argumentos (opcional)">
            <input value={a.argumentos ?? ''} onChange={e => conAccion({ ...a, argumentos: e.target.value })} placeholder='Por ejemplo: --profile "Juegos"' />
          </Campo>
        </>
      )
    case 'web': {
      const valida = /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(a.url)
      return (
        <Campo etiqueta="Dirección" ayuda={valida ? 'Se abre en tu navegador predeterminado.' : 'Debe empezar con http:// o https://'}>
          <input value={a.url} onChange={e => conAccion({ ...a, url: e.target.value.trim() })} placeholder="https://" className={valida ? '' : 'mal'} />
        </Campo>
      )
    }
    case 'atajo':
      return <EditorAtajo teclas={a.teclas} cambiar={teclas => conAccion({ ...a, teclas })} />
    case 'volumen':
      return (
        <Campo etiqueta="Qué hace">
          <div className="segmentos">
            {(['bajar', 'silenciar', 'subir'] as const).map(x => (
              <button key={x} type="button" className={a.accion === x ? 'activo' : ''} onClick={() => conAccion({ ...a, accion: x })}>
                {{ bajar: 'Bajar 5 %', silenciar: 'Silenciar', subir: 'Subir 5 %' }[x]}
              </button>
            ))}
          </div>
        </Campo>
      )
    case 'microfono':
      return <p className="campo-ayuda">Silencia o activa el micrófono predeterminado de Windows. En la tablet el botón se queda encendido mientras está en silencio.</p>
    case 'modo':
      return <EditorModo boton={boton} modo={a.modo} cambiar={cambiar} api={api} />
    case 'obs':
      return (
        <Campo etiqueta="Qué hace" ayuda="Necesita OBS abierto y conectado (sin botón elegido: sección OBS).">
          <div className="segmentos">
            {ACCIONES_OBS.map(x => (
              <button
                key={x}
                type="button"
                className={a.accion === x ? 'activo' : ''}
                onClick={() => {
                  const nombres = { guardar: 'Guardar clip', repeticion: 'Repetición', grabar: 'Grabar' }
                  const nombreAnterior = nombres[a.accion]
                  cambiar({ ...boton, accion: { ...a, accion: x }, nombre: boton.nombre === nombreAnterior ? nombres[x] : boton.nombre })
                }}
              >
                {{ guardar: 'Guardar clip', repeticion: 'Repetición sí/no', grabar: 'Grabar sí/no' }[x]}
              </button>
            ))}
          </div>
        </Campo>
      )
    case 'comando':
      return (
        <>
          <Campo etiqueta="Comando" ayuda="Se corre con cmd.exe en tu PC, con tu usuario. Pon solo comandos en los que confíes.">
            <textarea value={a.comando} onChange={e => conAccion({ ...a, comando: e.target.value })} rows={4} spellCheck={false} placeholder="shutdown /s /t 60" />
          </Campo>
          <label className="casilla">
            <input type="checkbox" checked={!!a.ventana} onChange={e => conAccion({ ...a, ventana: e.target.checked })} />
            Mostrar la ventana de la consola
          </label>
        </>
      )
  }
}

// ---------- el editor ----------

export function Editor() {
  const api = window.miradorEditor!
  const [deck, setDeck] = useState<Deck | null>(null)
  const [pagina, setPagina] = useState(0)
  const [elegido, setElegido] = useState<number | null>(null)
  const [guardado, setGuardado] = useState<'listo' | 'guardando' | 'error'>('listo')
  const [prueba, setPrueba] = useState<{ ok: boolean; error?: string; vez: number } | null>(null)
  const [arrastrando, setArrastrando] = useState<number | null>(null)
  const primera = useRef(true)

  useEffect(() => {
    document.getElementById('inicio')?.remove()
    void api.leer().then(setDeck)
  }, [api])

  // guardado automático, medio segundo después del último cambio
  useEffect(() => {
    if (!deck) return
    if (primera.current) {
      primera.current = false
      return
    }
    setGuardado('guardando')
    const reloj = setTimeout(() => {
      api.guardar(deck).then(
        () => setGuardado('listo'),
        () => setGuardado('error'),
      )
    }, 500)
    return () => clearTimeout(reloj)
  }, [deck, api])

  if (!deck) return <div className="editor-cargando">Cargando el deck…</div>

  const p = deck.paginas[Math.min(pagina, deck.paginas.length - 1)]
  const boton = elegido !== null ? p.botones[elegido] : null

  const cambiarPagina = (cambio: (b: (BotonDeck | null)[]) => (BotonDeck | null)[], nombre?: string) =>
    setDeck(d => d && { ...d, paginas: d.paginas.map(x => (x.id === p.id ? { ...x, nombre: nombre ?? x.nombre, botones: cambio([...x.botones]) } : x)) })
  const ponerBoton = (i: number, b: BotonDeck | null) =>
    cambiarPagina(bs => {
      bs[i] = b
      return bs
    })

  /** Cambia la rejilla sin perder botones: se reacomodan en orden. */
  const cambiarTamano = (columnas: number, filas: number) => {
    const caben = columnas * filas
    const maximo = Math.max(...deck.paginas.map(x => x.botones.filter(Boolean).length))
    if (maximo > caben) {
      alert(`Una página tiene ${maximo} botones y en ${columnas} × ${filas} solo caben ${caben}. Quita algunos primero.`)
      return
    }
    setDeck({
      columnas,
      filas,
      paginas: deck.paginas.map(x => {
        // conserva la posición si cabe; si no, los acomoda en los huecos que queden
        const nuevos: (BotonDeck | null)[] = Array(caben).fill(null)
        const sobrantes: BotonDeck[] = []
        x.botones.forEach((b, i) => {
          if (!b) return
          const fila = Math.floor(i / deck.columnas)
          const col = i % deck.columnas
          if (fila < filas && col < columnas) nuevos[fila * columnas + col] = b
          else sobrantes.push(b)
        })
        for (const b of sobrantes) nuevos[nuevos.indexOf(null)] = b
        return { ...x, botones: nuevos }
      }),
    })
    setElegido(null)
  }

  const agregarPagina = () => {
    setDeck({ ...deck, paginas: [...deck.paginas, { id: crypto.randomUUID(), nombre: `Página ${deck.paginas.length + 1}`, botones: Array(deck.columnas * deck.filas).fill(null) }] })
    setPagina(deck.paginas.length)
    setElegido(null)
  }
  const borrarPagina = () => {
    if (deck.paginas.length === 1) return
    if (p.botones.some(Boolean) && !confirm(`¿Borrar la página «${p.nombre}» con sus botones?`)) return
    setDeck({ ...deck, paginas: deck.paginas.filter(x => x.id !== p.id) })
    setPagina(0)
    setElegido(null)
  }

  const probar = async () => {
    if (!boton) return
    const r = await api.probar(boton)
    setPrueba({ ...r, vez: Date.now() })
  }

  return (
    <div className="editor">
      <header className="editor-arriba">
        <div className="marca">
          <div className="marca-lente" />
          <span className="marca-nombre">Deck</span>
          <span className="marca-equipo">Lo que guardes aquí aparece en la tablet al momento</span>
        </div>
        <span className={`editor-guardado ${guardado}`}>{{ listo: 'Guardado', guardando: 'Guardando…', error: 'No se pudo guardar' }[guardado]}</span>
      </header>

      <div className="editor-barra">
        <div className="deck-pestanas">
          {deck.paginas.map((x, i) => (
            <button
              key={x.id}
              className={x.id === p.id ? 'activa' : ''}
              onClick={() => {
                setPagina(i)
                setElegido(null)
              }}
            >
              {x.nombre}
            </button>
          ))}
          <button onClick={agregarPagina} title="Agregar una página">
            +
          </button>
        </div>
        <div className="editor-tamano">
          Rejilla
          <select value={deck.columnas} onChange={e => cambiarTamano(Number(e.target.value), deck.filas)}>
            {[2, 3, 4, 5, 6, 7, 8].map(n => (
              <option key={n}>{n}</option>
            ))}
          </select>
          ×
          <select value={deck.filas} onChange={e => cambiarTamano(deck.columnas, Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 6].map(n => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="editor-cuerpo">
        <div className="editor-rejilla-area">
          <div className="deck-rejilla" style={{ '--c': deck.columnas, '--f': deck.filas } as CSSProperties}>
            {p.botones.map((b, i) => (
              <div
                key={b?.id ?? `h${i}`}
                className={`editor-celda ${elegido === i ? 'elegida' : ''} ${arrastrando === i ? 'arrastrada' : ''}`}
                onClick={() => {
                  setElegido(i)
                  setPrueba(null)
                }}
                draggable={!!b}
                onDragStart={e => {
                  setArrastrando(i)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                onDragEnd={() => setArrastrando(null)}
                onDragOver={e => arrastrando !== null && e.preventDefault()}
                onDrop={() => {
                  if (arrastrando === null || arrastrando === i) return
                  // se intercambian (si el destino está vacío, el botón simplemente se mueve)
                  cambiarPagina(bs => {
                    ;[bs[i], bs[arrastrando]] = [bs[arrastrando], bs[i]]
                    return bs
                  })
                  setElegido(i)
                  setArrastrando(null)
                }}
              >
                {b ? <Vista boton={b} elegido={elegido === i} /> : <span className={`boton-hueco ${elegido === i ? 'elegido' : ''}`}>+</span>}
              </div>
            ))}
          </div>
        </div>

        <aside className="editor-lado tarjeta">
          {elegido === null ? (
            <>
              <h2>Página</h2>
              <Campo etiqueta="Nombre de la página">
                <input value={p.nombre} onChange={e => cambiarPagina(bs => bs, e.target.value)} />
              </Campo>
              <p className="campo-ayuda">Haz clic en un hueco para agregar un botón, o en un botón para cambiarlo. Arrastra los botones para reacomodarlos.</p>
              {deck.paginas.length > 1 && (
                <button className="boton-editor peligro" onClick={borrarPagina}>
                  Borrar esta página
                </button>
              )}
              <SeccionObs api={api} />
              <SeccionMetrolist api={api} />
              <SeccionDiscord api={api} />
              <SeccionOrdenes api={api} />
            </>
          ) : !boton ? (
            <>
              <h2>Botón nuevo</h2>
              <div className="tipos">
                {TIPOS.map(t => (
                  <button
                    key={t.tipo}
                    className="tipo"
                    onClick={() => ponerBoton(elegido, { id: crypto.randomUUID(), nombre: nombreNuevo[t.tipo], accion: accionNueva(t.tipo), color: t.tipo === 'microfono' ? '#ef4d5a' : undefined })}
                  >
                    <span className="tipo-icono">
                      <IconoDelTipo boton={{ tipo: t.tipo, detalle: 'subir' }} audio={null} />
                    </span>
                    <span>
                      <b>{t.nombre}</b>
                      <small>{t.detalle}</small>
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2>{TIPOS.find(t => t.tipo === boton.accion.tipo)?.nombre}</h2>
              <Campo etiqueta="Nombre en la tablet">
                <input value={boton.nombre} maxLength={40} onChange={e => ponerBoton(elegido, { ...boton, nombre: e.target.value })} />
              </Campo>
              <EditorAccion boton={boton} cambiar={b => ponerBoton(elegido, b)} api={api} />

              <Campo etiqueta="Ícono">
                <div className="fila">
                  <span className="icono-vista" style={{ '--c': boton.color ?? 'var(--acento)' } as CSSProperties}>
                    {boton.icono ? <img src={boton.icono} alt="" /> : <IconoDelTipo boton={{ tipo: boton.accion.tipo, detalle: boton.accion.tipo === 'volumen' ? boton.accion.accion : undefined }} audio={null} />}
                  </span>
                  {boton.accion.tipo === 'app' && boton.accion.ruta && (
                    <button type="button" className="boton-editor" onClick={async () => ponerBoton(elegido, { ...boton, icono: (await api.icono((boton.accion as { ruta: string }).ruta)) ?? undefined })}>
                      El del programa
                    </button>
                  )}
                  <button type="button" className="boton-editor" onClick={async () => { const icono = await api.elegirImagen(); if (icono) ponerBoton(elegido, { ...boton, icono }) }}>
                    Imagen…
                  </button>
                  {boton.icono && (
                    <button type="button" className="boton-editor" onClick={() => ponerBoton(elegido, { ...boton, icono: undefined })}>
                      Quitar
                    </button>
                  )}
                </div>
              </Campo>

              <Campo etiqueta="Color">
                <div className="colores">
                  <button type="button" className={`color sin ${!boton.color ? 'activo' : ''}`} onClick={() => ponerBoton(elegido, { ...boton, color: undefined })} title="El de siempre" />
                  {COLORES.map(c => (
                    <button key={c} type="button" className={`color ${boton.color === c ? 'activo' : ''}`} style={{ background: c }} onClick={() => ponerBoton(elegido, { ...boton, color: c })} />
                  ))}
                </div>
              </Campo>

              <div className="fila acciones">
                <button className="boton-editor principal" onClick={probar}>
                  Probar
                </button>
                <button className="boton-editor peligro" onClick={() => ponerBoton(elegido, null)}>
                  Borrar botón
                </button>
              </div>
              {prueba && (
                <p className={`resultado-prueba ${prueba.ok ? 'bien' : 'mal'}`} key={prueba.vez}>
                  {prueba.ok ? 'Listo: funcionó.' : `No funcionó: ${prueba.error}`}
                </p>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  )
}
