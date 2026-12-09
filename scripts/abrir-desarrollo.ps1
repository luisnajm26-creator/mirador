# Abre (o reinicia) la versión en desarrollo de Mirador sin terminal: es lo que hace el acceso
# directo «Mirador (desarrollo)» del escritorio (lo crea scripts/acceso-directo.ps1).
#
# 1. Cierra la versión instalada y la de desarrollo si ya estaba abierta: las dos usan la misma
#    carpeta de datos (%APPDATA%\Mirador) y solo puede haber una (requestSingleInstanceLock).
# 2. Compila solo lo que cambió: el agente (si agente/ o shared/ son más nuevos que dist-agente) y el
#    panel (si panel/ o shared/ son más nuevos que dist; lo usan el editor del deck y el navegador).
#    El ayudante y los sensores no: se compilan aparte al cambiarlos (npm run ayudante / sensores).
# 3. Abre Electron sin ventana de consola.
#
# Los textos que se ven van sin acentos: PowerShell 5.1 lee este archivo como ANSI.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$titulo = 'Mirador (desarrollo)'
function Avisar([string]$texto) {
  [void][System.Windows.Forms.MessageBox]::Show($texto, $titulo, 'OK', 'Warning')
}

# dos clics seguidos no deben compilar dos veces a la vez
$candado = New-Object System.Threading.Mutex($false, 'Local\MiradorAbrirDesarrollo')
if (-not $candado.WaitOne(0)) { exit }

$repo = Split-Path $PSScriptRoot -Parent
Set-Location $repo
$electron = Join-Path $repo 'node_modules\electron\dist\electron.exe'
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node -or -not (Test-Path $electron)) {
  Avisar "No encontre Node o Electron. Abre una terminal en $repo y corre: npm install"
  exit 1
}

# 1. cerrar las que estuvieran abiertas
# (el ayudante también: el agente nuevo abre el suyo; los sensores con administrador no se pueden
# cerrar desde aquí, pero no hace falta: se conectan solos al agente nuevo)
foreach ($p in @(Get-Process Mirador, MiradorAyudante -ErrorAction SilentlyContinue) +
               @(Get-Process electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $electron })) {
  try { Stop-Process $p -Force } catch { }
}

# 2. compilar lo que cambio
function HayCambios([string[]]$origen, [string]$destino) {
  if (-not (Test-Path $destino)) { return $true }
  $hora = (Get-Item $destino).LastWriteTimeUtc
  foreach ($o in $origen) {
    $nuevo = Get-ChildItem $o -Recurse -File -ErrorAction SilentlyContinue |
      Where-Object { $_.LastWriteTimeUtc -gt $hora } | Select-Object -First 1
    if ($nuevo) { return $true }
  }
  return $false
}
$pasos = @()
if (HayCambios @('agente', 'shared') 'dist-agente\agente\main.js') {
  $pasos += , @('el agente', @('node_modules\typescript\bin\tsc', '-p', 'agente\tsconfig.json'))
}
if (HayCambios @('panel', 'shared') 'dist\index.html') {
  $pasos += , @('el panel', @('node_modules\vite\bin\vite.js', 'build'))
}

# Un ícono propio en la bandeja mientras trabaja: sin él, el doble clic no muestra nada (y el
# ícono de Mirador en desarrollo suele quedar escondido en la flecha de la bandeja).
$carpeta = Join-Path $env:LOCALAPPDATA 'Mirador-desarrollo'
New-Item -ItemType Directory -Force $carpeta | Out-Null
$ico = Join-Path $carpeta 'icono.ico'
$aviso = New-Object System.Windows.Forms.NotifyIcon
$aviso.Icon = if (Test-Path $ico) { New-Object System.Drawing.Icon $ico } else { [System.Drawing.Icon]::ExtractAssociatedIcon($electron) }
$aviso.Text = 'Mirador: abriendo...'
$aviso.Visible = $true
try {
  if ($pasos.Count -gt 0) {
    $aviso.Text = 'Mirador: compilando...'
    $aviso.ShowBalloonTip(3000, $titulo, 'Compilando los cambios, un momento...', 'Info')
    foreach ($paso in $pasos) {
      # con «Stop», el primer aviso que el compilador escriba en stderr cortaría todo
      $ErrorActionPreference = 'Continue'
      $salida = & $node @($paso[1]) 2>&1 | Out-String
      $ErrorActionPreference = 'Stop'
      if ($LASTEXITCODE -ne 0) {
        $corto = if ($salida.Length -gt 1500) { $salida.Substring($salida.Length - 1500) } else { $salida }
        Avisar "No se pudo compilar $($paso[0]):`n`n$corto"
        exit 1
      }
    }
  }

  # 3. abrir. Sin terminal no hay dónde ver lo que escribe el agente: va a un archivo
  # (%LOCALAPPDATA%\Mirador-desarrollo\agente.log), que se reemplaza en cada apertura.
  $log = Join-Path $carpeta 'agente.log'
  $errores = Join-Path $carpeta 'agente-errores.log'
  # sin -WindowStyle Hidden: Electron no abre consola, y Windows le aplicaba ese "oculto" a la primera
  # ventana que mostraba (la pregunta de vincular la tablet quedaba invisible y sin respuesta)
  Start-Process $electron -ArgumentList "`"$repo`"" -WorkingDirectory $repo `
    -RedirectStandardOutput $log -RedirectStandardError $errores

  # listo cuando el agente responde en su puerto (o, a los 30 s, se avisa con lo que escribió)
  $listo = $false
  for ($i = 0; $i -lt 60 -and -not $listo; $i++) {
    Start-Sleep -Milliseconds 500
    try {
      $listo = (Invoke-WebRequest 'http://127.0.0.1:47200/' -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200
    } catch { }
  }
  if ($listo) {
    $aviso.ShowBalloonTip(4000, $titulo, 'Mirador esta abierto. La tablet se conecta sola en unos segundos.', 'Info')
    Start-Sleep 5
  } else {
    $texto = ((Get-Content $errores -Tail 15 -ErrorAction SilentlyContinue) + (Get-Content $log -Tail 5 -ErrorAction SilentlyContinue)) -join "`n"
    Avisar "Mirador no respondio en 30 s. Lo ultimo que escribio:`n`n$texto"
  }
} finally {
  $aviso.Visible = $false
  $aviso.Dispose()
}
