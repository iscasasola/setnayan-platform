# The app's logo is an INTERLACE: where one stroke passes under another, it is cut (a knockout gap).
# This builds, from the exact SVG ink, (1) a bridge polygon for every cut, so each letter can be drawn
# as ONE WHOLE STROKE, and (2) a "cut map" that opens each cut from the crossing outward, in the shader.
#   python3 prep_cuts.py <dir with layer_I.png / layer_C.png rasterised at 1 px = 1 body unit>
import sys, json, math, numpy as np
from PIL import Image, ImageDraw
D = sys.argv[1]; OUT = 'cutdata'
M = {n: np.array(Image.open(f'{D}/layer_{n}.png').convert('L')) < 128 for n in 'IC'}
I, C = M['I'], M['C']

def hull(pts):
    pts = sorted(set(map(tuple, pts)))
    def half(seq):
        h = []
        for p in seq:
            while len(h) >= 2 and (h[-1][0]-h[-2][0])*(p[1]-h[-2][1]) - (h[-1][1]-h[-2][1])*(p[0]-h[-2][0]) <= 0: h.pop()
            h.append(p)
        return h
    lo, up = half(pts), half(pts[::-1]); return lo[:-1] + up[:-1]

def fill(poly):
    im = Image.new('L', (2048, 2048), 0); ImageDraw.Draw(im).polygon([tuple(p) for p in poly], fill=255)
    return np.array(im) > 0

def u_along(gap, v):
    """0 at the middle of the cut (across the stroke), 1 at the ink edge — per line across the stroke."""
    ys, xs = np.nonzero(gap); u = np.full(gap.shape, 2.0, np.float32)
    t = xs * v[0] + ys * v[1]; s = np.round(-xs * v[1] + ys * v[0]).astype(int)
    for b in np.unique(s):
        k = s == b; lo, hi = t[k].min(), t[k].max(); mid, hl = (lo + hi) / 2, max((hi - lo) / 2, 0.5)
        u[ys[k], xs[k]] = np.abs(t[k] - mid) / hl
    return u

bridges = {'I': [], 'C': []}; cut = {n: np.full((2048, 2048), 2.0, np.float32) for n in 'IC'}

# I: four cuts in a vertical stem — each one is the stem slab between two pieces
col = np.zeros_like(I)
xs = np.nonzero(I.any(0))[0]
for x in range(xs.min(), xs.max() + 1):
    ys = np.nonzero(I[:, x])[0]
    if len(ys) < 2: continue
    gaps = np.nonzero(np.diff(ys) > 1)[0]
    for g in gaps:
        a, b = ys[g], ys[g + 1]
        if b - a < 190: col[a + 1:b, x] = True
from collections import deque
lab = np.zeros(col.shape, int); n = 0
for y0, x0 in zip(*np.nonzero(col)):
    if lab[y0, x0]: continue
    n += 1; q = deque([(y0, x0)]); lab[y0, x0] = n
    while q:
        y, x = q.popleft()
        for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
            yy, xx = y+dy, x+dx
            if col[yy, xx] and not lab[yy, xx]: lab[yy, xx] = n; q.append((yy, xx))
for k in range(1, n + 1):
    blob = lab == k
    if blob.sum() < 400: continue                          # serif-corner slivers are not cuts
    ys, xs = np.nonzero(blob); poly = hull(np.c_[xs, ys]); bridges['I'].append([list(map(float, p)) for p in poly])
    u = u_along(blob, (0.0, 1.0)); cut['I'][blob] = u[blob]
    print(f'I cut {k}: {blob.sum()} px around y {ys.mean():.0f}')

# C: five cuts, each between two measured stroke ends (body units): under the I ×2, under itself ×3
C_CUTS = [((979, 997), (1069, 977)), ((978, 1155), (1070, 1058)),
          ((745, 997), (845, 1008)), ((1220, 722), (1237, 700)), ((1375, 870), (1402, 856))]
for (ax, ay), (bx, by) in C_CUTS:
    A, B = np.array([ax, ay], float), np.array([bx, by], float); v = (B - A) / np.linalg.norm(B - A); nrm = np.array([-v[1], v[0]])
    def end(P, sgn):          # walk out from the middle: skip ink (the over-stroke), skip the gap, first ink = the end
        Mid = (A + B) / 2; t = 0.0; seen_gap = False
        while t < 200:
            p = Mid + sgn * t * v; on = C[int(round(p[1])), int(round(p[0]))]
            if not on: seen_gap = True
            elif seen_gap: return t
            t += 0.5
        raise SystemExit(f'no end found for cut at {Mid}')
    Mid = (A + B) / 2; ta, tb = end(A, -1), end(B, +1)
    ys, xs = np.nonzero(C[int(Mid[1])-120:int(Mid[1])+120, int(Mid[0])-120:int(Mid[0])+120])
    xs = xs + int(Mid[0]) - 120; ys = ys + int(Mid[1]) - 120
    P = np.c_[xs, ys] - Mid; t = P @ v; s = P @ nrm
    sl = (np.abs(s) < 30) & (((t <= -ta) & (t >= -ta - 8)) | ((t >= tb) & (t <= tb + 8)))
    poly = hull(np.c_[xs[sl], ys[sl]]); bridges['C'].append([list(map(float, p)) for p in poly])
    blob = fill(poly) & ~C
    u = u_along(blob, v); cut['C'][blob] = u[blob]
    print(f'C cut at ({Mid[0]:.0f},{Mid[1]:.0f}): ends -{ta:.1f} / +{tb:.1f}, gap {blob.sum()} px')

json.dump(bridges, open(f'{OUT}/bridges.json', 'w'))
for k in 'IC': np.save(f'{OUT}/cut_{k}.npy', cut[k])
# proof picture: the whole letters (bridges filled) and each cut's opening order
px = np.full((2048, 2048, 3), 255, np.uint8); px[I] = (150, 175, 235); px[C] = (220, 90, 60)
for k, colr in (('I', (20, 50, 200)), ('C', (0, 150, 0))):
    g = cut[k] < 1.5; px[g] = (np.array(colr) * (0.4 + 0.6 * cut[k][g, None])).astype(np.uint8)
Image.fromarray(px).crop((380, 380, 1700, 1640)).resize((990, 945)).save(f'{D}/cuts_proof.png')
