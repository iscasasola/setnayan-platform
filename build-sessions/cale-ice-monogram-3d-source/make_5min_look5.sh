#!/bin/bash
# The 5-minute seamless loop from frames/look5_final (owner 2026-12-07: in/out every 5 minutes):
#   entrance f1–234 · hold f235–594 ×24 · exit f595–720   (f721 = f1, the empty stage, dropped)
# Each part is encoded on its own (each starts on a keyframe) and joined without re-encoding, so the
# 24 holds are bit-identical and the last frame runs straight into the first.
set -e
cd "$(dirname "$0")"; F=frames/look5_final; T=$(mktemp -d)
enc() { ffmpeg -y -v error -framerate 30 -start_number $1 -i $F/f_%04d.png -frames:v $2 \
        -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -g 60 -bf 2 "$T/$3.mp4"; }
enc 1 234 in; enc 235 360 hold; enc 595 126 out
{ echo "file '$T/in.mp4'"; for i in $(seq 24); do echo "file '$T/hold.mp4'"; done; echo "file '$T/out.mp4'"; } > $T/list.txt
ffmpeg -y -v error -f concat -safe 0 -i $T/list.txt -c copy cale-ice-monogram-5min-loop-1920x720-look5.mp4
# phone copy (under ~30 MB): HEVC two-pass at a fixed bitrate
ffmpeg -y -v error -i cale-ice-monogram-5min-loop-1920x720-look5.mp4 -c:v libx265 -b:v 700k -x265-params pass=1:log-level=error -tag:v hvc1 -an -f mp4 /dev/null -passlogfile $T/x
ffmpeg -y -v error -i cale-ice-monogram-5min-loop-1920x720-look5.mp4 -c:v libx265 -b:v 700k -x265-params pass=2:log-level=error -tag:v hvc1 -an -passlogfile $T/x cale-ice-monogram-5min-loop-1920x720-look5-phone.mp4
ls -la cale-ice-monogram-5min-loop-1920x720-look5*.mp4
ffprobe -v error -count_packets -show_entries stream=nb_read_packets -show_entries format=duration -of csv=p=0 cale-ice-monogram-5min-loop-1920x720-look5.mp4
