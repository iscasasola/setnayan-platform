#!/bin/bash
# After resume_look5.sh (pid in $1) ends: render any frames still missing from look5_final, one fresh Blender per gap,
# then rebuild the mp4s and rewrite look5-check.txt. Never clears frames.
cd "$(dirname "$0")"
{
  while kill -0 "$1" 2>/dev/null; do sleep 20; done
  echo "fill start $(date)"
  for try in 1 2; do
    miss=$(python3 -c "
import os
m=[i for i in range(1,722) if not os.path.exists(f'frames/look5_final/f_{i:04d}.png')]
r=[];s=None
for i in m:
  if s is None: s=p=i
  elif i==p+1: p=i
  else: r.append(f'{s}-{p}'); s=p=i
if s is not None: r.append(f'{s}-{p}')
print(' '.join(r))")
    [ -z "$miss" ] && break
    for r in $miss; do
      echo "try $try render $r $(date)"
      SCENE=final RES_H=720 SAMPLES=32 RANGE=$r /opt/homebrew/bin/blender -b -y -P scene_look5.py -- --anim > render_look5_fill_${r}_$try.log 2>&1 || echo "blender exit $? on $r"
    done
  done
  n=$(ls frames/look5_final | wc -l | tr -d ' ')
  echo "have $n frames $(date)"
  if [ "$n" -ge 721 ]; then ./make_5min_look5.sh && echo "done $(date)"; else echo "STILL MISSING: $n of 721"; fi
  { echo "checked $(date)"; python3 check_loop_look5.py; } > look5-check.txt 2>&1
  echo "fill end $(date)" > look5-fill-done.txt
  osascript -e "display notification \"$(grep -o 'VERDICT:.*' look5-check.txt | head -1)\" with title \"Cale-Ice monogram look5\"" 2>/dev/null
} > fill_look5.log 2>&1
