#!/bin/bash
# Builds "Setnayan Countdown.app" from this folder and puts it in /Applications.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
DEST="${1:-/Applications}"
APP="$DEST/Setnayan Countdown.app"
BUILD="$(mktemp -d)"
trap 'rm -rf "$BUILD"' EXIT

osacompile -o "$BUILD/Setnayan Countdown.app" "$HERE/Setnayan Countdown.applescript"
RES="$BUILD/Setnayan Countdown.app/Contents/Resources"
cp "$HERE/render_countdown.py" "$RES/"
cp -R "$HERE/fonts" "$RES/"

# Icon: "5:00" in Fraunces Light on espresso, gold colon.
/usr/bin/python3 - "$HERE/fonts/fraunces-300.ttf" "$BUILD/icon.png" <<'EOF'
import sys
from PIL import Image, ImageDraw, ImageFont
f = ImageFont.truetype(sys.argv[1], 330); f.set_variation_by_axes([300])
im = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
d.rounded_rectangle([100, 100, 924, 924], radius=185, fill=(44, 42, 41))
x = 512 - (f.getlength("5") + f.getlength(":") + f.getlength("00")) / 2
for ch, col in (("5", (247, 244, 238)), (":", (203, 167, 102)), ("00", (247, 244, 238))):
    d.text((x, 640), ch, font=f, fill=col, anchor="ls"); x += f.getlength(ch)
d.rectangle([392, 712, 632, 716], fill=(203, 167, 102))
im.save(sys.argv[2])
EOF
ICONSET="$BUILD/applet.iconset"; mkdir "$ICONSET"
for s in 16 32 128 256 512; do
  sips -z $s $s "$BUILD/icon.png" --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) "$BUILD/icon.png" --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$RES/applet.icns"
cp "$RES/applet.icns" "$RES/droplet.icns"   # it accepts dropped folders, so macOS reads droplet.icns
rm -f "$RES/Assets.car"                     # the asset catalog would override the icon
/usr/libexec/PlistBuddy -c "Delete :CFBundleIconName" "$BUILD/Setnayan Countdown.app/Contents/Info.plist" 2>/dev/null || true

rm -rf "$APP"
cp -R "$BUILD/Setnayan Countdown.app" "$APP"
codesign --force --deep -s - "$APP" >/dev/null 2>&1 || true
touch "$APP"
echo "Installed: $APP"
