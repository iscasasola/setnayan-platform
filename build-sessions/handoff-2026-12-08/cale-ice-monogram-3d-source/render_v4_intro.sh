#!/bin/bash
cd "$(dirname "$0")"
INTROF=$(seq -s, 1 120 | sed 's/,$//')
OUT=v4 SAMPLES=20 /opt/homebrew/bin/blender -b -y -P scene_v2.py -- --redo "$INTROF" > render_v4_intro.log 2>&1
echo "intro frames saved: $(grep -c 'Saved:' render_v4_intro.log) at $(date +%H:%M)"
