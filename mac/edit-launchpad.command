#!/bin/bash
# Opens the launchpad editor in the browser; starts PadLink first if needed.
. "$(dirname "$0")/scripts/common.sh"
padlink status >/dev/null 2>&1 || { [ -d "$app" ] && launch && wait_running; } || { echo 'PadLink을 시작할 수 없습니다. setup.command를 실행하세요.'; exit 1; }
padlink edit
