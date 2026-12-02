using NAudio.CoreAudioApi;

namespace Mirador.Ayudante;

/// <summary>
/// Volumen general y micrófono de Windows (los de la salida y la entrada predeterminadas).
/// Avisa al agente cada vez que cambian, también si los cambias desde Windows, para que los
/// botones de la tablet muestren el estado real. Cada 2 s revisa si cambió el dispositivo
/// predeterminado (por ejemplo, al conectar audífonos).
/// </summary>
public sealed class Volumen
{
    const float PASO = 0.05f; // 5 % por toque (el paso de Windows, 2 %, se queda corto en un botón)
    readonly Salida salida;
    readonly object candado = new();
    MMDevice? bocinas, microfono;
    string ultimo = "";

    public Volumen(Salida salida)
    {
        this.salida = salida;
        Revisar();
        var reloj = new Thread(() =>
        {
            while (true)
            {
                Thread.Sleep(2000);
                Revisar();
            }
        }) { IsBackground = true, Name = "volumen" };
        reloj.Start();
    }

    /// <summary>Si cambió la salida o la entrada predeterminada, se vuelve a enganchar a sus avisos.</summary>
    void Revisar()
    {
        lock (candado)
        {
            try
            {
                using var enumerador = new MMDeviceEnumerator();
                var nuevaSalida = Predeterminado(enumerador, DataFlow.Render);
                var nuevaEntrada = Predeterminado(enumerador, DataFlow.Capture);
                if (nuevaSalida?.ID != bocinas?.ID)
                {
                    if (bocinas != null) bocinas.AudioEndpointVolume.OnVolumeNotification -= AlCambiar;
                    bocinas = nuevaSalida;
                    if (bocinas != null) bocinas.AudioEndpointVolume.OnVolumeNotification += AlCambiar;
                }
                if (nuevaEntrada?.ID != microfono?.ID)
                {
                    if (microfono != null) microfono.AudioEndpointVolume.OnVolumeNotification -= AlCambiar;
                    microfono = nuevaEntrada;
                    if (microfono != null) microfono.AudioEndpointVolume.OnVolumeNotification += AlCambiar;
                }
            }
            catch (Exception e)
            {
                Console.Error.WriteLine($"volumen: {e.Message}");
            }
        }
        Avisar();
    }

    static MMDevice? Predeterminado(MMDeviceEnumerator e, DataFlow flujo)
    {
        try { return e.GetDefaultAudioEndpoint(flujo, Role.Multimedia); }
        catch { return null; } // sin micrófono, por ejemplo
    }

    void AlCambiar(AudioVolumeNotificationData _) => Avisar();

    /// <summary>Manda el estado si cambió (los avisos de Windows llegan muchas veces seguidas).</summary>
    void Avisar()
    {
        object estado;
        lock (candado)
        {
            if (bocinas == null) return;
            var v = bocinas.AudioEndpointVolume;
            estado = new
            {
                volumen = (int)Math.Round(v.MasterVolumeLevelScalar * 100),
                silenciado = v.Mute,
                microfono = microfono == null ? null : new { silenciado = microfono.AudioEndpointVolume.Mute },
            };
        }
        var texto = System.Text.Json.JsonSerializer.Serialize(estado);
        if (texto == ultimo) return;
        ultimo = texto;
        salida.Enviar(new { tipo = "audio", estado });
    }

    /// <summary>subir, bajar o silenciar. Devuelve null si salió bien, o el motivo si no.</summary>
    public string? Cambiar(string accion)
    {
        lock (candado)
        {
            if (bocinas == null) return "No hay salida de audio";
            var v = bocinas.AudioEndpointVolume;
            switch (accion)
            {
                case "subir":
                    v.Mute = false;
                    v.MasterVolumeLevelScalar = Math.Min(1f, v.MasterVolumeLevelScalar + PASO);
                    break;
                case "bajar":
                    v.MasterVolumeLevelScalar = Math.Max(0f, v.MasterVolumeLevelScalar - PASO);
                    break;
                case "silenciar":
                    v.Mute = !v.Mute;
                    break;
                default:
                    return "Acción de volumen desconocida";
            }
        }
        Avisar();
        return null;
    }

    /// <summary>Pone el volumen en un valor exacto (0–100) y quita el silencio (para los modos).</summary>
    public string? Fijar(int valor)
    {
        lock (candado)
        {
            if (bocinas == null) return "No hay salida de audio";
            bocinas.AudioEndpointVolume.MasterVolumeLevelScalar = Math.Clamp(valor, 0, 100) / 100f;
            bocinas.AudioEndpointVolume.Mute = false;
        }
        Avisar();
        return null;
    }

    /// <summary>Después de cambiar la salida predeterminada: engancharse a la nueva ya (sin esperar 2 s).</summary>
    public void RevisarYa() => Revisar();

    /// <summary>El volumen actual (0–100), para poder volver a él al apagar un modo.</summary>
    public int? Actual()
    {
        lock (candado) return bocinas == null ? null : (int)Math.Round(bocinas.AudioEndpointVolume.MasterVolumeLevelScalar * 100);
    }

    public string? AlternarMicrofono()
    {
        lock (candado)
        {
            if (microfono == null) return "No hay micrófono";
            microfono.AudioEndpointVolume.Mute = !microfono.AudioEndpointVolume.Mute;
        }
        Avisar();
        return null;
    }
}
