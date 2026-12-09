// Ayudante de Mirador (sin administrador). Lo abre el agente y habla con él por la entrada y la
// salida estándar, una línea JSON por mensaje.
//   Manda:   musica, portada, espectro, audio, notificaciones, iconoApp, y las respuestas: hecho, icono
//   Recibe:  { "tipo": "control", "accion": "reproducir-pausa" | "siguiente" | "anterior" | "buscar", "posicion": s }
//            { "tipo": "espectro", "activo": true | false }
//            { "tipo": "sonido", "activo": true | false, "fuente": "musica" | "todo" }  (manda sonido: el audio en PCM, Transmision.cs)
//            { "tipo": "teclas", "id": "...", "teclas": ["ctrl", "shift", "m"] }      → hecho
//            { "tipo": "volumen", "id": "...", "accion": "subir" | "bajar" | "silenciar" } → hecho
//            { "tipo": "microfono", "id": "..." }                                    → hecho
//            { "tipo": "icono", "id": "...", "ruta": "C:\\...\\app.exe" }              → icono
//            { "tipo": "descartar", "id": "...", "notificacion": 123 }  (sin número: todas) → hecho
//            Para los modos del deck (Sistema.cs):
//            { "tipo": "sistema", "id": "..." }  → hecho con datos: salidas, salida, volumen, brillo, noMolestar
//            { "tipo": "salida", "id": "...", "dispositivo": "{0.0.0...}" }  → hecho
//            { "tipo": "volumenFijar", "id": "...", "valor": 40 }            → hecho
//            { "tipo": "brillo", "id": "...", "valor": 70 }                  → hecho
//            { "tipo": "noMolestar", "id": "...", "activo": true }           → hecho
//            { "tipo": "ping", "activo": true }   (ping a 1.1.1.1 cada segundo mientras haya una tablet conectada)
//   Manda además: juego (el que se está jugando, o null) y ping (ms, o null si no respondió)
// Cuando el agente se cierra (se acaba la entrada), el ayudante termina.
using System.Text.Json;
using Mirador.Ayudante;

var salida = new Salida();
var musica = new Musica(salida);
var audio = new Audio(salida, () => musica.Sonando, () => musica.AppId);
var transmision = new Transmision(salida, () => musica.AppId);
var volumen = new Volumen(salida);
var notificaciones = new Notificaciones(salida);
await musica.IniciarAsync();
await notificaciones.IniciarAsync();
var juegos = new Juegos(salida);
juegos.Iniciar();

string? linea;
while ((linea = Console.In.ReadLine()) != null)
{
    try
    {
        using var mensaje = JsonDocument.Parse(linea);
        var raiz = mensaje.RootElement;
        var id = raiz.TryGetProperty("id", out var i) ? i.GetString() : null;
        void Hecho(string? error) => salida.Enviar(new { tipo = "hecho", id, ok = error == null, error });
        switch (raiz.GetProperty("tipo").GetString())
        {
            case "control":
                var accion = raiz.GetProperty("accion").GetString() ?? "";
                double? posicion = raiz.TryGetProperty("posicion", out var p) && p.ValueKind == JsonValueKind.Number ? p.GetDouble() : null;
                await musica.ControlarAsync(accion, posicion);
                break;
            case "espectro":
                audio.Activar(raiz.GetProperty("activo").GetBoolean());
                break;
            case "sonido":
                transmision.Activar(raiz.GetProperty("activo").GetBoolean(),
                    raiz.TryGetProperty("fuente", out var f) && f.GetString() == "musica");
                break;
            case "teclas":
                Hecho(Teclas.Apretar(raiz.GetProperty("teclas").EnumerateArray().Select(t => t.GetString() ?? "").ToList()));
                break;
            case "volumen":
                Hecho(volumen.Cambiar(raiz.GetProperty("accion").GetString() ?? ""));
                break;
            case "microfono":
                Hecho(volumen.AlternarMicrofono());
                break;
            case "descartar":
                // con id: esa notificación; sin id: todas
                uint? cual = raiz.TryGetProperty("notificacion", out var n) && n.ValueKind == JsonValueKind.Number ? n.GetUInt32() : null;
                Hecho(await notificaciones.DescartarAsync(cual));
                break;
            case "sistema":
                // cómo está todo ahora: para el editor (las salidas) y para volver atrás al apagar un modo
                salida.Enviar(new
                {
                    tipo = "hecho",
                    id,
                    ok = true,
                    datos = new
                    {
                        salidas = Sistema.Salidas(),
                        salida = Sistema.Predeterminada(),
                        volumen = volumen.Actual(),
                        brillo = Sistema.Brillo(),
                        noMolestar = Sistema.NoMolestar(),
                    },
                });
                break;
            case "salida":
                var error = Sistema.PonerSalida(raiz.GetProperty("dispositivo").GetString() ?? "");
                volumen.RevisarYa();
                Hecho(error);
                break;
            case "volumenFijar":
                Hecho(volumen.Fijar(raiz.GetProperty("valor").GetInt32()));
                break;
            case "brillo":
                Hecho(Sistema.PonerBrillo(raiz.GetProperty("valor").GetInt32()));
                break;
            case "noMolestar":
                Hecho(Sistema.PonerNoMolestar(raiz.GetProperty("activo").GetBoolean()));
                break;
            case "monitorVirtual":
                Hecho(Sistema.MonitorVirtual(raiz.GetProperty("activo").GetBoolean(), raiz.GetProperty("ancho").GetInt32(), raiz.GetProperty("alto").GetInt32()));
                break;
            case "ping":
                juegos.Ping(raiz.GetProperty("activo").GetBoolean());
                break;
            case "icono":
                var png = Iconos.Png(raiz.GetProperty("ruta").GetString() ?? "");
                salida.Enviar(new { tipo = "icono", id, png = png == null ? null : Convert.ToBase64String(png) });
                break;
        }
    }
    catch (Exception e)
    {
        Console.Error.WriteLine($"mensaje: {e.Message}");
    }
}
audio.Activar(false);
