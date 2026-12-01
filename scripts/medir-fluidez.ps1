# Mide la fluidez del panel en la tablet con `dumpsys gfxinfo` (cuadros dibujados, tardíos y
# percentiles). Dos escenas: quieta 5 s y deslizando entre páginas.
# Uso: powershell -File scripts\medir-fluidez.ps1 [-Serie <serie de adb o ip:5555>]
param([string]$Serie = '')
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
$app = 'io.github.luisnajm26creator.mirador'
$s = if ($Serie) { @('-s', $Serie) } else { @() }
function Medir([string]$nombre, [scriptblock]$accion) {
  & $adb @s shell dumpsys gfxinfo $app reset | Out-Null
  & $accion
  $datos = & $adb @s shell dumpsys gfxinfo $app
  $linea = { param($patron) (($datos | Select-String -Pattern $patron | Select-Object -First 1).Line -replace '^\s*[^:]+:\s*', '').Trim() }
  '{0,-10} cuadros {1,5} · tardíos {2,-14} · 50% {3,-5} · 90% {4,-5} · 99% {5}' -f $nombre, (& $linea 'Total frames'), (& $linea '^Janky frames:'), (& $linea '50th percentile'), (& $linea '90th percentile'), (& $linea '99th percentile')
}
Medir 'quieta' { Start-Sleep -Seconds 5 }
Medir 'deslizando' {
  for ($i = 0; $i -lt 3; $i++) {
    & $adb @s shell input swipe 1800 700 500 720 220; Start-Sleep -Milliseconds 900
    & $adb @s shell input swipe 500 700 1800 720 220; Start-Sleep -Milliseconds 900
  }
}
