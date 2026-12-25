import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'io.github.luisnajm26creator.mirador',
  appName: 'Mirador',
  webDir: 'dist',
  backgroundColor: '#e7e9ee',
  server: {
    // Con "https" (lo normal en Capacitor) la WebView bloquea ws:// por contenido mixto.
    // Comprobado en la fase 0: con "http" la tablet habla con la PC por USB y Wi-Fi.
    androidScheme: 'http',
    cleartext: true,
  },
  android: {
    // sin servicios de Google: funciona igual en Huawei
    captureInput: false,
    // la depuración (scripts/cdp.mjs) queda como la trae Capacitor: solo en la app de prueba
  },
  plugins: {
    // la pantalla completa la maneja MainActivity
    SystemBars: { insetsHandling: 'disable' },
  },
}

export default config
