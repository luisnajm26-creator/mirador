using System.IO.Compression;
using System.Runtime.InteropServices;

namespace Mirador.Ayudante;

/// <summary>
/// El ícono de un programa (o acceso directo) en 256 px, el mismo que muestra el Explorador de
/// Windows, como PNG. Electron solo da 32 px, que en la tablet se verían borrosos.
/// Pide la imagen a Windows (IShellItemImageFactory), copia sus píxeles con GetDIBits y arma el PNG
/// aquí mismo (sin librerías de imágenes).
/// </summary>
public static class Iconos
{
    [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellItemImageFactory
    {
        [PreserveSig] int GetImage(TAMANO tam, int opciones, out IntPtr hBitmap);
    }

    [StructLayout(LayoutKind.Sequential)]
    struct TAMANO { public int cx, cy; }

    [StructLayout(LayoutKind.Sequential)]
    struct BITMAPINFOHEADER
    {
        public int biSize, biWidth, biHeight;
        public short biPlanes, biBitCount;
        public int biCompression, biSizeImage, biXPelsPerMeter, biYPelsPerMeter, biClrUsed, biClrImportant;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct BITMAP { public int bmType, bmWidth, bmHeight, bmWidthBytes; public short bmPlanes, bmBitsPixel; public IntPtr bmBits; }

    [ComImport, Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellItem { }

    // se pide el elemento del Shell (IShellItem) y de ahí la fábrica de imágenes: pedir la fábrica
    // directo a SHCreateItemFromParsingName daba E_INVALIDARG
    // declarada lo más directa posible (GUID por referencia, puntero crudo de vuelta y el HRESULT a
    // mano): con los atajos de marshaling de .NET (LPStruct, `out` de interfaz) daba E_INVALIDARG
    [DllImport("shell32.dll", ExactSpelling = true)]
    static extern int SHCreateItemFromParsingName([MarshalAs(UnmanagedType.LPWStr)] string ruta, IntPtr bc, ref Guid riid, out IntPtr elemento);

    [DllImport("gdi32.dll")] static extern int GetObject(IntPtr h, int tam, out BITMAP bmp);
    [DllImport("gdi32.dll")] static extern int GetDIBits(IntPtr hdc, IntPtr hbm, uint inicio, uint lineas, byte[] bits, ref BITMAPINFOHEADER info, uint uso);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr hwnd);
    [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr hwnd, IntPtr hdc);

    const int SOLO_ICONO = 0x4, MAS_GRANDE_SIRVE = 0x1;

    /// <summary>
    /// PNG del ícono, o null si Windows no pudo dárselo. Los objetos del Shell (el Explorador) exigen
    /// un hilo «STA»; el hilo principal del ayudante no lo es y daba «Value does not fall within the
    /// expected range». Por eso cada pedido corre en un hilo STA propio.
    /// </summary>
    public static byte[]? Png(string ruta, int lado = 256)
    {
        byte[]? resultado = null;
        var hilo = new Thread(() => resultado = PngEnEsteHilo(ruta, lado));
        hilo.SetApartmentState(ApartmentState.STA);
        hilo.Start();
        hilo.Join();
        return resultado;
    }

    static byte[]? PngEnEsteHilo(string ruta, int lado)
    {
        if (string.IsNullOrWhiteSpace(ruta)) return null;
        IntPtr hbm = IntPtr.Zero;
        try
        {
            var iid = typeof(IShellItem).GUID;
            int hr = SHCreateItemFromParsingName(ruta, IntPtr.Zero, ref iid, out var puntero);
            if (hr != 0 || puntero == IntPtr.Zero)
            {
                Console.Error.WriteLine($"icono: SHCreateItemFromParsingName dio 0x{hr:X8} para {ruta}");
                return null;
            }
            var fabrica = (IShellItemImageFactory)Marshal.GetObjectForIUnknown(puntero);
            Marshal.Release(puntero);
            if (fabrica.GetImage(new TAMANO { cx = lado, cy = lado }, SOLO_ICONO | MAS_GRANDE_SIRVE, out hbm) != 0 || hbm == IntPtr.Zero) return null;
            GetObject(hbm, Marshal.SizeOf<BITMAP>(), out var bmp);
            int w = bmp.bmWidth, h = bmp.bmHeight;
            // altura negativa = filas de arriba hacia abajo, que es como las quiere el PNG
            var info = new BITMAPINFOHEADER { biSize = Marshal.SizeOf<BITMAPINFOHEADER>(), biWidth = w, biHeight = -h, biPlanes = 1, biBitCount = 32 };
            var bgra = new byte[w * h * 4];
            var hdc = GetDC(IntPtr.Zero);
            try { GetDIBits(hdc, hbm, 0, (uint)h, bgra, ref info, 0); }
            finally { ReleaseDC(IntPtr.Zero, hdc); }
            return ArmarPng(w, h, bgra);
        }
        catch (Exception e)
        {
            Console.Error.WriteLine($"icono: {e.Message}");
            return null;
        }
        finally
        {
            if (hbm != IntPtr.Zero) DeleteObject(hbm);
        }
    }

    /// <summary>BGRA (alfa premultiplicado, como lo da Windows) → PNG RGBA.</summary>
    static byte[] ArmarPng(int w, int h, byte[] bgra)
    {
        bool sinAlfa = true;
        for (int i = 3; i < bgra.Length; i += 4) if (bgra[i] != 0) { sinAlfa = false; break; }
        var filas = new byte[h * (w * 4 + 1)];
        for (int y = 0; y < h; y++)
        {
            int o = y * (w * 4 + 1);
            filas[o] = 0; // sin filtro
            for (int x = 0; x < w; x++)
            {
                int i = (y * w + x) * 4, j = o + 1 + x * 4;
                byte a = sinAlfa ? (byte)255 : bgra[i + 3];
                // deshacer el premultiplicado: el PNG guarda el color «puro»
                int Puro(byte c) => sinAlfa || a == 0 ? c : Math.Min(255, c * 255 / a);
                filas[j] = (byte)Puro(bgra[i + 2]);
                filas[j + 1] = (byte)Puro(bgra[i + 1]);
                filas[j + 2] = (byte)Puro(bgra[i]);
                filas[j + 3] = a;
            }
        }
        using var png = new MemoryStream();
        png.Write([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
        var cabecera = new byte[13];
        EscribirEntero(cabecera, 0, w);
        EscribirEntero(cabecera, 4, h);
        cabecera[8] = 8; // bits por canal
        cabecera[9] = 6; // RGBA
        Trozo(png, "IHDR", cabecera);
        using (var comprimido = new MemoryStream())
        {
            using (var z = new ZLibStream(comprimido, CompressionLevel.Optimal, leaveOpen: true)) z.Write(filas);
            Trozo(png, "IDAT", comprimido.ToArray());
        }
        Trozo(png, "IEND", []);
        return png.ToArray();
    }

    static void EscribirEntero(byte[] b, int o, int v)
    {
        b[o] = (byte)(v >> 24); b[o + 1] = (byte)(v >> 16); b[o + 2] = (byte)(v >> 8); b[o + 3] = (byte)v;
    }

    static void Trozo(Stream s, string tipo, byte[] datos)
    {
        var largo = new byte[4];
        EscribirEntero(largo, 0, datos.Length);
        s.Write(largo);
        var tipoYDatos = new byte[4 + datos.Length];
        System.Text.Encoding.ASCII.GetBytes(tipo).CopyTo(tipoYDatos, 0);
        datos.CopyTo(tipoYDatos, 4);
        s.Write(tipoYDatos);
        var crc = new byte[4];
        EscribirEntero(crc, 0, (int)Crc32(tipoYDatos));
        s.Write(crc);
    }

    static readonly uint[] TablaCrc = Enumerable.Range(0, 256).Select(n =>
    {
        uint c = (uint)n;
        for (int k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xEDB88320 ^ (c >> 1) : c >> 1;
        return c;
    }).ToArray();

    static uint Crc32(byte[] datos)
    {
        uint c = 0xFFFFFFFF;
        foreach (var b in datos) c = TablaCrc[(c ^ b) & 0xFF] ^ (c >> 8);
        return c ^ 0xFFFFFFFF;
    }
}
