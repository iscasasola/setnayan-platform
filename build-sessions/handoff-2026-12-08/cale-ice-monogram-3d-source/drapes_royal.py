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

def dmesh(name, verts, faces, mat, hang, sub=1):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.shade_smooth(); me.materials.append(mat)
    ob = link(bpy.data.objects.new(name, me), drape_coll)
    if sub: ob.modifiers.new('sub', 'SUBSURF').levels = sub; ob.modifiers['sub'].render_levels = sub
    vg = ob.vertex_groups.new(name='hang')
    for i, (x, y, z) in enumerate(verts):
        vg.add([i], clamp01(hang(x, y, z)), 'REPLACE')
    for dirn, st in (('Y', BREEZE), ('X', BREEZE_X)):
        dm = ob.modifiers.new('breeze' if dirn == 'Y' else 'breeze x', 'DISPLACE')
        dm.texture = breeze_tex; dm.texture_coords = 'OBJECT'; dm.texture_coords_object = breeze
        dm.direction = dirn; dm.strength = st; dm.vertex_group = 'hang'
    return ob

# ---- backdrop: pleats of uneven width and depth, wandering a little as they fall (hung cloth, not a pattern)
rb = random.Random(21)
BW, PW, PD = 6.2, 0.27, 0.085                      # half-width · mean pleat width · mean pleat depth
edges, x = [-BW - 0.3], -BW - 0.3
while x < BW + 0.3:
    x += PW * rb.uniform(0.7, 1.35); edges.append(x)
depth = [PD * rb.uniform(0.65, 1.3) for _ in edges]
phase = [rb.uniform(0, 6.283) for _ in edges]
edges_np = np.array(edges)
def _bd(u, v):
    x = -BW + 2 * BW * u; z = 2.5 - 5.0 * v
    xd = x - 0.05 * math.sin(0.55 * z + 1.9 * x) - 0.025 * math.sin(1.3 * z + 0.6 * x + 2.0)   # folds wander
    k = int(np.searchsorted(edges_np, xd)) - 1; k = max(0, min(len(edges) - 2, k))
    t = (xd - edges[k]) / (edges[k + 1] - edges[k])
    d = depth[k] * (1 + 0.18 * math.sin(0.7 * z + phase[k]))                              # and swell
    y = 1.80 - d * math.sin(math.pi * clamp01(t)) ** 0.8                                 # broad crowns, tight creases
    return (x, y, z)
dmesh('Backdrop', *grid(1500, 48, _bd), satin_back, lambda x, y, z: clamp01((2.2 - z) / 4.2) ** 1.4)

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
if os.environ.get('SIDES', '1') == '1':
    for s in (-1, 1):
        rp = random.Random(31 + s); pe, x = [0.0], 0.0
        while x < 1.0:
            x += rp.uniform(0.07, 0.12); pe.append(x)
        pd = [rp.uniform(0.07, 0.13) for _ in pe]
        def _panel(u, v, s=s, pe=pe, pd=pd):
            z = 2.4 - 4.9 * v
            k = max(0, min(len(pe) - 2, next((i for i in range(len(pe) - 1) if pe[i + 1] >= u), len(pe) - 2)))
            t = (u - pe[k]) / (pe[k + 1] - pe[k])
            w = 1.5 * (1 + 0.12 * v)                                     # opens a little as it falls
            x = s * (5.95 - u * w)
            y = 1.58 - pd[k] * (1 + 0.15 * math.sin(0.9 * z + 3 * k)) * math.sin(math.pi * clamp01(t)) ** 0.8
            return (x, y, z)
        dmesh(f'Side panel {"L" if s < 0 else "R"}', *grid(420, 60, _panel), satin,
              lambda x, y, z: clamp01((2.3 - z) / 4.5) ** 1.3)
print('drapes: royal set (simulated swags) built for the 8:3 frame')
