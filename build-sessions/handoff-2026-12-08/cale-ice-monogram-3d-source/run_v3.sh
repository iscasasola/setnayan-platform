#!/bin/bash
# Detached job (owner 2026-12-07 23:15): v3 = a small dim halo instead of the tall vertical glow, and the
# names + date rise in with a warm bloom, then float and breathe. Only frames 88-625 change (the halo and
# the text are invisible outside them), so only those are re-rendered in place; then the loop is rebuilt.
cd "$(dirname "$0")"
{
  echo "start $(date)"
  SCENE=final RES_H=720 SAMPLES=32 RANGE=88-625 /opt/homebrew/bin/blender -b -y -P scene_v5.py -- --anim > render_v5_v3.log 2>&1
  echo "rendered at $(date)"
  ./make_5min.sh
  echo "done $(date)"
} > run_v3.log 2>&1
