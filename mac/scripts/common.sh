# Shared by setup, check and uninstall.
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"; cd "$root" || exit 1
app="$root/bin/PadLink.app"; label=app.padlink.mac; agent="$HOME/Library/LaunchAgents/$label.plist"
[ -t 1 ] && { G=$'\e[32m'; Y=$'\e[33m'; N=$'\e[0m'; } || { G=; Y=; N=; }
# a double-clicked file does not read the shell profile, so the usual places are tried too; the one chosen in setup comes first
good_node() { [ -x "$1" ] && [ "$("$1" -p 'parseInt(process.versions.node)' 2>/dev/null || echo 0)" -ge 20 ] && echo "$1"; }
find_node() {
  good_node "$(cat "$root/bin/node-path" 2>/dev/null)" || good_node /opt/homebrew/bin/node || good_node /usr/local/bin/node || good_node "$(command -v node 2>/dev/null)" ||
    good_node "$(/bin/zsh -lic 'command -v node' 2>/dev/null </dev/null | tail -1)"
}
node="$(find_node)"
padlink() { [ -n "$node" ] && "$node" src/main.js "$@"; }
launch() { launchctl kickstart "gui/$UID/$label" 2>/dev/null || open -g "$app"; }
wait_running() { local i; for i in $(seq 1 20); do padlink status >/dev/null 2>&1 && return 0; sleep 0.5; done; return 1; }
ask() { local a; [ -n "$yes" ] && { echo "  $1 -> 예"; return 0; }; read -r -p "  $1 (Y/N) " a; [[ "$a" =~ ^[[:space:]]*(y|Y|ㅛ|예|네) ]]; }
