#!/bin/bash
# low-res motion test of all four v5 scenes: every 3rd frame at 25%, 6 samples → 10 fps previews
cd "$(dirname "$0")"
for sc in ${SCENES:-layers petals curtains highlight turn}; do
  case $sc in petals|write) L=420;; *) L=300;; esac
  rm -rf checks_v5_$sc
  FR=$(seq -s, 1 3 $L | sed 's/,$//')
  SCENE=$sc PCT=25 SAMPLES=6 /opt/homebrew/bin/blender -b -y -P scene_v5.py -- --frames "$FR" > test_v5_$sc.log 2>&1
  ffmpeg -y -v error -framerate 10 -pattern_type glob -i "checks_v5_$sc/f*.png" -vf "scale=960:-2:flags=lanczos" -c:v libx264 -crf 20 -pix_fmt yuv420p "$PWD/test_v5_$sc.mp4"
  echo "$sc: $(ls checks_v5_$sc | wc -l) frames at $(date +%H:%M)"
done
printf "file '%s'\n" "$PWD/test_v5_write.mp4" "$PWD/test_v5_layers.mp4" "$PWD/test_v5_petals.mp4" "$PWD/test_v5_curtains.mp4" "$PWD/test_v5_highlight.mp4" "$PWD/test_v5_turn.mp4" > /private/tmp/claude-501/s/971383966001/scratchpad/v5list.txt
ffmpeg -y -v error -f concat -safe 0 -i /private/tmp/claude-501/s/971383966001/scratchpad/v5list.txt -c copy "$PWD/scenes-test-lowres-v5.mp4" && echo "combined ok"
