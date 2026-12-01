// Prueba desechable de la fase 0: ¿qué sensores lee LibreHardwareMonitor, con y sin administrador,
// y cuánto tarda cada lectura? Con el argumento --todo lista TODOS los sensores con su tipo
// (sirvió para elegir los nombres que usa sensores/ en la fase 2).
using System.Diagnostics;
using System.Security.Principal;
using LibreHardwareMonitor.Hardware;

Console.OutputEncoding = System.Text.Encoding.UTF8;
bool todo = args.Contains("--todo");
bool admin = new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator);
var salida = new List<string> { $"Administrador: {(admin ? "sí" : "no")}" };

var pc = new Computer
{
    IsCpuEnabled = true, IsGpuEnabled = true, IsMemoryEnabled = true, IsMotherboardEnabled = true,
    IsStorageEnabled = true, IsNetworkEnabled = !todo, IsControllerEnabled = true,
};
var t0 = Stopwatch.StartNew();
pc.Open();
salida.Add($"Abrir: {t0.ElapsedMilliseconds} ms");

void Actualizar(IHardware h) { h.Update(); foreach (var s in h.SubHardware) Actualizar(s); }
foreach (var h in pc.Hardware) Actualizar(h);
await Task.Delay(1000); // la carga de CPU necesita dos lecturas para tener valor
var t1 = Stopwatch.StartNew();
foreach (var h in pc.Hardware) Actualizar(h);
salida.Add($"Una lectura completa: {t1.ElapsedMilliseconds} ms");

IEnumerable<IHardware> Todo(IHardware h) => new[] { h }.Concat(h.SubHardware.SelectMany(Todo));
foreach (var h in pc.Hardware.SelectMany(Todo))
{
    var s = h.Sensors;
    int conValor = s.Count(x => x.Value.HasValue);
    salida.Add($"\n[{h.HardwareType}] {h.Name}: {s.Length} sensores, {conValor} con valor");
    var elegidos = todo
        // todos, menos las cargas D3D y relojes por núcleo, que son muchísimas
        ? s.Where(x => !x.Name.StartsWith("D3D") && !(x.SensorType == SensorType.Clock && x.Name.Contains("Core #")) && !(x.SensorType == SensorType.Load && x.Name.Contains("Core #")))
        : s.Where(x => x.SensorType is SensorType.Temperature or SensorType.Fan or SensorType.Power
                       || (x.SensorType == SensorType.Load && (x.Name.Contains("Total") || x.Name.Contains("Core") && h.HardwareType.ToString().StartsWith("Gpu"))))
           .Take(14);
    foreach (var x in elegidos)
        salida.Add($"   {x.SensorType,-12} {x.Name,-34} {(x.Value.HasValue ? x.Value.Value.ToString("0.0") : "—")}");
}
pc.Close();
var texto = string.Join(Environment.NewLine, salida);
Console.WriteLine(texto);
// como administrador abre su propia ventana: dejamos el resultado en un archivo para leerlo después
File.WriteAllText(Path.Combine(AppContext.BaseDirectory, (admin ? "resultado-admin" : "resultado") + (todo ? "-todo" : "") + ".txt"), texto);
