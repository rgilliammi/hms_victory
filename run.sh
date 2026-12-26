#!/bin/sh
# Offline Blender work from Linux or Windows Git Bash.
set -eu
cd -P -- "$(dirname -- "$0")"
script=${1:?Supply a Python filename from scripts}
case "$script" in *[!a-zA-Z0-9_.-]*|'..'|'.') exit 2;; esac
test -f "scripts/$script" || { echo "Missing scripts/$script" >&2; exit 2; }
mkdir -p logs cache renders
log=$(mktemp "logs/$script.XXXXXX")
code=0
case "$(uname -s)" in
Linux)
  # Virtual address space is different from a Windows job memory limit.
  # Apply the Linux limit only when the caller explicitly requests it.
  if [ -n "${3:-}" ]; then
    case "$3" in *[!0-9]*|0) echo 'Expected whole GiB' >&2; exit 2;; esac
    ulimit -v "$(($3 * 1048576))"
  fi
  timeout --kill-after=15s "${2:-400}" blender -b --factory-startup --python-exit-code 1 -P "scripts/$script" > "$log" 2>&1 || code=$?
  ;;
MINGW*|MSYS*|CYGWIN*)
  blender=blender.exe
  powershell -NoProfile -File tools/run_limited.ps1 -CpuPercent 55 -MemoryGB "${3:-10}" -TimeoutSec "${2:-400}" -CommandLine "\"$blender\" -b --factory-startup --python-exit-code 1 -P scripts\\$script" > "$log" 2>&1 || code=$?
  ;;
*) echo 'Use Linux or Git Bash on Windows' >&2; exit 2;;
esac
tail -25 "$log"
printf 'Full log in %s\n' "$log"
exit "$code"
