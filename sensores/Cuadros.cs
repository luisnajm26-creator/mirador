using System.Diagnostics;
using System.Runtime.InteropServices;
using Microsoft.Diagnostics.Tracing;
using Microsoft.Diagnostics.Tracing.Session;

namespace Mirador.Sensores;

/// <summary>Los tiempos entre cuadros (ms) de un programa durante el último segundo.</summary>
public record MuestraCuadros(int Pid, string Proceso, List<double> Tiempos);

/// <summary>
/// Tiempos de cuadro de los juegos, como PresentMon: Windows anota (ETW) cada vez que un programa
/// presenta un cuadro con DirectX (DXGI: DX10/11/12, y D3D9). El tiempo entre dos «Present»
/// seguidos es el tiempo de ese cuadro; de ahí salen los FPS, el 1 % más lento y la gráfica.
///
/// Leer ETW pide administrador: solo funciona cuando este programa corre con la tarea de «todas
/// las temperaturas». Es pasivo (no toca al juego), lo mismo que usan PresentMon o CapFrameX.
/// Los juegos con Vulkan u OpenGL que no presentan por DXGI no aparecen (queda el FPS básico).
/// </summary>
public sealed class Cuadros
{
    static readonly Guid DXGI = new("CA11C036-0102-4A2D-A6AD-F03CFED5D3C9");
    static readonly Guid D3D9 = new("783ACA0A-790E-4D7F-8451-AA850511C6B9");
    const int DXGI_PRESENT = 42, D3D9_PRESENT = 1;
    const string SESION = "MiradorCuadros";

    readonly object candado = new();
    Dictionary<int, List<double>> marcas = new();
    // la última marca del segundo anterior: así el primer cuadro de cada segundo también cuenta
    int pidAnterior = -1;
    double marcaAnterior = double.NaN;
    volatile bool activo;

    public void Iniciar()
    {
        if (!Environment.IsPrivilegedProcess) return;
        new Thread(() =>
        {
            try
            {
                // si quedó una sesión vieja (el programa se cerró de golpe), se para antes
                TraceEventSession.GetActiveSession(SESION)?.Stop(true);
                using var sesion = new TraceEventSession(SESION) { StopOnDispose = true };
                sesion.EnableProvider(DXGI, TraceEventLevel.Informational);
                sesion.EnableProvider(D3D9, TraceEventLevel.Informational);
                sesion.Source.AllEvents += e =>
                {
                    bool presenta = (e.ProviderGuid == DXGI && (int)e.ID == DXGI_PRESENT) || (e.ProviderGuid == D3D9 && (int)e.ID == D3D9_PRESENT);
                    if (!presenta) return;
                    lock (candado)
                    {
                        if (!marcas.TryGetValue(e.ProcessID, out var lista)) marcas[e.ProcessID] = lista = new List<double>(256);
                        if (lista.Count < 2000) lista.Add(e.TimeStampRelativeMSec);
                    }
                };
                activo = true;
                sesion.Source.Process(); // se queda aquí mientras corre la sesión
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine($"cuadros: {ex.Message}");
            }
            activo = false;
        }) { IsBackground = true, Name = "cuadros" }.Start();
    }

    /// <summary>
    /// Cada segundo: los tiempos del programa que está delante (si presenta cuadros), o si no, del
    /// que más presentó. null si no hay ETW (sin administrador) o nadie presentó nada.
    /// </summary>
    public MuestraCuadros? Tomar()
    {
        Dictionary<int, List<double>> tomadas;
        lock (candado)
        {
            tomadas = marcas;
            marcas = new();
        }
        if (!activo) return null;

        GetWindowThreadProcessId(GetForegroundWindow(), out uint delante);
        int pid = tomadas.TryGetValue((int)delante, out var suyas) && suyas.Count >= 2
            ? (int)delante
            : tomadas.Where(k => k.Value.Count >= 2).OrderByDescending(k => k.Value.Count).Select(k => k.Key).DefaultIfEmpty(-1).First();
        if (pid < 0)
        {
            pidAnterior = -1;
            return null;
        }

        var lista = tomadas[pid];
        var tiempos = new List<double>(lista.Count);
        double previa = pid == pidAnterior ? marcaAnterior : double.NaN;
        foreach (var t in lista)
        {
            if (!double.IsNaN(previa))
            {
                var d = t - previa;
                if (d > 0 && d < 1000) tiempos.Add(Math.Round(d, 2));
            }
            previa = t;
        }
        pidAnterior = pid;
        marcaAnterior = lista[^1];

        string nombre;
        try
        {
            using var p = Process.GetProcessById(pid);
            nombre = p.ProcessName;
        }
        catch
        {
            nombre = "?";
        }
        return new MuestraCuadros(pid, nombre, tiempos);
    }

    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr ventana, out uint pid);
}
