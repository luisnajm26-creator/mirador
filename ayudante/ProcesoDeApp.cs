using System.Runtime.InteropServices;
using System.Text;
using NAudio.CoreAudioApi;

namespace Mirador.Ayudante;

/// <summary>
/// Encuentra el proceso que toca la música a partir de lo que dice el control de medios de Windows
/// (el «AppUserModelId» de la sesión). Windows no da el proceso directamente, así que se busca:
///   - apps de escritorio: «Metrolist.Desktop» → Metrolist.exe, «Spotify.exe» → Spotify.exe,
///     «Chrome» → chrome.exe, «MSEdge» → msedge.exe;
///   - apps de la tienda («Paquete_xyz!App»): el proceso cuyo AppUserModelId es ese mismo.
/// De todos los procesos con ese nombre se elige el de más arriba (el padre): el audio de Chrome o
/// de una app de Electron sale de un proceso hijo, y la captura incluye a los hijos. Si hay varios,
/// se prefiere el que tiene una sesión de audio abierta. Si no se encuentra (Firefox, por ejemplo,
/// se presenta con un número), Audio.cs escucha todo como antes.
/// </summary>
public static class ProcesoDeApp
{
    public static int? Buscar(string appId)
    {
        var procesos = Procesos();
        var deLaApp = new HashSet<uint>();

        if (appId.Contains('!'))
        {
            // app de la tienda: se le pregunta a cada proceso cuál es su AppUserModelId
            foreach (var p in procesos.Keys)
                if (string.Equals(IdDeProceso(p), appId, StringComparison.OrdinalIgnoreCase)) deLaApp.Add(p);
        }
        else
        {
            var completo = appId.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? appId[..^4] : appId;
            var primero = completo.Split('.')[0];
            foreach (var (pid, (nombre, _)) in procesos)
            {
                var sinExe = nombre.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? nombre[..^4] : nombre;
                if (sinExe.Equals(completo, StringComparison.OrdinalIgnoreCase) || sinExe.Equals(primero, StringComparison.OrdinalIgnoreCase))
                    deLaApp.Add(pid);
            }
        }
        if (deLaApp.Count == 0) return null;

        // el de más arriba: sube por los padres mientras sigan siendo de la app
        uint Raiz(uint pid)
        {
            for (int vueltas = 0; vueltas < 32 && procesos.TryGetValue(pid, out var p) && deLaApp.Contains(p.Padre); vueltas++)
                pid = p.Padre;
            return pid;
        }

        // primero, una raíz que tenga debajo una sesión de audio (la que de verdad suena)
        foreach (var conAudio in ProcesosConAudio())
        {
            for (uint pid = conAudio, vueltas = 0; vueltas < 32 && pid != 0; vueltas++)
            {
                if (deLaApp.Contains(pid)) return (int)Raiz(pid);
                if (!procesos.TryGetValue(pid, out var p)) break;
                pid = p.Padre;
            }
        }
        return (int)Raiz(deLaApp.First());
    }

    /// <summary>Procesos que tienen una sesión de audio en la salida actual.</summary>
    static List<uint> ProcesosConAudio()
    {
        var lista = new List<uint>();
        try
        {
            using var enumerador = new MMDeviceEnumerator();
            var sesiones = enumerador.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia).AudioSessionManager.Sessions;
            for (int i = 0; i < sesiones.Count; i++) lista.Add(sesiones[i].GetProcessID);
        }
        catch { }
        return lista;
    }

    /// <summary>Todos los procesos con su nombre y su padre (una «foto» de Windows, ToolHelp).</summary>
    static Dictionary<uint, (string Nombre, uint Padre)> Procesos()
    {
        var mapa = new Dictionary<uint, (string, uint)>();
        var foto = CreateToolhelp32Snapshot(0x2 /* TH32CS_SNAPPROCESS */, 0);
        if (foto == IntPtr.Zero || foto == new IntPtr(-1)) return mapa;
        try
        {
            var e = new PROCESSENTRY32W { dwSize = (uint)Marshal.SizeOf<PROCESSENTRY32W>() };
            for (bool hay = Process32FirstW(foto, ref e); hay; hay = Process32NextW(foto, ref e))
                mapa[e.th32ProcessID] = (e.szExeFile, e.th32ParentProcessID);
        }
        finally
        {
            CloseHandle(foto);
        }
        return mapa;
    }

    static string? IdDeProceso(uint pid)
    {
        var h = OpenProcess(0x1000 /* PROCESS_QUERY_LIMITED_INFORMATION */, false, pid);
        if (h == IntPtr.Zero) return null;
        try
        {
            uint largo = 256;
            var texto = new StringBuilder((int)largo);
            return GetApplicationUserModelId(h, ref largo, texto) == 0 ? texto.ToString() : null;
        }
        finally
        {
            CloseHandle(h);
        }
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct PROCESSENTRY32W
    {
        public uint dwSize, cntUsage, th32ProcessID;
        public IntPtr th32DefaultHeapID;
        public uint th32ModuleID, cntThreads, th32ParentProcessID;
        public int pcPriClassBase;
        public uint dwFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szExeFile;
    }

    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint pid);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32FirstW(IntPtr foto, ref PROCESSENTRY32W e);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32NextW(IntPtr foto, ref PROCESSENTRY32W e);
    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint acceso, bool heredar, uint pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern int GetApplicationUserModelId(IntPtr proceso, ref uint largo, StringBuilder id);
}
