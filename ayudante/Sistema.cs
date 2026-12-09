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

    // ---------- monitor virtual (la tablet como segunda pantalla) ----------

    // El monitor de Virtual Display Driver solo se conecta al escritorio mientras la tablet lo ve:
    // desconectado, Windows no le dibuja nada (no gasta gráfica) y las ventanas no se pierden ahí.
    // Es lo mismo que «Desconectar esta pantalla» de Configuración, y no pide administrador.
    // (Su tubería acepta SETDISPLAYCOUNT 0, pero el controlador vuelve a crear uno.)

    /// <summary>Conecta o desconecta el monitor virtual. Devuelve null si salió bien o el motivo.</summary>
    public static string? MonitorVirtual(bool conectar, int ancho = 0, int alto = 0)
    {
        string? nombre = null;
        var otros = new List<string>();
        for (int i = 0; ; i++)
        {
            var dd = new DISPLAY_DEVICE { cb = Marshal.SizeOf<DISPLAY_DEVICE>() };
            if (!EnumDisplayDevices(null, i, ref dd, 0)) break;
            if (dd.DeviceString.Contains("Virtual Display")) nombre = dd.DeviceName;
            else if ((dd.StateFlags & ATTACHED_TO_DESKTOP) != 0) otros.Add(dd.DeviceName);
        }
        if (nombre == null) return "No está instalado el monitor virtual (Virtual Display Driver)";

        var modo = new DEVMODE { dmSize = (short)Marshal.SizeOf<DEVMODE>(), dmFields = DM_POSITION | DM_PELSWIDTH | DM_PELSHEIGHT };
        if (conectar)
        {
            // desconectado, Windows olvida su tamaño: el pedido si lo ofrece; si no, el más grande
            // (2200×1440, el de la tablet, si está en vdd_settings.xml). A la derecha de los otros
            var m = new DEVMODE { dmSize = modo.dmSize };
            for (int i = 0; EnumDisplaySettings(nombre, i, ref m); i++)
            {
                bool pedido = m.dmPelsWidth == ancho && m.dmPelsHeight == alto;
                if (pedido || (long)m.dmPelsWidth * m.dmPelsHeight > (long)modo.dmPelsWidth * modo.dmPelsHeight)
                    (modo.dmPelsWidth, modo.dmPelsHeight) = (m.dmPelsWidth, m.dmPelsHeight);
                if (pedido) break;
            }
            foreach (var otro in otros)
                if (EnumDisplaySettings(otro, ENUM_CURRENT_SETTINGS, ref m))
                    modo.dmPositionX = Math.Max(modo.dmPositionX, m.dmPositionX + m.dmPelsWidth);
        }
        // con tamaño 0 se desconecta; NORESET + el segundo llamado lo aplican de una vez
        int r = ChangeDisplaySettingsEx(nombre, ref modo, IntPtr.Zero, CDS_UPDATEREGISTRY | CDS_NORESET, IntPtr.Zero);
        if (r == 0) r = ChangeDisplaySettingsEx(null, IntPtr.Zero, IntPtr.Zero, 0, IntPtr.Zero);
        return r == 0 ? null : $"Windows no dejó {(conectar ? "conectar" : "desconectar")} el monitor virtual ({r})";
    }

    const int DM_POSITION = 0x20, DM_PELSWIDTH = 0x80000, DM_PELSHEIGHT = 0x100000;
    const int CDS_UPDATEREGISTRY = 0x1, CDS_NORESET = 0x10000000, ATTACHED_TO_DESKTOP = 0x1, ENUM_CURRENT_SETTINGS = -1;
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct DISPLAY_DEVICE
    {
        public int cb;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceString;
        public int StateFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceID;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceKey;
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct DEVMODE
    {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
        public short dmSpecVersion, dmDriverVersion, dmSize, dmDriverExtra;
        public int dmFields, dmPositionX, dmPositionY, dmDisplayOrientation, dmDisplayFixedOutput;
        public short dmColor, dmDuplex, dmYResolution, dmTTOption, dmCollate;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
        public short dmLogPixels;
        public int dmBitsPerPel, dmPelsWidth, dmPelsHeight, dmDisplayFlags, dmDisplayFrequency,
            dmICMMethod, dmICMIntent, dmMediaType, dmDitherType, dmReserved1, dmReserved2, dmPanningWidth, dmPanningHeight;
    }
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplayDevices(string? dispositivo, int i, ref DISPLAY_DEVICE dd, int banderas);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettings(string dispositivo, int i, ref DEVMODE modo);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettingsEx(string dispositivo, ref DEVMODE modo, IntPtr ventana, int banderas, IntPtr extra);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettingsEx(string? dispositivo, IntPtr modo, IntPtr ventana, int banderas, IntPtr extra);

    [DllImport("ntdll.dll")] static extern unsafe int NtQueryWnfStateData(ref ulong nombre, IntPtr tipo, IntPtr alcance, out uint cambio, void* datos, ref uint largo);
    [DllImport("ntdll.dll")] static extern unsafe int NtUpdateWnfStateData(ref ulong nombre, void* datos, uint largo, IntPtr tipo, IntPtr alcance, uint sello, uint revisar);
}
