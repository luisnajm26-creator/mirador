using NAudio.CoreAudioApi;
using NAudio.Wave;

namespace Mirador.Ayudante;

/// <summary>
/// El sonido de la PC en la tablet, en PCM de 16 bits estéreo (~190 KB/s), tal cual llega. Solo
/// mientras algún panel lo pidió. Dos fuentes:
///   - todo: lo que sale por las bocinas (loopback): un video, un juego, los avisos…
///   - solo la música: el audio de la app que la toca (CapturaDeApp, como el espectro de Audio.cs).
///     Sin canción no se captura nada; si la app no se encuentra (Firefox se presenta con un número),
///     se manda todo, igual que el espectro: mejor oír de más que quedarse sin sonido.
/// Es una captura aparte de la del espectro. Sin compresión: por USB o por el Wi-Fi de casa sobra.
/// </summary>
public sealed class Transmision(Salida salida, Func<string?> appDeLaMusica)
{
    readonly object candado = new();
    IWaveIn? captura;
    string? dispositivo;
    bool soloMusica;
    string? appCapturada;   // de qué app es la captura actual (null: de todo)
    int? pidCapturado;
    Timer? revisar;

    public void Activar(bool si, bool soloMusica)
    {
        lock (candado)
        {
            if (si && revisar != null && soloMusica == this.soloMusica) return;
            this.soloMusica = soloMusica;
            revisar?.Dispose();
            revisar = null;
            Cerrar();
            if (!si) return;
            Abrir();
            // cada segundo: si cambió la salida de audio (audífonos, bocinas) o la app de la música
            revisar = new Timer(_ => Revisar(), null, 1000, 1000);
        }
    }

    void Revisar()
    {
        lock (candado)
        {
            if (revisar == null) return;
            try
            {
                using var enumerador = new MMDeviceEnumerator();
                bool otraSalida = enumerador.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia).ID != dispositivo;
                bool otraApp = soloMusica && appDeLaMusica() != appCapturada;
                bool appCerrada = (pidCapturado is int p && !Audio.Vive(p)) || (captura is CapturaDeApp c && !c.Grabando);
                // sin canción (solo música) no hay captura y no hace falta abrir nada
                bool falta = captura == null && (!soloMusica || appCapturada != null);
                if (otraSalida || otraApp || appCerrada || falta)
                {
                    Cerrar();
                    Abrir();
                }
            }
            catch { }
        }
    }

    void Abrir()
    {
        try
        {
            using var enumerador = new MMDeviceEnumerator();
            var salidaAudio = enumerador.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia);
            dispositivo = salidaAudio.ID;
            appCapturada = soloMusica ? appDeLaMusica() : null;
            pidCapturado = null;
            if (soloMusica && appCapturada == null) return; // sin canción: silencio
            if (appCapturada != null && ProcesoDeApp.Buscar(appCapturada) is int pid)
            {
                try
                {
                    captura = CapturaDeApp.Abrir(pid);
                    pidCapturado = pid;
                }
                catch (Exception e)
                {
                    Console.Error.WriteLine($"sonido: no se pudo escuchar solo a {appCapturada} ({e.Message}); se manda todo");
                }
            }
            captura ??= new WasapiLoopbackCapture(salidaAudio);
            Console.Error.WriteLine(pidCapturado != null ? $"sonido: solo {appCapturada} (proceso {pidCapturado})" : "sonido: todo lo que suena");
            captura.DataAvailable += Recibir;
            captura.StartRecording();
        }
        catch (Exception e)
        {
            Console.Error.WriteLine($"sonido: {e.Message}");
            captura = null;
        }
    }

    void Cerrar()
    {
        try
        {
            captura?.StopRecording();
            captura?.Dispose();
        }
        catch { }
        captura = null;
    }

    void Recibir(object? _, WaveInEventArgs e)
    {
        var formato = captura?.WaveFormat;
        if (formato == null || e.BytesRecorded == 0) return;
        int canales = formato.Channels;
        int bytesPorMuestra = formato.BitsPerSample / 8;
        bool flotante = formato.Encoding == WaveFormatEncoding.IeeeFloat || (formato is WaveFormatExtensible && formato.BitsPerSample == 32);
        int cuadros = e.BytesRecorded / (bytesPorMuestra * canales);
        var pcm = new byte[cuadros * 4];
        for (int i = 0; i < cuadros; i++)
        {
            int b = i * bytesPorMuestra * canales;
            // shortcut: con 5.1/7.1 solo van izquierda y derecha (se pierde el canal del centro, la voz
            // de las películas); si hace falta, mezclar los demás canales aquí
            float l = Muestra(e.Buffer, b, bytesPorMuestra, flotante);
            float r = canales > 1 ? Muestra(e.Buffer, b + bytesPorMuestra, bytesPorMuestra, flotante) : l;
            BitConverter.TryWriteBytes(pcm.AsSpan(i * 4), AInt16(l));
            BitConverter.TryWriteBytes(pcm.AsSpan(i * 4 + 2), AInt16(r));
        }
        // byte[] viaja como base64; el agente lo arma en binario para el panel
        salida.Enviar(new { tipo = "sonido", frecuencia = formato.SampleRate, datos = pcm });
    }

    static short AInt16(float v) => (short)Math.Clamp(MathF.Round(v * 32767f), -32768, 32767);

    static float Muestra(byte[] buffer, int i, int bytes, bool flotante) =>
        flotante ? BitConverter.ToSingle(buffer, i) : bytes == 2 ? BitConverter.ToInt16(buffer, i) / 32768f : 0;
}
