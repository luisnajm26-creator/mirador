using System.Text.Json;

namespace Mirador.Ayudante;

/// <summary>
/// Manda mensajes al agente por la salida estándar: una línea JSON cada uno. Varios hilos escriben
/// (la música llega por eventos, el espectro desde su propio hilo), así que se escribe con candado
/// para que dos mensajes nunca se mezclen a la mitad.
/// </summary>
public sealed class Salida
{
    static readonly JsonSerializerOptions Opciones = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
    readonly Stream flujo = Console.OpenStandardOutput();
    readonly object candado = new();

    public void Enviar(object mensaje)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(mensaje, mensaje.GetType(), Opciones);
        lock (candado)
        {
            try
            {
                flujo.Write(bytes);
                flujo.WriteByte((byte)'\n');
                flujo.Flush();
            }
            catch (IOException)
            {
                // el agente se cerró: el bucle principal también lo nota y termina
            }
        }
    }
}
