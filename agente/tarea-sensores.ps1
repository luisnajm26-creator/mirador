# Crea o quita la tarea programada «Mirador Sensores», que corre el programa de sensores con
# administrador al iniciar sesión (sin eso, Windows no deja leer la temperatura de la CPU).
# La corre el agente con permiso de administrador (aparece la ventana de Windows una vez).
#   -Accion activar -Exe <ruta de MiradorSensores.exe>
#   -Accion desactivar
#
# La tarea no corre el .exe de -Exe sino una copia en Program Files: la carpeta de Mirador (el repo
# o %LOCALAPPDATA%\Programs) la puede cambiar cualquier programa de tu usuario, y si la tarea
# corriera de ahí, ese programa podría poner su propio .exe y volverse administrador sin la ventana
# de permiso. En Program Files solo escribe un administrador.
# Textos sin acentos: PowerShell 5.1 lee este archivo como ANSI.
param(
  [Parameter(Mandatory = $true)][ValidateSet('activar', 'desactivar')][string]$Accion,
  [string]$Exe
)
$ErrorActionPreference = 'Stop'
$nombre = 'Mirador Sensores'
$usuario = "$env:USERDOMAIN\$env:USERNAME"
$copia = Join-Path $env:ProgramFiles 'Mirador\sensores'

# en los dos casos: parar la que corre (tiene tomados los archivos de la copia)
Stop-ScheduledTask -TaskName $nombre -ErrorAction SilentlyContinue
Get-Process MiradorSensores -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Milliseconds 500
if (Test-Path $copia) { Remove-Item $copia -Recurse -Force }

if ($Accion -eq 'desactivar') {
  Unregister-ScheduledTask -TaskName $nombre -Confirm:$false -ErrorAction SilentlyContinue
  # la carpeta Mirador de Program Files, solo si quedó vacía
  $padre = Split-Path $copia -Parent
  if ((Test-Path $padre) -and -not (Get-ChildItem $padre -Force)) { Remove-Item $padre -Force }
  exit 0
}

if (-not (Test-Path $Exe)) { throw "No existe $Exe" }
$origen = Split-Path $Exe -Parent
New-Item -ItemType Directory -Force $copia | Out-Null
Copy-Item (Join-Path $origen '*') $copia -Recurse -Force
# no se copia la señal de salida si quedó una vieja
Remove-Item (Join-Path $copia 'salir-sensores') -ErrorAction SilentlyContinue

# --origen: ahí deja el instalador su señal «salir-sensores», y si ya no está el programa (Mirador
# desinstalado) la copia se cierra sola (ver sensores/Program.cs)
$accionTarea = New-ScheduledTaskAction -Execute (Join-Path $copia (Split-Path $Exe -Leaf)) -Argument "--origen `"$origen`""
$alIniciar = New-ScheduledTaskTrigger -AtLogOn -User $usuario
# sin límite de tiempo (por defecto Windows la detendría a las 72 h) y también con batería
$ajustes = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
$quien = New-ScheduledTaskPrincipal -UserId $usuario -LogonType Interactive -RunLevel Highest
Register-ScheduledTask -TaskName $nombre -Action $accionTarea -Trigger $alIniciar -Settings $ajustes -Principal $quien -Force | Out-Null
Start-ScheduledTask -TaskName $nombre
