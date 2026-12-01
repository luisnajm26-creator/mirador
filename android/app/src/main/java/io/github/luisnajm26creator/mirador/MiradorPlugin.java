package io.github.luisnajm26creator.mirador;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;

/**
 * Lo que la página no puede hacer sola. Por ahora: buscar PCs con Mirador en la red (UDP),
 * igual que syncDiscover de Mitzi.
 */
@CapacitorPlugin(name = "Mirador")
public class MiradorPlugin extends Plugin {

    /**
     * Pregunta «MIRADOR?» a toda la red (un mensaje UDP de difusión) y junta las respuestas
     * durante 1,5 s. Cada PC responde «MIRADOR!» con su id, su nombre y su puerto; la IP sale
     * del paquete. Así la tablet encuentra la PC para vincularse o si cambió de IP.
     */
    @PluginMethod
    public void buscar(PluginCall call) {
        int puerto = call.getInt("puerto", 47200);
        new Thread(() -> {
            JSArray encontradas = new JSArray();
            try (DatagramSocket socket = new DatagramSocket()) {
                socket.setBroadcast(true);
                socket.setSoTimeout(300);
                byte[] pregunta = "MIRADOR?".getBytes(StandardCharsets.UTF_8);
                socket.send(new DatagramPacket(pregunta, pregunta.length, InetAddress.getByName("255.255.255.255"), puerto));
                long hasta = System.currentTimeMillis() + 1500;
                byte[] buffer = new byte[1024];
                while (System.currentTimeMillis() < hasta) {
                    DatagramPacket paquete = new DatagramPacket(buffer, buffer.length);
                    try {
                        socket.receive(paquete);
                    } catch (SocketTimeoutException e) {
                        continue;
                    }
                    String texto = new String(paquete.getData(), 0, paquete.getLength(), StandardCharsets.UTF_8);
                    if (!texto.startsWith("MIRADOR!")) continue;
                    JSObject datos = new JSObject(texto.substring(8));
                    JSObject pc = new JSObject();
                    pc.put("host", paquete.getAddress().getHostAddress());
                    pc.put("puerto", datos.getInt("puerto"));
                    pc.put("id", datos.getString("id"));
                    pc.put("nombre", datos.getString("nombre"));
                    encontradas.put(pc);
                }
            } catch (Exception e) {
                // sin red o sin permiso: se devuelve lo que se haya encontrado
            }
            JSObject resultado = new JSObject();
            resultado.put("pcs", encontradas);
            call.resolve(resultado);
        }).start();
    }
}
