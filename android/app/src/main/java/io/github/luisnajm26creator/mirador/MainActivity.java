package io.github.luisnajm26creator.mirador;

import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/**
 * Mirador en la tablet: un panel que se queda a la vista.
 * - Pantalla siempre encendida mientras la app está al frente.
 * - Pantalla completa: sin barra de notificaciones ni de navegación (deslizando aparecen un momento).
 * - Pide la frecuencia más alta (120 Hz en la MatePad). Huawei la da mientras se toca la pantalla
 *   y baja a 60 Hz a los ~2 s sin tocarla (medido en la fase 0, ver docs/decisiones.md).
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MiradorPlugin.class);
        super.onCreate(savedInstanceState);
        Window ventana = getWindow();
        ventana.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowCompat.setDecorFitsSystemWindows(ventana, false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams atributos = ventana.getAttributes();
            atributos.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            ventana.setAttributes(atributos);
        }
        pedirFrecuenciaAlta();
        ocultarBarras();
        hacerSitioAlTeclado();
    }

    /** A pantalla completa Android no encoge la app cuando sale el teclado: sin esto tapa lo que escribes. */
    private void hacerSitioAlTeclado() {
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(android.R.id.content), (vista, margenes) -> {
            vista.setPadding(0, 0, 0, margenes.getInsets(WindowInsetsCompat.Type.ime()).bottom);
            return margenes;
        });
    }

    /** Igual que setHighRefresh de Mitzi: el modo de mayor frecuencia con el mismo tamaño. */
    @SuppressWarnings("deprecation")
    private void pedirFrecuenciaAlta() {
        Display pantalla = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? getDisplay() : getWindowManager().getDefaultDisplay();
        if (pantalla == null) return;
        Display.Mode actual = pantalla.getMode();
        Display.Mode mejor = actual;
        for (Display.Mode m : pantalla.getSupportedModes()) {
            boolean mismoTamano = m.getPhysicalWidth() == actual.getPhysicalWidth() && m.getPhysicalHeight() == actual.getPhysicalHeight();
            if (mismoTamano && m.getRefreshRate() > mejor.getRefreshRate()) mejor = m;
        }
        WindowManager.LayoutParams p = getWindow().getAttributes();
        // el modo y la frecuencia: algunos Huawei solo respetan uno de los dos
        p.preferredDisplayModeId = mejor.getModeId();
        p.preferredRefreshRate = mejor.getRefreshRate();
        getWindow().setAttributes(p);
    }

    private void ocultarBarras() {
        WindowInsetsControllerCompat barras = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        barras.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        barras.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        // al volver de otra app o de un diálogo del sistema, Android vuelve a mostrar las barras
        if (hasFocus) ocultarBarras();
    }
}
