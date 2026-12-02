// Sensores de Mirador: cada segundo lee temperaturas, GPU, consumo y ventiladores con
// LibreHardwareMonitor y se los manda al agente por la tubería \\.\pipe\mirador-sensores
// (una línea JSON por lectura). Si el agente no está, espera y vuelve a intentar; mientras
// no hay nadie escuchando no lee nada (no gasta).
//
// Uso normal: lo arranca el agente (sin administrador: solo GPU) o la tarea programada
// «Mirador Sensores» (con administrador: todo). Para probar: MiradorSensores.exe --una
// escribe una lectura en la salida estándar y termina.
using System.Diagnostics;
using System.IO.Pipes;
using System.Text;
using System.Text.Json;
using LibreHardwareMonitor.Hardware;
using Mirador.Sensores;

const string Tuberia = "mirador-sensores";

// Al actualizar o desinstalar, el instalador deja el archivo «salir-sensores» junto a este .exe
// (resources/instalador.nsh): este programa puede estar corriendo con administrador (la tarea) y
// tener tomados sus archivos, y el instalador, sin administrador, no podría cerrarlo ni
// reemplazarlos. Al verlo, lo borra y se cierra; después el agente vuelve a correr la tarea.
var senal = Path.Combine(AppContext.BaseDirectory, "salir-sensores");
try { File.Delete(senal); } catch { }
new Thread(() =>
{
    while (true)
    {
        if (File.Exists(senal))
        {
            try { File.Delete(senal); } catch { }
            Environment.Exit(0);
        }
        Thread.Sleep(1000);
    }
}) { IsBackground = true, Name = "señal de salida" }.Start();

var pc = new Computer
{
    IsCpuEnabled = true,
    IsGpuEnabled = true,
    IsMemoryEnabled = true,
    IsMotherboardEnabled = true,
    IsStorageEnabled = true,
};
pc.Open();
// los tiempos de cuadro de los juegos (ETW): solo con administrador
var cuadros = new Cuadros();
cuadros.Iniciar();
var opciones = new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

if (args.Contains("--una"))
{
    Actualizar(pc);
    Thread.Sleep(1000); // la carga necesita dos lecturas
    Actualizar(pc);
    Console.WriteLine(JsonSerializer.Serialize(Lectura.Tomar(pc), opciones));
    pc.Close();
    return;
}

while (true)
{
    try
    {
        using var tubo = new NamedPipeClientStream(".", Tuberia, PipeDirection.Out);
        tubo.Connect(3000); // si el agente no está, TimeoutException
        using var escritor = new StreamWriter(tubo, new UTF8Encoding(false)) { AutoFlush = true, NewLine = "\n" };
        var reloj = Stopwatch.StartNew();
        long vuelta = 0;
        while (tubo.IsConnected)
        {
            Actualizar(pc);
            escritor.WriteLine(JsonSerializer.Serialize(Lectura.Tomar(pc) with { Cuadros = cuadros.Tomar() }, opciones));
            // cada segundo exacto, sin que el error se acumule
            vuelta++;
            var espera = vuelta * 1000 - reloj.ElapsedMilliseconds;
            if (espera > 0) Thread.Sleep((int)espera);
        }
    }
    catch (TimeoutException) { /* el agente no está abierto: se reintenta */ }
    catch (IOException) { /* el agente se cerró: se reintenta */ Thread.Sleep(2000); }
}

static void Actualizar(Computer pc)
{
    foreach (var h in pc.Hardware) Actualizar1(h);
    static void Actualizar1(IHardware h)
    {
        h.Update();
        foreach (var s in h.SubHardware) Actualizar1(s);
    }
}
