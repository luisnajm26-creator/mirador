# Crea o quita la tarea programada «Mirador Sensores», que corre el programa de sensores con
# administrador al iniciar sesión (sin eso, Windows no deja leer la temperatura de la CPU).
# La corre el agente con permiso de administrador (aparece la ventana de Windows una vez).
#   -Accion activar -Exe <ruta de MiradorSensores.exe>
#   -Accion desactivar
param(
  [Parameter(Mandatory = $true)][ValidateSet('activar', 'desactivar')][string]$Accion,
  [string]$Exe
)
$ErrorActionPreference = 'Stop'
$nombre = 'Mirador Sensores'
$usuario = "$env:USERDOMAIN\$env:USERNAME"

if ($Accion -eq 'desactivar') {
  Stop-ScheduledTask -TaskName $nombre -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $nombre -Confirm:$false -ErrorAction SilentlyContinue
  Get-Process MiradorSensores -ErrorAction SilentlyContinue | Stop-Process -Force
  exit 0
}

if (-not (Test-Path $Exe)) { throw "No existe $Exe" }
$accionTarea = New-ScheduledTaskAction -Execute $Exe
$alIniciar = New-ScheduledTaskTrigger -AtLogOn -User $usuario
# sin límite de tiempo (por defecto Windows la detendría a las 72 h) y también con batería
$ajustes = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
$quien = New-ScheduledTaskPrincipal -UserId $usuario -LogonType Interactive -RunLevel Highest
Register-ScheduledTask -TaskName $nombre -Action $accionTarea -Trigger $alIniciar -Settings $ajustes -Principal $quien -Force | Out-Null
Start-ScheduledTask -TaskName $nombre
