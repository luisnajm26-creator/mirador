/**
 * La ventana «Vincular una tablet»: el código en grande, su QR, las IPs de la PC y cuánto le
 * queda (10 minutos). Es una página fija armada aquí (sin puente: no puede hacer nada en la PC).
 */
import { BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import qrcode from 'qrcode-generator'
import { formatoCodigo } from '../shared/protocolo.js'

const estilos = `
  :root { --tinta:#1b1e25; --tinta-2:#5a606d; --tinta-3:#8c919c; --acento:#3a7afe; --verde:#22b07d; --rojo:#ef4d5a;
          --fondo:radial-gradient(120% 90% at 30% 15%,#fbfcfd 0%,#eceef2 45%,#dde1e7 100%); --tarjeta:rgba(255,255,255,.8); --qr:#1b1e25 }
  @media (prefers-color-scheme: dark) { :root { --tinta:#eef0f5; --tinta-2:#a3a9b6; --tinta-3:#6f7684; --acento:#5b8fff;
          --fondo:radial-gradient(120% 90% at 30% 15%,#2a2f3a 0%,#181b22 50%,#0e1015 100%); --tarjeta:rgba(30,34,43,.7) } }
  * { box-sizing: border-box }
  html, body { margin:0; height:100%; background:var(--fondo); color:var(--tinta); font-family:'Segoe UI Variable','Segoe UI',system-ui,sans-serif; user-select:none }
  main { height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:16px; padding:24px; text-align:center }
  .etiqueta { font-size:11px; font-weight:800; letter-spacing:.16em; text-transform:uppercase; color:var(--tinta-2) }
  .codigo { font-size:46px; font-weight:300; letter-spacing:.06em; font-variant-numeric:tabular-nums }
  .qr { padding:14px; border-radius:22px; background:#fff; box-shadow:0 10px 30px rgba(20,24,36,.15) }
  .qr svg { display:block; width:220px; height:220px }
  p { margin:0; max-width:360px; font-size:13.5px; font-weight:600; line-height:1.5; color:var(--tinta-2) }
  .ips { font-size:13px; color:var(--tinta-3) }
  .tiempo { font-size:13px; font-weight:700; color:var(--tinta-3) }
  .listo { font-size:64px; color:var(--verde) }
  h1 { margin:0; font-size:24px }
  @keyframes entrar { from { opacity:0; transform:translateY(12px) } } main > * { animation: entrar .6s cubic-bezier(.2,.8,.2,1) both }
`

const pagina = (cuerpo: string, script = '') =>
  `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Mirador · Vincular</title><style>${estilos}</style></head><body><main>${cuerpo}</main>${script ? `<script>${script}</script>` : ''}</body></html>`

const cargar = (v: BrowserWindow, html: string) => v.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)

export function crearVentanaVincular(raiz: string) {
  let ventana: BrowserWindow | null = null
  const abrir = () => {
    if (ventana) return ventana
    ventana = new BrowserWindow({
      width: 460,
      height: 640,
      resizable: false,
      title: 'Mirador · Vincular una tablet',
      icon: path.join(raiz, 'resources', 'icono.png'),
      autoHideMenuBar: true,
      backgroundColor: '#e7e9ee',
      webPreferences: { sandbox: true, contextIsolation: true },
    })
    ventana.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    ventana.on('closed', () => (ventana = null))
    return ventana
  }

  return {
    /** Muestra el código y su QR. `alCerrar` corre si la persona cierra la ventana antes. */
    mostrar(codigo: string, textoDelQr: string, direcciones: string[], hasta: number, alCerrar: () => void) {
      const qr = qrcode(0, 'M')
      qr.addData(textoDelQr)
      qr.make()
      const v = abrir()
      v.once('closed', alCerrar)
      void cargar(
        v,
        pagina(
          `<div class="etiqueta">Vincular una tablet</div>
           <div class="codigo">${formatoCodigo(codigo)}</div>
           <div class="qr">${qr.createSvgTag({ cellSize: 6, margin: 0, scalable: true })}</div>
           <p>En la tablet, en Mirador: «Vincular por Wi-Fi». Elige esta PC y escribe el código, o escanea el QR.</p>
           <div class="ips">Esta PC: ${direcciones.join(' · ')}</div>
           <div class="tiempo" id="t"></div>`,
          // la cuenta regresiva (solo muestra; quien decide que venció es el agente)
          `const hasta=${hasta};const t=document.getElementById('t');
           const tic=()=>{const s=Math.max(0,Math.round((hasta-Date.now())/1000));t.textContent='El código vale '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0');if(s>0)setTimeout(tic,1000)};tic();`,
        ),
      )
      v.show()
      v.focus()
      // para revisar la ventana sin mirarla (desarrollo): MIRADOR_CAPTURA=<archivo.png>
      const captura = process.env.MIRADOR_CAPTURA
      if (captura)
        v.webContents.once('did-finish-load', () =>
          setTimeout(async () => !v.isDestroyed() && fs.writeFileSync(captura, (await v.webContents.capturePage()).toPNG()), 1500),
        )
    },
    /** Salió bien: se dice quién quedó vinculado y la ventana se cierra sola. */
    exito(nombre: string) {
      if (!ventana) return
      const v = ventana
      v.removeAllListeners('closed')
      v.on('closed', () => (ventana = null))
      void cargar(v, pagina(`<div class="listo">✓</div><h1>${nombre.replace(/[<&>]/g, '')} quedó vinculada</h1><p>Ya puede conectarse por Wi-Fi, sin cable.</p>`))
      setTimeout(() => v.isDestroyed() || v.close(), 3500)
    },
    /** El código dejó de valer (tiempo o demasiados intentos). */
    vencido(motivo: string) {
      if (!ventana) return
      const v = ventana
      v.removeAllListeners('closed')
      v.on('closed', () => (ventana = null))
      void cargar(v, pagina(`<h1>El código ya no vale</h1><p>${motivo}</p><p>Para intentarlo otra vez: ícono de Mirador → «Vincular una tablet por Wi-Fi…»</p>`))
    },
  }
}
