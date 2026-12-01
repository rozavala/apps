#!/usr/bin/env bash
# Run Playwright on the DEV box without overloading it (#680).
#
#   tools/pw-run.sh tests/unit                 # whole unit suite
#   tools/pw-run.sh tests/e2e/foo.spec.js -g x # any `playwright test` arguments
#
# - Machine-wide cap: at most PW_SLOTS runs (default 2) at the same time,
#   across every clone and agent on this machine. Extra runs wait for a slot
#   (flock on lock files in PW_LOCK_DIR) instead of starting more browsers.
# - Each run uses 2 workers (playwright.config.js; PW_WORKERS overrides),
#   so by default no more than 4 test workers run on the machine at once.
# - Port: PW_PORT, or the first free port in 8101-8199.
# - Cleanup: when the run exits, times out or is interrupted, every process
#   it started (its headless Chrome processes and its http-server) is
#   stopped. Only this run's processes: never a name pattern that could match
#   another agent's run or the desktop browser.
set -uo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
slots="${PW_SLOTS:-2}"
lock_dir="${PW_LOCK_DIR:-${XDG_RUNTIME_DIR:-/tmp}/zs-playwright-slots}"
mkdir -p "$lock_dir"

# --- take a slot ----------------------------------------------------------
exec 9>/dev/null
got=""
for i in $(seq 1 "$slots"); do
  exec 9>"$lock_dir/slot-$i"
  if flock -n 9; then got="$i"; break; fi
done
if [ -z "$got" ]; then
  got=$(( (RANDOM % slots) + 1 ))
  echo "pw-run: all $slots test slots are busy; waiting for slot $got..." >&2
  exec 9>"$lock_dir/slot-$got"
  flock 9
fi
echo "pw-run: slot $got of $slots (lock dir $lock_dir)" >&2

# --- pick a port ----------------------------------------------------------
port_free() { ! ss -tln 2>/dev/null | grep -q ":$1 "; }
if [ -z "${PW_PORT:-}" ]; then
  for p in $(seq 8101 8199); do
    if port_free "$p"; then PW_PORT="$p"; break; fi
  done
fi
: "${PW_PORT:?no free port in 8101-8199}"
export PW_PORT

# --- run, and always clean up what this run started ------------------------
# Job control gives the run its own process group (pgid = its pid). Playwright
# starts each Chrome in a session of its own, so the group alone would miss
# them: cleanup collects every descendant of the run (Chrome and its helpers,
# http-server, workers) and stops exactly those processes.
cd "$root"
set -m
npx playwright test -c "$root/tools/pw-local.config.js" "$@" 9>&- &
run=$!
set +m

descendants() {
  local p
  for p in $(ps -o pid= --ppid "$1" 2>/dev/null); do
    echo "$p"
    descendants "$p"
  done
}
cleaned=""
cleanup() {
  [ -n "$cleaned" ] && return
  cleaned=1
  local procs
  procs="$(pgrep -g "$run" 2>/dev/null) $(descendants "$run")"
  procs="$(echo $procs)"
  [ -z "$procs" ] && return
  kill -TERM $procs 2>/dev/null
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    ps -o pid= -p "${procs// /,}" >/dev/null 2>&1 || return
    timeout 0.5 tail -f /dev/null 2>/dev/null
  done
  kill -KILL $procs 2>/dev/null
}
trap 'cleanup; exit 130' INT
trap 'cleanup; exit 143' TERM HUP
trap cleanup EXIT

wait "$run"
status=$?
cleanup
exit "$status"
