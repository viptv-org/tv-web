#!/usr/bin/env bash
set -uo pipefail

here=$(cd "$(dirname "$0")" && pwd)
browser=${1:-chromium}
root=${VIPTV_INSTALL_BROWSER_ROOT:-}
apt_conf="$root/etc/apt/apt.conf.d/99-playwright-lock-timeout"
lock_files=(
  "$root/var/lib/dpkg/lock-frontend"
  "$root/var/lib/dpkg/lock"
  "$root/var/lib/apt/lists/lock"
  "$root/var/cache/apt/archives/lock"
)

attempt_timeout=300
kill_after=5
stop_reserve=7
deadline_duration=650
lock_wait=20
config_timeout=10
apt_lock_timeout=60
dpkg_timeout=20

start=$SECONDS
deadline=$((start + deadline_duration))
state_dir=$(mktemp -d)
trap 'rm -rf "$state_dir"' EXIT

locks_free() {
  sudo python3 -c '
import fcntl, os, sys
for path in sys.argv[1:]:
    if not os.path.exists(path):
        continue
    handle = open(path, "r+")
    try:
        fcntl.lockf(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        sys.exit(1)
    finally:
        handle.close()
' "${lock_files[@]}"
}

wait_for_locks() {
  local until=$((SECONDS + lock_wait))
  while ! locks_free; do
    if [ "$SECONDS" -ge "$until" ]; then
      return 1
    fi
    sleep 1
  done
}

write_apt_config() {
  if ! printf 'DPkg::Lock::Timeout "%s";\n' "$apt_lock_timeout" |
    timeout "$config_timeout" sudo tee "$apt_conf" >/dev/null; then
    echo "::warning::Could not write $apt_conf" >&2
  fi
}

stop_attempt() {
  local pgid=$1
  [ -n "$pgid" ] || return 0
  sudo python3 "$here/stop-tree.py" "$pgid" || true
}

last_pgid=""
run_attempt() {
  local remaining=$((deadline - SECONDS - stop_reserve))
  local limit=$attempt_timeout
  if [ "$remaining" -lt "$limit" ]; then
    limit=$remaining
  fi
  last_pgid=""
  if [ "$limit" -le 0 ]; then
    return 124
  fi
  local pidfile="$state_dir/pgid"
  : > "$pidfile"
  setsid --wait bash -c '
    echo $$ > "$1"
    shift
    exec "$@"
  ' _ "$pidfile" npx playwright install --with-deps "$browser" &
  local wrapper=$!
  local i
  for i in $(seq 1 50); do
    if [ -s "$pidfile" ]; then
      last_pgid=$(cat "$pidfile")
      break
    fi
    sleep 0.1
  done
  local end=$((SECONDS + limit))
  local state
  while state=$(cat "/proc/$wrapper/stat" 2>/dev/null); do
    state=${state##*) }
    [ "${state:0:1}" != "Z" ] || break
    if [ "$SECONDS" -ge "$end" ]; then
      stop_attempt "$last_pgid"
      wait "$wrapper" 2>/dev/null || true
      return 124
    fi
    sleep 0.2
  done
  local status=0
  wait "$wrapper" || status=$?
  return "$status"
}

write_apt_config

status=0
run_attempt || status=$?
pgid=$last_pgid
if [ "$status" -eq 0 ]; then
  exit 0
fi
echo "::warning::Playwright $browser install attempt 1 failed with status $status" >&2
stop_attempt "$pgid"
if ! wait_for_locks; then
  echo "::warning::dpkg or apt lock still held after ${lock_wait}s" >&2
fi
timeout --kill-after="$kill_after" $((dpkg_timeout + kill_after)) \
  sudo env DEBIAN_FRONTEND=noninteractive \
  timeout --kill-after="$kill_after" "$dpkg_timeout" dpkg --configure -a >/dev/null 2>&1 || true

status=0
run_attempt || status=$?
pgid=$last_pgid
if [ "$status" -ne 0 ]; then
  echo "::warning::Playwright $browser install attempt 2 failed with status $status" >&2
  stop_attempt "$pgid"
  exit "$status"
fi
exit 0
