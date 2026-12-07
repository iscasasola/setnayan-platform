#!/bin/bash
# Detached follow-up (the Claude session ends before the render does): wait for run_v3.sh, check the loop
# points, write the verdict to v3-check.txt and pop a notification on the Mac. Usage: after_v3.sh <caffeinate pid>
cd "$(dirname "$0")"
PID="$1"
while kill -0 "$PID" 2>/dev/null; do sleep 60; done
if grep -q '^done' run_v3.log 2>/dev/null; then
  { echo "checked $(date)"; cat run_v3.log; echo; python3 check_loop.py; } > v3-check.txt 2>&1
  MSG=$(grep -o 'VERDICT:.*' v3-check.txt | head -1)
else
  { echo "render job ended WITHOUT finishing at $(date)"; cat run_v3.log; tail -30 render_v5_v3.log; } > v3-check.txt 2>&1
  MSG="Render stopped early - see v3-check.txt"
fi
osascript -e "display notification \"${MSG:-see v3-check.txt}\" with title \"Cale-Ice monogram v3\"" 2>/dev/null
