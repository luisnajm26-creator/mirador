/**
 * «Ahora suena»: la portada con su vinilo, la canción, la barra de avance y los controles.
 *
 * El vinilo está detrás de la portada; mientras suena se asoma a la derecha y gira (animaciones
 * de CSS: solo transform, las hace la GPU). En pausa se guarda despacio y se detiene.
 */
import { useEffect, useRef } from "react";
import {
  alternarSonido,
  cambiarFuenteSonido,
  controlarMusica,
  darMeGusta,
} from "../conexion/cliente";
import { useDeck } from "../estado/deck";
import { useMetrolist } from "../estado/metrolist";
import { posicionActual, useMusica } from "../estado/musica";
import { usePanel } from "../estado/panel";
import {
  IconoAltavoz,
  IconoAnterior,
  IconoCorazon,
  IconoLista,
  IconoNota,
  IconoOnda,
  IconoPausa,
  IconoPlay,
  IconoSiguiente,
} from "../seda/Iconos";
import { Etiqueta, Tarjeta } from "../seda/Tarjeta";
import { abrirCanciones } from "./Canciones";
import { useSonido } from "./transmision";

/** 125 s → «2:05» */
function tiempo(segundos: number) {
  const s = Math.max(0, Math.floor(segundos));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** La barra de avance: se mueve sola cada cuadro (sin React) y se puede tocar para saltar. */
function Avance() {
  const musica = useMusica((s) => s.musica);
  const relleno = useRef<HTMLDivElement>(null);
  const actual = useRef<HTMLSpanElement>(null);
  const pista = useRef<HTMLDivElement>(null);
  const duracion = musica.activa ? musica.duracion : 0;
  const sePuede = musica.activa && musica.controles.buscar && duracion > 0;

  useEffect(() => {
    let cuadro = 0;
    let ultimoTexto = "";
    const pintar = () => {
      cuadro = requestAnimationFrame(pintar);
      const p = posicionActual();
      if (relleno.current)
        relleno.current.style.transform = `scaleX(${duracion > 0 ? Math.min(1, p / duracion) : 0})`;
      const texto = tiempo(p);
      if (actual.current && texto !== ultimoTexto)
        actual.current.textContent = ultimoTexto = texto;
    };
    cuadro = requestAnimationFrame(pintar);
    return () => cancelAnimationFrame(cuadro);
  }, [duracion]);

  const saltar = (e: React.PointerEvent) => {
    if (!sePuede || !pista.current) return;
    const caja = pista.current.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, (e.clientX - caja.left) / caja.width));
    controlarMusica("buscar", f * duracion);
  };

  return (
    <div className="avance">
      <span className="avance-tiempo" ref={actual}>
        0:00
      </span>
      <div
        className={`avance-pista ${sePuede ? "se-puede" : ""}`}
        ref={pista}
        onPointerDown={saltar}
      >
        <div className="avance-fondo">
          <div className="avance-relleno" ref={relleno} />
        </div>
      </div>
      <span className="avance-tiempo">
        {duracion > 0 ? tiempo(duracion) : "–:––"}
      </span>
    </div>
  );
}

/** El sonido de la PC en la tablet. En el navegador de la misma PC no: haría eco. */
function BotonSonido() {
  const activo = useSonido((s) => s.activo);
  const via = usePanel((s) => s.via);
  if (via === "navegador") return null;
  return (
    <button
      className={`control control-sonido ${activo ? "activo" : ""}`}
      onClick={alternarSonido}
      aria-label={activo ? "Dejar de oír la PC aquí" : "Oír la PC aquí"}
      aria-pressed={activo}
    >
      <IconoAltavoz />
    </button>
  );
}

/** De dónde sale el sonido: solo la música o todo lo que suena en la PC. Va debajo de los controles. */
function ElegirFuente() {
  const fuente = useSonido((s) => s.fuente);
  const via = usePanel((s) => s.via);
  if (via === "navegador") return null;
  return (
    <div
      className={`fuente-sonido ${fuente === "todo" ? "en-todo" : ""}`}
      role="radiogroup"
      aria-label="Qué se oye"
    >
      <span className="fuente-marca" />
      <button
        role="radio"
        aria-checked={fuente === "musica"}
        onClick={() => cambiarFuenteSonido("musica")}
      >
        Música
      </button>
      <button
        role="radio"
        aria-checked={fuente === "todo"}
        onClick={() => cambiarFuenteSonido("todo")}
      >
        Todo
      </button>
    </div>
  );
}

/** Elegir otra canción y darle me gusta a esta (con Metrolist: ver Canciones.tsx). */
function Elegir() {
  const suenaMetrolist = useMusica((s) => s.musica.activa && s.musica.app === "Metrolist");
  const simulador = usePanel((s) => s.conexion === "simulador");
  const { conectado, gusta } = useMetrolist((s) => s.estado);
  const fallo = useDeck((s) => s.resultados["metrolist:gusta"]);
  return (
    <>
      {conectado && (suenaMetrolist || simulador) && (
        <button
          className={`control control-chico control-gusta ${gusta ? "activo" : ""}`}
          onClick={darMeGusta}
          aria-label={gusta ? "Ya está en tus me gusta" : "Me gusta"}
          aria-pressed={gusta}
          title={fallo?.estado === "error" ? fallo.error : undefined}
        >
          <IconoCorazon />
        </button>
      )}
      <button className="elegir-cancion" onClick={abrirCanciones}>
        <IconoLista />
        Canciones
      </button>
    </>
  );
}

function Controles() {
  const musica = useMusica((s) => s.musica);
  if (!musica.activa) return null;
  const sonando = musica.estado === "reproduciendo";
  const c = musica.controles;
  return (
    <div className="controles">
      <button
        className="control"
        disabled={!c.anterior}
        onClick={() => controlarMusica("anterior")}
        aria-label="Anterior"
      >
        <IconoAnterior />
      </button>
      <button
        className={`control control-principal ${sonando ? "sonando" : ""}`}
        disabled={!c.reproducirPausa}
        onClick={() => controlarMusica("reproducir-pausa")}
        aria-label={sonando ? "Pausa" : "Reproducir"}
      >
        {/* los dos íconos están siempre; se cruzan con opacidad y escala */}
        <span className="icono-play">
          <IconoPlay />
        </span>
        <span className="icono-pausa">
          <IconoPausa />
        </span>
      </button>
      <button
        className="control"
        disabled={!c.siguiente}
        onClick={() => controlarMusica("siguiente")}
        aria-label="Siguiente"
      >
        <IconoSiguiente />
      </button>
      <BotonSonido />
    </div>
  );
}

/** El título en una línea; si no cabe, va y viene despacio para poder leerlo completo. */
function Titulo({ texto }: { texto: string }) {
  const caja = useRef<HTMLHeadingElement>(null);
  const dentro = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const h = caja.current!;
    const medir = () => {
      const sobra = Math.max(0, dentro.current!.offsetWidth - h.clientWidth);
      h.style.setProperty("--sobra", `${-sobra}px`);
      // a 40 px por segundo, más las pausas en cada punta (30 % de la vuelta)
      h.style.setProperty("--vuelta", `${Math.max(5, sobra / 28)}s`);
      h.classList.toggle("corre", sobra > 1);
    };
    const observador = new ResizeObserver(medir);
    observador.observe(h);
    observador.observe(dentro.current!);
    return () => observador.disconnect();
  }, []);
  return (
    <h2 className="ahora-titulo" ref={caja}>
      <span ref={dentro}>{texto}</span>
    </h2>
  );
}

export function AhoraSuena({ orden }: { orden: number }) {
  const musica = useMusica((s) => s.musica);
  const portada = useMusica((s) => s.portada);
  const sonando = musica.activa && musica.estado === "reproduciendo";
  // si la canción cambia, el texto entra de nuevo (la clave nueva reinicia su animación)
  const clave = musica.activa ? `${musica.titulo}|${musica.artista}` : "nada";

  return (
    <Tarjeta area="ahora" orden={orden} className="t-ahora">
      <div className={`disco ${sonando ? "sonando" : ""}`}>
        <div className="vinilo">
          <div className="vinilo-giro">
            <div
              className="vinilo-etiqueta"
              style={
                portada ? { backgroundImage: `url(${portada.url})` } : undefined
              }
            />
          </div>
        </div>
        <div className="portada">
          {portada ? (
            <img key={portada.id} src={portada.url} alt="" />
          ) : (
            <div className="portada-vacia">
              <IconoNota />
            </div>
          )}
        </div>
      </div>

      <div className="ahora-info">
        <Etiqueta
          icono={<IconoOnda />}
          texto="Ahora suena"
          extra={musica.activa ? musica.app : undefined}
        />
        {musica.activa ? (
          <>
            <div className="ahora-texto" key={clave}>
              <Titulo texto={musica.titulo || "Sin título"} />
              {musica.artista && (
                <div className="ahora-artista">{musica.artista}</div>
              )}
              {musica.album && musica.album !== musica.titulo && (
                <div className="ahora-album">{musica.album}</div>
              )}
            </div>
            <Avance />
            <Controles />
            <div className="fila-musica">
              <ElegirFuente />
              <Elegir />
            </div>
          </>
        ) : (
          <div className="ahora-texto" key={clave}>
            <h2 className="ahora-titulo">No suena nada</h2>
            <div className="ahora-album">
              Pon música en tu PC (Spotify, YouTube Music, el navegador…) y
              aparece aquí.
            </div>
            <div className="controles">
              <BotonSonido />
            </div>
            <div className="fila-musica">
              <ElegirFuente />
              <Elegir />
            </div>
          </div>
        )}
      </div>
    </Tarjeta>
  );
}
