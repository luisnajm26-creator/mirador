using System.Security.Cryptography;
using Windows.Media.Control;

namespace Mirador.Ayudante;

/// <summary>
/// La música que suena en Windows: lo que aparece en el control de medios del sistema (Spotify,
/// YouTube Music, el navegador, Metrolist…). Avisa al agente cada vez que algo cambia, y además
/// cada 5 s (hay apps que no avisan de todo).
/// </summary>
public sealed class Musica(Salida salida)
{
    GlobalSystemMediaTransportControlsSessionManager? gestor;
    GlobalSystemMediaTransportControlsSession? sesion;
    string? portadaId;
    volatile bool sonando;
    volatile string? appId;

    /// <summary>Qué app tiene la música (su AppUserModelId), para que el espectro escuche solo a esa.</summary>
    public string? AppId => appId;

    /// <summary>Si hay una canción reproduciéndose ahora (no en pausa). El espectro solo se mueve con esto.</summary>
    public bool Sonando => sonando;
    readonly SemaphoreSlim turno = new(1, 1);

    public async Task IniciarAsync()
    {
        gestor = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync();
        gestor.CurrentSessionChanged += (_, _) => CambiarSesion();
        CambiarSesion();
        _ = Task.Run(async () =>
        {
            while (true)
            {
                await Task.Delay(5000);
                await EnviarAsync(conPortada: false);
            }
        });
    }

    void CambiarSesion()
    {
        if (sesion != null)
        {
            sesion.MediaPropertiesChanged -= AlCambiarCancion;
            sesion.PlaybackInfoChanged -= AlCambiarEstado;
            sesion.TimelinePropertiesChanged -= AlCambiarEstado;
        }
        sesion = gestor?.GetCurrentSession();
        if (sesion != null)
        {
            sesion.MediaPropertiesChanged += AlCambiarCancion;
            sesion.PlaybackInfoChanged += AlCambiarEstado;
            sesion.TimelinePropertiesChanged += AlCambiarEstado;
        }
        _ = EnviarAsync(conPortada: true);
    }

    void AlCambiarCancion(GlobalSystemMediaTransportControlsSession s, MediaPropertiesChangedEventArgs e) => _ = EnviarAsync(conPortada: true);
    void AlCambiarEstado(GlobalSystemMediaTransportControlsSession s, object e) => _ = EnviarAsync(conPortada: false);

    async Task EnviarAsync(bool conPortada)
    {
        await turno.WaitAsync();
        try
        {
            var s = sesion;
            if (s == null)
            {
                sonando = false;
                appId = null;
                salida.Enviar(new { tipo = "musica", activa = false });
                return;
            }
            appId = s.SourceAppUserModelId;
            var props = await s.TryGetMediaPropertiesAsync();
            var info = s.GetPlaybackInfo();
            var linea = s.GetTimelineProperties();

            // la portada va antes que los datos, así el panel ya la tiene cuando cambia la canción
            if (conPortada) await EnviarPortadaAsync(props);

            sonando = info.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
            var duracion = linea.EndTime - linea.StartTime;
            var posicion = linea.Position - linea.StartTime;
            // muchas apps solo avisan la posición de vez en cuando: se suma lo que pasó desde entonces
            if (sonando && linea.LastUpdatedTime.Year > 2000) posicion += DateTimeOffset.Now - linea.LastUpdatedTime;
            if (duracion > TimeSpan.Zero && posicion > duracion) posicion = duracion;
            if (posicion < TimeSpan.Zero) posicion = TimeSpan.Zero;

            var controles = info.Controls;
            salida.Enviar(new
            {
                tipo = "musica",
                activa = true,
                app = NombreDeApp(s.SourceAppUserModelId),
                titulo = props.Title,
                artista = props.Artist,
                album = props.AlbumTitle,
                estado = info.PlaybackStatus switch
                {
                    GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing => "reproduciendo",
                    GlobalSystemMediaTransportControlsSessionPlaybackStatus.Paused => "pausa",
                    _ => "detenido",
                },
                posicion = posicion.TotalSeconds,
                duracion = duracion.TotalSeconds,
                controles = new
                {
                    anterior = controles.IsPreviousEnabled,
                    siguiente = controles.IsNextEnabled,
                    reproducirPausa = controles.IsPlayPauseToggleEnabled || controles.IsPauseEnabled || controles.IsPlayEnabled,
                    buscar = controles.IsPlaybackPositionEnabled,
                },
                portada = portadaId,
            });
        }
        catch (Exception e)
        {
            // una app que se cerró a la mitad, por ejemplo: en el siguiente aviso se reintenta
            Console.Error.WriteLine($"musica: {e.Message}");
        }
        finally
        {
            turno.Release();
        }
    }

    async Task EnviarPortadaAsync(GlobalSystemMediaTransportControlsSessionMediaProperties props)
    {
        if (props.Thumbnail == null)
        {
            portadaId = null;
            return;
        }
        using var flujo = await props.Thumbnail.OpenReadAsync();
        var bytes = new byte[flujo.Size];
        using (var lector = new Windows.Storage.Streams.DataReader(flujo))
        {
            await lector.LoadAsync((uint)flujo.Size);
            lector.ReadBytes(bytes);
        }
        if (bytes.Length == 0) return;
        // la misma portada no se vuelve a mandar: se identifica por su huella
        var id = Convert.ToHexString(SHA1.HashData(bytes))[..12].ToLowerInvariant();
        if (id == portadaId) return;
        portadaId = id;
        var mime = bytes.Length > 3 && bytes[0] == 0x89 && bytes[1] == 0x50 ? "image/png" : "image/jpeg";
        salida.Enviar(new { tipo = "portada", id, mime, datos = Convert.ToBase64String(bytes) });
    }

    /// <summary>Los controles que el panel puede pedir. Cualquier otra cosa se ignora.</summary>
    public async Task ControlarAsync(string accion, double? posicion)
    {
        var s = sesion;
        if (s == null) return;
        try
        {
            switch (accion)
            {
                case "reproducir-pausa": await s.TryTogglePlayPauseAsync(); break;
                case "siguiente": await s.TrySkipNextAsync(); break;
                case "anterior": await s.TrySkipPreviousAsync(); break;
                case "buscar" when posicion is double p && p >= 0:
                    await s.TryChangePlaybackPositionAsync((long)(p * TimeSpan.TicksPerSecond));
                    break;
            }
        }
        catch (Exception e)
        {
            Console.Error.WriteLine($"control: {e.Message}");
        }
        await EnviarAsync(conPortada: false);
    }

    /// <summary>«Spotify.exe» → «Spotify», «Metrolist.Desktop» → «Metrolist»; si Windows sabe el nombre, ese.</summary>
    static string NombreDeApp(string id)
    {
        try
        {
            var nombre = Windows.ApplicationModel.AppInfo.GetFromAppUserModelId(id)?.DisplayInfo?.DisplayName;
            if (!string.IsNullOrWhiteSpace(nombre)) return nombre;
        }
        catch
        {
            // apps de escritorio sin paquete: no tienen AppInfo
        }
        var limpio = id.Split('!')[0];
        if (limpio.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) limpio = limpio[..^4];
        return limpio.Split('.')[0];
    }
}
