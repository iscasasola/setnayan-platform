#!/bin/bash
# Detached follow-up: wait for run_v4.sh, check both loop points + the file, write v4-check.txt, notify the Mac.
# Usage: after_v4.sh <pid of the run_v4.sh job>
cd "$(dirname "$0")"
PID="$1"
while kill -0 "$PID" 2>/dev/null; do sleep 60; done
if grep -q '^done' run_v4.log 2>/dev/null; then
  { echo "checked $(date)"; cat run_v4.log; echo; python3 check_loop.py; } > v4-check.txt 2>&1
  MSG=$(grep -o 'VERDICT:.*' v4-check.txt | head -1)
else
  { echo "render job ended WITHOUT finishing at $(date)"; cat run_v4.log; tail -30 render_v5_v4.log; } > v4-check.txt 2>&1
  MSG="Render stopped early - see v4-check.txt"
fi
osascript -e "display notification \"${MSG:-see v4-check.txt}\" with title \"Cale-Ice monogram v4\"" 2>/dev/null
