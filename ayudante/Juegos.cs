using System.Diagnostics;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Text;

namespace Mirador.Ayudante;

/// <summary>
/// ¿Se está jugando? Cada 2 s mira la ventana en primer plano. Es un juego si su programa está
/// en una carpeta de juegos (Steam, Epic, Xbox, GOG, Riot, EA, Ubisoft…) o si ocupa la pantalla
/// completa y no es un navegador, un reproductor ni algo de Windows. Una vez encontrado, el juego
/// sigue siendo «el juego» aunque cambies de ventana, hasta que se cierra (así cuenta bien el
/// tiempo jugado). Avisa al agente solo cuando algo cambia.
///
/// También hace ping (a 1.1.1.1, una vez por segundo) mientras el agente lo pida: mientras haya
/// una tablet conectada.
/// </summary>
public sealed class Juegos(Salida salida)
{
    static readonly string[] CARPETAS =
    [
        @"\steamapps\common\", @"\epic games\", @"\xboxgames\", @"\gog galaxy\games\", @"\gog games\",
        @"\riot games\", @"\ea games\", @"\electronic arts\", @"\ubisoft game launcher\games\",
        @"\rockstar games\", @"\games\",
    ];

    // las tiendas viven en esas mismas carpetas (Epic y Rockstar en «Launcher»), pero no son juegos
    static readonly string[] LANZADORES = [@"\launcher\", @"\riot client\", @"\ea desktop\"];

    // a pantalla completa, pero no son juegos
    static readonly HashSet<string> NO_JUEGOS = new(StringComparer.OrdinalIgnoreCase)
    {
        "explorer", "chrome", "msedge", "firefox", "brave", "opera", "vivaldi", "vlc", "mpc-hc64", "mpc-be64",
        "PotPlayerMini64", "wmplayer", "Video.UI", "Microsoft.Media.Player", "ApplicationFrameHost", "Mirador",
        "electron", "obs64", "Code", "devenv", "Teams", "ms-teams", "Discord", "steamwebhelper", "LockApp",
        "SearchHost", "StartMenuExperienceHost", "ShellExperienceHost", "TextInputHost", "dwm", "Spotify",
        "Metrolist", "Netflix", "WhatsApp", "Claude", "PowerToys.PowerLauncher", "Photos",
    };

    int? pid;
    string? nombre, proceso, rutaJuego;
    bool primerPlano;
    string ultimo = "";
    volatile bool hacerPing;

    public void Iniciar()
    {
        new Thread(() =>
        {
            while (true)
            {
                try { Revisar(); } catch (Exception e) { Console.Error.WriteLine($"juegos: {e.Message}"); }
                Thread.Sleep(2000);
            }
        }) { IsBackground = true, Name = "juegos" }.Start();

        new Thread(() =>
        {
            using var ping = new Ping();
            while (true)
            {
                if (hacerPing)
                {
                    long? ms = null;
                    try
                    {
                        var r = ping.Send("1.1.1.1", 1000);
                        if (r.Status == IPStatus.Success) ms = r.RoundtripTime;
                    }
                    catch { }
                    salida.Enviar(new { tipo = "ping", ms });
                }
                Thread.Sleep(1000);
            }
        }) { IsBackground = true, Name = "ping" }.Start();
    }

    public void Ping(bool activo) => hacerPing = activo;

    void Revisar()
    {
        var ventana = GetForegroundWindow();
        GetWindowThreadProcessId(ventana, out uint delante);
        var ruta = RutaDe(delante);
        var nombreProceso = ruta != null ? Path.GetFileNameWithoutExtension(ruta) : null;

        bool esJuego = ruta != null && delante != Environment.ProcessId && (EnCarpetaDeJuegos(ruta) || (PantallaCompleta(ventana) && !NO_JUEGOS.Contains(nombreProceso!)));
        if (esJuego)
        {
            if (pid != (int)delante)
            {
                pid = (int)delante;
                proceso = nombreProceso;
                nombre = NombreDeJuego(ruta!);
                rutaJuego = ruta;
            }
            primerPlano = true;
        }
        else if (pid != null)
        {
            if (!Vive(pid.Value)) pid = null;
            else primerPlano = false;
        }

        object? juego = pid == null ? null : new { pid, nombre, proceso, primerPlano, ruta = rutaJuego };
        var texto = System.Text.Json.JsonSerializer.Serialize(juego);
        if (texto == ultimo) return;
        ultimo = texto;
        salida.Enviar(new { tipo = "juego", juego });
    }

    static bool EnCarpetaDeJuegos(string ruta)
    {
        var r = ruta.ToLowerInvariant();
        return CARPETAS.Any(c => r.Contains(c)) && !LANZADORES.Any(c => r.Contains(c));
    }

    /// <summary>«…\steamapps\common\Dead by Daylight\…» → «Dead by Daylight»; si no, el nombre del producto.</summary>
    static bool EsGenerico(string nombre) =>
        nombre.Contains("Sistema operativo", StringComparison.OrdinalIgnoreCase)
        || nombre.Contains("Operating System", StringComparison.OrdinalIgnoreCase)
        || nombre.Equals("UnrealGame", StringComparison.OrdinalIgnoreCase)
        || nombre.StartsWith("UE4", StringComparison.OrdinalIgnoreCase)
        || nombre.StartsWith("UE5", StringComparison.OrdinalIgnoreCase)
        || nombre.Equals("Unity", StringComparison.OrdinalIgnoreCase)
        || nombre.Equals("BootstrapPackagedGame", StringComparison.OrdinalIgnoreCase);

    static string NombreDeJuego(string ruta)
    {
        var i = ruta.IndexOf(@"\steamapps\common\", StringComparison.OrdinalIgnoreCase);
        if (i >= 0)
        {
            var resto = ruta[(i + 18)..];
            var fin = resto.IndexOf('\\');
            if (fin > 0) return resto[..fin];
        }
        try
        {
            // Primero el nombre del producto (en los juegos suele ser el nombre del juego), salvo
            // que sea genérico: el de Windows en sus propios programas («Sistema operativo…») o el del motor
            // («UnrealGame»). Entonces, la descripción del archivo; y si no, el nombre del .exe.
            var v = FileVersionInfo.GetVersionInfo(ruta);
            foreach (var n in new[] { v.ProductName, v.FileDescription })
            {
                var limpio = n?.Replace("®", "").Replace("™", "").Trim();
                if (!string.IsNullOrWhiteSpace(limpio) && !EsGenerico(limpio)) return limpio;
            }
        }
        catch { }
        return Path.GetFileNameWithoutExtension(ruta);
    }

    /// <summary>La ventana tapa todo su monitor (pantalla completa o «ventana sin bordes»).</summary>
    static bool PantallaCompleta(IntPtr ventana)
    {
        if (ventana == IntPtr.Zero || !GetWindowRect(ventana, out var r)) return false;
        var monitor = MonitorFromWindow(ventana, 2 /* MONITOR_DEFAULTTONEAREST */);
        var info = new MONITORINFO { cbSize = Marshal.SizeOf<MONITORINFO>() };
        if (!GetMonitorInfo(monitor, ref info)) return false;
        var m = info.rcMonitor;
        return r.Left <= m.Left && r.Top <= m.Top && r.Right >= m.Right && r.Bottom >= m.Bottom;
    }

    static bool Vive(int pid)
    {
        try
        {
            using var p = Process.GetProcessById(pid);
            return !p.HasExited;
        }
        catch (ArgumentException) { return false; }
        catch { return true; }
    }

    /// <summary>La ruta del .exe; funciona también con juegos que corren con otro nivel de permisos.</summary>
    static string? RutaDe(uint pid)
    {
        var h = OpenProcess(0x1000 /* PROCESS_QUERY_LIMITED_INFORMATION */, false, pid);
        if (h == IntPtr.Zero) return null;
        try
        {
            var texto = new StringBuilder(1024);
            uint largo = (uint)texto.Capacity;
            return QueryFullProcessImageName(h, 0, texto, ref largo) ? texto.ToString() : null;
        }
        finally
        {
            CloseHandle(h);
        }
    }

    [StructLayout(LayoutKind.Sequential)] struct RECT { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int cbSize; public RECT rcMonitor, rcWork; public uint dwFlags; }
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr ventana, out uint pid);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr ventana, out RECT r);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr ventana, uint opciones);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr monitor, ref MONITORINFO info);
    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint acceso, bool heredar, uint pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr proceso, uint opciones, StringBuilder ruta, ref uint largo);
}
