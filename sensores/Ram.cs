using LibreHardwareMonitor.Hardware;

namespace Mirador.Sensores;

// La temperatura de la RAM se lee por el bus SMBus, que comparten otros programas con un candado
// global (Global\Access_SMBUS.HTP.Method): el Aura de ASUS lo usa para las luces de la RAM. Pasó que
// otro programa lo dejó tomado y abrir la RAM esperó para siempre, y con ella todo lo demás: la
// tablet no recibía ni la gráfica. Por eso la RAM va en su propio hilo: mientras no responda, su
// temperatura queda sin dato y lo demás sigue.
public sealed class TemperaturaRam
{
    float valor = float.NaN;

    /// <summary>El promedio de los módulos con temperatura («DIMM #0», «DIMM #2»…), o null.</summary>
    public float? Ultima => Volatile.Read(ref valor) is var v && float.IsNaN(v) ? null : v;

    public void Iniciar() => new Thread(() =>
    {
        try
        {
            var pc = new Computer { IsMemoryEnabled = true };
            pc.Open();
            while (true)
            {
                foreach (var h in pc.Hardware) h.Update();
                var dimms = pc.Hardware.SelectMany(h => h.Sensors)
                    .Where(s => s.SensorType == SensorType.Temperature && s.Name.StartsWith("DIMM") && s.Value is > 0)
                    .Select(s => s.Value!.Value)
                    .ToList();
                Volatile.Write(ref valor, dimms.Count > 0 ? dimms.Average() : float.NaN);
                Thread.Sleep(5000);
            }
        }
        catch
        {
            // sin RAM: un error aquí no debe cerrar el programa (en un hilo, lo cerraría)
            Volatile.Write(ref valor, float.NaN);
        }
    }) { IsBackground = true, Name = "temperatura de la RAM" }.Start();
}
