#!/usr/bin/env bash
# Run under a private Xvfb server. Exercise real native events, storage and the writer guard.
set -euo pipefail
unset WAYLAND_DISPLAY
export BLOOD_AGENCY_NO_INTRO=1
export BLOOD_AGENCY_HOME
BLOOD_AGENCY_HOME=$(mktemp -d)
bin=${1:-out/blood-agency}
cli=${2:-out/agency}
shots=${3:-out}
mkdir -p "$shots"
pid=""
cleanup() {
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
        kill "$pid" || true
        wait "$pid" || true
    fi
    [[ "$BLOOD_AGENCY_HOME" == /tmp/tmp.* ]] && rm -rf -- "$BLOOD_AGENCY_HOME"
}
trap cleanup EXIT
"$cli" init
"$cli" set notifications off
"$cli" provider 3 --endpoint http://127.0.0.1:1/v1/chat/completions --model testing
"$cli" edit-agent 102 --provider 3
"$bin" >"$shots/linux-app.log" 2>&1 &
pid=$!
win=""
for _ in {1..50}; do
    win=$(xdotool search --onlyvisible --name '^Blood Agency' | head -1 || true)
    [[ -n "$win" ]] && break
    sleep 0.2
done
if [[ -z "$win" ]]; then cat "$shots/linux-app.log"; exit 1; fi
xdotool windowfocus "$win"
xdotool getwindowgeometry "$win"
if "$cli" group Concurrent >/dev/null 2>&1; then echo "Writer lock not respected"; exit 1; fi
click() { xdotool mousemove --window "$win" "$1" "$2" click 1; sleep 0.4; }
shot() { sleep 0.4; scrot -o -u "$shots/linux-$1.png"; }
sleep 0.8
shot welcome
click 122 87
shot new-chat
xdotool key Escape
sleep 0.5
click 470 729
xdotool type --delay 65 'Check my launch plan'
xdotool key Return
sleep 2
shot failure
"$cli" inbox --json | grep -q '"resolved":false'
click 83 179
shot inbox
xdotool key ctrl+k
sleep 0.5
xdotool type --delay 40 'launch'
shot search
if cmp -s "$shots/linux-search.png" "$shots/linux-inbox.png"; then echo "Ctrl+K did not open Search"; exit 1; fi
"$cli" status --json | grep -q 'Check my launch plan'
echo 'PASS X11 input and persistence, visible decision, writer lock.'
