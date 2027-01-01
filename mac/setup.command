#!/bin/bash
# One-step setup for a Mac. Safe to run again.   --yes: answer yes to every question   --no-wifi: USB only
yes=; wifi=1; for a in "$@"; do case $a in --yes) yes=1;; --no-wifi) wifi=;; esac; done
. "$(dirname "$0")/scripts/common.sh"
stop() { echo; echo "$Y$1$N"; exit 1; }
echo 'PadLink 설치'; echo

echo '[1/6] macOS'
[ "$(sw_vers -productVersion | cut -d. -f1)" -ge 13 ] || stop 'macOS 13 (Ventura) 이상이 필요합니다.'
# files from a downloaded ZIP are marked as coming from the internet and would be refused at every start
xattr -dr com.apple.quarantine "$root" 2>/dev/null
echo "  OK $(sw_vers -productVersion)"

echo '[2/6] Apple 개발 도구 (프로그램을 만들 때 필요)'
if ! xcode-select -p >/dev/null 2>&1; then
  ask '명령어 라인 개발자 도구가 필요합니다. 지금 설치할까요?' && xcode-select --install 2>/dev/null
  stop '개발자 도구 설치가 끝나면 setup.command를 다시 실행하세요.'
fi
echo '  OK'

echo '[3/6] Node.js'
if [ -z "$node" ]; then
  brew="$(command -v brew || ls /opt/homebrew/bin/brew /usr/local/bin/brew 2>/dev/null | head -1)"
  if [ -n "$brew" ] && ask 'Node.js 20 이상이 필요합니다. Homebrew로 설치할까요?'; then "$brew" install node; node="$(find_node)"; fi
fi
[ -n "$node" ] || stop 'Node.js 20 이상을 https://nodejs.org 에서 설치한 뒤 setup.command를 다시 실행하세요.'
echo "  OK $("$node" --version) ($node)"

echo '[4/6] 프로그램 만들기'
padlink quit >/dev/null 2>&1 && sleep 2
./build.command || stop '프로그램을 만들지 못했습니다. 위에 나온 오류를 확인하세요.'
echo "$node" > bin/node-path

echo '[5/6] 로그인할 때 자동으로 시작'
mkdir -p "$HOME/Library/LaunchAgents"
launchctl bootout "gui/$UID/$label" 2>/dev/null
rm -f "$agent"; pb() { /usr/libexec/PlistBuddy -c "$1" "$agent" >/dev/null; }
pb "Add :Label string $label"; pb 'Add :ProgramArguments array'; pb 'Add :ProgramArguments:0 string'; pb "Set :ProgramArguments:0 $app/Contents/MacOS/PadLink"
pb "Add :AssociatedBundleIdentifiers string $label"; pb 'Add :RunAtLoad bool true'; pb 'Add :KeepAlive dict'; pb 'Add :KeepAlive:SuccessfulExit bool false'
pb 'Add :ThrottleInterval integer 30'; pb 'Add :ProcessType string Interactive'; pb 'Add :LimitLoadToSessionType string Aqua'
if [ -f "$agent" ] && { launchctl bootstrap "gui/$UID" "$agent" 2>/dev/null || { sleep 2; launchctl bootstrap "gui/$UID" "$agent"; }; }; then echo '  OK'
else echo "  $Y자동 시작을 등록하지 못했습니다. 쓸 때마다 start-padlink.command를 실행하세요.$N"; open -g "$app"; fi
wait_running || stop 'PadLink가 시작되지 않았습니다. check.command를 실행해 보세요.'
allowed() { padlink perm 2>/dev/null | grep -q "\"$1\":1"; }
if allowed ax && allowed screen; then echo '  권한 OK'; else
  echo
  echo "  ${Y}macOS가 묻는 권한 두 가지를 켜 주세요.$N 시스템 설정 > 개인정보 보호 및 보안에서 PadLink를 켭니다."
  echo '    손쉬운 사용: 단축키, 터치패드, 터치 / 화면 및 시스템 오디오 녹음: 확장 모니터'
  allowed ax || open 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility'
  [ -n "$yes" ] || read -r -p '  손쉬운 사용을 켰으면 Enter를 누르세요 ' _
  allowed screen || open 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture'
  [ -n "$yes" ] || read -r -p '  화면 녹음을 켰으면 Enter를 누르세요 ' _
  # a permission counts only for programs started after it was given
  padlink quit >/dev/null 2>&1; sleep 2; launch; wait_running
  if allowed ax && allowed screen; then echo '  권한 OK'; else echo "  ${Y}아직 켜지지 않은 권한이 있습니다. 켠 뒤 stop-padlink.command, start-padlink.command를 차례로 실행하세요.$N"; fi
fi

echo '[6/6] Wi-Fi 연결 (선택)'
if [ -n "$wifi" ] && ask '선 없이 지금 연결된 네트워크에서도 쓸까요? 집처럼 믿을 수 있는 네트워크에서만 권합니다.'; then w='["on","allow"]'; else w='["off"]'; fi
padlink quit >/dev/null 2>&1; sleep 2
"$node" scripts/wifi-set.js "$w"
launch; wait_running
fw=/usr/libexec/ApplicationFirewall/socketfilterfw
[ "$w" != '["off"]' ] && $fw --getglobalstate 2>/dev/null | grep -qi 'enabled' && echo '  macOS 방화벽이 켜져 있습니다. Node.js(node) 연결을 허용할지 물으면 [허용]을 누르세요.'

echo; echo "${G}설치가 끝났습니다. 이제 아이패드에서:$N"
echo '  1. 설정 > Safari > 고급 > 웹 속성(웹 인스펙터)을 켭니다'
echo '  2. USB로 연결하고 [신뢰]를 누릅니다'
echo '  3. Safari를 엽니다. 몇 초 뒤 PadLink 메뉴가 뜹니다'
echo '안 되면 check.command를 실행하세요. 자세한 안내: INSTALL.md'
