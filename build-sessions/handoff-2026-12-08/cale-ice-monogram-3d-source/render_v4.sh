#!/bin/bash
# v4: visible breeze + seamless hold loop. Loop frames first, then the intro.
set -u
cd "$(dirname "$0")"
S=/private/tmp/claude-501/s/971383966001/scratchpad
LOOPF=$(seq -s, 121 420 | sed 's/,$//')
OUT=v4 SAMPLES=20 /opt/homebrew/bin/blender -b -y -P scene_v2.py -- --redo "$LOOPF" > render_v4_hold.log 2>&1
echo "hold frames saved: $(grep -c 'Saved:' render_v4_hold.log) at $(date +%H:%M)"
rm -rf $S/seqloop; mkdir -p $S/seqloop; n=0
for rep in 1 2 3; do for f in $(seq 121 420); do n=$((n+1)); ln -s "$PWD/frames/v4/f_$(printf %04d $f).png" "$S/seqloop/s_$(printf %04d $n).png"; done; done
ffmpeg -y -v error -framerate 30 -i "$S/seqloop/s_%04d.png" -c:v libx264 -crf 16 -preset slow -pix_fmt yuv420p -movflags +faststart "$PWD/cale-ice-monogram-seamless-loop-30s-1080p-v4.mp4"
ffmpeg -y -v error -framerate 30 -start_number 121 -i "$PWD/frames/v4/f_%04d.png" -frames:v 300 -c:v libx264 -crf 16 -preset slow -pix_fmt yuv420p -movflags +faststart "$PWD/cale-ice-monogram-seamless-loop-10s-1080p-v4.mp4"
echo "loops encoded at $(date +%H:%M)"
