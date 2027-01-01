# Registers two fixed tasks so that PadLink can turn the virtual monitor driver on and off without asking each time.
# They run only Windows' own tools (pnputil.exe, and Enable-PnpDevice to turn it on) with fixed arguments for this one device. Needs administrator rights.
param([string]$UserSid, [switch]$Remove)
$ErrorActionPreference = 'Stop'; $log = Join-Path (Split-Path $PSScriptRoot) 'logs\monitor-switch.log'
try {
  New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null
  $sv = New-Object -ComObject Schedule.Service; $sv.Connect(); $f = $sv.GetFolder('\')
  if ($Remove) { foreach ($n in 'on', 'off') { try { $f.DeleteTask("PadLink monitor $n", 0) } catch {} }; exit 0 }
  if ($UserSid -notmatch '^S-1-[0-9-]+$') { throw 'user' }
  $dev = @(Get-PnpDevice -PresentOnly | Where-Object { $_.HardwareID -contains 'Root\MttVDD' }); if ($dev.Count -ne 1) { throw "devices: $($dev.Count)" }
  foreach ($n in 'on', 'off') {
    $t = $sv.NewTask(0); $t.RegistrationInfo.Description = "PadLink: virtual monitor driver $n"
    $t.Principal.UserId = 'S-1-5-18'; $t.Principal.LogonType = 5; $t.Principal.RunLevel = 1
    $t.Settings.DisallowStartIfOnBatteries = $false; $t.Settings.StopIfGoingOnBatteries = $false; $t.Settings.ExecutionTimeLimit = 'PT1M'; $t.Settings.Hidden = $false
    $t.Settings.Priority = 4; $t.Settings.MultipleInstances = 0
    $id = $dev[0].InstanceId; $sys = "$env:WINDIR\System32"; $a = $t.Actions.Create(0)
    # after a full boot with the device off, pnputil refuses to turn it on (error 1167); only then the slower second way is used
    if ($n -eq 'on') { $a.Path = "$sys\cmd.exe"; $a.Arguments = "/d /s /c `"$sys\pnputil.exe /enable-device `"$id`" || $sys\WindowsPowerShell\v1.0\powershell.exe -NoProfile -NonInteractive -Command `"Enable-PnpDevice -InstanceId '$id' -Confirm:`$false -ErrorAction Stop`"`"" }
    else { $a.Path = "$sys\pnputil.exe"; $a.Arguments = "/disable-device `"$id`"" }
    # the user may look at and start the tasks, not change them
    [void]$f.RegisterTaskDefinition("PadLink monitor $n", $t, 6, 'S-1-5-18', $null, 5, "D:P(A;;FA;;;BA)(A;;FA;;;SY)(A;;GRGX;;;$UserSid)")
  }
  'ok' | Out-File $log -Encoding utf8
} catch { "FAILED $_" | Out-File $log -Encoding utf8; exit 1 }
