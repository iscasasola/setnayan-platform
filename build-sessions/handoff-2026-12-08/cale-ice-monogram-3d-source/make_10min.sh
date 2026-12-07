#!/bin/bash
# 10-minute seamless loop = the 10 s cycle (frames 121–420) 60 times, stream-copied: no re-encode,
# so every cycle is bit-identical and the file's last frame runs straight into its first.
set -eu
cd "$(dirname "$0")"
S=/private/tmp/claude-501/s/971383966001/scratchpad
SRC="$PWD/cale-ice-monogram-seamless-loop-10s-1080p-v4.mp4"
: > $S/concat60.txt
for i in $(seq 60); do echo "file '$SRC'" >> $S/concat60.txt; done
ffmpeg -y -v error -f concat -safe 0 -i $S/concat60.txt -c copy -movflags +faststart "$PWD/cale-ice-monogram-seamless-loop-10min-1080p-v4.mp4"
ffprobe -v error -count_packets -show_entries format=duration,size:stream=nb_read_packets -of csv=p=0 "$PWD/cale-ice-monogram-seamless-loop-10min-1080p-v4.mp4"
