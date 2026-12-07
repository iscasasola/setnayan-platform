#!/bin/bash
# look5 (owner 2026-12-08 ~03:00): thinner vertical pleats + falling gold from the top (scene_look5.py, drapes_look5.py).
# QUEUED BEHIND v4 (controller 2026-12-08): waits until v4-check.txt exists, so only one Blender renders at a time.
# Renders into frames/look5_final (v4's frames/v5_final are never touched), builds the -look5 mp4s, runs the check.
# RESUME after an early stop: do NOT rerun this script (it clears frames/look5_final). Instead:
#   SCENE=final RES_H=720 SAMPLES=32 RANGE=<first missing>-721 blender -b -y -P scene_look5.py -- --anim
#   ./make_5min_look5.sh ; python3 check_loop_look5.py > look5-check.txt
cd "$(dirname "$0")"
{
  echo "queued $(date)"
  until [ -s v4-check.txt ]; do sleep 30; done
  echo "start $(date)"
  rm -rf frames/look5_final
  SCENE=final RES_H=720 SAMPLES=32 /opt/homebrew/bin/blender -b -y -P scene_look5.py -- --anim > render_look5.log 2>&1
  n=$(ls frames/look5_final 2>/dev/null | wc -l | tr -d ' ')
  echo "rendered $n frames at $(date)"
  if [ "$n" -ge 721 ]; then ./make_5min_look5.sh && echo "done $(date)"; else echo "STOPPED EARLY: $n of 721 frames"; fi
  { echo "checked $(date)"; python3 check_loop_look5.py; } > look5-check.txt 2>&1
  osascript -e "display notification \"$(grep -o 'VERDICT:.*' look5-check.txt | head -1)\" with title \"Cale-Ice monogram look5\"" 2>/dev/null
} > run_look5.log 2>&1
