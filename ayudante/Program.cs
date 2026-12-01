// Ayudante de Mirador (sin administrador). Lo abre el agente y habla con él por la entrada y la
// salida estándar, una línea JSON por mensaje.
//   Manda:   musica, portada, espectro
//   Recibe:  { "tipo": "control", "accion": "reproducir-pausa" | "siguiente" | "anterior" | "buscar", "posicion": s }
//            { "tipo": "espectro", "activo": true | false }
// Cuando el agente se cierra (se acaba la entrada), el ayudante termina.
using System.Text.Json;
using Mirador.Ayudante;

var salida = new Salida();
var musica = new Musica(salida);
var audio = new Audio(salida);
await musica.IniciarAsync();

string? linea;
while ((linea = Console.In.ReadLine()) != null)
{
    try
    {
        using var mensaje = JsonDocument.Parse(linea);
        var raiz = mensaje.RootElement;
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
        }
    }
    catch (Exception e)
    {
        Console.Error.WriteLine($"mensaje: {e.Message}");
    }
}
audio.Activar(false);
