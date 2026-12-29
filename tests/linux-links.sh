#!/usr/bin/env bash
# Run only inside the disposable X server created by build.sh.
set -euo pipefail
[[ $4 == --private-xvfb && -n $DISPLAY ]] || exit 2
unset WAYLAND_DISPLAY BLOOD_BROWSER
export BLOOD_AGENCY_NO_INTRO=1
app=$(realpath "$1")
cli=$(realpath "$2")
if [[ ! ${BLOOD_AGENCY_CHROMIUM:-} ]]; then
  # HOME changes below. Keep a Playwright-managed Chromium installation
  # available to the visible window in the private display.
  installed=$(node -e 'console.log(require(process.argv[1]).chromium.executablePath())' "$(dirname "$cli")/browser-checks/node_modules/playwright-core")
  if [[ -x $installed ]]; then export BLOOD_AGENCY_CHROMIUM="$installed";fi
fi
shots=$(realpath "$3")
export BLOOD_AGENCY_HOME XDG_RUNTIME_DIR HOME
export BLOOD_AGENCY_CODEX=/absent/codex BLOOD_AGENCY_CLAUDE=/absent/claude
testroot=$(mktemp -d /tmp/agency-links.XXXXXXXX)
export TMPDIR="$testroot"
BLOOD_AGENCY_HOME=$(node tests/deliveries.mjs "$cli" --keep --legacy)
XDG_RUNTIME_DIR="$testroot/runtime"
HOME="$testroot/home"
mkdir -p "$HOME" "$XDG_RUNTIME_DIR" "$HOME/bin"
export PATH="$HOME/bin:$PATH"
cat >"$HOME/bin/xdg-open" <<'SHELL'
#!/bin/sh
printf '%s' "$1" >"$HOME/opened"
SHELL
chmod 700 "$HOME/bin/xdg-open"
pid=
cleanup(){
  if [[ $pid ]] && kill -0 "$pid" 2>/dev/null; then kill "$pid";wait "$pid" || true;fi
  if [[ $(realpath "$testroot") == /tmp/agency-links.???????? ]]; then rm -rf -- "$testroot";fi
}
trap cleanup EXIT
"${BLOOD_CC:-clang}" -O1 -o "$testroot/xdnd" tests/xdnd-source.c -lX11
launch(){
  "$app" >"$testroot/app.log" 2>&1 &
  pid=$!
  win=
  for i in {1..80}; do
    win=$(xdotool search --onlyvisible --name '^Blood Agency'|head -1 || true)
    if [[ $win ]];then break;fi
    sleep .12
  done
  [[ $win ]] || { cat "$testroot/app.log";exit 1; }
  xdotool windowfocus "$win"
  sleep .7
}
click(){ xdotool mousemove --window "$win" "$1" "$2" click 1;sleep .35; }
press(){ xdotool key "$1";sleep .31; }
shot(){ sleep .22;scrot -o -u "$shots/$1.png"; }
get_path(){
  click 921 229
  path=$(timeout 3 xclip -selection clipboard -o)
  [[ $path == "$BLOOD_AGENCY_HOME"/runs/128/132/*-Atlas.html && -f $path ]]
}
launch
shot linked-chat
click 378 580
browser=
for i in {1..80};do
  browser=$(xdotool search --onlyvisible --name 'Atlas Studio'|head -1 || true)
  [[ ! $browser ]] || break
  sleep .16
done
[[ $browser ]] || { shot web-window-failed; cat "$testroot/app.log";exit 1; }
xdotool windowfocus "$browser"
sleep 1
xdotool key ctrl+a ctrl+c
sleep .28
[[ $(timeout 3 xclip -selection clipboard -o) == *"SCRIPT RAN"* ]]
shot web-window
xdotool key ctrl+w
sleep .45
xdotool windowfocus "$win"
click 599 580
test -f "$HOME"/Downloads/project-128-*.zip
unzip -p "$HOME"/Downloads/project-128-*.zip Atlas.html | grep -Fq 'Atlas Studio'
click 477 580
shot web-capture
press Escape
click 399 433
sleep 1
shot linked-preview
get_path
click 1020 229
[[ $(cat "$HOME/opened") == "$(dirname "$path")" ]]
click 914 145
shot linked-task
press Escape
click 1020 32
press ctrl+f
xdotool type --delay 50 '#132'
sleep .4
shot linked-board
click 416 276
sleep 1
get_path
press Escape
click 1173 99
shot linked-tasks
click 1245 100
shot linked-files
click 400 205
sleep .8
get_path
xdotool windowsize "$win" 840 580
shot linked-narrow
press Escape
kill "$pid";wait "$pid" || true;pid=
BLOOD_AGENCY_HOME="$testroot/transfers"
"$cli" init >/dev/null
"$cli" set notifications off >/dev/null
"$cli" set retries 0 >/dev/null
"$cli" provider 3 --model local-fixture --endpoint http://127.0.0.1:1/v1/chat/completions >/dev/null
"$cli" use 100 3 >/dev/null
"$cli" set default 3 >/dev/null
echo 'Only in the copied file' >"$HOME/Brief.txt"
echo 'Only in the first dropped file' >"$HOME/Notes 你好.txt"
echo 'Only in the second dropped file' >"$HOME/More.txt"
for n in {1..60};do printf 'Project Atlas | Visual workflows\n\tAcțiunea %s\n' "$n";done >"$HOME/long.txt"
launch
click 422 720
xclip -selection clipboard -t image/png -in assets/blood-agency.png
sleep .24;press ctrl+v
printf 'file://%s/Brief.txt\r\n' "$HOME" | xclip -selection clipboard -t text/uri-list -in
sleep .24;press ctrl+v
"$testroot/xdnd" --private-xvfb "$win" reject "file://$HOME/Brief.txt"
uris=$(printf 'file://%s/Notes%%20%%E4%%BD%%A0%%E5%%A5%%BD.txt\r\nfile://%s/More.txt\r\n' "$HOME" "$HOME")
"$testroot/xdnd" --private-xvfb "$win" accept "$uris"
sleep .5
xclip -selection clipboard -in "$HOME/long.txt"
sleep .24;press ctrl+v
shot native-transfers
press Return
sleep 1
for f in assets/blood-agency.png "$HOME"/{Brief,More,long}.txt "$HOME/Notes 你好.txt"; do
  digest=$(sha256sum "$f" | cut -d' ' -f1)
  cmp "$f" "$BLOOD_AGENCY_HOME/attachments/$digest.${f##*.}"
done
"$cli" status --json | node --input-type=module -e '
  import assert from "node:assert/strict"
  let json=""
  for await(const b of process.stdin) json+=b
  const state=JSON.parse(json)
  assert.equal(state.missions.length,1)
  assert.deepEqual(state.posts[0].files.map(x=>x.name),["Clipboard.png","Brief.txt","Notes 你好.txt","More.txt","Pasted text.txt"])
'
echo 'PASS X11 · Open app JS, ZIP content, capture, inline file, task and Board search, preview, copy path, folder handoff, clipboard, Xdnd and exact attachment bytes.'
