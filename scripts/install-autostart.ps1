# Starts PadLink in the background at every Windows sign-in of the current user (Task Scheduler task "PadLink").
$ErrorActionPreference = 'Stop'
$me = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$a = New-ScheduledTaskAction -Execute "$env:WINDIR\System32\wscript.exe" -Argument "`"$PSScriptRoot\run-hidden.vbs`"" -WorkingDirectory (Split-Path $PSScriptRoot)
$t = New-ScheduledTaskTrigger -AtLogOn -User $me
$s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
$p = New-ScheduledTaskPrincipal -UserId $me -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName 'PadLink' -Action $a -Trigger $t -Settings $s -Principal $p -Description 'iPad USB monitor / launchpad' -Force | Out-Null
Start-ScheduledTask -TaskName 'PadLink'
'PadLink autostart: ON'
