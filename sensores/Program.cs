// Sensores de Mirador: cada segundo lee la GPU y la CPU (temperatura, consumo) con
// LibreHardwareMonitor, y cada 5 minutos los discos (Discos.cs), y se los manda al agente por la tubería \\.\pipe\mirador-sensores
// (una línea JSON por lectura). Si el agente no está, espera y vuelve a intentar; mientras
// no hay nadie escuchando no lee nada (no gasta).
//
// Uso normal: lo arranca el agente (sin administrador: GPU y discos) o la tarea programada
// «Mirador Sensores» (con administrador: también la CPU y los tiempos de cuadro). Para probar:
// MiradorSensores.exe --una escribe una lectura en la salida estándar y termina; --probar revisa
// las partes que no necesitan hardware.
using System.Diagnostics;
using System.IO.Pipes;
using System.Text;
using System.Text.Json;
using LibreHardwareMonitor.Hardware;
using Mirador.Sensores;

const string Tuberia = "mirador-sensores";

if (args.Contains("--probar"))
{
    Discos.Probar();
    return;
}

// Al actualizar o desinstalar, el instalador deja el archivo «salir-sensores» junto al .exe de
// Mirador (resources/instalador.nsh) y este programa, al verlo, lo borra y se cierra; después el
// agente vuelve a correr la tarea. Con administrador, la tarea corre una copia en Program Files
// (ver agente/tarea-sensores.ps1) y le dice con --origen dónde está el original: la señal se busca
// ahí, y si el original ya no existe (Mirador desinstalado), la copia se cierra.
var iOrigen = Array.IndexOf(args, "--origen");
var origen = iOrigen >= 0 && iOrigen + 1 < args.Length ? args[iOrigen + 1] : AppContext.BaseDirectory;
var senal = Path.Combine(origen, "salir-sensores");
try { File.Delete(senal); } catch { }
new Thread(() =>
{
    while (true)
    {
        if (File.Exists(senal) || !File.Exists(Path.Combine(origen, "MiradorSensores.exe")))
        {
            try { File.Delete(senal); } catch { }
            Environment.Exit(0);
        }
        Thread.Sleep(1000);
    }
}) { IsBackground = true, Name = "señal de salida" }.Start();

// PawnIO (el controlador de LibreHardwareMonitor para tocar el hardware) solo para la CPU: leer unos
// registros del Ryzen es lo más inofensivo, y Windows no da esa temperatura por otro lado. Fuera:
// - la RAM: su bus (SMBus) lo usan a la vez el Aura y Armoury Crate de ASUS, y ya se había trabado;
// - los ventiladores: el chip de la placa lo maneja también el servicio de ventiladores de ASUS;
// - los discos: ahora los lee Windows (Discos.cs). Con DiskInfoToolkit la PC se caía jugando.
var pc = new Computer
{
    IsCpuEnabled = true,
    IsGpuEnabled = true,
    IsMemoryEnabled = false,
    IsMotherboardEnabled = false,
    IsStorageEnabled = false,
};
pc.Open();
// los tiempos de cuadro de los juegos (ETW): solo con administrador
var cuadros = new Cuadros();
cuadros.Iniciar();
var discos = new Discos();
var opciones = new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

if (args.Contains("--una"))
{
    Actualizar(pc);
    Thread.Sleep(1000); // la carga necesita dos lecturas
    Actualizar(pc);
    Console.WriteLine(JsonSerializer.Serialize(Lectura.Tomar(pc, Discos.Leer() ?? new()), opciones));
    pc.Close();
    return;
}

discos.Iniciar();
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
            var lectura = Lectura.Tomar(pc, discos.Ultimos) with { Cuadros = cuadros.Tomar() };
            discos.CargaGrafica(lectura.Gpu?.Carga);
            escritor.WriteLine(JsonSerializer.Serialize(lectura, opciones));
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
