using LibreHardwareMonitor.Hardware;

namespace Mirador.Sensores;

// Lo que se manda al agente. Los nombres (en camelCase) son los de `Sensores` en shared/protocolo.ts:
// si cambias uno aquí, cámbialo allá. Un valor null = ese sensor no se pudo leer (por ejemplo, la
// temperatura de la CPU sin administrador).
public record Cpu(float? Temperatura, float? Potencia);
public record Gpu(string Nombre, float? Carga, float? Temperatura, float? PuntoCaliente, float? Potencia,
                  float? MemoriaUsada, float? MemoriaTotal, float? Ventilador, float? Fps);
// La RAM y los ventiladores ya no se leen (ver Program.cs: PawnIO solo para la CPU), pero siguen en
// el mensaje vacíos: los paneles ya instalados en la tablet los esperan.
public record Ram(float? Temperatura);
public record Disco(string Nombre, float? Temperatura);
public record Ventilador(string Nombre, float Rpm);
public record Lectura(bool Administrador, Cpu Cpu, Gpu? Gpu, Ram Ram, List<Disco> Discos, List<Ventilador> Ventiladores)
{
    /// <summary>Los tiempos de cuadro del último segundo (Cuadros.cs; solo con administrador).</summary>
    public MuestraCuadros? Cuadros { get; init; }

    static IEnumerable<IHardware> Todo(IHardware h) => new[] { h }.Concat(h.SubHardware.SelectMany(Todo));

    /** El primer sensor de ese tipo con alguno de esos nombres (en orden) que tenga valor. */
    static float? Valor(IHardware? h, SensorType tipo, params string[] nombres)
    {
        if (h == null) return null;
        foreach (var nombre in nombres)
        {
            var s = h.Sensors.FirstOrDefault(x => x.SensorType == tipo && x.Name == nombre && x.Value.HasValue);
            // sin administrador, LibreHardwareMonitor da 0 en vez de nada: 0 °C o 0 W no son lecturas reales
            if (s != null && !(s.Value == 0 && tipo is SensorType.Temperature or SensorType.Power)) return s.Value;
        }
        return null;
    }

    public static Lectura Tomar(Computer pc, List<Disco> discos)
    {
        var todo = pc.Hardware.SelectMany(Todo).ToList();

        var cpu = todo.FirstOrDefault(h => h.HardwareType == HardwareType.Cpu);
        var datosCpu = new Cpu(
            Valor(cpu, SensorType.Temperature, "Core (Tctl/Tdie)", "CPU Package", "Core Average", "Core (Tctl)", "CPU Core"),
            Valor(cpu, SensorType.Power, "Package", "CPU Package"));

        // la gráfica dedicada: la que tiene más memoria (la integrada del Ryzen tiene 512 MB)
        var gpu = todo
            .Where(h => h.HardwareType is HardwareType.GpuAmd or HardwareType.GpuNvidia or HardwareType.GpuIntel)
            .OrderByDescending(g => Valor(g, SensorType.SmallData, "GPU Memory Total", "D3D Dedicated Memory Total") ?? 0)
            .FirstOrDefault();
        Gpu? datosGpu = gpu == null ? null : new Gpu(
            gpu.Name,
            Valor(gpu, SensorType.Load, "GPU Core"),
            Valor(gpu, SensorType.Temperature, "GPU Core"),
            Valor(gpu, SensorType.Temperature, "GPU Hot Spot"),
            Valor(gpu, SensorType.Power, "GPU Package", "GPU Power", "GPU Core"),
            Valor(gpu, SensorType.SmallData, "GPU Memory Used", "D3D Dedicated Memory Used"),
            Valor(gpu, SensorType.SmallData, "GPU Memory Total", "D3D Dedicated Memory Total"),
            Valor(gpu, SensorType.Fan, "GPU Fan"),
            // -1 = no hay ningún juego en pantalla completa
            Valor(gpu, SensorType.Factor, "Fullscreen FPS") is float fps && fps >= 0 ? fps : null);

        return new Lectura(
            Environment.IsPrivilegedProcess,
            datosCpu,
            datosGpu,
            new Ram(null),
            discos,
            new List<Ventilador>());
    }
}
