# Takes PadLink off this PC. The folder with your buttons and settings stays; delete it yourself.
param([switch]$Yes)
$root = Split-Path $PSScriptRoot; Set-Location $root
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
. "$PSScriptRoot\common.ps1"
function Ask($q) { if ($Yes) { return $true }; return (Read-Host "$q (Y/N)") -match '^\s*(y|ㅛ|예|네)' }
if (-not (Ask 'PadLink를 끄고 자동 시작을 해제할까요?')) { exit 1 }
if (Get-Command node -ErrorAction SilentlyContinue) { node src\main.js quit | Out-Null; Start-Sleep 3 }
if (Get-ScheduledTask PadLink -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName PadLink -Confirm:$false }
Write-Host '  껐습니다.'
$rule = Get-NetFirewallRule -DisplayName 'PadLink Wi-Fi' -ErrorAction SilentlyContinue
if (($rule -or (Get-SwitchOk) -or (Get-VddDevice)) -and (Ask '가상 모니터 드라이버와 방화벽 규칙도 지울까요? 다른 프로그램이 이 드라이버를 쓰고 있다면 N을 누르세요.')) {
  if ((Invoke-Admin "$PSScriptRoot\uninstall-driver.ps1") -eq 0) { Write-Host '  지웠습니다.' } else { Write-Host '  지우지 못했습니다. 다시 실행하고 관리자 확인 창에서 [예]를 누르세요.' -ForegroundColor Yellow }
}
Write-Host "`n남은 것은 직접 지우세요: 이 폴더($root), C:\VirtualDisplayDriver, 아이패드의 PadLink 아이콘"
Write-Host '아이패드의 설정 > Safari > 고급 > 웹 속성도 필요 없으면 끄세요. Node.js와 iTunes는 그대로 둡니다.'
