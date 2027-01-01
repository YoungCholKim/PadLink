#!/bin/bash
# Takes PadLink off this Mac. The folder with your buttons and settings stays; delete it yourself.
yes=; [ "$1" = --yes ] && yes=1
. "$(dirname "$0")/scripts/common.sh"
ask 'PadLink를 끄고 자동 시작을 해제할까요?' || exit 1
padlink quit >/dev/null 2>&1; sleep 2
launchctl bootout "gui/$UID/$label" 2>/dev/null; rm -f "$agent"; rm -rf "$HOME/Library/Application Support/PadLink"
echo '  껐습니다.'
if ask 'macOS 권한(손쉬운 사용, 화면 녹음, 자동화) 기록도 지울까요?'; then for s in Accessibility ScreenCapture AppleEvents; do tccutil reset $s $label >/dev/null 2>&1; done; echo '  지웠습니다.'; fi
echo; echo "남은 것은 직접 지우세요: 이 폴더($root), 아이패드의 PadLink 아이콘"
echo '메일을 연결했다면 키체인 접근에서 "PadLink Mail"도 지우세요. 편집기의 "메일 연결 지우기"로 미리 지울 수도 있습니다.'
echo '아이패드의 설정 > Safari > 고급 > 웹 속성도 필요 없으면 끄세요. Node.js는 그대로 둡니다.'
