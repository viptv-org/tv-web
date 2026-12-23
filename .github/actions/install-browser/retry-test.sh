#!/usr/bin/env bash
set -uo pipefail

here=$(cd "$(dirname "$0")" && pwd)
install_script="$here/install.sh"
work=$(mktemp -d)
real_timeout=$(command -v timeout)
real_sleep=$(command -v sleep)

cleanup_holder() {
  local pidfile=$1
  local pid
  if [ -s "$pidfile" ]; then
    pid=$(cat "$pidfile")
    if [ -r "/proc/$pid/cmdline" ] && tr '\0' ' ' <"/proc/$pid/cmdline" | grep -q "hold.py"; then
      kill -KILL "$pid" 2>/dev/null || true
    fi
  fi
}

cleanup() {
  local f
  for f in "$work"/*/holder.pid; do
    [ -e "$f" ] || continue
    cleanup_holder "$f"
  done
  rm -rf "$work"
}
trap cleanup EXIT

bin="$work/bin"
mkdir -p "$bin"

cat >"$bin/sudo" <<'SH'
#!/usr/bin/env bash
setsid "$@" <&0 &
wait $!
SH
cat >"$bin/dpkg" <<'SH'
#!/usr/bin/env bash
exec python3 "$FAKE_BIN/lockcheck.py" "$FAKE_LOCK_FILE"
SH
cat >"$bin/apt-get" <<'SH'
#!/usr/bin/env bash
if [ "${1:-}" = "update" ]; then
  exit 0
fi
exec python3 "$FAKE_BIN/hold.py" "$FAKE_LOCK_FILE" "$FAKE_HOLDER_PID"
SH
cat >"$bin/npx" <<'SH'
#!/usr/bin/env bash
if [ -e "$FAKE_STATE/attempted" ]; then
  exec python3 "$FAKE_BIN/lockcheck.py" "$FAKE_LOCK_FILE"
fi
touch "$FAKE_STATE/attempted"
sudo -- sh -c 'apt-get update && apt-get install -y chromium' &
sleep 0.2
exit 124
SH
cat >"$bin/timeout" <<'SH'
#!/usr/bin/env bash
args=("$@")
for ((i = 0; i < ${#args[@]}; i++)); do
  if [ "${args[$i]}" = "npx" ]; then
    args[$((i - 1))]=1
    break
  fi
done
exec "$REAL_TIMEOUT" "${args[@]}"
SH
cat >"$bin/sleep" <<'SH'
#!/usr/bin/env bash
if [ "$#" -eq 1 ] && [ "${1:-}" = "10" ]; then
  exit 0
fi
exec "$REAL_SLEEP" "$@"
SH
cat >"$bin/lockcheck.py" <<'PY'
import fcntl, sys
handle = open(sys.argv[1], "a+")
try:
    fcntl.lockf(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
    fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
except OSError:
    sys.exit(1)
finally:
    handle.close()
PY
cat >"$bin/hold.py" <<'PY'
import fcntl, os, signal, sys, time
signal.signal(signal.SIGTERM, signal.SIG_IGN)
handle = open(sys.argv[1], "a+")
fcntl.lockf(handle, fcntl.LOCK_EX)
with open(sys.argv[2], "w") as out:
    out.write(str(os.getpid()))
time.sleep(120)
PY
chmod +x "$bin/sudo" "$bin/dpkg" "$bin/apt-get" "$bin/npx" "$bin/timeout" "$bin/sleep"

cat >"$work/old-step.sh" <<'SH'
for attempt in 1 2; do
  status=0
  timeout --kill-after=15 300 npx playwright install --with-deps "$BROWSER" || status=$?
  if [ "$status" -eq 0 ]; then
    exit 0
  fi
  echo "::warning::Playwright $BROWSER install attempt $attempt failed with status $status" >&2
  if [ "$attempt" -eq 2 ]; then
    exit "$status"
  fi
  sudo dpkg --configure -a || true
  sleep 10
done
SH

prepare_case() {
  local name=$1
  local dir="$work/$name"
  mkdir -p "$dir/state" \
    "$dir/root/etc/apt/apt.conf.d" \
    "$dir/root/var/lib/dpkg" \
    "$dir/root/var/lib/apt/lists" \
    "$dir/root/var/cache/apt/archives"
  : >"$dir/root/var/lib/dpkg/lock-frontend"
  echo "$dir"
}

old_dir=$(prepare_case old)
old_lock="$old_dir/root/var/lib/dpkg/lock-frontend"
old_status=0
env PATH="$bin:$PATH" \
  FAKE_BIN="$bin" \
  FAKE_STATE="$old_dir/state" \
  FAKE_LOCK_FILE="$old_lock" \
  FAKE_HOLDER_PID="$old_dir/holder.pid" \
  BROWSER=chromium \
  REAL_TIMEOUT="$real_timeout" \
  REAL_SLEEP="$real_sleep" \
  "$real_timeout" 60 bash "$work/old-step.sh" >"$work/old.log" 2>&1 || old_status=$?

if [ "$old_status" -eq 0 ]; then
  echo "FAIL: old step unexpectedly passed" >&2
  cat "$work/old.log" >&2
  exit 1
fi
if ! grep -q 'attempt 2 failed with status 1' "$work/old.log"; then
  echo "FAIL: old step did not fail on the held lock" >&2
  cat "$work/old.log" >&2
  exit 1
fi
cleanup_holder "$old_dir/holder.pid"

new_dir=$(prepare_case new)
new_lock="$new_dir/root/var/lib/dpkg/lock-frontend"
new_status=0
env PATH="$bin:$PATH" \
  FAKE_BIN="$bin" \
  FAKE_STATE="$new_dir/state" \
  FAKE_LOCK_FILE="$new_lock" \
  FAKE_HOLDER_PID="$new_dir/holder.pid" \
  VIPTV_INSTALL_BROWSER_ROOT="$new_dir/root" \
  REAL_TIMEOUT="$real_timeout" \
  REAL_SLEEP="$real_sleep" \
  "$real_timeout" 60 bash "$install_script" chromium >"$work/new.log" 2>&1 || new_status=$?

if [ "$new_status" -ne 0 ]; then
  echo "FAIL: new step failed with status $new_status" >&2
  cat "$work/new.log" >&2
  exit 1
fi
if ! grep -q 'attempt 1 failed with status 124' "$work/new.log"; then
  echo "FAIL: new step did not hit the simulated timeout" >&2
  cat "$work/new.log" >&2
  exit 1
fi
if ! grep -q 'DPkg::Lock::Timeout "60";' \
  "$new_dir/root/etc/apt/apt.conf.d/99-playwright-lock-timeout"; then
  echo "FAIL: new step did not configure the apt lock timeout" >&2
  exit 1
fi

echo "PASS: old step failed on the held lock"
echo "PASS: new step installed after stopping the lock holder"
