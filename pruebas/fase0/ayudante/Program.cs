// Prueba desechable de la fase 0. Responde tres preguntas:
// 1. ¿Podemos leer la canción que suena en Windows (SMTC)?
// 2. ¿Podemos capturar el audio de la PC y sacar el espectro a 60 por segundo?
// 3. ¿Podemos leer las notificaciones desde una app sin paquete?
using System.Diagnostics;
using NAudio.Dsp;
using NAudio.Wave;
using Windows.Media.Control;
using Windows.UI.Notifications;
using Windows.UI.Notifications.Management;

Console.OutputEncoding = System.Text.Encoding.UTF8;

// ---------- 1. Música (SMTC) ----------
Console.WriteLine("== 1. Música (SMTC) ==");
try
{
    var gestor = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync();
    var sesiones = gestor.GetSessions();
    Console.WriteLine($"Sesiones de música abiertas: {sesiones.Count}");
    foreach (var s in sesiones)
    {
        var props = await s.TryGetMediaPropertiesAsync();
        var linea = s.GetTimelineProperties();
        var info = s.GetPlaybackInfo();
        long bytesPortada = 0;
        if (props.Thumbnail != null)
        {
            using var flujo = await props.Thumbnail.OpenReadAsync();
            bytesPortada = (long)flujo.Size;
        }
        Console.WriteLine($"- App: {s.SourceAppUserModelId}");
        Console.WriteLine($"  Canción: «{props.Title}» de {props.Artist} (álbum: {props.AlbumTitle})");
        Console.WriteLine($"  Estado: {info.PlaybackStatus} · {linea.Position:mm\\:ss} de {linea.EndTime:mm\\:ss}");
        Console.WriteLine($"  Portada: {(bytesPortada > 0 ? $"{bytesPortada / 1024} KB" : "no hay")}");
        Console.WriteLine($"  Botones: siguiente={info.Controls.IsNextEnabled} anterior={info.Controls.IsPreviousEnabled} pausa={info.Controls.IsPauseEnabled}");
    }
}
catch (Exception e) { Console.WriteLine($"FALLÓ: {e.GetType().Name}: {e.Message}"); }

// ---------- 2. Audio y espectro ----------
Console.WriteLine();
Console.WriteLine("== 2. Audio de la PC (loopback) y espectro ==");
try
{
    using var captura = new WasapiLoopbackCapture();
    var formato = captura.WaveFormat;
    Console.WriteLine($"Formato: {formato.SampleRate} Hz, {formato.Channels} canales, {formato.BitsPerSample} bits, {formato.Encoding}");

    const int N = 2048; // muestras por cálculo; con 48 kHz son ~43 ms de audio
    const int M = 11;   // 2^11 = 2048
    var ventana = new float[N];
    int lleno = 0;
    int calculos = 0, paquetes = 0;
    float picoNivel = 0;
    var bandas = new float[64];
    var reloj = Stopwatch.StartNew();
    double msCalculo = 0;
    // Cada cuánto calculamos: queremos ~60 espectros por segundo aunque la ventana sea de 2048,
    // así que avanzamos de a "salto" muestras (las ventanas se enciman).
    int salto = formato.SampleRate / 60;
    int desdeUltimo = 0;

    captura.DataAvailable += (_, a) =>
    {
        paquetes++;
        int canales = formato.Channels;
        int muestras = a.BytesRecorded / 4 / canales; // float de 32 bits
        for (int i = 0; i < muestras; i++)
        {
            // mezcla a mono para la prueba (en la app irá estéreo: izquierda y derecha)
            float suma = 0;
            for (int c = 0; c < canales; c++) suma += BitConverter.ToSingle(a.Buffer, (i * canales + c) * 4);
            float mono = suma / canales;
            picoNivel = Math.Max(picoNivel, Math.Abs(mono));
            // ventana circular simple: corremos y agregamos al final
            if (lleno < N) ventana[lleno++] = mono;
            else { Array.Copy(ventana, 1, ventana, 0, N - 1); ventana[N - 1] = mono; }

            if (lleno == N && ++desdeUltimo >= salto)
            {
                desdeUltimo = 0;
                var t = Stopwatch.GetTimestamp();
                var datos = new Complex[N];
                for (int k = 0; k < N; k++)
                {
                    datos[k].X = (float)(ventana[k] * FastFourierTransform.HannWindow(k, N));
                    datos[k].Y = 0;
                }
                FastFourierTransform.FFT(true, M, datos);
                // 64 bandas en escala logarítmica de 30 Hz a 16 kHz (así se ve en los espectros de música)
                for (int b = 0; b < 64; b++)
                {
                    double f0 = 30 * Math.Pow(16000.0 / 30, b / 64.0);
                    double f1 = 30 * Math.Pow(16000.0 / 30, (b + 1) / 64.0);
                    int i0 = Math.Max(1, (int)(f0 * N / formato.SampleRate));
                    int i1 = Math.Max(i0 + 1, (int)(f1 * N / formato.SampleRate));
                    double max = 0;
                    for (int k = i0; k < i1 && k < N / 2; k++)
                        max = Math.Max(max, Math.Sqrt(datos[k].X * datos[k].X + datos[k].Y * datos[k].Y));
                    bandas[b] = (float)max;
                }
                msCalculo += Stopwatch.GetElapsedTime(t).TotalMilliseconds;
                calculos++;
            }
        }
    };
    captura.StartRecording();
    await Task.Delay(3000);
    captura.StopRecording();
    double seg = reloj.Elapsed.TotalSeconds;
    Console.WriteLine($"Paquetes de audio recibidos: {paquetes} en {seg:0.0} s");
    Console.WriteLine($"Espectros calculados: {calculos} ({calculos / seg:0} por segundo), {(calculos > 0 ? msCalculo / calculos : 0):0.000} ms cada uno");
    Console.WriteLine($"Nivel máximo: {picoNivel:0.000} {(picoNivel < 0.001 ? "(silencio: ¿no suena nada?)" : "")}");
    if (calculos > 0)
    {
        // dibujito del último espectro para ver que tiene forma
        float tope = bandas.Max();
        Console.WriteLine("Último espectro: " + new string(bandas.Select(v => " ▁▂▃▄▅▆▇█"[(int)Math.Round(tope > 0 ? v / tope * 8 : 0)]).ToArray()));
    }
}
catch (Exception e) { Console.WriteLine($"FALLÓ: {e.GetType().Name}: {e.Message}"); }

// ---------- 3. Notificaciones ----------
Console.WriteLine();
Console.WriteLine("== 3. Notificaciones de Windows ==");
try
{
    var oyente = UserNotificationListener.Current;
    var permiso = await oyente.RequestAccessAsync();
    Console.WriteLine($"Permiso: {permiso}");
    if (permiso == UserNotificationListenerAccessStatus.Allowed)
    {
        var lista = await oyente.GetNotificationsAsync(NotificationKinds.Toast);
        Console.WriteLine($"Notificaciones en el centro de actividades: {lista.Count}");
        // Por privacidad solo se muestra la app y cuánto texto trae, no el contenido.
        foreach (var grupo in lista.GroupBy(n => n.AppInfo?.DisplayInfo?.DisplayName ?? "(sin nombre)"))
        {
            var largo = grupo.Sum(n =>
            {
                var b = n.Notification.Visual.GetBinding(KnownNotificationBindings.ToastGeneric);
                return b?.GetTextElements().Sum(t => t.Text.Length) ?? 0;
            });
            Console.WriteLine($"- {grupo.Key}: {grupo.Count()} (texto legible: {largo} letras)");
        }
    }
}
catch (Exception e) { Console.WriteLine($"FALLÓ: {e.GetType().Name}: 0x{e.HResult:X8} {e.Message}"); }

var bd = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Microsoft\Windows\Notifications\wpndatabase.db");
Console.WriteLine($"Base de notificaciones (plan B): {(File.Exists(bd) ? $"existe, {new FileInfo(bd).Length / 1024} KB" : "no existe")}");
