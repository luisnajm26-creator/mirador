# Deja que la tablet entre al agente por Wi-Fi (necesita administrador).
# - Quita las reglas que BLOQUEAN a ese programa (Windows las crea si su ventana de permiso se
#   cierra sin aceptar, o en redes «Públicas»).
# - Crea «Mirador (tablet por Wi-Fi)»: solo el puerto TCP 47200, solo desde la red local
#   (LocalSubnet), solo ese programa. Además el agente exige la firma del vínculo.
# - Y «Mirador (búsqueda en la red)»: el mismo puerto por UDP, para que la tablet encuentre la PC.
# Uso: powershell -ExecutionPolicy Bypass -File scripts\firewall-wifi.ps1 -Programa <ruta de electron.exe o Mirador.exe>
param([Parameter(Mandatory = $true)][string]$Programa)
$ErrorActionPreference = 'Stop'
$nombre = 'Mirador (tablet por Wi-Fi)'

Get-NetFirewallApplicationFilter -Program $Programa -ErrorAction SilentlyContinue |
  Get-NetFirewallRule |
  Where-Object { $_.Action -eq 'Block' -and $_.Direction -eq 'Inbound' } |
  Remove-NetFirewallRule

Remove-NetFirewallRule -DisplayName $nombre -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName $nombre -Direction Inbound -Action Allow -Protocol TCP -LocalPort 47200 `
  -Program $Programa -RemoteAddress LocalSubnet -Profile Any | Out-Null

# sin acentos: PowerShell 5.1 lee este archivo como ANSI y los rompería en el nombre de la regla
$busqueda = 'Mirador (busqueda en la red)'
Remove-NetFirewallRule -DisplayName $busqueda -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName $busqueda -Direction Inbound -Action Allow -Protocol UDP -LocalPort 47200 `
  -Program $Programa -RemoteAddress LocalSubnet -Profile Any | Out-Null
