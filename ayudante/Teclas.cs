using System.Runtime.InteropServices;

namespace Mirador.Ayudante;

/// <summary>
/// Atajos de teclado: aprieta las teclas en orden y las suelta al revés, como una persona
/// («ctrl», «shift», «m» → Ctrl+Shift+M). Usa SendInput de Windows.
/// Límites de Windows: no llega a ventanas que corren como administrador (por ejemplo, con el
/// Administrador de tareas al frente) y Win+L está protegido (para bloquear, un comando).
/// </summary>
public static class Teclas
{
    const uint INPUT_KEYBOARD = 1;
    const uint KEYEVENTF_EXTENDEDKEY = 0x0001;
    const uint KEYEVENTF_KEYUP = 0x0002;

    [StructLayout(LayoutKind.Sequential)]
    struct INPUT { public uint type; public UNION u; }

    // el tamaño de INPUT lo da la parte más grande (el ratón): por eso va aunque no se use
    [StructLayout(LayoutKind.Explicit)]
    struct UNION
    {
        [FieldOffset(0)] public MOUSEINPUT mi;
        [FieldOffset(0)] public KEYBDINPUT ki;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr extra; }

    [StructLayout(LayoutKind.Sequential)]
    struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr extra; }

    [DllImport("user32.dll", SetLastError = true)]
    static extern uint SendInput(uint n, INPUT[] inputs, int tamano);

    /// <summary>Nombre → código de tecla virtual; `ext` = tecla extendida (flechas, Inicio, Supr…).</summary>
    static readonly Dictionary<string, (ushort vk, bool ext)> Nombres = Armar();

    static Dictionary<string, (ushort, bool)> Armar()
    {
        var d = new Dictionary<string, (ushort, bool)>(StringComparer.OrdinalIgnoreCase)
        {
            ["ctrl"] = (0xA2, false), ["shift"] = (0xA0, false), ["alt"] = (0xA4, false), ["win"] = (0x5B, true),
            ["esc"] = (0x1B, false), ["tab"] = (0x09, false), ["enter"] = (0x0D, false), ["espacio"] = (0x20, false),
            ["retroceso"] = (0x08, false), ["supr"] = (0x2E, true), ["insert"] = (0x2D, true),
            ["inicio"] = (0x24, true), ["fin"] = (0x23, true), ["repag"] = (0x21, true), ["avpag"] = (0x22, true),
            ["izquierda"] = (0x25, true), ["arriba"] = (0x26, true), ["derecha"] = (0x27, true), ["abajo"] = (0x28, true),
            ["imprpant"] = (0x2C, true), ["pausa"] = (0x13, false), ["menu"] = (0x5D, true),
            ["silenciar"] = (0xAD, false), ["bajarvolumen"] = (0xAE, false), ["subirvolumen"] = (0xAF, false),
            ["siguiente"] = (0xB0, false), ["anterior"] = (0xB1, false), ["detener"] = (0xB2, false), ["reproducir"] = (0xB3, false),
            ["-"] = (0xBD, false), ["="] = (0xBB, false), [","] = (0xBC, false), ["."] = (0xBE, false),
        };
        for (char c = 'a'; c <= 'z'; c++) d[c.ToString()] = ((ushort)char.ToUpperInvariant(c), false);
        for (char c = '0'; c <= '9'; c++) d[c.ToString()] = (c, false);
        for (int f = 1; f <= 24; f++) d[$"f{f}"] = ((ushort)(0x70 + f - 1), false);
        return d;
    }

    /// <summary>Aprieta el atajo. Devuelve null si salió bien, o el motivo si no.</summary>
    public static string? Apretar(IReadOnlyList<string> teclas)
    {
        if (teclas.Count == 0 || teclas.Count > 6) return "Atajo vacío o demasiado largo";
        var codigos = new List<(ushort vk, bool ext)>();
        foreach (var t in teclas)
        {
            if (!Nombres.TryGetValue(t.Trim(), out var c)) return $"No conozco la tecla «{t}»";
            codigos.Add(c);
        }
        var entradas = new List<INPUT>();
        foreach (var (vk, ext) in codigos) entradas.Add(Tecla(vk, ext, arriba: false));
        for (int i = codigos.Count - 1; i >= 0; i--) entradas.Add(Tecla(codigos[i].vk, codigos[i].ext, arriba: true));
        var enviadas = SendInput((uint)entradas.Count, entradas.ToArray(), Marshal.SizeOf<INPUT>());
        return enviadas == entradas.Count ? null : "Windows no dejó mandar las teclas (¿una ventana de administrador al frente?)";
    }

    static INPUT Tecla(ushort vk, bool ext, bool arriba) => new()
    {
        type = INPUT_KEYBOARD,
        u = new UNION { ki = new KEYBDINPUT { wVk = vk, dwFlags = (ext ? KEYEVENTF_EXTENDEDKEY : 0) | (arriba ? KEYEVENTF_KEYUP : 0) } },
    };
}
