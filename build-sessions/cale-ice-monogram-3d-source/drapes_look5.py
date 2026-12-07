# drapes_royal.py — the drape set for the LED wall's own 8:3 frame, exec'd by scene_v5.py for SCENE=final
# (into its globals: bpy, math, random, drape_coll, satin, satin_back, grid, link, breeze, breeze_tex, BREEZE…).
#
# Owner 2026-12-08:
#   "it looks like a photo and then stretched"  — the v2–v3 set was built for 16:9 and scaled 1.5x sideways.
#   "look at a regular fold on drapes as compared to your drapes"  (with a photo of a real swag backdrop)
#     — drawn sine-wave folds read as CG. Real swag folds come from gathering; so the swags are now SIMULATED
#       cloth (drape_sim.py → drape_cache/*.npz), and the backdrop's pleats are uneven, as hung fabric is.
#
# One setup, nothing scaled, one satin:
#   backdrop   full width; pleats of uneven width and depth that wander slightly as they fall
#   swags      a crown above the logo; deeper swags either side of it; the longest, lowest swags behind them
#              from the outer corners — layered like the photo, framing the logo in an arch
#   panels     full-length side panels at the frame edges (SIDES=0 leaves them out)
# Air: every piece carries the 'hang' group the breeze displaces; what is held (the hooks, the rail) stays still.
import numpy as np

for _ob in list(drape_coll.objects):
    bpy.data.objects.remove(_ob, do_unlink=True)

def clamp01(x): return max(0.0, min(1.0, x))

def dmesh(name, verts, faces, mat, hang, sub=1, noise=True):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.shade_smooth(); me.materials.append(mat)
    ob = link(bpy.data.objects.new(name, me), drape_coll)
    if sub: ob.modifiers.new('sub', 'SUBSURF').levels = sub; ob.modifiers['sub'].render_levels = sub
    vg = ob.vertex_groups.new(name='hang')
    for i, (x, y, z) in enumerate(verts):
        vg.add([i], clamp01(hang(x, y, z)), 'REPLACE')
    for dirn, st in ((('Y', BREEZE), ('X', BREEZE_X)) if noise else ()):
        dm = ob.modifiers.new('breeze' if dirn == 'Y' else 'breeze x', 'DISPLACE')
        dm.texture = breeze_tex; dm.texture_coords = 'OBJECT'; dm.texture_coords_object = breeze
        dm.direction = dirn; dm.strength = st; dm.vertex_group = 'hang'
    return ob

# ---- straight sway for the VERTICAL drapes (owner 03:25: "a bit stronger" + "falling down straight").
# Noise displacement bends a pleat (its push changes along the pleat's length). Here each vertical drape swings as
# hung cloth does: the offset is LINEAR in the drop from the rail, so every pleat stays a straight line — fixed at
# the top, moving most at the bottom — and a slow wave travels across the width. Two shape keys (cos/sin of the
# across-width wave); scene_look5.py keys them sin(wt)/cos(wt), w = 2 cycles per 12 s, so the loop stays exact.
SWAY_X, SWAY_Y = float(os.environ.get('SWAY_X', 0.05)), float(os.environ.get('SWAY_Y', 0.08))
STRAIGHT = []
def straight_sway(ob, ztop, H):
    me = ob.data; base = [v.co.copy() for v in me.vertices]
    ob.shape_key_add(name='Basis', from_mix=False)
    for nm, fx in (('sway C', math.cos), ('sway S', math.sin)):
        k = ob.shape_key_add(name=nm, from_mix=False); k.slider_min = -1.0; k.slider_max = 1.0
        for i, co in enumerate(base):
            h = clamp01((ztop - co.z) / H)
            k.data[i].co = (co.x + SWAY_X * h * fx(2 * math.pi * co.x / 4.0),
                            co.y + SWAY_Y * h * fx(2 * math.pi * co.x / 2.6 + 1.3), co.z)
    STRAIGHT.append(ob); return ob

# ---- backdrop: pleats of uneven width and depth, wandering a little as they fall (hung cloth, not a pattern)
rb = random.Random(21)
# owner 2026-12-08 03:00 "the vertical drapes are too fat. they do not look realistic": v4's pleats were 0.27 wide
# (~53 px, a real pleat of ~33 cm); real hung satin pleats are ~10–15 cm. Narrower AND shallower, finer mesh.
BW = 6.2                                            # half-width
PW, PD = float(os.environ.get('PLEAT_W', 0.12)), float(os.environ.get('PLEAT_D', 0.045))   # mean pleat width · depth
# owner 2026-12-08 03:25: "make sure the drapes falling should not have bends on the vertical drapes. we want them
# falling down straight" — no wander: every pleat is a straight vertical line from the rail to the floor.
WANDER = float(os.environ.get('WANDER', 0.0))
edges, x = [-BW - 0.3], -BW - 0.3
while x < BW + 0.3:
    x += PW * rb.uniform(0.55, 1.6); edges.append(x)                # uneven: hand-hung, not a pattern
depth = [PD * rb.uniform(0.65, 1.3) for _ in edges]
phase = [rb.uniform(0, 6.283) for _ in edges]
edges_np = np.array(edges)
# broad soft folds under the fine pleats (real hung satin bellies in and out over ~0.5–1 m as well)
BROAD = float(os.environ.get('BROAD_D', 0.07))
broad = [(rb.uniform(0.45, 1.1), rb.uniform(0, 6.283), rb.uniform(0.5, 1.0)) for _ in range(4)]
def _broad(x, z):
    return BROAD * sum(a * math.sin(2 * math.pi * x / wl + ph) for wl, ph, a in broad) / 2.6   # straight: no z term
def _bd(u, v):
    x = -BW + 2 * BW * u; z = 2.5 - 5.0 * v
    xd = x - WANDER * (0.05 * math.sin(0.55 * z + 1.9 * x) + 0.025 * math.sin(1.3 * z + 0.6 * x + 2.0))   # folds wander
    k = int(np.searchsorted(edges_np, xd)) - 1; k = max(0, min(len(edges) - 2, k))
    t = (xd - edges[k]) / (edges[k + 1] - edges[k])
    d = depth[k] * (1 + 0.18 * math.sin(0.7 * z + phase[k]))                              # and swell
    y = 1.80 - d * math.sin(math.pi * clamp01(t)) ** 0.8 + _broad(x, z)                  # fine pleats on broad folds
    return (x, y, z)
straight_sway(dmesh('Backdrop', *grid(int(os.environ.get('BD_COLS', 2600)), 48, _bd), satin_back,
                    lambda x, y, z: clamp01((2.2 - z) / 4.2) ** 1.4, noise=False), 2.5, 5.0)

# ---- swags: simulated cloth, loaded as it settled
def load(name, mat):
    path = os.path.join(HERE, 'drape_cache', f'{name}.npz')
    if not os.path.exists(path):
        print(f'drapes: {name} not simulated yet (run drape_sim.py) — skipped'); return None
    d = np.load(path); co = d['co']; nu, nv = int(d['nu']), int(d['nv']); za = float(d['za'])
    faces = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i)
             for j in range(nv) for i in range(nu)]
    return dmesh(name, [tuple(p) for p in co.tolist()], faces, mat, lambda x, y, z: clamp01((za + 0.1 - z) / 3.2) ** 1.3)
for n in os.environ.get('SWAGS', 'swag_XL,swag_XR,swag_L1,swag_R1,swag_C').split(','):
    load(n, satin)

# ---- side panels: full length at the frame edges, gathered at the top, falling in uneven folds
SP_K = float(os.environ.get('PANEL_K', 0.45))       # side panels thinned by the same owner note (0.45 ≈ v4 × 0.45)
if os.environ.get('SIDES', '1') == '1':
    for s in (-1, 1):
        rp = random.Random(31 + s); pe, x = [0.0], 0.0
        while x < 1.0:
            x += rp.uniform(0.07, 0.12) * SP_K; pe.append(x)
        pd = [rp.uniform(0.07, 0.13) * SP_K for _ in pe]
        def _panel(u, v, s=s, pe=pe, pd=pd):
            z = 2.4 - 4.9 * v
            k = max(0, min(len(pe) - 2, next((i for i in range(len(pe) - 1) if pe[i + 1] >= u), len(pe) - 2)))
            t = (u - pe[k]) / (pe[k + 1] - pe[k])
            w = 1.5                                                      # straight down (owner 03:25): no fanning out
            x = s * (5.95 - u * w)
            y = 1.58 - pd[k] * (1 + 0.15 * math.sin(0.9 * z + 3 * k)) * math.sin(math.pi * clamp01(t)) ** 0.8
            return (x, y, z)
        straight_sway(dmesh(f'Side panel {"L" if s < 0 else "R"}', *grid(int(420 / SP_K), 60, _panel), satin,
                            lambda x, y, z: clamp01((2.3 - z) / 4.5) ** 1.3, noise=False), 2.4, 4.9)
print('drapes: royal set (simulated swags) built for the 8:3 frame')
