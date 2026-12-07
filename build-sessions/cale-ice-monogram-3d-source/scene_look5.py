# Cale-Ice 3D monogram — v5: four scenes that cut together into one long seamless loop.
#
# Owner brief (2026-12-07): 4–5 different scenes (petals fall · curtains move · logo highlights), each
# with a 3D entrance and exit of the logo, compiled together; petals hit the monogram, stick for a
# while, then slide off.
#
# Every scene starts and ends on the SAME rest frame — the empty stage: drapes still, no logo, no
# petals, glint parked — so any scene cuts to any other with no jump, and the compiled file loops.
#
#   test:   SCENE=petals PCT=25 SAMPLES=6 blender -b -y -P scene_v5.py -- --frames 1,4,7
#   render: SCENE=petals blender -b -y -P scene_v5.py -- --anim        (→ frames/v5_petals/)
#
# Scenes:  write      13 s  the I and the C write themselves on in gold (the app's pen paths) · stand up into 3D ·
#                           a glint · flatten and vanish in writing order
#          layers     10 s  the I stands still, the C spins in around its stem · sway · the C spins off, the I goes
#          petals     14 s  the I drops in, the C tumbles onto it · petals fall, some land on the
#                           gold, stick, slide off · rises out of frame spinning
#          curtains   10 s  rises from below, tilted · the drapes billow and settle · tumbles back flat
#          highlight  10 s  the I and the C fly in from either side and lock · a light sweeps the gold ·
#                           they fly apart past the camera
#          turn       10 s  spins in like a coin · rocks gently · spins away

import os, sys, math, random
from mathutils import Vector, Quaternion, Euler, Matrix

V2 = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'scene_v2.py')
SRC = open(V2).read()
def part(a, b):
    return SRC[SRC.index(a):SRC.index(b)] if a else SRC[:SRC.index(b)]
if os.environ.get('SCENE') == 'final':      # owner 2026-12-08: the drapes move subtly, as if by air (a moving picture, not a still)
    os.environ.setdefault('BREEZE', '0.22'); os.environ.setdefault('BREEZE_X', '0.07')   # look5b, owner 03:25 "a bit stronger" (swags only now)
os.environ.setdefault('BREEZE', '0.30'); os.environ.setdefault('BREEZE_X', '0.40')
if os.environ.get('SCENE') == 'final':
    # owner 2026-12-07, "why did it feel like a different effect": the drape glow was a fixed projector throwing
    # a blurred logo 3.4 m tall (2.6x the gold) onto the drapes. Now it is a soft halo the logo's own size,
    # right behind it, carried by the swivel — the gold's glow, not a second show.
    os.environ.setdefault('GOBO_TAN', '0.71')
exec(part(None, '# ---------------------------------------------------------------- 1 · reveal'), globals())
exec(part('import bmesh', "bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'"), globals())

SCENE = os.environ.get('SCENE', 'petals')
# 'final' (owner 2026-12-07): the Curtains entrance and exit are THE in/out; between them the mark
# swivels ever so slightly, so a viewer sees a 3D object, not a 2D design. The hold is one swivel
# period (H0 … H0+T-1) and repeats seamlessly to fill the 10-minute loop: entrance + hold×N + exit.
H0, T = 235, 360                                    # hold starts · swivel period (12 s)
# owner 2026-12-07: in/out every 5 minutes → ONE 5-minute file that loops: frames 1…H0-1 (entrance,
# the swivel easing in) + the hold ×24 + frames H0+T…L-1 (exit) = 234 + 8640 + 126 = 9000 frames = 5:00.0;
# frame L is the empty stage again, identical to frame 1, so it is dropped and the file loops seamlessly.
SWIVEL = math.radians(6)
L = {'petals': 420, 'curtains': 300, 'highlight': 300, 'turn': 300, 'layers': 300, 'write': 420,
     'final': H0 + T + 30 + 96}[SCENE]
scene.frame_start, scene.frame_end = 1, L
REST = 6                       # frames 1..REST and L-REST..L are the shared empty stage
E0, E1 = REST, 96              # entrance
X0, X1 = L - 96, L - REST      # exit
if SCENE == 'write': E1 = 200             # a longer entrance: the letters are written, then they interlace
bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
rs = random.Random({'petals': 5, 'curtains': 6, 'highlight': 7, 'turn': 8, 'layers': 9, 'write': 10, 'final': 6}[SCENE])
if SCENE == 'final':
    gimg = next(n for n in glow.data.node_tree.nodes if n.type == 'TEX_IMAGE')
    gimg.image = bpy.data.images.load(os.path.join(HERE, 'gobo_aura.png')); gimg.image.colorspace_settings.name = 'Non-Color'
    glow.data.energy *= float(os.environ.get('AURA_E', 0.0))   # owner 2026-12-08: remove the vertical glow at the back entirely
    # owner 2026-12-08: 'make the drapes look like one big setup … more visible, with proper shadowing and levels'.
    # v3's drapes were three pools of light with black between them (sides 49% black, bottom 95%). A broad soft key
    # from the upper left and a softer fill from the right light the WHOLE set, the drapes only: every pleat gets a lit
    # side and a shadow side, nothing falls to black, and the frame darkens gently toward the floor.
    def drape_light(name, loc, target, energy, size, size_y, color):
        li = bpy.data.lights.new(name, 'AREA'); li.energy = energy; li.color = color
        li.shape = 'RECTANGLE'; li.size = size; li.size_y = size_y
        ob = link(bpy.data.objects.new(name, li)); ob.location = loc; look_at(ob, target)
        ob.light_linking.receiver_collection = drape_coll
        return ob
    DK = float(os.environ.get('DRAPE_KEY', 900))
    drape_light('Drape key', (-6.0, -3.2, 4.2), (-0.6, 1.5, 0.1), DK, 4.0, 2.0, (1.0, 0.78, 0.58))   # warm: keeps the burgundy wine, not pink
    drape_light('Drape fill', (5.6, -4.2, 2.4), (0.6, 1.5, -0.4), DK * float(os.environ.get('DRAPE_FILL', 0.3)), 5.0, 3.0, (1.0, 0.72, 0.62))
    breeze_tex.noise_scale = float(os.environ.get('RIPPLE', 1.0))   # finer than the curtains scene: a small ripple, not a billow
    glow.parent = root; glow.matrix_parent_inverse = Matrix.Translation(-root.location)   # turns with the gold
    # owner 2026-12-08: "it looks like a photo and then stretched" + "look at a regular fold on drapes": a set built
    # for the 8:3 wall, its swags simulated cloth (drape_sim.py), replacing the 16:9 set scene_v2 stretched 1.5x
    exec(open(os.path.join(HERE, 'drapes_look5.py')).read(), globals())

def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))
def lin(f, a, b): return clamp((f - a) / (b - a))
def smooth(x): return x * x * (3 - 2 * x)
def out3(x): return 1 - (1 - x) ** 3
def in3(x): return x ** 3
def out4(x): return 1 - (1 - x) ** 4
def mix(a, b, t): return a + (b - a) * t
def kf(ob, path, f, value):
    setattr(ob, path, value); ob.keyframe_insert(path, frame=f)

# ---- one camera, fixed; the glint parked; the room at full; no reveal dimming
cam.location = (0, -CAM_D, VIEW_Z)
sweep.location.x = -2.2
GLOW_FULL, KEY_FULL, SWEEP_E = glow.data.energy, key_spot.data.energy, sweep.data.energy
for o in (obj_I, obj_C): o.rotation_mode = 'XYZ'
I_HOME, C_HOME = obj_I.location.copy(), obj_C.location.copy()
ROOT_HOME = root.location.copy()

def drape_mods():
    return [m for ob in drape_coll.objects for m in ob.modifiers if m.type == 'DISPLACE']

# ---------------------------------------------------------------- 'write': the app's own draw-on, in gold
# The app writes each layer along its WRITING PATH (data-write): every bit of ink appears the moment the
# pen reaches the point of the path nearest to it (lib/logo-layers.ts · writeRevealCells). Same rule here:
# a map per letter holds, for each point of the letter, how far along the pen path it is (0 → 1); the
# shader shows ink where that is behind the pen, with a warm glint on the writing edge.
ALPHA_SOCK = {bsdf_I: bsdf_I.inputs['Alpha'], bsdf_C: bsdf_C.inputs['Alpha'], bsdf_T: bsdf_T.inputs['Alpha']}
PEN = {}
WHOLE = os.environ.get('WHOLE') == '1'   # owner 2026-12-07: keep the app's gaps — bridged 'whole strokes' are OFF
if SCENE == 'write':
    import numpy as np
    from mathutils.kdtree import KDTree
    NMAP, BODY = 1024, 2048.0
    def pen_path(g):
        d = re.search(r'data-write="([^"]+)"', g).group(1)
        pts = [Vector((float(a), float(b))) for a, b in re.findall(r'(-?\d*\.?\d+)\s+(-?\d*\.?\d+)', d)]
        dense, run = [(pts[0], 0.0)], 0.0
        for a, b in zip(pts, pts[1:]):
            n = max(1, int((b - a).length / 2.0))
            for k in range(1, n + 1):
                q = a.lerp(b, k / n); run += (q - dense[-1][0]).length; dense.append((q, run))
        return [(q, r / run) for q, r in dense], run
    def arrival_map(name, g):
        dense, total = pen_path(g)
        kd = KDTree(len(dense))
        for n, (q, _) in enumerate(dense): kd.insert((q.x, q.y, 0), n)
        kd.balance()
        frac = np.array([r for _, r in dense], dtype=np.float32)
        arr = np.ones((NMAP, NMAP), dtype=np.float32)
        for j in range(NMAP):                                   # row j = v from the bottom; SVG y runs down
            py = (1 - (j + 0.5) / NMAP) * BODY
            for i in range(NMAP):
                arr[j, i] = frac[kd.find(((i + 0.5) / NMAP * BODY, py, 0))[1]]
        img = bpy.data.images.new(f'pen arrival {name}', NMAP, NMAP, float_buffer=True, alpha=False)
        img.colorspace_settings.name = 'Non-Color'
        rgba = np.ones((NMAP, NMAP, 4), dtype=np.float32); rgba[..., 0] = rgba[..., 1] = rgba[..., 2] = arr
        img.pixels.foreach_set(rgba.ravel()); img.pack()
        return img, total
    def writer(bsdf, ob, img, total):
        nt = bsdf.id_data; N = nt.nodes; Lk = nt.links.new
        def node(t, **kw):
            n = N.new(t)
            for k, v in kw.items(): setattr(n, k, v)
            return n
        def math_(op, a, b):
            m = node('ShaderNodeMath', operation=op)
            for sock, v in ((m.inputs[0], a), (m.inputs[1], b)):
                if isinstance(v, (int, float)): sock.default_value = v
                else: Lk(v, sock)
            return m.outputs[0]
        tc = node('ShaderNodeTexCoord'); mp = node('ShaderNodeMapping', vector_type='POINT')
        c = Vector((ob.location.x, ob.location.z)); sc = 1 / (BODY * S)
        mp.inputs['Location'].default_value = ((c.x / S + CX) / BODY, 1 + (c.y / S - CY) / BODY, 0)
        mp.inputs['Scale'].default_value = (sc, sc, 1)
        tex = node('ShaderNodeTexImage', image=img, interpolation='Linear', extension='EXTEND')
        Lk(tc.outputs['Object'], mp.inputs['Vector']); Lk(mp.outputs['Vector'], tex.inputs['Vector'])
        arr = tex.outputs['Color']
        w = 70.0 / total                                        # the writing edge, ~70 SVG units wide
        P = node('ShaderNodeValue'); Q = node('ShaderNodeValue'); A = node('ShaderNodeValue')
        def ramp(lo_from, sign):                                # 0..1 across [x, x+w], clamped
            m = node('ShaderNodeMapRange', clamp=True)
            Lk(arr, m.inputs['Value'])
            Lk(math_('SUBTRACT', lo_from, w), m.inputs['From Min']) if sign < 0 else Lk(lo_from, m.inputs['From Min'])
            Lk(lo_from, m.inputs['From Max']) if sign < 0 else Lk(math_('ADD', lo_from, w), m.inputs['From Max'])
            m.inputs['To Min'].default_value, m.inputs['To Max'].default_value = (1.0, 0.0) if sign < 0 else (0.0, 1.0)
            return m.outputs['Result']
        vcut = None
        if WHOLE:
          cimg = bpy.data.images.new(f'cut map {ob.name}', 2048, 2048, float_buffer=True, alpha=False)
          cimg.colorspace_settings.name = 'Non-Color'
          cu_ = np.load(os.path.join(HERE, 'cutdata', f'cut_{ob.name}.npy'))[::-1]      # SVG rows run down
          rgba = np.ones((2048, 2048, 4), dtype=np.float32); rgba[..., 0] = rgba[..., 1] = rgba[..., 2] = cu_
          cimg.pixels.foreach_set(rgba.ravel()); cimg.pack()
          ctex = node('ShaderNodeTexImage', image=cimg, interpolation='Closest', extension='EXTEND')
          Lk(mp.outputs['Vector'], ctex.inputs['Vector'])
          Kn = node('ShaderNodeValue')
          vc = node('ShaderNodeMapRange', clamp=True); Lk(ctex.outputs['Color'], vc.inputs['Value'])
          Lk(Kn.outputs[0], vc.inputs['From Min']); Lk(math_('ADD', Kn.outputs[0], 0.06), vc.inputs['From Max'])
          vcut = vc.outputs['Result']                             # 1 = whole stroke, 0 = the cut is open here
        v1 = ramp(P.outputs[0], -1)                             # written: behind the pen
        v2 = ramp(Q.outputs[0], +1)                             # not yet erased (the exit's second pass)
        vis = math_('MULTIPLY', v1, v2)
        edge = math_('ADD', math_('MULTIPLY', v1, math_('SUBTRACT', 1.0, v1)), math_('MULTIPLY', v2, math_('SUBTRACT', 1.0, v2)))
        if WHOLE:
            vis = math_('MULTIPLY', vis, vcut)
            edge = math_('ADD', edge, math_('MULTIPLY', vcut, math_('SUBTRACT', 1.0, vcut)))   # a glint where the cut opens
        Lk(math_('MULTIPLY', edge, 22.0), bsdf.inputs['Emission Strength'])
        bsdf.inputs['Emission Color'].default_value = (1.0, 0.72, 0.36, 1)
        Lk(math_('MULTIPLY', vis, A.outputs[0]), bsdf.inputs['Alpha'])
        ALPHA_SOCK[bsdf] = A.outputs[0]
        return P, Q, w, (Kn if WHOLE else None)
    import json
    BRIDGES = json.load(open(os.path.join(HERE, 'cutdata', 'bridges.json'))) if WHOLE else {'I': [], 'C': []}
    BR = {'I': [], 'C': []}
    for nm, g, ob, bsdf in (('I', layers[0], obj_I, bsdf_I), ('C', layers[1], obj_C, bsdf_C)):
        img, total = arrival_map(nm, g)
        PEN[nm] = writer(bsdf, ob, img, total) + (ob.data.extrude,)
        print(f'pen path {nm}: {total:.0f} units, {len(BRIDGES[nm])} cuts')
        c = Vector((ob.location.x, ob.location.z)); src = ob.data
        for k, poly in enumerate(BRIDGES[nm]):                  # each cut, bridged: the letter is ONE whole stroke
            cu = bpy.data.curves.new(f'{nm} bridge {k}', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
            cu.extrude = src.extrude * 0.99; cu.bevel_depth = src.bevel_depth; cu.bevel_resolution = src.bevel_resolution
            cu.offset = src.offset
            sp = cu.splines.new('POLY'); sp.points.add(len(poly) - 1); sp.use_cyclic_u = True
            for pt, (x, y) in zip(sp.points, poly):
                q = to3(Vector((x, y))) - c; pt.co = (q.x, q.y, 0, 1)
            cu.materials.append(ob.active_material)
            bo = link(bpy.data.objects.new(f'{nm} bridge {k}', cu), mark_coll)
            bo.parent = ob; bo.matrix_parent_inverse.identity(); bo.location = (0, 0, 0); bo.rotation_euler = (0, 0, 0)
            BR[nm].append(bo)

def ease(x): return 0.5 - 0.5 * math.cos(math.pi * x)
def lift(f):                                                    # flat gold leaf → full 3D, and back flat
    if SCENE != 'write': return 1.0
    return smooth(lin(f, 160, E1)) * (1 - smooth(lin(f, X0, X0 + 26)))
def cutK(f):                                                    # the cuts open as the layers interlace, and close again
    if SCENE == 'write':
        if f < X0 + 8: return mix(-0.08, 1.1, ease(lin(f, 150, 184)))
        return mix(1.1, -0.08, ease(lin(f, X0 + 8, X0 + 34)))
    if f < X0: return mix(-0.08, 1.1, ease(lin(f, E1 - 16, E1 + 6)))   # the C lands on the I: the cuts open
    return mix(1.1, -0.08, ease(lin(f, X0, X0 + 14)))                    # it starts to leave: they close
def pen(nm, f):                                                 # → (P, Q): written up to P, erased up to Q
    _P, _Q, w, _K, _e = PEN[nm]
    if SCENE != 'write': return 1 + w, -w                      # fully written, nothing erased
    a, b = {'I': (10, 64), 'C': (36, 138)}[nm]                 # the C follows the I (app: 0.6 s later)
    qa, qb = {'I': (X0 + 30, X0 + 70), 'C': (X0 + 42, X1 - 2)}[nm]
    return mix(-w, 1 + w, ease(lin(f, a, b))), mix(-w, 1 + w, ease(lin(f, qa, qb)))

# ---------------------------------------------------------------- per-scene choreography
def mark_state(f):
    """→ dict: root loc/rot/scale, I/C offsets + spins (z) + flips (x), alpha_I, alpha_C. Rest = alpha 0.
    Every entrance and exit plays the app's TWO LAYERS: the I (base) and the C (top) arrive and leave
    on their own paths and combine into the one resting logo."""
    s = dict(loc=Vector(ROOT_HOME), rot=Vector((0, 0, 0)), scl=1.0,
             dI=Vector((0, 0, 0)), dC=Vector((0, 0, 0)), sI=0.0, sC=0.0, xI=0.0, xC=0.0, aI=1.0, aC=1.0)
    PIV = I_HOME.x
    def around(a):                                               # C offset for a turn of `a` about the I's stem
        v = C_HOME - Vector((PIV, 0, C_HOME.z)); v = Vector((v.x, v.y, 0))
        return Vector((v.x * math.cos(a) - v.y * math.sin(a), v.x * math.sin(a) + v.y * math.cos(a), 0)) - v
    if SCENE == 'layers':
        if f <= E1:                                              # the I stands still; the C spins in around it
            s['aI'] = smooth(lin(f, E0, E0 + 34))
            a = mix(-3 * math.pi, 0, out4(lin(f, E0 + 16, E1))); s['dC'] = around(a); s['sC'] = a
            s['aC'] = smooth(lin(f, E0 + 16, E0 + 46))
        elif f >= X0:                                            # the C spins off; then the I goes
            a = 3 * math.pi * in3(lin(f, X0, X1 - 24)); s['dC'] = around(a); s['sC'] = a
            s['aC'] = 1 - smooth(lin(f, X1 - 54, X1 - 24)); s['aI'] = 1 - smooth(lin(f, X1 - 30, X1))
        else:
            u = (f - E1) / (X0 - E1); s['rot'].z = math.radians(6) * math.sin(2 * math.pi * u) * math.sin(math.pi * u) ** 2
    elif SCENE == 'petals':
        if f <= E1:                                              # the I drops in; the C tumbles down onto it
            tI = out3(lin(f, E0, E1 - 30)); s['dI'] = Vector((0, 0, mix(2.6, 0, tI)))
            s['aI'] = smooth(lin(f, E0, E0 + 24))
            tC = out4(lin(f, E0 + 22, E1)); s['dC'] = Vector((0, mix(-0.8, 0, tC), mix(1.2, 0, tC)))
            s['xC'] = mix(-1.5 * math.pi, 0, tC); s['aC'] = smooth(lin(f, E0 + 22, E0 + 50))
        elif f >= X0:                                            # the C flips up and out; the I follows it
            tC = in3(lin(f, X0, X1 - 26)); s['dC'] = Vector((0, -0.6 * tC, 3.2 * tC)); s['xC'] = 1.5 * math.pi * tC
            tI = in3(lin(f, X0 + 26, X1)); s['dI'] = Vector((0, 0, 3.4 * tI))
            s['aC'] = 1 - smooth(lin(f, X1 - 50, X1 - 26)); s['aI'] = 1 - smooth(lin(f, X1 - 26, X1))
    elif SCENE in ('curtains', 'final'):
        if f <= E1:                                              # the I comes out of the drapes; the C swoops from the lens
            tI = out3(lin(f, E0, E1 - 16)); s['dI'] = Vector((0, mix(1.0, 0, tI), 0))
            s['aI'] = smooth(lin(f, E0, E0 + 40))
            tC = out4(lin(f, E0 + 18, E1)); s['dC'] = Vector((mix(0.9, 0, tC), mix(-9.5, 0, tC), mix(0.4, 0, tC)))
            s['sC'] = mix(math.pi, 0, tC); s['xC'] = mix(math.radians(-35), 0, tC); s['aC'] = smooth(lin(f, E0 + 18, E0 + 40))
        elif f >= X0:                                            # the C swoops back to the lens; the I sinks into the drapes
            tC = in3(lin(f, X0, X1 - 30)); s['dC'] = Vector((-0.9 * tC, -9.5 * tC, 0.4 * tC)); s['sC'] = -math.pi * tC
            s['xC'] = math.radians(35) * tC; s['aC'] = 1 - smooth(lin(f, X1 - 46, X1 - 30))
            tI = in3(lin(f, X0 + 20, X1)); s['dI'] = Vector((0, 1.0 * tI, 0)); s['aI'] = 1 - smooth(lin(f, X1 - 36, X1))
    elif SCENE == 'highlight':
        if f <= E1:                                              # I from the left, C from the right, lock
            tI = out4(lin(f, E0, E1 - 14)); tC = out4(lin(f, E0 + 14, E1))
            s['dI'] = Vector((mix(-2.8, 0, tI), mix(-1.4, 0, tI), mix(0.5, 0, tI))); s['sI'] = mix(math.radians(-110), 0, tI)
            s['dC'] = Vector((mix(2.8, 0, tC), mix(-1.4, 0, tC), mix(-0.4, 0, tC))); s['sC'] = mix(math.radians(140), 0, tC)
            s['aI'] = smooth(lin(f, E0, E0 + 26)); s['aC'] = smooth(lin(f, E0 + 14, E0 + 40))
        elif f >= X0:                                            # fly apart, forward past the lens
            tI = in3(lin(f, X0, X1 - 12)); tC = in3(lin(f, X0 + 12, X1))
            s['dI'] = Vector((-3.2 * tI, -4.0 * tI, 0.3 * tI)); s['sI'] = math.radians(120) * tI
            s['dC'] = Vector((3.2 * tC, -4.0 * tC, -0.3 * tC)); s['sC'] = math.radians(-150) * tC
            s['aI'] = 1 - smooth(lin(f, X1 - 40, X1 - 12)); s['aC'] = 1 - smooth(lin(f, X1 - 28, X1))
    elif SCENE == 'turn':
        if f <= E1:                                              # I and C counter-spin out of the depth and lock
            t = out4(lin(f, E0, E1)); s['scl'] = mix(0.25, 1.0, out3(lin(f, E0, E1)))
            s['loc'] = Vector((0, mix(0.9, 0, t), ROOT_HOME.z))
            s['sI'] = mix(4 * math.pi, 0, t); a = mix(-4 * math.pi, 0, t); s['dC'] = around(a); s['sC'] = a
            s['aI'] = s['aC'] = smooth(lin(f, E0, E0 + 30))
        elif f >= X0:                                            # and counter-spin away
            t = in3(lin(f, X0, X1)); s['scl'] = mix(1.0, 0.25, t)
            s['loc'] = Vector((0, 0.9 * t, ROOT_HOME.z))
            s['sI'] = -4 * math.pi * t; a = 4 * math.pi * t; s['dC'] = around(a); s['sC'] = a
            s['aI'] = s['aC'] = 1 - smooth(lin(f, X1 - 30, X1))
        else:                                                    # rock gently
            u = (f - E1) / (X0 - E1); env = math.sin(math.pi * u) ** 2
            s['rot'].z = math.radians(11) * math.sin(2 * math.pi * u) * env
            s['rot'].x = math.radians(4) * math.sin(4 * math.pi * u) * env
    elif SCENE == 'write':                                       # still: the gold is written, then stands up
        s['dC'] = Vector((0, (-0.012 * K - C_HOME.y) * (1 - lift(f)), 0))  # the C lies on the I's plane until it lifts
        if E1 < f < X0:
            u = (f - E1) / (X0 - E1); s['rot'].z = math.radians(4) * math.sin(2 * math.pi * u) * math.sin(math.pi * u) ** 2
    if SCENE == 'final':                                         # the slow swivel: eases in AS it lands (fully periodic from 116,
        env = smooth(lin(f, 56, 116)) * (1 - smooth(lin(f, H0 + T + 1, H0 + T + 31)))   # +1: frame H0+T's motion blur reads key H0+T+1, which must still be periodic   # so the sparks born after it repeat exactly), out before the exit
        s['rot'].z += SWIVEL * math.sin(2 * math.pi * (f - H0) / T) * env
    if f <= REST or f >= L - REST:
        s['aI'] = s['aC'] = 0.0
    return s

def text_alpha(f):
    return smooth(lin(f, E1, E1 + 24)) * (1 - smooth(lin(f, X0 - 26, X0 - 4)))
def gobo(f):
    return smooth(lin(f, E1 - 8, E1 + 30)) * (1 - smooth(lin(f, X0 - 26, X0)))

for f in range(1, L + 1):
    s = mark_state(f)
    kf(root, 'location', f, s['loc']); kf(root, 'rotation_euler', f, Euler(s['rot']))
    kf(root, 'scale', f, (s['scl'],) * 3)
    kf(obj_I, 'location', f, I_HOME + s['dI']); kf(obj_I, 'rotation_euler', f, Euler((math.radians(90) + s['xI'], 0, s['sI'])))
    kf(obj_C, 'location', f, C_HOME + s['dC']); kf(obj_C, 'rotation_euler', f, Euler((math.radians(90) + s['xC'], 0, s['sC'])))
    for bsdf, a in ((bsdf_I, s['aI']), (bsdf_C, s['aC']), (bsdf_T, text_alpha(f))):
        ALPHA_SOCK[bsdf].default_value = a; ALPHA_SOCK[bsdf].keyframe_insert('default_value', frame=f)
    if SCENE == 'write':
        for nm, ob in (('I', obj_I), ('C', obj_C)):
            P, Q, w, Kn, full = PEN[nm]; p_, q_ = pen(nm, f)
            P.outputs[0].default_value = p_; P.outputs[0].keyframe_insert('default_value', frame=f)
            Q.outputs[0].default_value = q_; Q.outputs[0].keyframe_insert('default_value', frame=f)
            if Kn: Kn.outputs[0].default_value = cutK(f); Kn.outputs[0].keyframe_insert('default_value', frame=f)
            ob.data.extrude = full * (0.12 + 0.88 * lift(f)); ob.data.keyframe_insert('extrude', frame=f)
            for bo in BR[nm]:
                bo.data.extrude = ob.data.extrude * 0.99; bo.data.keyframe_insert('extrude', frame=f)
                bo.hide_render = s['a' + nm] <= 0.0; bo.keyframe_insert('hide_render', frame=f)
    for ob, a in ((obj_I, s['aI']), (obj_C, s['aC']), (names, text_alpha(f)), (date, text_alpha(f))):
        kf(ob, 'hide_render', f, a <= 0.0)
    g = gobo(f)
    if SCENE == 'highlight':                                    # the reflection swells with the sweep
        g *= 1 + 0.8 * math.sin(math.pi * lin(f, 120, 230)) ** 2
    glow.data.energy = GLOW_FULL * g; glow.data.keyframe_insert('energy', frame=f)

    # glint sweep: parked at rest; in 'highlight' it crosses the gold and comes back
    x, e = -2.2, SWEEP_E
    if SCENE in ('highlight', 'layers'):
        x = -2.2 + 4.4 * smooth(lin(f, 112, 176)) - 4.4 * smooth(lin(f, 176, 236))
        e = SWEEP_E * (1 + 1.2 * math.sin(math.pi * lin(f, 108, 240)) ** 2)    # a glint, not a flare
    if SCENE == 'write':                                        # one slow pass once it stands up, home at base energy
        x = -2.2 + 4.4 * smooth(lin(f, E1 + 10, E1 + 80)) - 4.4 * smooth(lin(f, E1 + 88, X0 + 2))   # home before it flattens: a flat plate is a mirror
        e = SWEEP_E * (1 + 1.1 * math.sin(math.pi * lin(f, E1 + 6, E1 + 86)) ** 2)    # a glint, not a flare
        key_spot.data.energy = KEY_FULL * (1 + 0.2 * math.sin(math.pi * lin(f, 120, 230)) ** 2)
        key_spot.data.keyframe_insert('energy', frame=f)
    if SCENE == 'final':                                        # ONE slow glint across the gold once it has landed; then it
        x = -2.2 + 4.4 * smooth(lin(f, 128, 200))               # stays parked on the right (it lights only the gold, which is
        e = SWEEP_E * (1 + 1.1 * math.sin(math.pi * lin(f, 124, 204)) ** 2)   # hidden on the rest frames)
    sweep.location.x = x; sweep.keyframe_insert('location', index=0, frame=f)
    sweep.data.energy = e; sweep.data.keyframe_insert('energy', frame=f)

    # breeze: still everywhere except 'curtains', where it swells and settles
    env = math.sin(math.pi * lin(f, 40, L - 40)) ** 2 if SCENE == 'curtains' else (1.0 if SCENE == 'final' else 0.0)
    th = 2 * math.pi * (f - 1) / (T if SCENE == 'final' else (L - 1))   # final: one air cycle = one swivel (12 s); L-1 = 2T, so f(L) = f(1)
    breeze.location = (0.55 * math.cos(th), 0.0, 0.35 * math.sin(th)); breeze.keyframe_insert('location', frame=f)
    for m in drape_mods():
        full = BREEZE_X if m.direction == 'X' else BREEZE
        m.strength = full * env; m.keyframe_insert('strength', frame=f)

if SCENE == 'final':                                            # the vertical drapes' straight sway (drapes_look5.py)
    SWAY_P = int(os.environ.get('SWAY_P', T // 2))               # 6 s: two per swivel, so f+T == f (seamless)
    assert T % SWAY_P == 0
    for ob in STRAIGHT:
        kc, ks = ob.data.shape_keys.key_blocks['sway C'], ob.data.shape_keys.key_blocks['sway S']
        for f in range(0, L + 2):
            w = 2 * math.pi * (f - 1) / SWAY_P
            kc.value = math.sin(w); kc.keyframe_insert('value', frame=f)
            ks.value = math.cos(w); ks.keyframe_insert('value', frame=f)
    print(f'straight sway on {len(STRAIGHT)} vertical drapes, period {SWAY_P} frames')
if SCENE == 'final':
    for f in (0, L + 1):
        th = 2 * math.pi * (f - 1) / T
        breeze.location = (0.55 * math.cos(th), 0.0, 0.35 * math.sin(th)); breeze.keyframe_insert('location', frame=f)

# ---------------------------------------------------------------- 'final': elite · premium · regal (owner 2026-12-07)
# 1 · CAST GOLD: every stroke is domed — a bump map built from each letter's own outline (the app's gaps
#     included), its height scaled by the stroke's local width, so thick and hairline strokes get the same
#     rounded profile: a highlight ridge, darker edges. The swivel rolls the light across it: it reads as 3D.
# 2 · GOLD FIREFLIES: sparks are born on the gold, drift out, float up, twinkle and shrink away. Each spark
#     repeats every T frames (the hold period), so the hold still loops seamlessly; births start after the
#     landing and stop at the exit, so the rest frames stay empty.
if SCENE == 'final':
    import numpy as np
    from mathutils.kdtree import KDTree
    NM, DOME_K = 1024, float(os.environ.get('DOME_K', 0.45))
    # the domes' flanks mirror the dark room: soft boxes on three sides, lighting ONLY the gold, give them warm light
    SIDE_E = float(os.environ.get('SIDE_E', 160))
    if SIDE_E > 0:
        area('Gold side L', (-4.6, -5.2, 1.4), (0, 0, MARK_Z), SIDE_E, 2.5, (1.0, 0.86, 0.66))
        area('Gold side R', (4.6, -5.2, 0.2), (0, 0, MARK_Z), SIDE_E * 0.85, 2.5, (1.0, 0.86, 0.66))
        area('Gold top', (0.4, -5.0, 4.6), (0, 0, MARK_Z), SIDE_E * 0.75, 2.5, (1.0, 0.9, 0.75))
    dg = bpy.context.evaluated_depsgraph_get()
    FRONT = {}
    for ob in (obj_I, obj_C):                                    # the camera-facing cap of each letter, in its local xy
        ev = ob.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles()
        V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
        LT = np.empty(len(me.loop_triangles) * 3, dtype=np.int64); me.loop_triangles.foreach_get('vertices', LT)
        NN = np.empty(len(me.loop_triangles) * 3); me.loop_triangles.foreach_get('normal', NN)
        FRONT[ob.name] = V[LT.reshape(-1, 3)[NN.reshape(-1, 3)[:, 2] > 0.99]]
        ev.to_mesh_clear()

    def raster(tris, x0, y0, span):
        m = np.zeros((NM, NM), dtype=bool)
        px = (tris[:, :, 0] - x0) / span * NM - 0.5; py = (tris[:, :, 1] - y0) / span * NM - 0.5
        for (ax, bx, cx), (ay, by, cy) in zip(px, py):
            i0, i1 = max(0, int(math.floor(min(ax, bx, cx)))), min(NM - 1, int(math.ceil(max(ax, bx, cx))))
            j0, j1 = max(0, int(math.floor(min(ay, by, cy)))), min(NM - 1, int(math.ceil(max(ay, by, cy))))
            den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if i1 < i0 or j1 < j0 or abs(den) < 1e-12: continue
            I, J = np.meshgrid(np.arange(i0, i1 + 1), np.arange(j0, j1 + 1))
            l1 = ((by - cy) * (I - cx) + (cx - bx) * (J - cy)) / den
            l2 = ((cy - ay) * (I - cx) + (ax - cx) * (J - cy)) / den
            ins = (l1 >= -1e-9) & (l2 >= -1e-9) & (l1 + l2 <= 1 + 1e-9)
            m[J[ins], I[ins]] = True
        return m

    def dome_map(m, px):
        """height (metres) of a rounded stroke: d = distance to the outline, r = the stroke's half-width there."""
        pad = np.pad(m, 1)
        nb = pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
        bnd = np.argwhere(nb & ~m); ins = np.argwhere(m)
        kd = KDTree(len(bnd))
        for k, (j, i) in enumerate(bnd): kd.insert((float(i), float(j), 0.0), k)
        kd.balance()
        near = np.empty((len(ins), 2)); dist = np.empty(len(ins))
        for k, (j, i) in enumerate(ins):
            co, _, dd = kd.find((float(i), float(j), 0.0)); near[k] = co[0], co[1]; dist[k] = dd
        d = np.zeros(m.shape); dP = np.maximum(dist - 0.5, 0.25); d[ins[:, 0], ins[:, 1]] = dP
        P = ins[:, ::-1].astype(float); u = P - near; u /= np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-9)
        best = dP.copy(); alive = np.ones(len(P), bool)
        for s in np.arange(1.0, 160.0, 1.0):                    # walk inward to the ridge: its distance is the half-width
            q = P + u * s
            dq = d[np.clip(np.rint(q[:, 1]).astype(int), 0, NM - 1), np.clip(np.rint(q[:, 0]).astype(int), 0, NM - 1)]
            best = np.where(alive & (dq > best), dq, best)
            alive &= ~(dq < best - 1.0)
            if not alive.any(): break
        r = np.maximum(np.maximum(best, dP), 1.0)
        t = np.clip(dP / r, 0.0, 1.0)
        H = np.zeros(m.shape); H[ins[:, 0], ins[:, 1]] = (1 - (1 - t) ** 2) * r * DOME_K * px
        k = np.exp(-0.5 * (np.arange(-4, 5) / 1.2) ** 2); k /= k.sum()
        H = np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 0, H)
        return np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 1, H)

    for ob, bsdf in ((obj_I, bsdf_I), (obj_C, bsdf_C)):
        tris = FRONT[ob.name]; lo = tris.reshape(-1, 3).min(0); hi = tris.reshape(-1, 3).max(0)
        span = max(hi[0] - lo[0], hi[1] - lo[1]) * 1.04
        x0, y0 = (lo[0] + hi[0]) / 2 - span / 2, (lo[1] + hi[1]) / 2 - span / 2
        msk = raster(tris, x0, y0, span); HM = dome_map(msk, span / NM)   # (not H: that is the screen height)
        print(f'dome {ob.name}: {len(tris)} tris, {msk.sum()} px, peak {HM.max() * 1000:.1f} mm')
        img = bpy.data.images.new(f'dome {ob.name}', NM, NM, float_buffer=True, alpha=False)
        img.colorspace_settings.name = 'Non-Color'
        rgba = np.ones((NM, NM, 4), dtype=np.float32); rgba[..., 0] = rgba[..., 1] = rgba[..., 2] = HM
        img.pixels.foreach_set(rgba.ravel()); img.pack()
        nt = bsdf.id_data; Nd = nt.nodes; Lk = nt.links.new
        tc = Nd.new('ShaderNodeTexCoord'); mp = Nd.new('ShaderNodeMapping'); mp.vector_type = 'POINT'
        mp.inputs['Location'].default_value = (-x0 / span, -y0 / span, 0); mp.inputs['Scale'].default_value = (1 / span, 1 / span, 1)
        tex = Nd.new('ShaderNodeTexImage'); tex.image = img; tex.interpolation = 'Cubic'; tex.extension = 'EXTEND'
        bump = Nd.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 1.0; bump.inputs['Distance'].default_value = 1.0
        Lk(tc.outputs['Object'], mp.inputs['Vector']); Lk(mp.outputs['Vector'], tex.inputs['Vector'])
        Lk(tex.outputs['Color'], bump.inputs['Height']); Lk(bump.outputs['Normal'], bsdf.inputs['Normal'])

    # ---- fireflies
    def letter_world(nm, f):
        s = mark_state(f)
        Mr = Matrix.Translation(s['loc']) @ Euler(s['rot']).to_matrix().to_4x4() @ Matrix.Diagonal((s['scl'],) * 3 + (1,))
        home, dd, xx, zz = (I_HOME, s['dI'], s['xI'], s['sI']) if nm == 'I' else (C_HOME, s['dC'], s['xC'], s['sC'])
        return Mr @ Matrix.Translation(home + dd) @ Euler((math.radians(90) + xx, 0, zz)).to_matrix().to_4x4()
    scene.frame_set(325); bpy.context.view_layer.update()
    print('letter_world check (should be ~0):', max(abs(a - b) for ra, rb in zip(letter_world('C', 325), obj_C.matrix_world) for a, b in zip(ra, rb)))

    spark_coll = coll('Sparks')
    sm = bpy.data.materials.new('Spark'); sm.use_nodes = True; snt = sm.node_tree; snt.nodes.remove(snt.nodes['Principled BSDF'])
    sem = snt.nodes.new('ShaderNodeEmission'); sem.inputs['Color'].default_value = (1.0, 0.80, 0.48, 1)
    soi = snt.nodes.new('ShaderNodeObjectInfo'); smul = snt.nodes.new('ShaderNodeMath'); smul.operation = 'MULTIPLY'
    smul.inputs[1].default_value = float(os.environ.get('SPARK_E', 50))
    snt.links.new(soi.outputs['Color'], smul.inputs[0]); snt.links.new(smul.outputs[0], sem.inputs['Strength'])
    snt.links.new(sem.outputs['Emission'], snt.nodes['Material Output'].inputs['Surface'])
    sm.cycles.emission_sampling = 'NONE'                        # they glow; they light nothing (no noise)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    sme = bpy.data.meshes.new('spark'); bm.to_mesh(sme); bm.free(); sme.shade_smooth(); sme.materials.append(sm)

    rsp = random.Random(1218)
    pools = []
    for ob in (obj_I, obj_C):
        tr = FRONT[ob.name]; ar = 0.5 * np.linalg.norm(np.cross(tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0]), axis=1)
        pools.append((ob.name, tr, np.cumsum(ar)))
    total_area = sum(p[2][-1] for p in pools)
    def sample_point():
        u = rsp.random() * total_area
        for nm, tr, cum in pools:
            if u < cum[-1]:
                k = min(int(np.searchsorted(cum, u)), len(cum) - 1); a, b = rsp.random(), rsp.random()
                if a + b > 1: a, b = 1 - a, 1 - b
                return nm, Vector(tr[k, 0] + a * (tr[k, 1] - tr[k, 0]) + b * (tr[k, 2] - tr[k, 0]))
            u -= cum[-1]
    N_SPARK, B_START, B_FULL = int(os.environ.get('SPARKS', 34)), 120.0, 135.0
    MAXLIFE = 100                                               # ≤ B_FULL-… so every spark alive at H0 repeats exactly
    for n in range(N_SPARK):
        b = (n + rsp.random()) * T / N_SPARK                    # birth phase in the hold, stratified so they never clump
        life = rsp.randint(64, MAXLIFE); nm, p_loc = sample_point()
        r0 = rsp.uniform(0.006, 0.011); D = rsp.uniform(0.05, 0.16); U = rsp.uniform(0.05, 0.13)
        fwd = rsp.uniform(0.02, 0.07); ang = rsp.uniform(-0.7, 0.7)
        wob, kw, ph = rsp.uniform(0.006, 0.016), rsp.uniform(1.0, 2.2), rsp.uniform(0, 6.28)
        tw, ph2, thin = rsp.uniform(16, 32), rsp.uniform(0, 6.28), rsp.random()
        births = []
        for k in (-1, 0):                                        # k=-1: the entrance's tail · k=0: the hold (k=1 would be the exit: none)
            tb = H0 + b + k * T
            if k == -1 and (tb < B_START or (tb < B_FULL and thin > (tb - B_START) / (B_FULL - B_START))): continue
            births.append(tb)
        tb_ref = births[-1]                                     # both births share ONE trajectory (they are the same spark, a period apart)
        p0 = letter_world(nm, tb_ref) @ p_loc
        rd = Vector((p0.x, p0.z - MARK_Z)); rd = rd.normalized() if rd.length > 1e-6 else Vector((0, 1))
        rd = Vector((rd.x * math.cos(ang) - rd.y * math.sin(ang), rd.x * math.sin(ang) + rd.y * math.cos(ang)))
        perp = Vector((-rd.y, rd.x))
        def traj(a):
            u = a / life; ue = 1 - (1 - u) ** 2; w = wob * math.sin(2 * math.pi * kw * u + ph) * math.sin(math.pi * u)
            return Vector((p0.x + rd.x * D * ue + perp.x * w, p0.y - fwd * ue, p0.z + rd.y * D * ue + U * u ** 1.3 + perp.y * w))
        ob = link(bpy.data.objects.new(f'spark {n}', sme), spark_coll)
        for attr in ('visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_volume_scatter', 'visible_shadow'):
            setattr(ob, attr, False)
        for f in range(1, L + 1):
            live = [f - tb for tb in births if 0 <= f - tb < life]
            if live:
                a = live[0]; u = a / life
                sc = r0 * (1 - u) ** 0.7 * smooth(clamp(a / 3))
                br = (1 - u) ** 0.5 * (0.72 + 0.28 * math.sin(2 * math.pi * a / tw + ph2)) * smooth(clamp(a / 4))
                ob.location = traj(a)
            else:                                                # parked where it will be born / where it died: no blur streaks
                tb = min(births, key=lambda t: min(abs(f - t), abs(f - t - life)))
                ob.location = traj(clamp(f - tb, 0, life)); sc, br = 0.0, 0.0
            ob.scale = (sc,) * 3; ob.color = (br, br, br, 1)
            ob.hide_render = not live
            for path in ('location', 'scale', 'color', 'hide_render'): ob.keyframe_insert(path, frame=f)
    print(f'{N_SPARK} gold fireflies')

    # ---- falling gold (owner 2026-12-08 03:00: "add some falling gold firefly effects falling from the top of
    # the screen keeping those from the top part only"). Sparks enter above the top edge, drift down slowly with a
    # slight sway, twinkle, and fade out in the upper part of the frame — they never reach the names.
    # SEAMLESS: every one runs on the 12 s period T, keyed on f itself, so f+T == f everywhere: the hold seam
    # (595 ≡ 235) and the 5-minute seam (721 ≡ 1, 720 = 2T) both hold by construction.
    N_FALL = int(os.environ.get('FALL_N', 44)); FALL_E = float(os.environ.get('FALL_E', 0.32))
    # their own deeper gold, dimmer and a little larger than the logo's sparks: a bright core clips to white and
    # reads as a star; a soft warm one reads as gold (first test, 03:00, was white pinpoints)
    fmat = sm.copy(); fmat.name = 'Falling spark'
    next(n for n in fmat.node_tree.nodes if n.type == 'EMISSION').inputs['Color'].default_value = (1.0, 0.60, 0.20, 1)
    fme = sme.copy(); fme.materials.clear(); fme.materials.append(fmat)
    FALL_BAND = float(os.environ.get('FALL_BAND', 0.36))       # how far down the screen they may reach (fraction)
    cam_ob = scene.camera; cdat = cam_ob.data
    tan_v = (cdat.sensor_height / 2) / cdat.lens; tan_h = tan_v * 1920 / 720
    cy, cz = cam_ob.location.y, cam_ob.location.z
    rfl = random.Random(1812)
    for n in range(N_FALL):
        b = (n + rfl.random()) * T / N_FALL                     # birth phase, stratified: a steady, even fall
        life = rfl.randint(170, 320)                            # ≤ T-30, so each one is hidden a while before rebirth
        y = rfl.uniform(-1.4, 0.4); dcam = y - cy
        top = cz + tan_v * dcam; hgt = 2 * tan_v * dcam
        x0 = rfl.uniform(-0.97, 0.97) * tan_h * dcam
        z0 = top + rfl.uniform(0.03, 0.10)                      # born just above the top edge
        drop = hgt * FALL_BAND * rfl.uniform(0.6, 1.0) + (z0 - top)
        sway, swp, swph = rfl.uniform(0.015, 0.05), rfl.uniform(90, 200), rfl.uniform(0, 6.28)
        r0 = rfl.uniform(0.009, 0.017); tw, ph2 = rfl.uniform(14, 30), rfl.uniform(0, 6.28)
        def ftraj(a, life=life, x0=x0, y=y, z0=z0, drop=drop, sway=sway, swp=swp, swph=swph):
            u = a / life
            return Vector((x0 + sway * math.sin(2 * math.pi * a / swp + swph), y, z0 - drop * (0.15 * u + 0.85 * u ** 1.15)))
        ob = link(bpy.data.objects.new(f'falling {n}', fme), spark_coll)
        for attr in ('visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_volume_scatter', 'visible_shadow'):
            setattr(ob, attr, False)
        for f in range(0, L + 2):                               # 0 and L+1 too: the blur at the ends reads them
            a = (f - H0 - b) % T
            if a < life:
                u = a / life
                fade = smooth(clamp(a / 10)) * (1 - smooth(lin(u, 0.5, 1.0)))
                br = FALL_E * fade * (0.65 + 0.35 * math.sin(2 * math.pi * a / tw + ph2))
                sc = r0 * (1 - 0.4 * u) * smooth(clamp(a / 4)) * (1 - smooth(lin(u, 0.9, 1.0)))
                ob.location = ftraj(a); live = True
            else:                                               # hidden: parked at death, then at rebirth (scale 0 both)
                ob.location = ftraj(life if a - life < (T - a) else 0); sc, br, live = 0.0, 0.0, False
            ob.scale = (sc,) * 3; ob.color = (br, br, br, 1); ob.hide_render = not live
            for path in ('location', 'scale', 'color', 'hide_render'): ob.keyframe_insert(path, frame=f)
    print(f'{N_FALL} falling gold fireflies (top {FALL_BAND:.0%} of the frame)')

    # ---- the names and the date: their own entrance, a soft glow, a gentle float (owner 2026-12-07 23:15:
    # "its own impact or a slight glow and float effect so it is not just steady"). Each line rises in and
    # blooms warm as it settles (the date a beat after the names), then floats and breathes on a 6 s cycle
    # (half the swivel, so the hold still repeats exactly); on the exit it drifts up and glows as it fades.
    tnt = gold_T.node_tree
    at_fade = tnt.nodes.new('ShaderNodeAttribute'); at_fade.attribute_type = 'OBJECT'; at_fade.attribute_name = 'fade'
    at_glow = tnt.nodes.new('ShaderNodeAttribute'); at_glow.attribute_type = 'OBJECT'; at_glow.attribute_name = 'glow'
    tnt.links.new(at_fade.outputs['Fac'], bsdf_T.inputs['Alpha'])           # per line, so the date can follow the names
    tnt.links.new(at_glow.outputs['Fac'], bsdf_T.inputs['Emission Strength'])
    bsdf_T.inputs['Emission Color'].default_value = (1.0, 0.78, 0.45, 1)
    FLOAT_A, GLOW_0 = float(os.environ.get('TEXT_FLOAT', 0.015)), float(os.environ.get('TEXT_GLOW', 0.4))
    for ob, dl, (xa, xb), ph in ((names, 0, (601, 621), 0.0), (date, 12, (597, 617), -0.45)):
        z0 = ob.location.z
        for f in range(1, L + 1):
            arrive = out3(lin(f, 96 + dl, 132 + dl))
            fout = smooth(lin(f, xa, xb))                                   # exits start after H0+T+1: the hold seam is untouched
            a = smooth(lin(f, 96 + dl, 120 + dl)) * (1 - fout)
            if f <= REST or f >= L - REST: a = 0.0
            wave = math.sin(4 * math.pi * (f - H0) / T + ph)                # 6 s: two floats per swivel
            z = z0 - 0.045 * (1 - arrive) + FLOAT_A * wave * smooth(lin(f, 128 + dl, 190)) + 0.035 * fout
            g = GLOW_0 * (1 + 0.3 * wave) + 2.2 * math.sin(math.pi * lin(f, 106 + dl, 158 + dl)) ** 2 \
                + 1.2 * math.sin(math.pi * fout) ** 2                       # breathing · the landing bloom · the dissolve
            ob.location.z = z; ob.keyframe_insert('location', index=2, frame=f)
            ob['fade'] = a; ob.keyframe_insert('["fade"]', frame=f)
            ob['glow'] = g; ob.keyframe_insert('["glow"]', frame=f)
            ob.hide_render = a <= 0.0; ob.keyframe_insert('hide_render', frame=f)

# ---------------------------------------------------------------- petals (the 'petals' scene only)
def tumble(rot0, spin, f):
    t = f / 300.0
    return Euler([r0 + 2 * math.pi * sp * t for r0, sp in zip(rot0, spin)]).to_quaternion()

def new_petal(n):
    ob = link(bpy.data.objects.new(f'petal {n}', rs.choice(petal_meshes)), petal_coll)
    ob.material_slots[0].link = 'OBJECT'; ob.material_slots[0].material = rs.choice(petal_mats)
    sz = rs.uniform(0.09, 0.14); ob.scale = (sz, sz, sz); ob.rotation_mode = 'QUATERNION'
    return ob

def key_petal(ob, f, loc, q, visible):
    ob.location = loc; ob.keyframe_insert('location', frame=f)
    ob.rotation_quaternion = q; ob.keyframe_insert('rotation_quaternion', frame=f)
    ob.hide_render = not visible; ob.keyframe_insert('hide_render', frame=f)

if SCENE == 'petals':
    Z_TOP, Z_BOT = 2.6, -2.6
    PETAL_FROM = E1 - 20                          # the logo has landed before any petal shows
    # free fallers: each falls once, out of view before and after
    for n in range(int(os.environ.get('PETALS', 38))):
        ob = new_petal(n)
        D = rs.randint(150, 230); s0 = rs.randint(PETAL_FROM, L - REST - 4 - D)
        y0 = rs.uniform(-6.5, 0.9)
        while abs(y0) < 0.2: y0 = rs.uniform(-6.5, 0.9)          # never through the logo's plane
        x0 = rs.uniform(-1, 1) * (3.0 + 0.1 * y0) * 0.95
        kx, sway, psi = rs.choice((1, 2)), rs.uniform(0.12, 0.3), rs.uniform(0, 6.28)
        spin = [rs.choice((-2, -1, 1, 2)) for _ in range(3)]; rot0 = [rs.uniform(0, 6.28) for _ in range(3)]
        for f in range(1, L + 1):
            u = clamp((f - s0) / D)
            x = x0 + sway * math.sin(2 * math.pi * kx * u + psi)
            key_petal(ob, f, (x, y0, Z_TOP - (Z_TOP - Z_BOT) * u), tumble(rot0, spin, f), s0 <= f <= s0 + D)

    # landers: fly in, hit the gold, stick, slide down the stroke, peel off and fall
    scene.frame_set(E1 + 30); dg = bpy.context.evaluated_depsgraph_get()
    def hit(x, z):
        ok, loc, nrm, _i, ob, _m = scene.ray_cast(dg, Vector((x, -4.0, z)), Vector((0, 1, 0)))
        return (loc, nrm) if ok and ob is not None and ob.name in ('I', 'C') else None
    targets = []
    while len(targets) < int(os.environ.get('LANDERS', 9)):
        x = rs.uniform(-0.62, 0.62); z = ROOT_HOME.z + rs.uniform(-0.15, 0.6)   # upper part, room to slide
        h = hit(x, z)
        if h and all(abs(x - tx) > 0.16 or abs(z - tz) > 0.2 for tx, tz, _ in targets):
            targets.append((x, z, h))
    targets.sort(key=lambda t: t[0])
    contacts = sorted(rs.sample(range(E1 + 20, E1 + 120, 4), len(targets)))
    rs.shuffle(contacts)
    FLAT = Quaternion((1, 0, 0), math.pi / 2)                       # petal's face toward the camera
    for n, ((x, z, (hl, hn)), c) in enumerate(zip(targets, contacts)):
        ob = new_petal(100 + n)
        q_stick = Quaternion((0, 1, 0), rs.uniform(-0.9, 0.9) + (math.pi if rs.random() < 0.5 else 0)) @ FLAT
        spin = [rs.choice((-2, -1, 1, 2)) for _ in range(3)]; rot0 = [rs.uniform(0, 6.28) for _ in range(3)]
        A = rs.randint(70, 100)                                     # approach frames
        stick = rs.randint(45, 80)
        x_from = x + rs.uniform(-0.5, 0.5)
        y_hit = hl.y - 0.006
        path = {}
        # approach: from above the frame, in front, curving in to the contact point
        for f in range(c - A, c + 1):
            u = (f - (c - A)) / A; ue = out3(u)
            path[f] = ((mix(x_from, x, ue), mix(y_hit - 1.3, y_hit, u ** 0.7), mix(Z_TOP, z, u)),
                       tumble(rot0, spin, f).slerp(q_stick, smooth(lin(f, c - 10, c))))
        # stick (a tiny settle), then slide, accelerating, following the stroke
        zc, yc, f = z, y_hit, c
        for f in range(c + 1, c + stick + 1):
            path[f] = ((x, yc, zc), q_stick)
        v = 0.0; f0 = f; release = None
        while release is None:
            f += 1; v = min(v + 0.0006, 0.012); zn = zc - v
            h2 = hit(x, zn)
            if h2 is None or f - f0 > 70 or f >= X0 - 8:          # off the stroke — or the logo is about to leave
                release = f; break
            zc, yc = zn, h2[0].y - 0.006
            path[f] = ((x, yc, zc), q_stick)
        # peel off toward the camera and fall away
        vz, fr = v, release
        px, py, pz = x, yc, zc
        while pz > Z_BOT and fr < L - REST - 1:
            k = fr - release
            vz = min(vz + 0.0012, 0.03); pz -= vz; py = yc - 0.25 * smooth(min(1.0, k / 20))
            path[fr] = ((px + 0.04 * math.sin(k / 9), py, pz),
                        q_stick.slerp(tumble(rot0, spin, fr), smooth(min(1.0, k / 18))))
            fr += 1
        last = fr - 1
        for f in range(1, L + 1):
            if f in path:
                key_petal(ob, f, path[f][0], path[f][1], True)
            else:
                before = f < c - A
                g = path[c - A] if before else path[last]
                key_petal(ob, f, g[0], g[1], False)
        print(f'lander {n}: contact {c}, release {release}, gone {last}')

# ---------------------------------------------------------------- render settings + output
exec(part('# a soft light for the petals alone', 'bpy.ops.wm.save_as_mainfile'), globals())
if SCENE != 'petals':   # an empty receiver collection means the light hits EVERYTHING — it lifted the drapes 2.5x
    bpy.data.objects.remove(pl_ob, do_unlink=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, f'cale-ice-monogram-look5-{SCENE}.blend'))
OUTDIR = os.path.join(HERE, 'frames', f'look5_{SCENE}')
if '--frames' in ARGS:
    r.resolution_percentage = int(os.environ.get('PCT', 25))
    ck = os.path.join(HERE, os.environ.get('CHECKS', f'checks_look5_{SCENE}')); os.makedirs(ck, exist_ok=True)
    for f in map(int, ARGS[ARGS.index('--frames') + 1].split(',')):
        scene.frame_set(f); r.filepath = os.path.join(ck, f'f{f:03d}.png'); bpy.ops.render.render(write_still=True)
elif '--anim' in ARGS:
    os.makedirs(OUTDIR, exist_ok=True)
    if os.environ.get('RANGE'): scene.frame_start, scene.frame_end = map(int, os.environ['RANGE'].split('-'))   # re-render a stretch in place
    r.filepath = os.path.join(OUTDIR, 'f_'); bpy.ops.render.render(animation=True)
