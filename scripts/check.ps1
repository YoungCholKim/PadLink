# Shows what works and what is missing. Changes nothing. No serial numbers, addresses or passwords are shown, so the result can be shared.
$root = Split-Path $PSScriptRoot; Set-Location $root
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
. "$PSScriptRoot\common.ps1"
$script:bad = 0
function Show($ok, $what, $fix) { if ($ok) { Write-Host "  [정상] $what" -ForegroundColor Green } else { $script:bad++; Write-Host "  [확인] $what" -ForegroundColor Yellow; Write-Host "         -> $fix" } }
Write-Host "PadLink 점검`n`nPC"
Show ([Environment]::OSVersion.Version.Build -ge 19041 -and $env:PROCESSOR_ARCHITECTURE -eq 'AMD64') "Windows 빌드 $([Environment]::OSVersion.Version.Build), $env:PROCESSOR_ARCHITECTURE" 'Windows 10 버전 2004 이상, Intel/AMD PC가 필요합니다'
$node = Get-NodeOk; Show $node 'Node.js 20 이상' 'setup.cmd 를 실행하세요'
Show ((Test-Path bin\PadHelper.exe) -and (Test-Path bin\PadTool.exe)) '프로그램 파일(bin)' 'setup.cmd 를 실행하세요'
$apple = Get-AppleOk; Show $apple 'Apple USB 드라이버' 'iTunes를 설치하고 PC를 다시 시작하세요'
Show (Get-VddOk) '가상 모니터 드라이버' 'setup.cmd 를 실행하세요. 이미 했다면 PC를 다시 시작하세요'
Show (Get-SwitchOk) '안 쓸 때 가상 모니터 숨기기' 'setup.cmd 를 실행하세요. 없어도 쓸 수 있지만 Windows 설정에 모니터가 계속 보입니다'
$task = Get-ScheduledTask PadLink -ErrorAction SilentlyContinue
Show ($task -and $task.Actions[0].WorkingDirectory -eq $root) '로그인할 때 자동 시작' '폴더를 옮겼거나 등록되지 않았습니다. setup.cmd 를 실행하세요'
if ($node) { $s = (& node src\main.js status) -join ' '; Show ($LASTEXITCODE -eq 0) "PadLink 실행 중: $s" 'start-padlink.cmd 를 실행하세요' }
if ($node -and $apple) { Write-Host "`n아이패드 (USB)"; & node scripts\check-ipad.js; $script:bad += $LASTEXITCODE }
Write-Host "`nWi-Fi"
$w = try { Get-Content config\wifi.json -Raw -Encoding UTF8 | ConvertFrom-Json } catch { $null }
if ($w -and $w.on -eq $false) { Write-Host '  꺼져 있음 (USB만 사용). edit-launchpad.cmd 의 Wi-Fi 에서 켤 수 있습니다' }
else {
  Show ([bool](Get-WifiRule)) '방화벽 허용' 'setup.cmd 를 실행하고 Wi-Fi 질문에 Y를 누르세요'
  foreach ($n in Get-NetConnectionProfile | Where-Object { $_.IPv4Connectivity -ne 'Disconnected' -and $_.InterfaceAlias -notmatch 'Tailscale|vEthernet|VPN' }) {
    Show ($n.NetworkCategory -ne 'Public' -or $w.allow -contains $n.InstanceID) "네트워크($($n.InterfaceAlias)): $(if ($n.NetworkCategory -eq 'Public') { '공용' } else { '개인' })" '내 네트워크가 맞다면 edit-launchpad.cmd > Wi-Fi > 이 네트워크 허용. 그래도 안 되면 Windows 설정에서 네트워크를 "개인"으로 바꾸세요'
  }
}
Write-Host ''
if ($script:bad) { Write-Host "확인할 것이 $($script:bad)가지 있습니다. 화살표(->)의 안내를 위에서부터 따라 하세요." -ForegroundColor Yellow } else { Write-Host '모두 정상입니다.' -ForegroundColor Green }
