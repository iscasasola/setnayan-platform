# Cale-Ice 3D monogram reveal loop — Blender (Cycles) scene, built from the real SVG.
#
#   still:  blender -b -P scene.py -- --still 150
#   loop:   blender -b -P scene.py -- --anim            (frames 1..240 → frames/blender/)
#   look:   blender    -P scene.py                      (opens the scene to inspect)
#
# Venue look: burgundy velvet curtains, pistachio leaf garlands, champagne-gold mark.
# The loop is seamless: the mark is fully transparent at frame 1 and again at frame 240,
# and every other animated value (camera drift, light sweep) returns to its frame-1 value.

import bpy, bmesh, math, random, re, sys, os, glob
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
FPS, FRAMES = 30, 240
W, H = 1920, 1080
rnd = random.Random(7)

# ---------------------------------------------------------------- reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
scene.frame_start, scene.frame_end = 1, FRAMES

def link(obj):
    scene.collection.objects.link(obj)
    return obj

def look_at(obj, target):
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()

def key(obj, path, frame, value, index=-1):
    setattr(obj, path, value) if index < 0 else getattr(obj, path).__setitem__(index, value)
    obj.keyframe_insert(data_path=path, frame=frame, index=index)

# ---------------------------------------------------------------- materials
def principled(name, **inputs):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    for k, v in inputs.items():
        b.inputs[k].default_value = v
    return m, b

gold_C, bsdf_C = principled('Gold C (polished)', **{'Base Color': (0.96, 0.70, 0.36, 1), 'Metallic': 1.0, 'Roughness': 0.12})
gold_I, bsdf_I = principled('Gold I (satin)', **{'Base Color': (0.88, 0.58, 0.26, 1), 'Metallic': 1.0, 'Roughness': 0.2})
velvet, _ = principled('Burgundy velvet', **{
    'Base Color': (0.10, 0.006, 0.016, 1), 'Roughness': 0.8, 'Specular IOR Level': 0.2,
    'Sheen Weight': 0.8, 'Sheen Roughness': 0.3, 'Sheen Tint': (0.85, 0.22, 0.28, 1)})
leaf_mats = [
    principled('Pistachio leaf', **{'Base Color': (0.26, 0.50, 0.14, 1), 'Roughness': 0.5, 'Coat Weight': 0.15, 'Coat Roughness': 0.3, 'Specular IOR Level': 0.35})[0],
    principled('Pistachio leaf light', **{'Base Color': (0.40, 0.62, 0.22, 1), 'Roughness': 0.5, 'Coat Weight': 0.15, 'Coat Roughness': 0.3, 'Specular IOR Level': 0.35})[0],
    principled('Leaf deep', **{'Base Color': (0.10, 0.24, 0.06, 1), 'Roughness': 0.5, 'Coat Weight': 0.15, 'Coat Roughness': 0.3, 'Specular IOR Level': 0.35})[0],
]
stem_mat, _ = principled('Stem', **{'Base Color': (0.18, 0.24, 0.10, 1), 'Roughness': 0.6})

# ---------------------------------------------------------------- monogram from the SVG
svg = open(os.path.join(HERE, 'monogram.svg')).read()
layers = re.findall(r'<g data-logo-layer="[^"]+".*?</g></g></g>', svg, re.S)   # [the I, the script C]

def parse(d):
    """absolute M/L/C/Z → list of closed subpaths; each node = [co, left, right]"""
    toks = re.findall(r'[MLCZ]|-?\d*\.?\d+(?:e-?\d+)?', d)
    subs, cur, i = [], None, 0
    def num():
        nonlocal i
        v = float(toks[i]); i += 1
        return v
    cmd = None
    while i < len(toks):
        if toks[i] in 'MLCZ':
            cmd = toks[i]; i += 1
            if cmd == 'Z':
                if cur and len(cur) > 1 and (cur[-1][0] - cur[0][0]).length < 1e-3:
                    cur[0][1] = cur[-1][1]; cur.pop()
                elif cur and len(cur) > 1:          # implicit straight closing segment
                    a, b = cur[-1][0], cur[0][0]
                    cur[-1][2] = a + (b - a) / 3; cur[0][1] = b - (b - a) / 3
                subs.append(cur); cur = None
                continue
        if cmd == 'M':
            p = Vector((num(), num())); cur = [[p, p.copy(), p.copy()]]; cmd = 'L'
        elif cmd == 'L':
            p = Vector((num(), num())); prev = cur[-1]
            prev[2] = prev[0] + (p - prev[0]) / 3
            cur.append([p, p - (p - prev[0]) / 3, p.copy()])
        elif cmd == 'C':
            c1 = Vector((num(), num())); c2 = Vector((num(), num())); p = Vector((num(), num()))
            cur[-1][2] = c1
            cur.append([p, c2, p.copy()])
    if cur: subs.append(cur)
    return subs

layer_paths = [[parse(d) for d in re.findall(r' d="([^"]+)"', g)] for g in layers]
allpts = [n[0] for lp in layer_paths for path in lp for sub in path for n in sub]
xs, ys = [p.x for p in allpts], [p.y for p in allpts]
MARK_H = 2.0
S = MARK_H / (max(ys) - min(ys))
CX, CY = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
to3 = lambda p: Vector(((p.x - CX) * S, -(p.y - CY) * S))   # SVG y-down → up

def letter(name, paths, mat):
    pts = [to3(n[0]) for path in paths for sub in path for n in sub]
    c = Vector(((max(p.x for p in pts) + min(p.x for p in pts)) / 2, (max(p.y for p in pts) + min(p.y for p in pts)) / 2))
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.resolution_u = 24
    cu.extrude = 0.034; cu.bevel_depth = 0.004; cu.bevel_resolution = 4; cu.offset = -0.004
    for path in paths:
        for sub in path:
            sp = cu.splines.new('BEZIER')
            sp.bezier_points.add(len(sub) - 1)
            for bp, (co, l, r) in zip(sp.bezier_points, sub):
                bp.handle_left_type = bp.handle_right_type = 'FREE'
                bp.co = (*(to3(co) - c), 0); bp.handle_left = (*(to3(l) - c), 0); bp.handle_right = (*(to3(r) - c), 0)
            sp.use_cyclic_u = True
    cu.materials.append(mat)
    ob = link(bpy.data.objects.new(name, cu))
    ob.location = (c.x, 0, c.y)
    ob.rotation_euler = (math.radians(90), 0, 0)   # stand the letter up, facing the camera (-Y)
    return ob

root = link(bpy.data.objects.new('Mark', None))
obj_I = letter('I', layer_paths[0], gold_I)
obj_C = letter('C', layer_paths[1], gold_C)
obj_C.location.y = -0.03            # the script C rides just in front of the I
for o in (obj_I, obj_C):
    o.parent = root

# ---------------------------------------------------------------- velvet curtain (behind) + reflection wall (behind camera)
def curtain(name, y, width, height, nx, facing=1, amp=0.075):
    waves = [(rnd.uniform(9, 15) * (k + 1) ** 0.35, rnd.uniform(0, 6.28), 1 / (k + 1.2)) for k in range(5)]   # pleats ~0.3–0.6 m apart
    verts, faces, nz = [], [], 24
    for j in range(nz + 1):
        z = -height / 2 + height * j / nz
        drop = 1.0 + 0.45 * (1 - j / nz)              # folds open up toward the floor
        for i in range(nx + 1):
            x = -width / 2 + width * i / nx
            v = sum(a * math.sin(f * x + p) for f, p, a in waves)
            verts.append((x, y + facing * amp * drop * math.tanh(1.5 * v), z))
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1) if facing > 0 else (a, a + nx + 1, a + nx + 2, a + 1))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    me.shade_smooth(); me.materials.append(velvet)
    return link(bpy.data.objects.new(name, me))

curtain('Curtain', 3.0, 16, 9, 2400)
curtain('Reflection wall', -17.0, 24, 12, 300, facing=-1)

# ---------------------------------------------------------------- pistachio leaves
def leaf_mesh(name, L=1.0, Wd=0.36, n=12, curl=0.22):
    bm = bmesh.new(); rows = []
    for i in range(n + 1):
        t = i / n
        w = max(0.002, Wd * math.sin(math.pi * t) ** 0.75 * (1 - 0.25 * t))
        z = curl * L * t * t
        fold = 0.08 * Wd * math.sin(math.pi * t)
        rows.append([bm.verts.new((t * L, -w, z - fold)), bm.verts.new((t * L, 0, z + fold)), bm.verts.new((t * L, w, z - fold))])
    for i in range(n):
        for k in range(2):
            bm.faces.new((rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    me.shade_smooth(); me.materials.append(leaf_mats[0])
    return me

leaf_meshes = [leaf_mesh('leaf_a'), leaf_mesh('leaf_b', Wd=0.30, curl=0.32), leaf_mesh('leaf_c', Wd=0.42, curl=0.15)]

def leaf(at, angle, size):
    me = rnd.choice(leaf_meshes)
    ob = link(bpy.data.objects.new('leaf', me))
    ob.location = at
    ob.scale = (size, size, size)
    ob.rotation_euler = (math.radians(90 + rnd.uniform(-28, 28)), -angle, math.radians(rnd.uniform(-30, 30)))
    ob.material_slots[0].link = 'OBJECT'      # shared mesh, per-leaf colour
    ob.material_slots[0].material = rnd.choice(leaf_mats)
    return ob

def vine(points, y, size=(0.2, 0.32), step=0.11, stem=0.007):
    """points: [(x, z)] along the vine; leaves alternate sides, angled along the growth."""
    cu = bpy.data.curves.new('stem', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = stem
    sp = cu.splines.new('POLY'); sp.points.add(len(points) - 1)
    for p, (x, z) in zip(sp.points, points):
        p.co = (x, y, z, 1)
    cu.materials.append(stem_mat); link(bpy.data.objects.new('stem', cu))
    dist, side = 0.0, 1
    for (x0, z0), (x1, z1) in zip(points, points[1:]):
        seg = math.hypot(x1 - x0, z1 - z0); heading = math.atan2(z1 - z0, x1 - x0)
        dist += seg
        while dist >= step:
            dist -= step
            t = 1 - dist / seg if seg else 0
            at = (x0 + (x1 - x0) * t, y + rnd.uniform(-0.05, 0.05), z0 + (z1 - z0) * t)
            leaf(at, heading + side * math.radians(rnd.uniform(35, 70)), rnd.uniform(*size))
            side = -side

def wavy(x0, z0, x1, z1, wob=0.12, n=40, ph=0.0):
    out = []
    for i in range(n + 1):
        t = i / n
        nx, nz = -(z1 - z0), (x1 - x0); ln = math.hypot(nx, nz) or 1
        w = wob * math.sin(t * math.pi * 3 + ph)
        out.append((x0 + (x1 - x0) * t + nx / ln * w, z0 + (z1 - z0) * t + nz / ln * w))
    return out

# garlands climbing both sides of the curtain, plus swags across the top corners
for sgn in (-1, 1):
    vine(wavy(sgn * 2.75, -1.85, sgn * 2.6, 1.85, ph=sgn), 2.3)
    vine(wavy(sgn * 2.35, -1.7, sgn * 2.45, 0.2, wob=0.1, ph=2 + sgn), 2.1, size=(0.16, 0.26))
    vine(wavy(sgn * 2.9, 1.65, sgn * 1.5, 1.45, wob=0.08, n=30, ph=sgn * 0.5), 2.0, size=(0.16, 0.26))
    vine(wavy(sgn * 2.9, -1.6, sgn * 1.8, -1.55, wob=0.08, n=30, ph=1 - sgn), 2.2, size=(0.16, 0.26))

# ---------------------------------------------------------------- lights
def area(name, loc, target, energy, size, color, size_y=None):
    li = bpy.data.lights.new(name, 'AREA'); li.energy = energy; li.color = color
    if size_y:
        li.shape = 'RECTANGLE'; li.size = size; li.size_y = size_y
    else:
        li.size = size
    ob = link(bpy.data.objects.new(name, li)); ob.location = loc; look_at(ob, target)
    return ob

key_l = area('Key', (-3.6, -6.5, 3.0), (0, 0, 0), 380, 1.2, (1.0, 0.86, 0.72), 0.6)
fill_l = area('Pistachio fill', (4.2, -7.0, -1.0), (0, 0, 0), 110, 2.0, (0.82, 1.0, 0.76))
rim_l = area('Rim L', (-3.0, 1.8, 1.6), (0, 0, 0), 260, 1.0, (1.0, 0.92, 0.82))
rim_r = area('Rim R', (3.0, 1.8, -1.2), (0, 0, 0), 200, 1.0, (1.0, 0.92, 0.82))
sweep = area('Sweep', (-3.0, -5.0, 0.6), (0, 0, 0), 110, 0.2, (1.0, 0.95, 0.88), 3.2)
# grazing light across the velvet so every pleat catches a highlight and a shadow
area('Curtain rake', (-7.5, 2.0, 1.5), (0, 3.2, 0), 900, 1.5, (1.0, 0.62, 0.58))

spot = bpy.data.lights.new('Curtain pool', 'SPOT'); spot.energy = 700; spot.color = (1.0, 0.72, 0.66)
spot.spot_size = math.radians(55); spot.spot_blend = 0.85
sp_ob = link(bpy.data.objects.new('Curtain pool', spot)); sp_ob.location = (0, -2.5, 5.5); look_at(sp_ob, (0, 3, 0.2))

# warm reflection card behind the camera: what the gold faces mirror (top bright → bottom dark)
card_m = bpy.data.materials.new('Reflection card'); card_m.use_nodes = True
cn = card_m.node_tree.nodes; cn.remove(cn['Principled BSDF'])
em = cn.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = 3.2; em.inputs['Color'].default_value = (1.0, 0.78, 0.5, 1)
grad = cn.new('ShaderNodeTexGradient'); tco = cn.new('ShaderNodeTexCoord'); ramp = cn.new('ShaderNodeValToRGB')
mapn = cn.new('ShaderNodeMapping'); mapn.inputs['Rotation'].default_value = (0, 0, math.radians(90))
card_m.node_tree.links.new(tco.outputs['Generated'], mapn.inputs['Vector'])
card_m.node_tree.links.new(mapn.outputs['Vector'], grad.inputs['Vector'])
card_m.node_tree.links.new(grad.outputs['Fac'], ramp.inputs['Fac'])
ramp.color_ramp.elements[0].color = (0.02, 0.01, 0.0, 1); ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
mix = cn.new('ShaderNodeMixRGB'); mix.blend_type = 'MULTIPLY'; mix.inputs['Fac'].default_value = 1
mix.inputs['Color1'].default_value = (1.0, 0.78, 0.5, 1)
card_m.node_tree.links.new(ramp.outputs['Color'], mix.inputs['Color2'])
card_m.node_tree.links.new(mix.outputs['Color'], em.inputs['Color'])
card_m.node_tree.links.new(em.outputs['Emission'], cn['Material Output'].inputs['Surface'])
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -14.5, 1.5))
card = bpy.context.active_object; card.name = 'Reflection card'
card.scale = (12, 7, 1); card.rotation_euler = (math.radians(-90 - 8), 0, 0)
card.data.materials.append(card_m)
card.visible_camera = False

# the mark's studio lights touch only the mark, so the leaves never blow out
mark_coll = bpy.data.collections.new('Mark only'); scene.collection.children.link(mark_coll)
for o in (obj_I, obj_C): mark_coll.objects.link(o)
for l in (key_l, fill_l, rim_l, rim_r, sweep):
    try: l.light_linking.receiver_collection = mark_coll
    except Exception as e: print('light linking unavailable:', e)
# one soft, low light for the greenery
leaf_soft = area('Leaf soft', (0, -6.0, 4.0), (0, 2.2, 0), 140, 6.0, (1.0, 0.95, 0.85), 2.0)
leaf_soft.data.use_shadow = False   # no ghost vine shadows on the curtain

world = bpy.data.worlds.new('World'); scene.world = world; world.use_nodes = True
hdr = (glob.glob('/Applications/Blender.app/Contents/Resources/*/datafiles/studiolights/world/interior.exr') or [None])[0]
nt = world.node_tree; bg = nt.nodes['Background']; bg.inputs['Strength'].default_value = 0.12
if hdr:
    env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(hdr)
    nt.links.new(env.outputs['Color'], bg.inputs['Color'])

# ---------------------------------------------------------------- camera
cam_data = bpy.data.cameras.new('Cam'); cam_data.lens = 85
cam_data.dof.use_dof = True; cam_data.dof.focus_distance = 11.2; cam_data.dof.aperture_fstop = 4.0
cam = link(bpy.data.objects.new('Cam', cam_data)); cam.location = (0, -11.2, 0.05)
aim = link(bpy.data.objects.new('Aim', None))
tc = cam.constraints.new('TRACK_TO'); tc.target = aim; tc.track_axis = 'TRACK_NEGATIVE_Z'; tc.up_axis = 'UP_Y'
scene.camera = cam

# ---------------------------------------------------------------- the reveal (8 s, seamless)
def alpha(bsdf, frame, v):
    bsdf.inputs['Alpha'].default_value = v
    bsdf.inputs['Alpha'].keyframe_insert('default_value', frame=frame)

R = math.radians
# 1 · the I turns in from edge-on and rises into place
alpha(bsdf_I, 1, 0.0);  alpha(bsdf_I, 55, 1.0)
key(obj_I, 'rotation_euler', 1, R(-75), 2); key(obj_I, 'rotation_euler', 60, 0.0, 2)
z_I = obj_I.location.z
key(obj_I, 'location', 1, z_I - 0.18, 2);   key(obj_I, 'location', 60, z_I, 2)
# 2 · the script C swings around it
alpha(bsdf_C, 1, 0.0); alpha(bsdf_C, 30, 0.0); alpha(bsdf_C, 80, 1.0)
key(obj_C, 'rotation_euler', 30, R(-165), 2); key(obj_C, 'rotation_euler', 100, 0.0, 2)
key(obj_C, 'scale', 30, (0.86,) * 3); key(obj_C, 'scale', 100, (1.0,) * 3)
# 3 · hold: a slow sway; 4 · out: turn away and dissolve to nothing (= frame 1)
key(root, 'rotation_euler', 100, 0.0, 2); key(root, 'rotation_euler', 150, R(9), 2)
key(root, 'rotation_euler', 200, 0.0, 2); key(root, 'rotation_euler', 240, R(55), 2)
alpha(bsdf_I, 200, 1.0); alpha(bsdf_I, 238, 0.0)
alpha(bsdf_C, 200, 1.0); alpha(bsdf_C, 236, 0.0)
# light sweep across the gold, out and back so frame 240 == frame 1
key(sweep, 'location', 1, -3.0, 0); key(sweep, 'location', 70, -3.0, 0)
key(sweep, 'location', 160, 3.0, 0); key(sweep, 'location', 240, -3.0, 0)
# camera drifts a little for parallax through the leaves, and returns
key(cam, 'location', 1, -0.16, 0); key(cam, 'location', 120, 0.16, 0); key(cam, 'location', 240, -0.16, 0)

# ---------------------------------------------------------------- render settings
r = scene.render
r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = W, H; r.resolution_percentage = 100
r.use_motion_blur = True; r.motion_blur_shutter = 0.4
c = scene.cycles
c.samples = int(os.environ.get('SAMPLES', 96)); c.use_adaptive_sampling = True; c.use_denoising = True
c.max_bounces = 8
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = True
    c.device = 'GPU'
except Exception as e:
    print('GPU setup failed, CPU render:', e)
try:
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
except Exception as e:
    print('colour management:', e)
r.image_settings.file_format = 'PNG'
r.use_persistent_data = True   # keep the BVH between animation frames

# a soft glow on the brightest gold highlights (compositor API differs across Blender versions)
try:
    if hasattr(scene, 'compositing_node_group'):
        tree = bpy.data.node_groups.new('Glow', 'CompositorNodeTree')
        scene.compositing_node_group = tree
        rl = tree.nodes.new('CompositorNodeRLayers')
        out = tree.nodes.new('NodeGroupOutput'); tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        img_in, img_out = 'Image', 'Image'
    else:
        scene.use_nodes = True; tree = scene.node_tree
        rl = tree.nodes['Render Layers']; out = tree.nodes['Composite']
    gl = tree.nodes.new('CompositorNodeGlare')
    for attr, val in (('glare_type', 'BLOOM'), ('quality', 'HIGH'), ('threshold', 1.3), ('size', 7), ('mix', -0.8)):
        try: setattr(gl, attr, val)
        except Exception: pass
    for name, val in (('Threshold', 1.3), ('Strength', 0.35), ('Size', 0.6)):
        if name in gl.inputs: gl.inputs[name].default_value = val
    if 'Type' in gl.inputs:
        try: gl.inputs['Type'].default_value = 'Bloom'
        except Exception: pass
    tree.links.new(rl.outputs['Image'], gl.inputs['Image'])
    tree.links.new(gl.outputs['Image'], out.inputs[0])
    print('GLOW: on')
except Exception as e:
    print('GLOW: skipped:', e)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'cale-ice-monogram.blend'))

if '--still' in ARGS:
    f = int(ARGS[ARGS.index('--still') + 1])
    scene.frame_set(f)
    r.filepath = os.path.join(HERE, f'still_f{f:03d}.png')
    bpy.ops.render.render(write_still=True)
elif '--frames' in ARGS:   # quick checks: --frames 20,45,90  (PCT=50 SAMPLES=12)
    r.resolution_percentage = int(os.environ.get('PCT', 50))
    os.makedirs(os.path.join(HERE, 'checks'), exist_ok=True)
    for f in map(int, ARGS[ARGS.index('--frames') + 1].split(',')):
        scene.frame_set(f)
        r.filepath = os.path.join(HERE, 'checks', f'f{f:03d}.png')
        bpy.ops.render.render(write_still=True)
elif '--anim' in ARGS:
    os.makedirs(os.path.join(HERE, 'frames', 'blender'), exist_ok=True)
    r.filepath = os.path.join(HERE, 'frames', 'blender', 'f_')
    bpy.ops.render.render(animation=True)
