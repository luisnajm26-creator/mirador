/**
 * Política de seguridad del contenido (CSP): de dónde puede venir lo que carga el panel.
 * Va como <meta> en la página compilada (vite.config.ts), así que llega también a Android.
 *
 * `connect-src`: el panel solo habla con el agente de Mirador, en su puerto: en localhost (USB con
 * `adb reverse`, o el navegador de la misma PC) o en la IP de la PC en la red local (Wi-Fi).
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "connect-src 'self' ws://localhost:47200 ws://127.0.0.1:47200 ws://*:47200",
  "object-src 'none'",
  "base-uri 'self'",
].join('; ')
