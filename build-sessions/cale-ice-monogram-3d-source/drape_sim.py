# drape_sim.py — real fabric folds for the Cale-Ice drape set.
#
# Owner 2026-12-08, with a photo of a real swag backdrop: "look at a regular fold on drapes as compared to
# your drapes". Drawn sine-wave folds look CG because real swag folds come from GATHERING: a length of
# cloth has both ends bunched into a fist at a hook, and gravity drops the middle into nested slings that
# fan out from those fists — deep, uneven, softer in the middle, crushed at the ends.
#
# So every swag here is SIMULATED, not drawn: a flat trapezoid of satin (its hem longer than its top, as
# decorators cut them) hangs from its two end columns; over GATHER frames the end columns are pleated shut
# and pulled to their hooks; then the cloth settles. The settled mesh is saved to drape_cache/<name>.npz and
# drapes_royal.py loads it — the render never simulates, so every frame sees the same cloth.
#
#   blender -b -y -P drape_sim.py -- [names…] [--preview]     (no names = every piece)
import bpy, math, os, sys, time, random
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, 'drape_cache'); os.makedirs(CACHE, exist_ok=True)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = '--preview' in ARGS
NAMES = [a for a in ARGS if not a.startswith('--')]

# ax, bx: the two hooks · za: hook height · y0: plane (camera is at y = -13.6) · top / bot: edge length over
# the span (top nearly taut, hem long → it hangs deep) · depth: cloth from top edge to hem · gf: pleats in
# each gathered fist · seed: the cloth's own irregularity · res: cm per grid cell
# v4b (2026-12-08): 1.45x the cloth and 3 more pleats per fist, softer bend, finer grid — the owner's photo
# has many fine folds per swag; the first sim had a few broad ones
PIECES = {
    # the crown: shallow, right above the logo (hook raised, hem shortened: the fuller cloth hung onto the I)
    'swag_C':  dict(ax=-1.75, bx=1.75, za=2.02, y0=1.02, top=1.03, bot=1.13, depth=1.52, gf=9, seed=1),
    # the side swags in front: deeper, framing the logo's shoulders
    'swag_L1': dict(ax=-4.95, bx=-1.55, za=1.95, y0=1.16, top=1.04, bot=1.36, depth=1.885, gf=10, seed=2),
    'swag_R1': dict(ax=1.55, bx=4.95, za=1.95, y0=1.16, top=1.04, bot=1.36, depth=1.885, gf=10, seed=3),
    # the big swags behind: longest and lowest, from the outer corners to the centre
    'swag_XL': dict(ax=-5.7, bx=-0.3, za=2.02, y0=1.42, top=1.05, bot=1.34, depth=2.25, gf=11, seed=4),
    'swag_XR': dict(ax=0.3, bx=5.7, za=2.02, y0=1.42, top=1.05, bot=1.34, depth=2.25, gf=11, seed=5),
}
RES = float(os.environ.get('RES_CM', 2.2)) / 100
GATHER, SETTLE = int(os.environ.get('GATHER', 40)), int(os.environ.get('SETTLE', 70))

def build(name, ax, bx, za, y0, top, bot, depth, gf, seed):
    rs = random.Random(seed); ph = [rs.uniform(0, 6.283) for _ in range(6)]
    s, mid = bx - ax, (ax + bx) / 2
    Lt, Lb = s * top, s * bot
    nu, nv = int(Lb / RES), int(depth / RES)
    nf = gf + 1                                                     # seed folds across the depth
    verts = []
    for j in range(nv + 1):
        v = j / nv
        Lv = Lt + (Lb - Lt) * v
        for i in range(nu + 1):
            u = i / nu
            x = mid + (u - 0.5) * Lv
            bow = math.sin(math.pi * u)
            # a whisper of irregular folds so the cloth buckles toward the lens, unevenly
            seedy = 0.012 * math.sin(2 * math.pi * nf * v + ph[0] + 0.9 * math.sin(3.1 * u + ph[1])) * bow ** 0.5
            y = y0 - 0.06 * bow - seedy - 0.004 * math.sin(17 * u + ph[2]) * v
            verts.append((x, y, za - v * depth))
    faces = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i)
             for j in range(nv) for i in range(nu)]
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    pin = ob.vertex_groups.new(name='pin')
    ends = [(j * (nu + 1), j, -1) for j in range(nv + 1)] + [(j * (nu + 1) + nu, j, 1) for j in range(nv + 1)]
    pin.add([e[0] for e in ends], 1.0, 'REPLACE')
    # the fists: each end column pleated shut (an accordion of gf pleats, cloth length kept) at its hook
    ob.shape_key_add(name='Basis', from_mix=False)
    sk = ob.shape_key_add(name='gather', from_mix=False)
    gh = 0.12                                                       # height of the fist
    hp = depth / (2 * gf); gd = math.sqrt(max(hp * hp - (gh / (2 * gf)) ** 2, 1e-6))
    for idx, j, side in ends:
        v = j / nv; t = (v * gf) % 1.0; tri = 1 - abs(2 * t - 1)
        hx = ax if side < 0 else bx
        sk.data[idx].co = (hx - side * 0.02 * v, y0 - 0.02 - gd * tri, za - gh * v)
    sk.value = 0.0; sk.keyframe_insert('value', frame=1)
    sk.value = 1.0; sk.keyframe_insert('value', frame=GATHER)
    cm = ob.modifiers.new('Cloth', 'CLOTH'); cs = cm.settings
    cs.quality = int(os.environ.get('QUALITY', 7))
    cs.mass = float(os.environ.get('MASS', 0.25)); cs.air_damping = 2.0
    cs.tension_stiffness = cs.compression_stiffness = 20.0; cs.shear_stiffness = 8.0
    cs.bending_stiffness = float(os.environ.get('BEND', 0.12))      # satin: soft, so the folds stay fine
    cs.tension_damping = cs.compression_damping = cs.shear_damping = 5.0; cs.bending_damping = 0.5
    cs.vertex_group_mass = 'pin'; cs.pin_stiffness = 3.0
    cc = cm.collision_settings
    cc.use_collision = False
    cc.use_self_collision = True; cc.self_distance_min = 0.004; cc.self_friction = 5.0
    cc.collision_quality = 2
    cm.point_cache.frame_start = 1; cm.point_cache.frame_end = GATHER + SETTLE
    return ob, nu, nv

def run(name):
    p = dict(PIECES[name])
    p['depth'] *= float(os.environ.get('DEPTH_K', 1.0)); p['gf'] += int(os.environ.get('GF_ADD', 0))   # fuller = more cloth per fist
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, GATHER + SETTLE; sc.render.fps = 30
    t0 = time.time()
    ob, nu, nv = build(name, **p)
    for f in range(1, GATHER + SETTLE + 1):
        sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); me = ob.evaluated_get(dg).to_mesh()
    co = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    # how still is it? (frame-to-frame motion at the end of the settle)
    np.savez_compressed(os.path.join(CACHE, f'{name}.npz'), co=co, nu=nu, nv=nv, za=p['za'], y0=p['y0'])
    print(f'{name}: {nu + 1}x{nv + 1} = {len(co)} verts, simulated in {time.time() - t0:.0f} s; '
          f'z {co[:, 2].min():.2f}..{co[:, 2].max():.2f}, y {co[:, 1].min():.2f}..{co[:, 1].max():.2f}', flush=True)
    return ob

for n in (NAMES or list(PIECES)):
    run(n)
