#!/bin/bash
# Shows what works and what is missing. Changes nothing. No serial numbers, addresses or passwords are shown, so the result can be shared.
. "$(dirname "$0")/scripts/common.sh"
bad=0; show() { if [ "$1" = 0 ]; then echo "  ${G}[정상] $2$N"; else bad=$((bad+1)); echo "  ${Y}[확인] $2$N"; echo "         -> $3"; fi; }
t() { "$@" >/dev/null 2>&1; echo $?; }
echo 'PadLink 점검'; echo; echo 'Mac'
v="$(sw_vers -productVersion)"; show "$(t [ "${v%%.*}" -ge 13 ])" "macOS $v, $(uname -m)" 'macOS 13 이상이 필요합니다'
show "$(t [ -n "$node" ])" 'Node.js 20 이상' 'setup.command를 실행하세요'
show "$(t codesign --verify "$app")" '프로그램 파일(bin/PadLink.app)' 'setup.command를 실행하세요'
show "$(t grep -qF "$app/Contents/MacOS/PadLink" "$agent")" '로그인할 때 자동 시작' '폴더를 옮겼거나 등록되지 않았습니다. setup.command를 실행하세요'
s="$(padlink status 2>/dev/null)"; run=$?; show $run "PadLink 실행 중: $s" 'start-padlink.command를 실행하세요'
if [ $run = 0 ]; then
  p="$(padlink perm)"; how='에서 PadLink를 켜고 stop-padlink.command, start-padlink.command를 차례로 실행하세요. 이미 켜져 있으면 목록에서 지우고(−) 다시 시작해 보세요'
  show "$(echo "$p" | t grep -q '"ax":1')" '권한: 손쉬운 사용 (단축키, 터치패드, 터치)' "시스템 설정 > 개인정보 보호 및 보안 > 손쉬운 사용$how"
  show "$(echo "$p" | t grep -q '"screen":1')" '권한: 화면 녹음 (확장 모니터)' "시스템 설정 > 개인정보 보호 및 보안 > 화면 및 시스템 오디오 녹음$how"
fi
if [ -n "$node" ]; then
  echo; echo '아이패드 (USB)'; "$node" scripts/check-ipad.js; bad=$((bad+$?))
  echo; echo 'Wi-Fi'; "$node" scripts/check-wifi.js; bad=$((bad+$?))
fi
echo; if [ $bad = 0 ]; then echo "${G}모두 정상입니다.$N"; else echo "${Y}확인할 것이 ${bad}가지 있습니다. 화살표(->)의 안내를 위에서부터 따라 하세요.$N"; fi
