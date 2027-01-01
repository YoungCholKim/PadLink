# Checks shared by setup, check and uninstall.
function Get-NodeOk { try { $v = (& node --version) 2>$null; return [int]($v -replace '^v(\d+).*', '$1') -ge 20 } catch { return $false } }
# iTunes from Apple runs a service; the Microsoft Store version only opens the same local port
function Get-AppleOk {
  if ((Get-Service 'Apple Mobile Device Service' -ErrorAction SilentlyContinue).Status -eq 'Running') { return $true }
  $c = New-Object Net.Sockets.TcpClient; try { return $c.ConnectAsync('127.0.0.1', 27015).Wait(1500) } catch { return $false } finally { $c.Close() }
}
function Get-VddDevice { Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.HardwareID -contains 'Root\MttVDD' } }
# turned off while nobody uses it is normal (code 22)
function Get-VddOk { $d = Get-VddDevice; return [bool]($d -and ($d.Status -contains 'OK' -or "$($d.Problem)" -match 'DISABLED|^22$')) }
# the first version had one way to turn the driver on, which fails after a full boot
function Get-SwitchOk { return "$((Get-ScheduledTask 'PadLink monitor on' -ErrorAction SilentlyContinue).Actions.Arguments)" -match 'Enable-PnpDevice' -and [bool](Get-ScheduledTask 'PadLink monitor off' -ErrorAction SilentlyContinue) }
function Get-WifiPort { try { $p = (Get-Content "$(Split-Path $PSScriptRoot)\config\wifi.json" -Raw -Encoding UTF8 | ConvertFrom-Json).port; if ($p) { return [int]$p } } catch {}; return 47820 }
# our own rule, or one Windows made when it asked about Node.js
function Get-WifiRule {
  $r = Get-NetFirewallRule -DisplayName 'PadLink Wi-Fi' -ErrorAction SilentlyContinue | Where-Object { $_.Enabled -eq 'True' }; if ($r) { return $r }
  $node = (Get-Command node -ErrorAction SilentlyContinue).Source; if (-not $node) { return }
  Get-NetFirewallApplicationFilter -Program $node -ErrorAction SilentlyContinue | Get-NetFirewallRule | Where-Object { $_.Enabled -eq 'True' -and $_.Direction -eq 'Inbound' -and $_.Action -eq 'Allow' -and "$($_.Profile)" -match 'Private|Any' }
}
function Invoke-Admin($file, $more = '') {
  try { return (Start-Process powershell -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$file`" $more").ExitCode } catch { return 1 }
}
