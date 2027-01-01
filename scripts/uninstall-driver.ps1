# Removes the virtual monitor device and its driver package. Needs administrator rights.
Get-PnpDevice | Where-Object { $_.HardwareID -contains 'Root\MttVDD' } | ForEach-Object { pnputil /remove-device $_.InstanceId }
Get-WindowsDriver -Online | Where-Object { $_.OriginalFileName -like '*\mttvdd.inf' } | ForEach-Object { pnputil /delete-driver $_.Driver /uninstall }
Get-NetFirewallRule -DisplayName 'PadLink Wi-Fi' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
& "$PSScriptRoot\monitor-switch.ps1" -Remove
exit 0
