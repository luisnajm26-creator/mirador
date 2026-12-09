# Crea en el escritorio el acceso directo «Mirador (desarrollo)», que corre abrir-desarrollo.ps1
# sin terminal. Se corre una sola vez: powershell -File scripts\acceso-directo.ps1
# Con -Inicio lo pone también en la carpeta de inicio de Windows (se abre al prender la PC).
param([switch]$Inicio)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$repo = Split-Path $PSScriptRoot -Parent
$carpeta = Join-Path $env:LOCALAPPDATA 'Mirador-desarrollo'
New-Item -ItemType Directory -Force $carpeta | Out-Null

# El ícono: Windows quiere .ico. Un .ico puede llevar dentro un PNG tal cual (desde Vista), así que
# basta reducir resources/icono.png a 256 px y ponerle la cabecera de 22 bytes.
$ico = Join-Path $carpeta 'icono.ico'
$original = [System.Drawing.Image]::FromFile((Join-Path $repo 'resources\icono.png'))
$chico = New-Object System.Drawing.Bitmap 256, 256
$g = [System.Drawing.Graphics]::FromImage($chico)
$g.InterpolationMode = 'HighQualityBicubic'
$g.DrawImage($original, 0, 0, 256, 256)
$g.Dispose(); $original.Dispose()
$png = New-Object System.IO.MemoryStream
$chico.Save($png, [System.Drawing.Imaging.ImageFormat]::Png); $chico.Dispose()
$datos = $png.ToArray()
$f = New-Object System.IO.BinaryWriter([System.IO.File]::Create($ico))
$f.Write([UInt16]0); $f.Write([UInt16]1); $f.Write([UInt16]1)          # cabecera: es ícono, 1 imagen
$f.Write([byte]0); $f.Write([byte]0); $f.Write([byte]0); $f.Write([byte]0) # 0 = 256 px, sin paleta
$f.Write([UInt16]1); $f.Write([UInt16]32)                              # planos, bits por píxel
$f.Write([UInt32]$datos.Length); $f.Write([UInt32]22)                  # tamaño y dónde empieza
$f.Write($datos); $f.Close()

$shell = New-Object -ComObject WScript.Shell
$destinos = @([Environment]::GetFolderPath('Desktop'))
if ($Inicio) { $destinos += [Environment]::GetFolderPath('Startup') }
foreach ($d in $destinos) {
  $lnk = $shell.CreateShortcut((Join-Path $d 'Mirador (desarrollo).lnk'))
  $lnk.TargetPath = Join-Path $PSHOME 'powershell.exe'
  $lnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$repo\scripts\abrir-desarrollo.ps1`""
  $lnk.WorkingDirectory = $repo
  $lnk.WindowStyle = 7 # minimizada: así no se ve ni el parpadeo de la consola
  $lnk.IconLocation = "$ico,0"
  $lnk.Description = 'Abre (o reinicia) Mirador en desarrollo, compilando lo que haya cambiado'
  $lnk.Save()
  "Listo: $($lnk.FullName)"
}
