# Lets devices on the same private network reach PadLink, and nothing else. Needs administrator rights.
param([Parameter(Mandatory)][string]$Node, [int]$Port = 47820)
$ErrorActionPreference = 'Stop'
try {
  Get-NetFirewallRule -DisplayName 'PadLink Wi-Fi' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  New-NetFirewallRule -DisplayName 'PadLink Wi-Fi' -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -Program $Node -Profile Private -RemoteAddress LocalSubnet | Out-Null
} catch { exit 1 }
