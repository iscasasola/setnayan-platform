#!/bin/bash
# Detached overnight job (owner may switch accounts at 22:00): render the final scene at 1920×720 (v2: cast gold, halo, glint, fireflies), then
# build the 5-minute loop + phone copy. Runs independently of any Claude session; keeps the Mac awake.
cd "$(dirname "$0")"
{
  echo "start $(date)"
  rm -rf frames/v5_final
  SCENE=final RES_H=720 SAMPLES=32 /opt/homebrew/bin/blender -b -y -P scene_v5.py -- --anim > render_v5_final.log 2>&1
  echo "rendered $(ls frames/v5_final | wc -l) frames at $(date)"
  ./make_5min.sh
  echo "done $(date)"
} > run_final.log 2>&1
