#!/bin/bash
# Resume look5 after Blender stalled at f_0571 (2026-12-08 06:38, memory leak filled swap).
# Renders the missing frames in 50-frame chunks, one fresh Blender per chunk, so memory never piles up.
# Never clears frames. Then builds the mp4s and writes look5-check.txt.
cd "$(dirname "$0")"
{
  echo "resume $(date)"
  for s in 572 622 672; do
    e=$((s+49)); [ $e -gt 721 ] && e=721
    echo "chunk $s-$e $(date)"
    SCENE=final RES_H=720 SAMPLES=32 RANGE=$s-$e /opt/homebrew/bin/blender -b -y -P scene_look5.py -- --anim > render_look5_$s.log 2>&1
  done
  n=$(ls frames/look5_final | wc -l | tr -d ' ')
  echo "rendered $n frames at $(date)"
  if [ "$n" -ge 721 ]; then ./make_5min_look5.sh && echo "done $(date)"; else echo "STOPPED EARLY: $n of 721 frames"; fi
  { echo "checked $(date)"; python3 check_loop_look5.py; } > look5-check.txt 2>&1
  osascript -e "display notification \"$(grep -o 'VERDICT:.*' look5-check.txt | head -1)\" with title \"Cale-Ice monogram look5\"" 2>/dev/null
} > resume_look5.log 2>&1
