#!/usr/bin/env python3
"""Setnayan Countdown — up to 60 photos -> a silent 5:00 polaroid-collage countdown.

The look follows specs DECISION_LOG row 2026-12-07 "COUNTDOWN VIDEO":
polaroid prints on ivory, one new print every ~5 s, tilt -4..+4 deg,
Fraunces Light M:SS top-right (espresso digits, gold colon), a gold progress
hairline, an italic deep-gold couple line, the last 10 s as single numerals
on espresso, and the couple's names with a gold ampersand at 0.

Usage:
  render_countdown.py --photos DIR --names "Cale & Ice" --shapes 16x9,4x3,9x16 --out DIR
  render_countdown.py ... --still 0,120,295,302   (PNG previews instead of video)
"""
import argparse
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

HERE = Path(__file__).resolve().parent
FONT_LIGHT = HERE / "fonts" / "fraunces-300.ttf"
FONT_ITALIC = HERE / "fonts" / "fraunces-300-italic.ttf"

FPS = 30
COUNTDOWN_S = 300          # 5:00
FINAL_S = 10               # last 10 s: one numeral at a time
END_HOLD_S = 5             # names card after 0
XFADE_S = 1.2              # print swap: 0.6 s out, 0.6 s in
MAX_PHOTOS = 60

IVORY = (247, 244, 238)
ESPRESSO = (44, 42, 41)
GOLD = (169, 131, 75)
DEEP_GOLD = (140, 105, 50)
LIGHT_GOLD = (203, 167, 102)
PAPER = (253, 251, 247)

# Slots: (centre x, centre y) as fractions of the frame; print long side as a
# fraction of the frame's short side. The top-right corner stays clear for the timer.
SHAPES = {
    "16x9": dict(W=1920, H=1080, long=0.47, order=[0, 3, 1, 4, 2],
                 slots=[(0.15, 0.31), (0.41, 0.36), (0.64, 0.61), (0.24, 0.73), (0.87, 0.69)]),
    "4x3": dict(W=1440, H=1080, long=0.50, order=[0, 2, 1, 3],
                slots=[(0.22, 0.33), (0.52, 0.37), (0.30, 0.74), (0.75, 0.70)]),
    "9x16": dict(W=1080, H=1920, long=0.62, order=[0, 2, 1],
                 slots=[(0.36, 0.33), (0.62, 0.57), (0.38, 0.80)]),
}

PHOTO_EXT = {".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp", ".tif", ".tiff"}


# ---------------------------------------------------------------- helpers

def font(path, size):
    f = ImageFont.truetype(str(path), size)
    try:
        f.set_variation_by_axes([300])  # the files default to weight 900
    except Exception:
        pass
    return f


def smooth(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def progress(path, pct, msg):
    if not path:
        print(f"{pct:5.1f}%  {msg}", flush=True)
        return
    tmp = path + ".tmp"
    with open(tmp, "w") as fh:
        fh.write(f"{int(pct)}|{msg}")
    os.replace(tmp, path)


def find_ffmpeg():
    for p in ("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", shutil.which("ffmpeg") or ""):
        if p and os.path.exists(p):
            return p
    raise SystemExit("ffmpeg is not installed. Install it with: brew install ffmpeg")


def natural_key(name):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", name)]


def date_taken(img):
    try:
        exif = img.getexif()
        v = exif.get_ifd(0x8769).get(36867) or exif.get(306)
        return str(v) if v else None
    except Exception:
        return None


def load_photos(folder, workdir):
    files = sorted((p for p in Path(folder).iterdir()
                    if p.is_file() and p.suffix.lower() in PHOTO_EXT and not p.name.startswith(".")),
                   key=lambda p: natural_key(p.name))
    if not files:
        raise SystemExit("No photos found in that folder (JPG, PNG, HEIC, WEBP, TIFF).")
    out = []
    for p in files:
        src = p
        if p.suffix.lower() in {".heic", ".heif"}:
            # Pillow cannot read HEIC; macOS's built-in sips can.
            src = Path(workdir) / (p.stem + f"-{len(out)}.jpg")
            subprocess.run(["/usr/bin/sips", "-s", "format", "jpeg", str(p), "--out", str(src)],
                           check=True, capture_output=True)
        img = Image.open(src)
        orig_px = img.size[0] * img.size[1]  # before draft() shrinks it
        taken = date_taken(img)
        img.draft("RGB", (1600, 1600))
        img = ImageOps.exif_transpose(img).convert("RGB")
        img.thumbnail((1600, 1600), Image.LANCZOS)
        out.append((taken, p.name, img, orig_px))
    if all(item[0] for item in out):
        out.sort(key=lambda x: (x[0], natural_key(x[1])))  # date taken
    out, skipped = drop_duplicates(out)  # the first copy stays, in its place
    total = len(out)
    return [item[2] for item in out[:MAX_PHOTOS]], total, skipped


# ---------------------------------------------------------------- duplicates
# The same 64-bit DCT pHash as the website's lib/perceptual-hash.ts:
# 32x32 grayscale -> 2-D DCT-II -> top-left 8x8 minus the DC term ->
# 63 bits, each "above the median". A re-saved, resized or re-compressed copy
# lands within a few bits; two different photographs land far apart.
# Measured 2026-12-08 on 34 photos: re-saved / resized / re-compressed /
# brightened / PNG copies land 0-4 bits away, a 3% crop 1-16, and the two
# CLOSEST different photographs 18. 10 catches every copy and most light
# crops with 8 bits of margin before two different photos would merge.
DUPLICATE_MAX_BITS = 10


def _dct_basis(n=32, k=8):
    import numpy as np
    i = np.arange(n)
    return np.cos(((2 * i[None, :] + 1) * np.arange(k)[:, None] * np.pi) / (2 * n))


def phash(img):
    import numpy as np
    luma = np.asarray(img.convert("L").resize((32, 32), Image.BILINEAR), dtype=np.float64)
    B = _dct_basis()
    low = B @ luma @ B.T                    # 8x8 low frequencies
    coeffs = low.flatten()[1:]              # drop DC (overall brightness)
    bits = coeffs > np.median(coeffs)
    return int("".join("1" if b else "0" for b in bits), 2)


def hamming(a, b):
    return bin(a ^ b).count("1")


def _better(a, b):
    """Of two copies, the larger original; on a tie the plainer name
    (copies usually gain " (1)", " copy", "-2")."""
    if a[3] != b[3]:
        return a if a[3] > b[3] else b
    return a if len(Path(a[1]).stem) <= len(Path(b[1]).stem) else b


def drop_duplicates(items):
    """One photo per fingerprint: the better copy stays, in the first copy's place."""
    kept, hashes, skipped = [], [], []
    for item in items:
        h = phash(item[2])
        match = next((i for i, k in enumerate(hashes) if hamming(h, k) <= DUPLICATE_MAX_BITS), None)
        if match is None:
            hashes.append(h)
            kept.append(item)
            continue
        winner = _better(kept[match], item)
        loser = item if winner is kept[match] else kept[match]
        kept[match] = winner
        skipped.append(loser[1])
    return kept, skipped


# ---------------------------------------------------------------- drawing

def make_print(photo, long_side, tilt_deg):
    """A polaroid print: paper border, thicker chin, soft shadow, tilted.
    The whole photo is shown, never cropped."""
    S = 2  # supersample for clean rotated edges
    L = long_side * S
    side = round(L * 0.045)
    chin = round(L * 0.14)
    pw, ph = photo.size
    if pw >= ph:
        iw = L - 2 * side
        ih = round(iw * ph / pw)
    else:
        ih = L - side - chin
        iw = round(ih * pw / ph)
    cw, ch = iw + 2 * side, ih + side + chin

    pad = round(L * 0.08)
    canvas = Image.new("RGBA", (cw + 2 * pad, ch + 2 * pad), (0, 0, 0, 0))
    shadow = Image.new("L", canvas.size, 0)
    off = round(L * 0.014)
    ImageDraw.Draw(shadow).rectangle([pad, pad + off, pad + cw, pad + ch + off], fill=95)
    shadow = shadow.filter(ImageFilter.GaussianBlur(L * 0.022))
    canvas.paste(Image.new("RGBA", canvas.size, (30, 24, 18, 255)), (0, 0), shadow)
    card = Image.new("RGBA", (cw, ch), PAPER + (255,))
    card.paste(photo.resize((iw, ih), Image.LANCZOS), (side, side))
    canvas.paste(card, (pad, pad))
    canvas = canvas.rotate(tilt_deg, resample=Image.BICUBIC, expand=True)
    return canvas.resize((canvas.width // S, canvas.height // S), Image.LANCZOS)


def tilt_for(i):
    return ((i * 41) % 9) - 4  # same deterministic tilt as the venue wall


def background(W, H, colour):
    bg = Image.new("RGB", (W, H), colour)
    # A very soft vignette so the ivory reads as paper, not a flat fill.
    v = Image.new("L", (W // 8, H // 8), 0)
    ImageDraw.Draw(v).ellipse([-W // 40, -H // 40, W // 8 + W // 40, H // 8 + H // 40], fill=255)
    v = v.filter(ImageFilter.GaussianBlur(min(W, H) / 60)).resize((W, H), Image.BILINEAR)
    shade = Image.new("RGB", (W, H), tuple(int(c * 0.93) for c in colour))
    return Image.composite(bg, shade, v)


class Layout:
    def __init__(self, shape, names, bg_colour):
        cfg = SHAPES[shape]
        self.W, self.H = cfg["W"], cfg["H"]
        self.short = min(self.W, self.H)
        self.cfg = cfg
        self.names = names
        self.bg = background(self.W, self.H, bg_colour)
        self.dark = Image.new("RGB", (self.W, self.H), ESPRESSO)

        # timer block, top-right
        self.t_size = round(self.short * 0.15)
        self.t_font = font(FONT_LIGHT, self.t_size)
        self.margin = round(self.short * 0.06)
        dw = max(self.t_font.getlength(d) for d in "0123456789")
        self.digit_w = dw
        self.colon_w = self.t_font.getlength(":") * 1.15
        self.timer_w = round(dw * 3 + self.colon_w)
        self.line_h = max(2, round(self.short / 540))
        self.c_font = font(FONT_ITALIC, round(self.t_size * 0.24))
        asc, desc = self.t_font.getmetrics()
        self.cap = -self.t_font.getbbox("0", anchor="ls")[1]
        self.timer_cache = {}

        # last-10 numerals and the end card
        self.n_font = font(FONT_LIGHT, round(self.short * 0.46))
        self.n_cap = -self.n_font.getbbox("0", anchor="ls")[1]

    # --- timer patch (RGBA, placed top-right)
    def timer_patch(self, seconds_left):
        if seconds_left in self.timer_cache:
            return self.timer_cache[seconds_left]
        m, s = divmod(seconds_left, 60)
        pw = self.timer_w + 8
        ph = round(self.cap + self.t_size * 0.75)
        if self.names:
            ph += round(self.t_size * 0.45)
        patch = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
        d = ImageDraw.Draw(patch)
        base = self.cap + 4
        x = pw - self.timer_w
        chars = [(str(m), ESPRESSO, self.digit_w), (":", GOLD, self.colon_w),
                 (str(s // 10), ESPRESSO, self.digit_w), (str(s % 10), ESPRESSO, self.digit_w)]
        for ch, col, w in chars:
            cx = x + w / 2
            d.text((cx, base), ch, font=self.t_font, fill=col, anchor="ms")
            x += w
        self.line_y = round(base + self.t_size * 0.22)
        if self.names:
            d.text((pw, self.line_y + self.line_h + round(self.t_size * 0.22)), self.names,
                   font=self.c_font, fill=DEEP_GOLD, anchor="ra")
        self.timer_cache[seconds_left] = patch
        return patch

    def put_timer(self, img, seconds_left, frac_left):
        patch = self.timer_patch(seconds_left)
        x0 = self.W - self.margin - patch.width
        y0 = self.margin - 4
        img.paste(patch, (x0, y0), patch)
        d = ImageDraw.Draw(img)
        lx1 = self.W - self.margin
        lx0 = lx1 - self.timer_w
        ly = y0 + self.line_y
        d.rectangle([lx0, ly, lx1, ly + self.line_h - 1], fill=blend(img.getpixel((lx0, ly + 2)), GOLD, 0.25))
        fill_w = round(self.timer_w * frac_left)
        if fill_w > 0:
            d.rectangle([lx1 - fill_w, ly, lx1, ly + self.line_h - 1], fill=GOLD)

    # --- single numeral, last 10 s
    def numeral(self, n, alpha=1.0):
        img = self.dark.copy()
        d = ImageDraw.Draw(img)
        base = round(self.H / 2 + self.n_cap / 2)
        col = blend(ESPRESSO, IVORY, alpha)
        d.text((self.W / 2, base), str(n), font=self.n_font, fill=col, anchor="ms")
        rw = round(self.short * 0.10)
        ry = base + round(self.short * 0.07)
        d.rectangle([self.W // 2 - rw // 2, ry, self.W // 2 + rw // 2, ry + self.line_h - 1], fill=LIGHT_GOLD)
        return img

    # --- names card at 0
    def end_card(self, alpha=1.0):
        img = self.dark.copy()
        if not self.names:
            return img
        d = ImageDraw.Draw(img)
        parts = re.split(r"\s*(?:&|\band\b)\s*", self.names, maxsplit=1)
        a, b = (parts + [""])[:2]
        size = round(self.short * 0.15)
        nf, af = font(FONT_LIGHT, size), font(FONT_ITALIC, size)
        ivory = blend(ESPRESSO, IVORY, alpha)
        gold = blend(ESPRESSO, LIGHT_GOLD, alpha)
        cap = -nf.getbbox("C", anchor="ls")[1]
        gap = size * 0.28
        one_line = nf.getlength(a) + af.getlength("&") + nf.getlength(b) + 2 * gap
        if b and one_line <= self.W * 0.86:
            x = (self.W - one_line) / 2
            y = self.H / 2 + cap / 2
            d.text((x, y), a, font=nf, fill=ivory, anchor="ls"); x += nf.getlength(a) + gap
            d.text((x, y), "&", font=af, fill=gold, anchor="ls"); x += af.getlength("&") + gap
            d.text((x, y), b, font=nf, fill=ivory, anchor="ls")
        elif b:
            step = size * 1.15
            y0 = self.H / 2 - step + cap / 2
            for i, (txt, f, col) in enumerate([(a, nf, ivory), ("&", af, gold), (b, nf, ivory)]):
                d.text((self.W / 2, y0 + i * step), txt, font=f, fill=col, anchor="ms")
        else:
            d.text((self.W / 2, self.H / 2 + cap / 2), a, font=nf, fill=ivory, anchor="ms")
        return img


def blend(c1, c2, a):
    return tuple(round(x + (y - x) * a) for x, y in zip(c1, c2))


# ---------------------------------------------------------------- timeline

class Timeline:
    def __init__(self, layout, photos):
        cfg = layout.cfg
        self.L = layout
        n_slots = len(cfg["slots"])
        while len(photos) < n_slots:
            photos = photos + photos
        self.photos = photos
        self.n_slots = n_slots
        long_px = round(layout.short * cfg["long"])
        self.prints = [make_print(p, long_px, tilt_for(i)) for i, p in enumerate(photos)]
        swaps = len(photos) - n_slots
        span = COUNTDOWN_S - FINAL_S
        self.interval = span / (swaps + 1) if swaps > 0 else span + 1
        self.swap_times = [self.interval * (j + 1) for j in range(swaps)]
        # slot contents after each swap
        state = list(range(n_slots))
        self.states = [tuple(state)]
        for j in range(swaps):
            state[cfg["order"][j % n_slots]] = n_slots + j
            self.states.append(tuple(state))
        self.collage_cache = {}

    def compose(self, state):
        """Background + prints for a slot->photo tuple (None leaves a slot empty)."""
        if state not in self.collage_cache:
            if len(self.collage_cache) > 4:
                self.collage_cache.pop(next(iter(self.collage_cache)))
            img = self.L.bg.copy()
            W, H = self.L.W, self.L.H
            for slot, (fx, fy) in enumerate(self.L.cfg["slots"]):
                if state[slot] is None:
                    continue
                pr = self.prints[state[slot]]
                img.paste(pr, (round(fx * W - pr.width / 2), round(fy * H - pr.height / 2)), pr)
            self.collage_cache[state] = img
        return self.collage_cache[state]

    def collage(self, s):
        return self.compose(self.states[s])

    def gap(self, s):
        """State s-1 with the slot about to change left empty."""
        st = list(self.states[s - 1])
        st[self.L.cfg["order"][(s - 1) % self.n_slots]] = None
        return self.compose(tuple(st))

    def swaps_done(self, t):
        n = 0
        for st in self.swap_times:
            if st <= t:
                n += 1
            else:
                break
        return n

    def key(self, f):
        t = f / FPS
        L = self.L
        end = COUNTDOWN_S - FINAL_S
        if t < end:
            left = COUNTDOWN_S - t
            secs = math.ceil(left - 1e-9)
            s = self.swaps_done(t)
            xf = -1
            if s > 0:
                since = t - self.swap_times[s - 1]
                if since < XFADE_S:
                    xf = int(since * FPS)
            line = round(L.timer_w * left / COUNTDOWN_S)
            return ("c", s, xf, secs, line)
        if t < end + 0.5:
            return ("x", int((t - end) * FPS))
        if t < COUNTDOWN_S:
            n = math.ceil(COUNTDOWN_S - t - 1e-9)
            local = t - (COUNTDOWN_S - n)
            return ("n", n, min(int(local * FPS), 8))
        return ("e", min(int((t - COUNTDOWN_S) * FPS), 24))

    def build(self, k):
        L = self.L
        kind = k[0]
        if kind == "c":
            _, s, xf, secs, line = k
            img = self.collage(s)
            if xf >= 0:
                # two steps, so tilted prints never ghost over each other:
                # the old print lifts away, then the new one settles in
                half = XFADE_S * FPS / 2
                if xf < half:
                    img = Image.blend(self.collage(s - 1), self.gap(s), smooth((xf + 1) / half))
                else:
                    img = Image.blend(self.gap(s), img, smooth((xf + 1 - half) / half))
            else:
                img = img.copy()
            L.put_timer(img, secs, line / L.timer_w)
            return img
        if kind == "x":
            a = smooth((k[1] + 1) / (0.5 * FPS))
            last = self.collage(len(self.states) - 1).copy()
            L.put_timer(last, FINAL_S, FINAL_S / COUNTDOWN_S)
            return Image.blend(last, L.numeral(FINAL_S), a)
        if kind == "n":
            _, n, fr = k
            return L.numeral(n, 1.0 if n == FINAL_S else 0.35 + 0.65 * smooth((fr + 1) / 8))
        return L.end_card(smooth((k[1] + 1) / 24))

    def frame(self, f):
        return self.build(self.key(f))


# ---------------------------------------------------------------- main

def render_video(tl, out_path, ffmpeg, on_progress):
    L = tl.L
    total_s = COUNTDOWN_S + (END_HOLD_S if L.names else 0)
    n_frames = total_s * FPS
    cmd = [ffmpeg, "-y", "-loglevel", "error",
           "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{L.W}x{L.H}", "-r", str(FPS), "-i", "-",
           "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
           "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-profile:v", "high",
           "-g", str(FPS * 2), "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
           "-movflags", "+faststart", "-an", str(out_path)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    last_key, data = None, None
    try:
        for f in range(n_frames):
            k = tl.key(f)
            if k != last_key:
                data = tl.build(k).tobytes()
                last_key = k
            proc.stdin.write(data)
            if f % FPS == 0:
                on_progress(f / n_frames)
        proc.stdin.close()
    except BrokenPipeError:
        pass
    if proc.wait() != 0:
        raise SystemExit("ffmpeg could not write the video.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--photos", required=True)
    ap.add_argument("--names", default="")
    ap.add_argument("--shapes", default="16x9,4x3,9x16")
    ap.add_argument("--out", required=True)
    ap.add_argument("--bg", default="#F7F4EE", help="background colour (the event motif), hex")
    ap.add_argument("--progress", default="")
    ap.add_argument("--still", default="", help="comma-separated seconds: write PNG previews instead")
    a = ap.parse_args()

    shapes = [s for s in a.shapes.split(",") if s in SHAPES]
    if not shapes:
        raise SystemExit("No screen shape chosen.")
    bg = tuple(int(a.bg.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))
    names = " ".join(a.names.split())
    out = Path(a.out).expanduser()
    out.mkdir(parents=True, exist_ok=True)

    try:
        progress(a.progress, 0, "Reading the photos…")
        with tempfile.TemporaryDirectory() as work:
            photos, found, skipped = load_photos(a.photos, work)
        ffmpeg = None if a.still else find_ffmpeg()

        for i, shape in enumerate(shapes):
            label = shape.replace("x", ":")
            progress(a.progress, 100 * i / len(shapes), f"Laying out the {label} prints…")
            tl = Timeline(Layout(shape, names, bg), photos)
            if a.still:
                for sec in a.still.split(","):
                    tl.frame(round(float(sec) * FPS)).save(out / f"still-{shape}-{sec}s.png")
                continue
            dest = out / f"countdown-{shape}.mp4"
            render_video(tl, dest, ffmpeg, lambda p, i=i, label=label: progress(
                a.progress, 100 * (i + p) / len(shapes), f"Rendering {label} — {round(p * 100)}%"))
        note = f"{len(photos)} photos" + (f" (first 60 of {found})" if found > MAX_PHOTOS else "")
        if skipped:
            note += f", {len(skipped)} duplicate{'s' if len(skipped) > 1 else ''} left out ({', '.join(skipped[:5])}{'…' if len(skipped) > 5 else ''})"
        progress(a.progress, 100, f"done|{out}|{note}")
    except SystemExit as e:
        progress(a.progress, 100, f"error|{e}")
        raise
    except Exception as e:  # surface any failure to the app instead of a silent stop
        progress(a.progress, 100, f"error|{type(e).__name__}: {e}")
        raise


if __name__ == "__main__":
    main()
