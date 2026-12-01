# Mirador

Convierte una tablet en un panel junto a tu PC: monitoreo del sistema, música, un deck de botones al estilo Stream Deck y notificaciones, todo en un solo lugar, con animaciones fluidas (hasta 120 Hz) y un diseño suave de tarjetas sobre una tela en movimiento.

> **En desarrollo.** Hoy muestra en la tablet (conectada por USB) el procesador, la gráfica, la memoria, la red, los discos y las temperaturas de la PC, la música que suena (portada, controles, espectro estéreo, espectrograma y sonoridad) un deck de botones que armas en la PC (abrir programas y webs, atajos de teclado, volumen, micrófono y comandos) y las notificaciones de Windows, con aviso emergente. Funciona por USB o por Wi-Fi (vinculado por cable y cifrado). Lo que sigue: una sección para seguir el trabajo de asistentes de IA.

## Cómo funciona

- **Agente** (Windows): una app pequeña en la bandeja que lee los datos de la PC y se los manda al panel.
- **Panel** (Android, o cualquier navegador de la misma PC): la pantalla que ves en la tablet.

Por USB, el agente conecta la tablet sola con `adb reverse` (hace falta tener activada la depuración USB). El Wi-Fi, con vínculo por código y cifrado, llega en una versión próxima.

## Probarlo

Requisitos: Node 24, Windows 11, Java 21 y el Android SDK (para compilar el APK).

```
npm install
npm run agente                  # abre el agente en la bandeja
npm run android -- --install    # compila e instala el panel en la tablet conectada por USB
```

Para diseñar sin la PC: `npm run dev` y abre http://localhost:5173 (sin agente, usa datos inventados).

## Créditos

- Hecho con ayuda de Claude (Anthropic): el autor define la idea, el diseño y las pruebas.
- La idea visual se inspira en el fondo «Cosmo Media Player» de cosmolabs; no usa nada de su código ni de sus imágenes.
- Letras Nunito y Outfit (SIL Open Font License), React, Vite, Electron, Capacitor, ws, systeminformation y zustand (MIT).
- LibreHardwareMonitorLib (MPL-2.0) para los sensores y NAudio (MIT) para el audio.

## Licencia

MIT. Ver [LICENSE](LICENSE).
