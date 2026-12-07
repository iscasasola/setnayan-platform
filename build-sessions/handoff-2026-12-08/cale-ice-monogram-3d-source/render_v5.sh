#!/bin/bash
# full 1080p render of the v5 scenes, one after another → frames/v5_<scene>/f_####.png
cd "$(dirname "$0")"
for sc in ${SCENES:-write layers petals curtains highlight turn}; do
  echo "$sc: start $(date +%H:%M)"
  SCENE=$sc SAMPLES=20 /opt/homebrew/bin/blender -b -y -P scene_v5.py -- --anim > render_v5_$sc.log 2>&1
  echo "$sc: $(ls frames/v5_$sc | wc -l) frames at $(date +%H:%M)"
done
