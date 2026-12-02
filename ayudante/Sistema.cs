using System.Runtime.InteropServices;
using NAudio.CoreAudioApi;

namespace Mirador.Ayudante;

/// <summary>
/// Lo que cambian los modos del deck (modo gamer, trabajo, película…), sin administrador:
/// - la salida de audio predeterminada (audífonos, bocinas, monitor),
/// - el brillo de los monitores (por DDC/CI: el monitor tiene que permitirlo),
/// - «No molestar» de Windows.
/// Cada función devuelve null si salió bien o el motivo si no (como Volumen y Teclas).
/// </summary>
public static class Sistema
{
    // ---------- salida de audio ----------

    public static object Salidas()
    {
        using var e = new MMDeviceEnumerator();
        var pred = e.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia).ID;
        return e.EnumerateAudioEndPoints(DataFlow.Render, DeviceState.Active)
            .Select(d => new { id = d.ID, nombre = d.FriendlyName, predeterminada = d.ID == pred })
            .ToList();
    }

    public static string? Predeterminada()
    {
        try
        {
            using var e = new MMDeviceEnumerator();
            return e.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia).ID;
        }
        catch
        {
            return null;
        }
    }

    /// <summary>
    /// La pone como predeterminada para todo (juegos y música, y también llamadas). Windows no
    /// trae una forma oficial: se usa IPolicyConfig, la misma que usan los cambiadores de audio.
    /// </summary>
    public static string? PonerSalida(string id)
    {
        try
        {
            using (var e = new MMDeviceEnumerator())
                if (!e.EnumerateAudioEndPoints(DataFlow.Render, DeviceState.Active).Any(d => d.ID == id))
                    return "Esa salida de audio no está conectada";
            var politica = (IPolicyConfig)new PolicyConfigClient();
            for (int rol = 0; rol < 3; rol++) // consola, multimedia, comunicaciones
                Marshal.ThrowExceptionForHR(politica.SetDefaultEndpoint(id, rol));
            return null;
        }
        catch (Exception ex)
        {
            return $"No se pudo cambiar la salida: {ex.Message}";
        }
    }

    [ComImport, Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPolicyConfig
    {
        // estos no se usan, pero tienen que estar en su lugar (el orden es la tabla de la interfaz)
        [PreserveSig] int GetMixFormat();
        [PreserveSig] int GetDeviceFormat();
        [PreserveSig] int ResetDeviceFormat();
        [PreserveSig] int SetDeviceFormat();
        [PreserveSig] int GetProcessingPeriod();
        [PreserveSig] int SetProcessingPeriod();
        [PreserveSig] int GetShareMode();
        [PreserveSig] int SetShareMode();
        [PreserveSig] int GetPropertyValue();
        [PreserveSig] int SetPropertyValue();
        [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int rol);
    }

    [ComImport, Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9")]
    class PolicyConfigClient { }

    // ---------- brillo (DDC/CI) ----------

    /// <summary>Corre `hacer` en cada monitor físico; devuelve cuántos respondieron.</summary>
    static int EnCadaMonitor(Func<IntPtr, bool> hacer)
    {
        var monitores = new List<IntPtr>();
        EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, (h, _, _, _) => { monitores.Add(h); return true; }, IntPtr.Zero);
        int respondieron = 0;
        foreach (var h in monitores)
        {
            if (!GetNumberOfPhysicalMonitorsFromHMONITOR(h, out uint n) || n == 0) continue;
            var fisicos = new PHYSICAL_MONITOR[n];
            if (!GetPhysicalMonitorsFromHMONITOR(h, n, fisicos)) continue;
            try
            {
                foreach (var f in fisicos) if (hacer(f.hPhysicalMonitor)) respondieron++;
            }
            finally
            {
                DestroyPhysicalMonitors(n, fisicos);
            }
        }
        return respondieron;
    }

    /// <summary>El brillo (0–100) del primer monitor que responda, o null si ninguno deja.</summary>
    public static int? Brillo()
    {
        int? valor = null;
        EnCadaMonitor(h =>
        {
            if (valor != null || !GetMonitorBrightness(h, out uint min, out uint actual, out uint max) || max <= min) return false;
            valor = (int)Math.Round(100.0 * (actual - min) / (max - min));
            return true;
        });
        return valor;
    }

    /// <summary>Pone el brillo (0–100) en todos los monitores que lo permitan.</summary>
    public static string? PonerBrillo(int valor)
    {
        valor = Math.Clamp(valor, 0, 100);
        var n = EnCadaMonitor(h =>
            GetMonitorBrightness(h, out uint min, out _, out uint max) && max > min &&
            SetMonitorBrightness(h, (uint)Math.Round(min + (max - min) * valor / 100.0)));
        return n > 0 ? null : "Ningún monitor deja cambiar el brillo (revisa que tenga DDC/CI activado en su menú)";
    }

    delegate bool AlMonitor(IntPtr h, IntPtr hdc, IntPtr rect, IntPtr datos);
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct PHYSICAL_MONITOR
    {
        public IntPtr hPhysicalMonitor;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string szPhysicalMonitorDescription;
    }
    [DllImport("user32.dll")] static extern bool EnumDisplayMonitors(IntPtr hdc, IntPtr recorte, AlMonitor alMonitor, IntPtr datos);
    [DllImport("dxva2.dll")] static extern bool GetNumberOfPhysicalMonitorsFromHMONITOR(IntPtr h, out uint n);
    [DllImport("dxva2.dll")] static extern bool GetPhysicalMonitorsFromHMONITOR(IntPtr h, uint n, [Out] PHYSICAL_MONITOR[] fisicos);
    [DllImport("dxva2.dll")] static extern bool GetMonitorBrightness(IntPtr h, out uint min, out uint actual, out uint max);
    [DllImport("dxva2.dll")] static extern bool SetMonitorBrightness(IntPtr h, uint valor);
    [DllImport("dxva2.dll")] static extern bool DestroyPhysicalMonitors(uint n, PHYSICAL_MONITOR[] fisicos);

    // ---------- No molestar ----------

    // El interruptor de «No molestar» (antes «Asistente de concentración») es un estado de Windows
    // sin función oficial: WNF_SHEL_QUIETHOURS_ACTIVE_PROFILE_CHANGED. 0 = apagado, 1 = solo
    // prioridad (lo que enciende «No molestar»), 2 = solo alarmas.
    const ulong NO_MOLESTAR = 0xD83063EA3BF1C75;

    public static unsafe bool? NoMolestar()
    {
        ulong nombre = NO_MOLESTAR;
        int valor = 0;
        uint largo = 4;
        return NtQueryWnfStateData(ref nombre, IntPtr.Zero, IntPtr.Zero, out _, &valor, ref largo) == 0 ? valor != 0 : null;
    }

    public static unsafe string? PonerNoMolestar(bool activo)
    {
        ulong nombre = NO_MOLESTAR;
        int valor = activo ? 1 : 0;
        var r = NtUpdateWnfStateData(ref nombre, &valor, 4, IntPtr.Zero, IntPtr.Zero, 0, 0);
        return r == 0 ? null : $"Windows no dejó cambiar «No molestar» (0x{r:X8})";
    }

    [DllImport("ntdll.dll")] static extern unsafe int NtQueryWnfStateData(ref ulong nombre, IntPtr tipo, IntPtr alcance, out uint cambio, void* datos, ref uint largo);
    [DllImport("ntdll.dll")] static extern unsafe int NtUpdateWnfStateData(ref ulong nombre, void* datos, uint largo, IntPtr tipo, IntPtr alcance, uint sello, uint revisar);
}
