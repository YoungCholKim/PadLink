#!/bin/bash
# Starts PadLink in the background; if it already runs, shows the menu on the iPad again.
. "$(dirname "$0")/scripts/common.sh"
[ -n "$node" ] && [ -d "$app" ] || { echo '먼저 setup.command를 실행하세요.'; exit 1; }
padlink menu >/dev/null 2>&1 || launch
wait_running && echo "PadLink: $(padlink status)" || { echo '시작하지 못했습니다. check.command를 실행해 보세요.'; exit 1; }
