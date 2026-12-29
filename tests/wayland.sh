#!/usr/bin/env bash
# A private compositor, with no inherited X11 fallback, account or live model.
set -euo pipefail
bin=$(realpath "${1:-out/blood-agency}")
shots=$(realpath "${2:-out}")
export XDG_RUNTIME_DIR
XDG_RUNTIME_DIR=$(mktemp -d /tmp/agency-wayland.XXXXXXXX)
export WAYLAND_DISPLAY=agency-qa
export BLOOD_AGENCY_HOME="$XDG_RUNTIME_DIR/state"
unset DISPLAY
wm='' app=''
cleanup() {
  for proc in "$app" "$wm"; do
    if [[ -n "$proc" ]] && kill -0 "$proc" 2>/dev/null; then
      kill "$proc" || true
      wait "$proc" || true
    fi
  done
  if [[ "$XDG_RUNTIME_DIR" == /tmp/agency-wayland.???????? ]]; then rm -rf -- "$XDG_RUNTIME_DIR"; fi
}
trap cleanup EXIT
cd "$XDG_RUNTIME_DIR"
weston --backend=headless --renderer=pixman --debug --socket="$WAYLAND_DISPLAY" --width=1600 --height=1024 --idle-time=0 --no-config >"$shots/wayland-server.log" 2>&1 &
wm=$!
for i in {1..60}; do
  [[ -S "$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY" ]] && break
  sleep 0.12
done
[[ -S "$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY" ]] || { cat "$shots/wayland-server.log"; exit 1; }
"$bin" >"$shots/wayland-app.log" 2>&1 &
app=$!
for i in {1..40}; do
  [[ -f "$BLOOD_AGENCY_HOME/agency.json" ]] && break
  sleep 0.2
done
sleep 1.5
kill -0 "$app" || { cat "$shots/wayland-app.log"; exit 1; }
timeout 8s weston-screenshooter
shot=$(find . -maxdepth 1 -type f -name '*.png' -print -quit)
[[ -s "$shot" ]] || { cat "$shots/wayland-app.log"; exit 1; }
cp "$shot" "$shots/linux-wayland.png"
kill "$app"
wait "$app" || true
app=''
timeout 15s "$bin" --smoke
echo 'PASS Wayland window, compositor capture and timed native launch.'
