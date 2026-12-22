using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;

namespace Mirador.Sensores;

// La temperatura de los discos, solo con lo que trae Windows.
//
// Antes se leía con LibreHardwareMonitor (DiskInfoToolkit): una copia de este programa cada minuto
// reconocía el disco desde cero (controladores, tabla de particiones, ficha, salud, un vigilante de
// dispositivos). Con eso activo, la PC se caía con pantalla azul al jugar (CRITICAL_PROCESS_DIED: el
// SSD dejaba de responder); con la tarea apagada, dos días sin caídas. Ahora es una sola pregunta por
// disco a Windows (IOCTL_STORAGE_QUERY_PROPERTY), con el disco abierto sin permiso de lectura ni
// escritura (no hace falta administrador), cada 5 minutos y nunca con juego ni con el disco ocupado.
// - NVMe: la hoja de salud (log 02h) por la vía que documenta Microsoft para NVMe. Es lo mismo que
//   pide Windows; StorageDeviceTemperatureProperty en este Kingston daba error 1117.
// - Los demás (SATA): StorageDeviceTemperatureProperty.
public sealed class Discos
{
    /// <summary>Cada cuánto: la temperatura de un SSD cambia despacio.</summary>
    static readonly TimeSpan Periodo = TimeSpan.FromMinutes(5);
    /// <summary>Al entrar a Windows el disco trabaja como nunca (una de las caídas fue ahí).</summary>
    static readonly TimeSpan EsperaInicial = TimeSpan.FromMinutes(3);
    /// <summary>Después del último indicio de juego: las pantallas de carga no siempre parecen juego.</summary>
    static readonly TimeSpan TrasJuego = TimeSpan.FromMinutes(3);
    /// <summary>Más que esto por segundo y el disco está ocupado: se deja para la próxima.</summary>
    const long OcupadoBytesPorSegundo = 10_000_000;

    volatile List<Disco> _ultimos = new();
    public List<Disco> Ultimos => _ultimos;

    readonly DateTime inicio = DateTime.UtcNow;
    long ultimoJuego = DateTime.MinValue.Ticks;
    DateTime ultimaLectura = DateTime.MinValue;

    /// <summary>Hay un juego (o algo que se le parece): el disco se deja en paz un rato.</summary>
    void HayJuego() => Interlocked.Exchange(ref ultimoJuego, DateTime.UtcNow.Ticks);

    int segundosOcupada;
    /// <summary>
    /// La carga de la gráfica, una vez por segundo: así cuentan también los juegos en ventana. Tiene
    /// que durar 5 s: en el escritorio hay picos de un segundo, y con ellos nunca se leería el disco.
    /// </summary>
    public void CargaGrafica(float? carga)
    {
        segundosOcupada = carga > 50 ? segundosOcupada + 1 : 0;
        if (segundosOcupada >= 5) HayJuego();
    }

    /// <summary>¿Algo ocupa toda la pantalla? Lo dice Windows (con esto calla las notificaciones al jugar).</summary>
    static bool PantallaCompleta() =>
        SHQueryUserNotificationState(out var estado) == 0 && estado is (QUNS_BUSY or QUNS_RUNNING_D3D_FULL_SCREEN);

    public void Iniciar() => new Thread(() =>
    {
        while (true)
        {
            Thread.Sleep(TimeSpan.FromSeconds(5));
            if (PantallaCompleta()) HayJuego();
            if (!DebeLeer(DateTime.UtcNow, inicio, new DateTime(Interlocked.Read(ref ultimoJuego)), ultimaLectura)) continue;
            ultimaLectura = DateTime.UtcNow;
            try { _ultimos = Leer() ?? _ultimos; }
            catch { /* se intenta en la próxima vuelta */ }
        }
    }) { IsBackground = true, Name = "discos" }.Start();

    /// <summary>¿Toca leer? Pasado el arranque, lejos del último juego y cada <see cref="Periodo"/>.</summary>
    public static bool DebeLeer(DateTime ahora, DateTime inicio, DateTime ultimoJuego, DateTime ultimaLectura) =>
        ahora - inicio >= EsperaInicial && ahora - ultimoJuego >= TrasJuego && ahora - ultimaLectura >= Periodo;

    /// <summary>
    /// Lee todos los discos internos. null = algún disco estaba ocupado: no se lee ninguno y se quedan
    /// las temperaturas anteriores.
    /// </summary>
    public static List<Disco>? Leer()
    {
        var abiertos = new List<(SafeFileHandle h, string nombre, int bus)>();
        try
        {
            // PhysicalDrive0, 1…: los números pueden saltarse (un disco quitado), por eso no se para al primer hueco
            for (var i = 0; i < 16; i++)
            {
                var h = CreateFileW($@"\\.\PhysicalDrive{i}", 0, FILE_SHARE_READ | FILE_SHARE_WRITE, IntPtr.Zero, OPEN_EXISTING, 0, IntPtr.Zero);
                if (h.IsInvalid) { h.Dispose(); continue; }
                var ficha = Consultar(h, StorageDeviceProperty);
                // las memorias USB no se leen: se cierran enseguida, para no estorbar a programas como Rufus
                if (ficha == null || DeFicha(ficha) is not (var nombre, var bus) || bus == BusTypeUsb) { h.Dispose(); continue; }
                abiertos.Add((h, nombre, bus));
            }

            // dos fotos de los contadores de Windows, a 1 s: no le preguntan nada al disco
            var antes = abiertos.Select(d => BytesMovidos(d.h)).ToList();
            Thread.Sleep(1000);
            for (var i = 0; i < abiertos.Count; i++)
                if (BytesMovidos(abiertos[i].h) - antes[i] > OcupadoBytesPorSegundo) return null;

            var lista = new List<Disco>();
            foreach (var (h, nombre, bus) in abiertos)
            {
                var t = bus == BusTypeNvme
                    ? SaludNvme(h) is { } salud ? DeSaludNvme(salud) : null
                    : Consultar(h, StorageDeviceTemperatureProperty) is { } datos ? DeTemperatura(datos) : null;
                if (t != null) lista.Add(new Disco(nombre, t));
            }
            return lista;
        }
        finally
        {
            foreach (var (h, _, _) in abiertos) h.Dispose();
        }
    }

    /// <summary>Bytes leídos + escritos desde que arrancó Windows (IOCTL_DISK_PERFORMANCE), o 0.</summary>
    static long BytesMovidos(SafeFileHandle h)
    {
        var buf = new byte[88];
        return DeviceIoControl(h, IOCTL_DISK_PERFORMANCE, IntPtr.Zero, 0, buf, buf.Length, out _, IntPtr.Zero)
            ? BitConverter.ToInt64(buf, 0) + BitConverter.ToInt64(buf, 8)
            : 0;
    }

    static byte[]? Consultar(SafeFileHandle h, int propiedad)
    {
        // STORAGE_PROPERTY_QUERY: PropertyId, QueryType (0 = PropertyStandardQuery) y un byte de relleno
        var pedido = new byte[12];
        BitConverter.GetBytes(propiedad).CopyTo(pedido, 0);
        var buf = new byte[1024];
        var p = GCHandle.Alloc(pedido, GCHandleType.Pinned);
        try
        {
            return DeviceIoControl(h, IOCTL_STORAGE_QUERY_PROPERTY, p.AddrOfPinnedObject(), pedido.Length, buf, buf.Length, out var largo, IntPtr.Zero) && largo >= 8
                ? buf[..largo]
                : null;
        }
        finally { p.Free(); }
    }

    /// <summary>
    /// La hoja de salud de un NVMe (log 02h). Pedido y respuesta van en el mismo búfer: la consulta
    /// (PropertyId y QueryType), un STORAGE_PROTOCOL_SPECIFIC_DATA de 40 bytes y los 512 de la hoja.
    /// </summary>
    static byte[]? SaludNvme(SafeFileHandle h)
    {
        var b = new byte[8 + 40 + 512];
        BitConverter.GetBytes(StorageDeviceProtocolSpecificProperty).CopyTo(b, 0);
        BitConverter.GetBytes(ProtocolTypeNvme).CopyTo(b, 8);
        BitConverter.GetBytes(NVMeDataTypeLogPage).CopyTo(b, 12);
        BitConverter.GetBytes(LogSalud).CopyTo(b, 16);
        BitConverter.GetBytes(40).CopyTo(b, 24);   // ProtocolDataOffset: la hoja va justo después
        BitConverter.GetBytes(512).CopyTo(b, 28);  // ProtocolDataLength
        var p = GCHandle.Alloc(b, GCHandleType.Pinned);
        try { return DeviceIoControl(h, IOCTL_STORAGE_QUERY_PROPERTY, p.AddrOfPinnedObject(), b.Length, b, b.Length, out _, IntPtr.Zero) ? b : null; }
        finally { p.Free(); }
    }

    /// <summary>
    /// Respuesta de <see cref="SaludNvme"/> → °C. Empieza con Version y Size (8 bytes) y repite el
    /// STORAGE_PROTOCOL_SPECIFIC_DATA, cuyo ProtocolDataOffset (byte 16) dice dónde quedó la hoja;
    /// en la hoja, los bytes 1 y 2 son la temperatura «Composite» en kelvin.
    /// </summary>
    public static float? DeSaludNvme(byte[] d)
    {
        if (d.Length < 8 + 40) return null;
        var hoja = 8 + BitConverter.ToInt32(d, 8 + 16);
        if (hoja < 8 || hoja + 3 > d.Length) return null;
        var c = BitConverter.ToUInt16(d, hoja + 1) - 273;
        return c is > 0 and < 150 ? c : null;
    }

    /// <summary>STORAGE_DEVICE_DESCRIPTOR → (modelo, tipo de bus). El modelo es el texto en ProductIdOffset.</summary>
    public static (string nombre, int bus)? DeFicha(byte[] d)
    {
        if (d.Length < 32) return null;
        var bus = BitConverter.ToInt32(d, 28);
        string Texto(int offset)
        {
            if (offset <= 0 || offset >= d.Length) return "";
            var fin = Array.IndexOf(d, (byte)0, offset);
            return Encoding.ASCII.GetString(d, offset, (fin < 0 ? d.Length : fin) - offset).Trim();
        }
        var nombre = $"{Texto(BitConverter.ToInt32(d, 12))} {Texto(BitConverter.ToInt32(d, 16))}".Trim();
        return (nombre == "" ? "Disco" : nombre, bus);
    }

    /// <summary>
    /// STORAGE_TEMPERATURE_DATA_DESCRIPTOR → °C del sensor 0 (en un NVMe, la «Composite»), o null.
    /// Cada STORAGE_TEMPERATURE_INFO (16 bytes, desde el byte 24) lleva Index y Temperature (short, °C).
    /// </summary>
    public static float? DeTemperatura(byte[] d)
    {
        if (d.Length < 24 + 16) return null;
        var cuantos = BitConverter.ToUInt16(d, 12);
        for (var i = 0; i < cuantos && 24 + i * 16 + 4 <= d.Length; i++)
        {
            var info = 24 + i * 16;
            if (BitConverter.ToUInt16(d, info) != 0) continue;
            var t = BitConverter.ToInt16(d, info + 2);
            // 0 o valores imposibles = el disco no informa
            return t is > 0 and < 150 ? t : null;
        }
        return null;
    }

    /// <summary>--probar: las partes que no necesitan disco. Lanza una excepción si algo no cuadra.</summary>
    public static void Probar()
    {
        void Igual(object? a, object? b, string que) { if (!Equals(a, b)) throw new Exception($"{que}: {a} ≠ {b}"); }

        var temp = new byte[24 + 16 * 2];
        BitConverter.GetBytes((ushort)2).CopyTo(temp, 12);
        BitConverter.GetBytes((ushort)1).CopyTo(temp, 24);       // el primero es el sensor 1…
        BitConverter.GetBytes((short)70).CopyTo(temp, 26);
        BitConverter.GetBytes((ushort)0).CopyTo(temp, 40);       // …y el 0 (Composite) va segundo
        BitConverter.GetBytes((short)47).CopyTo(temp, 42);
        Igual(DeTemperatura(temp), (float?)47f, "temperatura del sensor 0");
        BitConverter.GetBytes((short)0).CopyTo(temp, 42);
        Igual(DeTemperatura(temp), null, "0 °C es sin dato");

        var salud = new byte[8 + 40 + 512];
        BitConverter.GetBytes(40).CopyTo(salud, 8 + 16);
        BitConverter.GetBytes((ushort)310).CopyTo(salud, 48 + 1);
        Igual(DeSaludNvme(salud), (float?)37f, "NVMe: 310 K");
        Igual(DeSaludNvme(new byte[8 + 40 + 512]), null, "NVMe sin dato");

        var ficha = new byte[64];
        BitConverter.GetBytes(40).CopyTo(ficha, 16);
        BitConverter.GetBytes(BusTypeNvme).CopyTo(ficha, 28);
        Encoding.ASCII.GetBytes("KINGSTON SFYRS1000G  \0").CopyTo(ficha, 40);
        Igual(DeFicha(ficha), ((string, int)?)("KINGSTON SFYRS1000G", BusTypeNvme), "ficha");

        var t0 = new DateTime(2026, 12, 22, 12, 0, 0, DateTimeKind.Utc);
        Igual(DebeLeer(t0.AddMinutes(2), t0, DateTime.MinValue, DateTime.MinValue), false, "recién entrado a Windows");
        Igual(DebeLeer(t0.AddMinutes(4), t0, DateTime.MinValue, DateTime.MinValue), true, "primera lectura");
        Igual(DebeLeer(t0.AddMinutes(10), t0, t0.AddMinutes(9), DateTime.MinValue), false, "con juego hace 1 min");
        Igual(DebeLeer(t0.AddMinutes(10), t0, DateTime.MinValue, t0.AddMinutes(8)), false, "leído hace 2 min");

        var d = new Discos();
        bool Juego() => Interlocked.Read(ref d.ultimoJuego) != DateTime.MinValue.Ticks;
        foreach (var carga in new float?[] { 70, 70, 70, 70, 5, 70, null, 70 }) d.CargaGrafica(carga);
        Igual(Juego(), false, "picos de la gráfica en el escritorio");
        for (var i = 0; i < 4; i++) d.CargaGrafica(70);
        Igual(Juego(), true, "gráfica ocupada 5 s seguidos");
        Console.WriteLine("Discos: bien");
    }

    const int StorageDeviceProperty = 0, StorageDeviceProtocolSpecificProperty = 50, StorageDeviceTemperatureProperty = 52;
    const int ProtocolTypeNvme = 3, NVMeDataTypeLogPage = 2, LogSalud = 0x02;
    const int BusTypeUsb = 7, BusTypeNvme = 17;
    const uint IOCTL_STORAGE_QUERY_PROPERTY = 0x002D1400, IOCTL_DISK_PERFORMANCE = 0x00070020;
    const uint FILE_SHARE_READ = 1, FILE_SHARE_WRITE = 2, OPEN_EXISTING = 3;

    const int QUNS_BUSY = 2, QUNS_RUNNING_D3D_FULL_SCREEN = 3;

    [DllImport("shell32.dll")]
    static extern int SHQueryUserNotificationState(out int estado);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern SafeFileHandle CreateFileW(string nombre, uint acceso, uint compartir, IntPtr seguridad, uint como, uint banderas, IntPtr plantilla);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool DeviceIoControl(SafeFileHandle h, uint codigo, IntPtr entrada, int largoEntrada, byte[] salida, int largoSalida, out int devuelto, IntPtr solapado);
}
