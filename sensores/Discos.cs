using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using LibreHardwareMonitor.Hardware;
using Microsoft.Win32;

namespace Mirador.Sensores;

// Las temperaturas de los discos, aparte de todo lo demás.
//
// Por qué aparte: LibreHardwareMonitor 0.9.6 lee los discos con DiskInfoToolkit, y esa librería, al
// empezar, deja una ventana oculta escuchando los dispositivos que se conectan y abre cada disco
// nuevo, también las memorias USB. Mientras el programa estaba abierto, Rufus (o formatear) no
// podía usar la memoria: «la está usando otro proceso». Ese oyente es estático (dura lo que dure el
// proceso), así que cerrar el Computer no lo apaga.
//
// Por eso este programa nunca activa los discos. Una vez por minuto abre una copia de sí mismo con
// --discos, que los lee y termina (~1 s), y solo si no hay ningún disco USB conectado. Con una USB
// conectada se quedan las últimas temperaturas: las de un disco interno cambian despacio.
public sealed class Discos
{
    static readonly JsonSerializerOptions Opciones = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    volatile List<Disco> _ultimos = new();
    public List<Disco> Ultimos => _ultimos;

    /// <summary>Sin administrador no se leen los discos: no tiene caso abrir nada.</summary>
    public void Iniciar()
    {
        if (!Environment.IsPrivilegedProcess) return;
        new Thread(() =>
        {
            while (true)
            {
                try
                {
                    if (!HayDiscoUsb()) _ultimos = LeerAparte() ?? _ultimos;
                }
                catch { /* se intenta al minuto siguiente */ }
                Thread.Sleep(60_000);
            }
        }) { IsBackground = true, Name = "discos" }.Start();
    }

    /// <summary>Para --una (probar): la misma lectura, una sola vez.</summary>
    public static List<Disco> UnaVez() => HayDiscoUsb() ? new() : LeerAparte() ?? new();

    /// <summary>Corre la copia con --discos y lee su respuesta (una línea JSON).</summary>
    static List<Disco>? LeerAparte()
    {
        var info = new ProcessStartInfo(Environment.ProcessPath!, "--discos")
        {
            UseShellExecute = false,
            RedirectStandardOutput = true,
            CreateNoWindow = true,
            StandardOutputEncoding = new UTF8Encoding(false),
        };
        using var p = Process.Start(info);
        if (p == null) return null;
        var salida = p.StandardOutput.ReadToEndAsync();
        if (!p.WaitForExit(20_000))
        {
            try { p.Kill(); } catch { }
            return null;
        }
        return JsonSerializer.Deserialize<List<Disco>>(salida.Result, Opciones);
    }

    /// <summary>Lo que hace la copia con --discos: abrir solo los discos, leer y cerrar.</summary>
    public static void Escribir()
    {
        var pc = new Computer { IsStorageEnabled = true };
        pc.Open();
        try
        {
            foreach (var h in pc.Hardware) h.Update();
            Console.WriteLine(JsonSerializer.Serialize(Lectura.DiscosDe(pc), Opciones));
        }
        finally { pc.Close(); }
    }

    /// <summary>
    /// ¿Hay algún disco conectado por USB (memoria, disco externo, lector de tarjetas)? Se responde
    /// sin abrir ningún disco: la lista de discos presentes está en el registro (servicio «disk») y,
    /// por cada uno, se sube por el árbol de dispositivos de Windows buscando un padre USB. Así se
    /// cuentan también los discos externos rápidos (UASP), que no se llaman «USBSTOR».
    /// </summary>
    public static bool HayDiscoUsb()
    {
        using var clave = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Services\disk\Enum");
        if (clave?.GetValue("Count") is not int cuantos) return false;
        var nombre = new StringBuilder(512);
        for (var i = 0; i < cuantos; i++)
        {
            if (clave.GetValue(i.ToString()) is not string id) continue;
            if (id.StartsWith(@"USBSTOR\", StringComparison.OrdinalIgnoreCase)) return true;
            if (CM_Locate_DevNodeW(out var nodo, id, 0) != 0) continue;
            // 16 vueltas de sobra: un disco está a 3 o 4 niveles de la raíz
            for (var vuelta = 0; vuelta < 16 && CM_Get_Parent(out var padre, nodo, 0) == 0; vuelta++)
            {
                nodo = padre;
                nombre.Clear();
                if (CM_Get_Device_IDW(nodo, nombre, nombre.Capacity, 0) == 0
                    && nombre.ToString().StartsWith(@"USB\", StringComparison.OrdinalIgnoreCase)) return true;
            }
        }
        return false;
    }

    // cfgmgr32: el árbol de dispositivos (lo que muestra el Administrador de dispositivos). 0 = bien.
    [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)]
    static extern int CM_Locate_DevNodeW(out uint nodo, string id, int opciones);

    [DllImport("cfgmgr32.dll")]
    static extern int CM_Get_Parent(out uint padre, uint nodo, int opciones);

    [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)]
    static extern int CM_Get_Device_IDW(uint nodo, StringBuilder id, int largo, int opciones);
}
