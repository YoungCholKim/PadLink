# One-step setup for a new PC or a reinstalled Windows. Safe to run again.
# -Yes: answer yes to every question   -NoWifi: USB only
param([switch]$Yes, [switch]$NoWifi)
$root = Split-Path $PSScriptRoot; Set-Location $root
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
. "$PSScriptRoot\common.ps1"
function Ask($q) { if ($Yes) { Write-Host "  $q -> 예"; return $true }; return (Read-Host "  $q (Y/N)") -match '^\s*(y|ㅛ|예|네)' }
function Stop-Setup($m) { Write-Host "`n$m" -ForegroundColor Yellow; Write-Host '문제가 계속되면 check.cmd 를 실행해 보세요.'; exit 1 }
# the PATH of this window does not know programs installed a moment ago
function Update-Path { $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User') }
function Install-App($name, $id, $url) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { Write-Host "  직접 설치해 주세요: $url" -ForegroundColor Yellow; return }
  if (Ask "$name 이(가) 필요합니다. 지금 설치할까요?") { winget install --exact --id $id --source winget; Update-Path } else { Write-Host "  나중에 설치하기: $url" -ForegroundColor Yellow }
}

Write-Host "PadLink 설치`n"
Write-Host '[1/7] Windows'
if (-not [Environment]::Is64BitOperatingSystem -or $env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { Stop-Setup '64비트 Intel/AMD PC에서만 쓸 수 있습니다. (ARM PC는 지원하지 않습니다)' }
if ([Environment]::OSVersion.Version.Build -lt 19041) { Stop-Setup 'Windows 10 버전 2004 이상이 필요합니다. Windows 업데이트를 먼저 해 주세요.' }
Write-Host '  OK'
# files from a downloaded ZIP are marked as coming from the internet and would ask at every start
Get-ChildItem $root -Recurse -File -Exclude *.log | Unblock-File -ErrorAction SilentlyContinue

Write-Host '[2/7] Node.js'
if (-not (Get-NodeOk)) { Install-App 'Node.js' 'OpenJS.NodeJS.LTS' 'https://nodejs.org' }
if (Get-NodeOk) { Write-Host "  OK $(node --version)" } else { Stop-Setup 'Node.js 20 이상을 설치한 뒤 새 창에서 setup.cmd 를 다시 실행하세요.' }

Write-Host '[3/7] Apple USB 드라이버 (iTunes에 들어 있음)'
if (-not (Get-AppleOk)) { Install-App 'iTunes' 'Apple.iTunes' 'https://www.apple.com/kr/itunes/' }
if (Get-AppleOk) { Write-Host '  OK' }
elseif (Ask 'iTunes 없이 계속할까요? 새 아이패드를 Wi-Fi로만 쓸 때는 없어도 됩니다.') { Write-Host '  건너뜀 (USB 연결은 되지 않습니다)' -ForegroundColor Yellow }
else { Stop-Setup 'iTunes를 설치한 뒤 setup.cmd 를 다시 실행하세요. 방금 설치했다면 PC를 다시 시작해 보세요.' }

Write-Host '[4/7] 프로그램 만들기'
node src\main.js quit | Out-Null; Start-Sleep 3
cmd /c .\build.cmd; if ($LASTEXITCODE) { Stop-Setup '프로그램을 만들지 못했습니다. 위에 나온 오류를 확인하세요.' }

Write-Host '[5/7] 가상 모니터 드라이버'
if (Get-VddDevice) { Write-Host '  OK (이미 설치됨)' }
else {
  Write-Host '  확장 모니터에 필요한 오픈소스 드라이버를 설치합니다. 관리자 확인 창에서 [예]를 누르세요.'
  if ((Invoke-Admin "$PSScriptRoot\install-driver.ps1") -ne 0) { Get-Content logs\driver-install.log -ErrorAction SilentlyContinue; Stop-Setup '드라이버를 설치하지 못했습니다. setup.cmd 를 다시 실행하고 관리자 확인 창에서 [예]를 누르세요.' }
  Write-Host '  OK'
}

if (-not (Get-SwitchOk)) {
  Write-Host '  확장 모니터를 쓸 때만 드라이버가 켜지게 합니다. 관리자 확인 창에서 [예]를 누르세요.'
  if ((Invoke-Admin "$PSScriptRoot\monitor-switch.ps1" "-UserSid $([Security.Principal.WindowsIdentity]::GetCurrent().User.Value)") -eq 0) { Write-Host '  OK' } else { Write-Host '  설정하지 못했습니다. 쓸 수는 있지만 Windows 설정에 모니터가 계속 보입니다.' -ForegroundColor Yellow }
}

Write-Host '[6/7] Wi-Fi 연결 (선택)'
$wifi = 'config\wifi.json'
if ($NoWifi -or -not (Ask '선 없이 같은 Wi-Fi에서도 쓸까요? 집처럼 믿을 수 있는 네트워크에서만 권합니다.')) {
  if (Test-Path $wifi) { $w = Get-Content $wifi -Raw -Encoding UTF8 | ConvertFrom-Json; $w | Add-Member on $false -Force } else { $w = @{ on = $false } }
  [IO.File]::WriteAllText("$root\$wifi", ($w | ConvertTo-Json)); Write-Host '  USB로만 씁니다. 나중에 edit-launchpad.cmd 의 Wi-Fi 에서 켤 수 있습니다.'
} else {
  if (Test-Path $wifi) { $w = Get-Content $wifi -Raw -Encoding UTF8 | ConvertFrom-Json; if (-not $w.on) { $w | Add-Member on $true -Force; [IO.File]::WriteAllText("$root\$wifi", ($w | ConvertTo-Json)) } }
  if (Get-WifiRule) { Write-Host '  OK (방화벽이 이미 허용함)' }
  else {
    Write-Host '  개인 네트워크의 기기만 PadLink에 연결할 수 있게 방화벽 규칙을 하나 추가합니다. 관리자 확인 창에서 [예]를 누르세요.'
    if ((Invoke-Admin "$PSScriptRoot\allow-wifi.ps1" "`"$((Get-Command node).Source)`" $(Get-WifiPort)") -eq 0) { Write-Host '  OK' } else { Write-Host '  규칙을 추가하지 못했습니다. USB는 그대로 쓸 수 있습니다.' -ForegroundColor Yellow }
  }
}

Write-Host '[7/7] 로그인할 때 자동으로 시작'
try { & "$PSScriptRoot\install-autostart.ps1" | Out-Null; Write-Host '  OK' } catch { Write-Host "  자동 시작을 등록하지 못했습니다: $_" -ForegroundColor Yellow; Write-Host '  쓸 때마다 start-padlink.cmd 를 실행하세요.' }

Write-Host "`n설치가 끝났습니다. 이제 아이패드에서:" -ForegroundColor Green
Write-Host '  1. 설정 > Safari > 고급 > 웹 속성(웹 인스펙터)을 켭니다'
Write-Host '  2. USB로 연결하고 [신뢰]를 누릅니다'
Write-Host '  3. Safari를 엽니다. 몇 초 뒤 PadLink 메뉴가 뜹니다'
Write-Host "안 되면 check.cmd 를 실행하세요. 자세한 안내: INSTALL.md`n"
