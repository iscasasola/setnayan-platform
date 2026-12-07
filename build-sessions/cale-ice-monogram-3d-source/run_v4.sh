#!/bin/bash
# v4 (owner 2026-12-08): the drape set rebuilt for the 8:3 wall with simulated cloth swags (drape_sim.py →
# drape_cache/), no back glow, a subtle air ripple. The drapes change every frame, so the WHOLE loop is
# re-rendered (~2 h 40 min at ~13.3 s a frame), then the 5-minute loop + phone copy are built.
# Detached: runs without any Claude session; caffeinate keeps the Mac awake.
cd "$(dirname "$0")"
{
  echo "start $(date)"
  rm -rf frames/v5_final
  SCENE=final RES_H=720 SAMPLES=32 /opt/homebrew/bin/blender -b -y -P scene_v5.py -- --anim > render_v5_v4.log 2>&1
  n=$(ls frames/v5_final 2>/dev/null | wc -l | tr -d ' ')
  echo "rendered $n frames at $(date)"
  if [ "$n" -ge 721 ]; then ./make_5min.sh && echo "done $(date)"; else echo "STOPPED EARLY: $n of 721 frames"; fi
} > run_v4.log 2>&1
