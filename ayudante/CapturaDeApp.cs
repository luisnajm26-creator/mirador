using System.Runtime.InteropServices;
using NAudio.CoreAudioApi;
using NAudio.CoreAudioApi.Interfaces;
using NAudio.Wave;

namespace Mirador.Ayudante;

/// <summary>
/// Escucha el audio de UNA app (su proceso y sus hijos), no todo lo que sale por las bocinas. Así
/// el espectro sigue a la música aunque al mismo tiempo suene un juego.
///
/// Windows lo permite desde la versión 2004 (build 20348) con la «captura de un proceso» (process
/// loopback): se pide un cliente de audio al dispositivo virtual «VAD\Process_Loopback» diciéndole
/// qué proceso escuchar. NAudio trae el cliente de audio pero no esa forma de pedirlo, así que el
/// pedido (ActivateAudioInterfaceAsync) va declarado aquí a mano, como en el ejemplo
/// «ApplicationLoopback» de Microsoft.
///
/// Tiene la misma forma que la captura normal de NAudio (IWaveIn), así Audio.cs usa cualquiera de
/// las dos sin saber cuál es.
/// </summary>
public sealed class CapturaDeApp : IWaveIn
{
    // Con este formato pedido, Windows convierte lo que toque la app (AutoConvertPcm)
    public WaveFormat WaveFormat { get; set; } = WaveFormat.CreateIeeeFloatWaveFormat(48000, 2);
    public event EventHandler<WaveInEventArgs>? DataAvailable;
    public event EventHandler<StoppedEventArgs>? RecordingStopped;

    readonly AudioClient cliente;
    readonly AudioCaptureClient lector;
    readonly AutoResetEvent aviso = new(false);
    Thread? hilo;
    volatile bool grabando;

    /// <summary>Falso si la lectura se cortó (la app se cerró): Audio.cs abre otra captura.</summary>
    public bool Grabando => grabando;

    CapturaDeApp(AudioClient cliente)
    {
        this.cliente = cliente;
        // 100 ms de búfer (en unidades de 100 ns); el espectro solo necesita lo último
        cliente.Initialize(AudioClientShareMode.Shared,
            AudioClientStreamFlags.Loopback | AudioClientStreamFlags.EventCallback | AudioClientStreamFlags.AutoConvertPcm,
            1_000_000, 0, WaveFormat, Guid.Empty);
        cliente.SetEventHandle(aviso.SafeWaitHandle.DangerousGetHandle());
        lector = cliente.AudioCaptureClient;
    }

    /// <summary>Abre la captura del proceso <paramref name="pid"/> y sus hijos. Falla si Windows no la permite.</summary>
    public static CapturaDeApp Abrir(int pid)
    {
        var parametros = new ParametrosDeActivacion
        {
            Tipo = 1,                  // AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK
            ProcesoObjetivo = (uint)pid,
            Modo = 0,                  // PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE
        };
        // Los parámetros viajan dentro de un PROPVARIANT de tipo «blob» (bytes sueltos)
        var tamano = Marshal.SizeOf<ParametrosDeActivacion>();
        var datos = Marshal.AllocHGlobal(tamano);
        var variante = Marshal.AllocHGlobal(24);
        try
        {
            Marshal.StructureToPtr(parametros, datos, false);
            for (int i = 0; i < 24; i += 8) Marshal.WriteInt64(variante, i, 0);
            Marshal.WriteInt16(variante, 0, 65);         // VT_BLOB
            Marshal.WriteInt32(variante, 8, tamano);     // blob.cbSize
            Marshal.WriteIntPtr(variante, 16, datos);    // blob.pBlobData

            var listo = new AlTerminar();
            ActivateAudioInterfaceAsync(@"VAD\Process_Loopback", typeof(IAudioClient).GUID, variante, listo, out _);
            // Windows contesta en otro hilo; si tarda más de 3 s algo anda mal
            if (!listo.Hecho.Wait(3000)) throw new TimeoutException("Windows no contestó");
            return new CapturaDeApp(new AudioClient(listo.Hecho.Result));
        }
        finally
        {
            Marshal.FreeHGlobal(variante);
            Marshal.FreeHGlobal(datos);
        }
    }

    public void StartRecording()
    {
        grabando = true;
        cliente.Start();
        hilo = new Thread(Leer) { IsBackground = true, Name = "captura de la app" };
        hilo.Start();
    }

    public void StopRecording()
    {
        if (!grabando) return;
        grabando = false;
        hilo?.Join(500);
        try { cliente.Stop(); } catch { }
        RecordingStopped?.Invoke(this, new StoppedEventArgs());
    }

    void Leer()
    {
        var buffer = new byte[WaveFormat.AverageBytesPerSecond / 10];
        while (grabando)
        {
            // Windows avisa cuando hay audio nuevo; el tiempo límite es para poder salir al parar
            if (!aviso.WaitOne(200)) continue;
            try
            {
                while (grabando && lector.GetNextPacketSize() > 0)
                {
                    var puntero = lector.GetBuffer(out int cuadros, out var banderas);
                    int bytes = cuadros * WaveFormat.BlockAlign;
                    if (buffer.Length < bytes) buffer = new byte[bytes];
                    if ((banderas & AudioClientBufferFlags.Silent) != 0) Array.Clear(buffer, 0, bytes);
                    else Marshal.Copy(puntero, buffer, 0, bytes);
                    lector.ReleaseBuffer(cuadros);
                    DataAvailable?.Invoke(this, new WaveInEventArgs(buffer, bytes));
                }
            }
            catch (Exception e)
            {
                // la app se cerró, por ejemplo: Audio.cs lo nota y vuelve a abrir la captura
                Console.Error.WriteLine($"captura de la app: {e.Message}");
                grabando = false;
            }
        }
    }

    public void Dispose()
    {
        StopRecording();
        cliente.Dispose();
        aviso.Dispose();
    }

    // --- El pedido a Windows, declarado a mano ---

    [StructLayout(LayoutKind.Sequential)]
    struct ParametrosDeActivacion
    {
        public int Tipo;
        public uint ProcesoObjetivo;
        public int Modo;
    }

    [DllImport("Mmdevapi.dll", ExactSpelling = true, PreserveSig = false)]
    static extern void ActivateAudioInterfaceAsync(
        [MarshalAs(UnmanagedType.LPWStr)] string ruta,
        [MarshalAs(UnmanagedType.LPStruct)] Guid interfaz,
        IntPtr parametros,
        IAvisoDeActivacion alTerminar,
        out IOperacionDeActivacion operacion);

    [ComImport, Guid("41D949AB-9862-444A-80F6-C261334DA5EB"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAvisoDeActivacion
    {
        void ActivateCompleted(IOperacionDeActivacion operacion);
    }

    [ComImport, Guid("72A22D78-CDE4-431D-B8CC-843A71199B6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IOperacionDeActivacion
    {
        void GetActivateResult(out int resultado, [MarshalAs(UnmanagedType.IUnknown)] out object interfaz);
    }

    // Windows llama al aviso desde cualquier hilo: hay que declararlo «ágil» o la activación falla
    [ComImport, Guid("94EA2B94-E9CC-49E0-C0FF-EE64CA8F5B90"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAgileObject { }

    sealed class AlTerminar : IAvisoDeActivacion, IAgileObject
    {
        readonly TaskCompletionSource<IAudioClient> fuente = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public Task<IAudioClient> Hecho => fuente.Task;

        public void ActivateCompleted(IOperacionDeActivacion operacion)
        {
            try
            {
                operacion.GetActivateResult(out int resultado, out object interfaz);
                if (resultado < 0) fuente.SetException(Marshal.GetExceptionForHR(resultado) ?? new Exception($"HRESULT {resultado:X8}"));
                else fuente.SetResult((IAudioClient)interfaz);
            }
            catch (Exception e)
            {
                fuente.SetException(e);
            }
        }
    }
}
