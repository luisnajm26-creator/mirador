using System.Diagnostics;
using NAudio.CoreAudioApi;
using NAudio.Dsp;
using NAudio.Wave;

namespace Mirador.Ayudante;

/// <summary>
/// Escucha lo que suena en la PC (captura «loopback» de la salida de audio) y calcula, 60 veces por
/// segundo, el espectro de cada canal (64 bandas, de 30 Hz a 16 kHz en escala logarítmica, como
/// en los espectros de música) y el nivel (RMS) de cada canal. Solo corre mientras hay un panel
/// mirando. El audio se analiza en memoria y no se guarda ni se manda a ningún lado.
///
/// Solo se escucha la música:
///   - se captura únicamente el audio de la app que la toca (CapturaDeApp, ProcesoDeApp), así que un
///     juego que suena al mismo tiempo no se mezcla; si esa app no se encuentra, se escucha todo;
///   - y el espectro solo se calcula mientras Windows dice que hay una canción reproduciéndose
///     (<paramref name="hayMusica"/>); sin canción se manda silencio y las visuales se apagan.
/// </summary>
public sealed class Audio(Salida salida, Func<bool> hayMusica, Func<string?> appDeLaMusica)
{
    const int N = 2048;        // muestras por cálculo (~43 ms a 48 kHz)
    const int M = 11;          // 2^11 = 2048
    const int BANDAS = 64;
    const double DB_MIN_BANDA = -72, DB_MIN_NIVEL = -60;

    readonly float[] izquierda = new float[N], derecha = new float[N];
    int posicion; // dónde va la escritura en los anillos
    readonly object candado = new();
    IWaveIn? captura;
    string? dispositivo;
    string? appCapturada;   // de qué app es la captura actual (null: de todo)
    int? pidCapturado;
    int frecuencia = 48000;
    volatile bool activo;
    long ultimoDato;
    Thread? hilo;

    public void Activar(bool si)
    {
        if (si == activo) return;
        activo = si;
        if (si)
        {
            Abrir();
            hilo = new Thread(Bucle) { IsBackground = true, Name = "espectro" };
            hilo.Start();
        }
        else Cerrar();
    }

    void Abrir()
    {
        try
        {
            using var enumerador = new MMDeviceEnumerator();
            var salidaAudio = enumerador.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia);
            dispositivo = salidaAudio.ID;
            appCapturada = appDeLaMusica();
            pidCapturado = null;
            var pid = appCapturada == null ? null : ProcesoDeApp.Buscar(appCapturada);
            if (pid is int p)
            {
                try
                {
                    captura = CapturaDeApp.Abrir(p);
                    pidCapturado = p;
                    Console.Error.WriteLine($"audio: escuchando solo a {appCapturada} (proceso {p})");
                }
                catch (Exception e)
                {
                    Console.Error.WriteLine($"audio: no se pudo escuchar solo a {appCapturada} ({e.Message}); se escucha todo");
                }
            }
            // respaldo: todo lo que sale por las bocinas
            captura ??= new WasapiLoopbackCapture(salidaAudio);
            frecuencia = captura.WaveFormat.SampleRate;
            captura.DataAvailable += Recibir;
            captura.StartRecording();
        }
        catch (Exception e)
        {
            Console.Error.WriteLine($"audio: {e.Message}");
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
        if (formato == null) return;
        int canales = formato.Channels;
        int bytesPorMuestra = formato.BitsPerSample / 8;
        bool flotante = formato.Encoding == WaveFormatEncoding.IeeeFloat || (formato is WaveFormatExtensible && formato.BitsPerSample == 32);
        int cuadros = e.BytesRecorded / (bytesPorMuestra * canales);
        lock (candado)
        {
            for (int i = 0; i < cuadros; i++)
            {
                int b = i * bytesPorMuestra * canales;
                float l = Muestra(e.Buffer, b, bytesPorMuestra, flotante);
                float r = canales > 1 ? Muestra(e.Buffer, b + bytesPorMuestra, bytesPorMuestra, flotante) : l;
                izquierda[posicion] = l;
                derecha[posicion] = r;
                posicion = (posicion + 1) % N;
            }
        }
        // con silencio total Windows igual manda paquetes en ceros: solo cuenta si se oye algo
        if (cuadros > 0) ultimoDato = Stopwatch.GetTimestamp();
    }

    /// <summary>Si el proceso sigue abierto (también lo usa Transmision.cs).</summary>
    internal static bool Vive(int pid)
    {
        try
        {
            using var proceso = Process.GetProcessById(pid);
            return !proceso.HasExited;
        }
        catch (ArgumentException)
        {
            return false; // ya no existe
        }
        catch
        {
            return true;  // existe pero no deja preguntar
        }
    }

    static float Muestra(byte[] buffer, int i, int bytes, bool flotante) =>
        flotante ? BitConverter.ToSingle(buffer, i) : bytes == 2 ? BitConverter.ToInt16(buffer, i) / 32768f : 0;

    void Bucle()
    {
        var reloj = Stopwatch.StartNew();
        long vuelta = 0;
        bool silencioMandado = false;
        var revisarDispositivo = Stopwatch.StartNew();
        var copiaL = new float[N];
        var copiaR = new float[N];

        while (activo)
        {
            // cada segundo se vuelve a abrir la captura si: la música pasó a otra app, la app se cerró
            // o cambió la salida de audio (audífonos, bocinas)
            if (revisarDispositivo.ElapsedMilliseconds > 1000)
            {
                revisarDispositivo.Restart();
                try
                {
                    using var enumerador = new MMDeviceEnumerator();
                    var id = enumerador.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia).ID;
                    bool otraApp = appDeLaMusica() != appCapturada;
                    bool appCerrada = (pidCapturado is int p && !Vive(p)) || (captura is CapturaDeApp c && !c.Grabando);
                    if (id != dispositivo || captura == null || otraApp || appCerrada)
                    {
                        Cerrar();
                        Abrir();
                    }
                }
                catch { }
            }

            bool hayAudio = hayMusica() && Stopwatch.GetElapsedTime(ultimoDato).TotalMilliseconds < 300;
            if (hayAudio || !silencioMandado)
            {
                lock (candado)
                {
                    // ordena el anillo: lo más viejo primero
                    for (int k = 0; k < N; k++)
                    {
                        copiaL[k] = izquierda[(posicion + k) % N];
                        copiaR[k] = derecha[(posicion + k) % N];
                    }
                }
                if (!hayAudio)
                {
                    Array.Clear(copiaL);
                    Array.Clear(copiaR);
                }
                var bandasL = Espectro(copiaL);
                var bandasR = Espectro(copiaR);
                salida.Enviar(new
                {
                    tipo = "espectro",
                    // byte[] viaja como base64 (compacto); el agente lo pasa al panel en binario
                    izquierda = bandasL,
                    derecha = bandasR,
                    nivel = new[] { Nivel(copiaL), Nivel(copiaR) },
                });
                silencioMandado = !hayAudio;
            }

            // tras suspender la PC sigue desde ahora, sin repetir los cuadros perdidos
            vuelta = Math.Max(vuelta + 1, (long)(reloj.Elapsed.TotalMilliseconds * 60 / 1000));
            var espera = vuelta * 1000.0 / 60 - reloj.Elapsed.TotalMilliseconds;
            if (espera > 0) Thread.Sleep((int)espera);
        }
    }

    byte[] Espectro(float[] muestras)
    {
        var datos = new Complex[N];
        for (int k = 0; k < N; k++)
        {
            datos[k].X = (float)(muestras[k] * FastFourierTransform.HannWindow(k, N));
            datos[k].Y = 0;
        }
        FastFourierTransform.FFT(true, M, datos);
        var bandas = new byte[BANDAS];
        for (int b = 0; b < BANDAS; b++)
        {
            double f0 = 30 * Math.Pow(16000.0 / 30, b / (double)BANDAS);
            double f1 = 30 * Math.Pow(16000.0 / 30, (b + 1) / (double)BANDAS);
            int i0 = Math.Max(1, (int)(f0 * N / frecuencia));
            int i1 = Math.Max(i0 + 1, (int)(f1 * N / frecuencia));
            double max = 0;
            for (int k = i0; k < i1 && k < N / 2; k++)
                max = Math.Max(max, Math.Sqrt(datos[k].X * datos[k].X + datos[k].Y * datos[k].Y));
            // NAudio ya divide entre N; la ventana de Hann se come la mitad de la amplitud: × 4 para llegar a 0 dB
            double db = 20 * Math.Log10(max * 4 + 1e-9);
            bandas[b] = (byte)Math.Clamp((db - DB_MIN_BANDA) / -DB_MIN_BANDA * 255, 0, 255);
        }
        return bandas;
    }

    /// <summary>Nivel RMS de los últimos ~21 ms, de -60 dB (0) a 0 dB (255).</summary>
    static int Nivel(float[] muestras)
    {
        double suma = 0;
        const int cuantas = 1024;
        for (int k = N - cuantas; k < N; k++) suma += muestras[k] * muestras[k];
        double db = 20 * Math.Log10(Math.Sqrt(suma / cuantas) + 1e-9);
        return (int)Math.Clamp((db - DB_MIN_NIVEL) / -DB_MIN_NIVEL * 255, 0, 255);
    }
}
