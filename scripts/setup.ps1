# One-step setup for a new or reinstalled Windows. Safe to run again.
$root = Split-Path $PSScriptRoot; Set-Location $root
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$bad = $false
Write-Host '[1/5] Node.js'
if (Get-Command node -ErrorAction SilentlyContinue) { Write-Host "  OK $(node --version)" } else { $bad = $true; Write-Host '  없음 -> winget install OpenJS.NodeJS.LTS' -ForegroundColor Yellow }
Write-Host '[2/5] Apple USB 드라이버 (iTunes)'
if (Get-Service 'Apple Mobile Device Service' -ErrorAction SilentlyContinue) { Write-Host '  OK' } else { $bad = $true; Write-Host '  없음 -> winget install Apple.iTunes' -ForegroundColor Yellow }
if ($bad) { Write-Host '위 프로그램을 설치한 뒤 새 창에서 setup.cmd 를 다시 실행하세요.' -ForegroundColor Yellow; exit 1 }
Write-Host '[3/5] 프로그램 빌드'
& node src\main.js quit | Out-Null; Start-Sleep 2
& cmd /c .\build.cmd; if ($LASTEXITCODE) { Write-Host '  빌드 실패' -ForegroundColor Red; exit 1 }
Write-Host '[4/5] 가상 모니터 드라이버'
if (Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.HardwareID -contains 'Root\MttVDD' }) { Write-Host '  OK (이미 설치됨)' }
else {
  Write-Host '  관리자 확인 창에서 [예]를 누르세요'
  $p = Start-Process powershell -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSScriptRoot\install-driver.ps1`""
  Get-Content logs\driver-install.log; if ($p.ExitCode) { exit 1 }
}
Write-Host '[5/5] 로그인 시 자동 실행'
& "$PSScriptRoot\install-autostart.ps1"
Write-Host '완료! 아이패드를 USB로 연결하고 Safari를 여세요.' -ForegroundColor Green
