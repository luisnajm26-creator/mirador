using Windows.UI.Notifications;
using Windows.UI.Notifications.Management;

namespace Mirador.Ayudante;

/// <summary>
/// Las notificaciones de Windows (las del centro de actividades). Comprobado en la fase 0: una app
/// sin paquete puede leerlas con UserNotificationListener. El aviso de «llegó una nueva» sí pide
/// paquete, así que se revisa cada 1,5 s y solo se avisa al agente si algo cambió.
/// Cada app manda su ícono una sola vez. Descartar aquí también las quita de Windows.
/// </summary>
public sealed class Notificaciones(Salida salida)
{
    UserNotificationListener? oyente;
    string ultimaHuella = "";
    readonly HashSet<string> iconosMandados = [];

    public async Task IniciarAsync()
    {
        try
        {
            oyente = UserNotificationListener.Current;
            var permiso = await oyente.RequestAccessAsync();
            if (permiso != UserNotificationListenerAccessStatus.Allowed)
            {
                salida.Enviar(new { tipo = "notificaciones", permitido = false, lista = Array.Empty<object>() });
                return;
            }
        }
        catch (Exception e)
        {
            Console.Error.WriteLine($"notificaciones: {e.Message}");
            return;
        }
        _ = Task.Run(async () =>
        {
            while (true)
            {
                await Revisar();
                await Task.Delay(1500);
            }
        });
    }

    async Task Revisar()
    {
        try
        {
            var lista = await oyente!.GetNotificationsAsync(NotificationKinds.Toast);
            var datos = new List<object>();
            foreach (var n in lista.OrderByDescending(n => n.CreationTime))
            {
                // cada una por separado: si una no se puede leer, las demás igual llegan (antes una
                // sola mala dejaba a la tablet sin ninguna)
                try
                {
                    var info = AppDe(n);
                    var app = info?.AppUserModelId ?? info?.Id ?? "desconocida";
                    var nombre = NombreDe(info) ?? "Otra app";
                    var textos = n.Notification?.Visual?.GetBinding(KnownNotificationBindings.ToastGeneric)?.GetTextElements()
                        .Select(t => t.Text).Where(t => !string.IsNullOrWhiteSpace(t)).ToList() ?? [];
                    datos.Add(new
                    {
                        id = n.Id,
                        app,
                        nombre,
                        titulo = textos.FirstOrDefault() ?? "",
                        texto = string.Join("\n", textos.Skip(1)),
                        hora = n.CreationTime.ToUnixTimeMilliseconds(),
                    });
                    if (iconosMandados.Add(app)) _ = MandarIcono(app, info);
                }
                catch (Exception e)
                {
                    Console.Error.WriteLine($"notificaciones: no se pudo leer una ({e.Message})");
                }
            }
            // solo se avisa si cambió algo (ids y textos)
            var huella = System.Text.Json.JsonSerializer.Serialize(datos);
            if (huella == ultimaHuella) return;
            ultimaHuella = huella;
            salida.Enviar(new { tipo = "notificaciones", permitido = true, lista = datos });
        }
        catch (Exception e)
        {
            Console.Error.WriteLine($"notificaciones: {e.Message}");
        }
    }

    /// <summary>
    /// De qué app es. Si la app no está registrada en Windows (una app de escritorio sin acceso
    /// directo, como Mirador en desarrollo), solo pedir `AppInfo` lanza NotImplementedException.
    /// </summary>
    static Windows.ApplicationModel.AppInfo? AppDe(UserNotification n)
    {
        try
        {
            return n.AppInfo;
        }
        catch
        {
            return null;
        }
    }

    static string? NombreDe(Windows.ApplicationModel.AppInfo? info)
    {
        try
        {
            return info?.DisplayInfo?.DisplayName;
        }
        catch
        {
            return null;
        }
    }

    /// <summary>El logo de la app (64 px), si Windows lo tiene.</summary>
    async Task MandarIcono(string app, Windows.ApplicationModel.AppInfo? info)
    {
        try
        {
            if (info?.DisplayInfo == null) return;
            var referencia = info.DisplayInfo.GetLogo(new Windows.Foundation.Size(64, 64));
            using var flujo = await referencia.OpenReadAsync();
            var bytes = new byte[flujo.Size];
            using (var lector = new Windows.Storage.Streams.DataReader(flujo))
            {
                await lector.LoadAsync((uint)flujo.Size);
                lector.ReadBytes(bytes);
            }
            if (bytes.Length == 0) return;
            var mime = bytes.Length > 3 && bytes[0] == 0x89 && bytes[1] == 0x50 ? "image/png" : "image/jpeg";
            salida.Enviar(new { tipo = "iconoApp", app, icono = $"data:{mime};base64,{Convert.ToBase64String(bytes)}" });
        }
        catch
        {
            // apps de escritorio sin logo: la tablet usa la inicial del nombre
        }
    }

    /// <summary>
    /// Quita una notificación (o todas, con id null) también del centro de actividades.
    /// «Todas» va una por una: ClearNotifications no borraba nada desde una app sin paquete, y
    /// RemoveNotification (la de una sola) sí funciona.
    /// </summary>
    public async Task<string?> DescartarAsync(uint? id)
    {
        if (oyente == null) return "Sin permiso para las notificaciones";
        string? error = null;
        try
        {
            if (id is uint uno) oyente.RemoveNotification(uno);
            else
                foreach (var n in await oyente.GetNotificationsAsync(NotificationKinds.Toast))
                {
                    try { oyente.RemoveNotification(n.Id); }
                    catch (Exception e) { error ??= e.Message; }
                }
        }
        catch (Exception e)
        {
            error = e.Message;
        }
        await Revisar();
        return error;
    }
}
