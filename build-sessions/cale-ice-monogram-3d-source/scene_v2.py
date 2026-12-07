# Cale-Ice 3D monogram — v2: dark styled drapes, mark stays on screen.
#
#   still:   blender -b -y -P scene_v2.py -- --still 200
#   checks:  PCT=40 SAMPLES=12 blender -b -y -P scene_v2.py -- --frames 1,40,80,120,200
#   render:  blender -b -y -P scene_v2.py -- --anim       (frames 1..420 → frames/v2/)
#
# Timeline @30fps:  1–120  reveal (lights rise, the I turns in, the C swings round)
#                 121–420  a 10 s HOLD LOOP: gentle sway + one glint each way. Seamless:
#                          frame 420 == frame 120, so 121..420 can repeat forever.
# Owner brief (2026-12-07): darker feel with shadows · the monogram reflects on the curtains ·
# styled drapes (swags) · no leaves · monogram 40% of frame height · stays on screen · 30 s.

import bpy, math, random, re, sys, os, glob
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
FPS, REVEAL_END, LOOP = 30, 120, 300
FRAMES = REVEAL_END + LOOP
W, H = int(os.environ.get('RES_W', 1920)), int(os.environ.get('RES_H', 1080))   # LED wall: RES_H=720 (8:3)
XS = (W / H) / (16 / 9)                    # how much wider than 16:9 the screen is (1.5 for 1920×720)
rnd = random.Random(11)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
scene.frame_start, scene.frame_end = 1, FRAMES

def link(obj, coll=None):
    (coll or scene.collection).objects.link(obj)
    return obj

def coll(name):
    c = bpy.data.collections.new(name); scene.collection.children.link(c); return c

def look_at(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()

def key(obj, path, frame, value, index=-1):
    if index < 0: setattr(obj, path, value)
    else: getattr(obj, path)[index] = value
    obj.keyframe_insert(data_path=path, frame=frame, index=index)

def principled(name, **inputs):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    for k, v in inputs.items(): b.inputs[k].default_value = v
    return m, b

# ---------------------------------------------------------------- materials
gold_C, bsdf_C = principled('Gold C (polished)', **{'Base Color': (0.96, 0.72, 0.38, 1), 'Metallic': 1.0, 'Roughness': 0.17})
gold_I, bsdf_I = principled('Gold I (satin)', **{'Base Color': (0.84, 0.55, 0.24, 1), 'Metallic': 1.0, 'Roughness': 0.32})   # the base layer: deeper, satin (the app draws it a different tone)
satin, _ = principled('Burgundy satin drape', **{
    'Base Color': (0.085, 0.004, 0.020, 1), 'Roughness': 0.44, 'Specular IOR Level': 0.5,
    'Sheen Weight': 0.55, 'Sheen Roughness': 0.35, 'Sheen Tint': (0.9, 0.3, 0.36, 1)})
satin_back, _ = principled('Burgundy back panel', **{
    'Base Color': (0.06, 0.003, 0.015, 1), 'Roughness': 0.5, 'Specular IOR Level': 0.4,
    'Sheen Weight': 0.5, 'Sheen Roughness': 0.4, 'Sheen Tint': (0.8, 0.28, 0.32, 1)})

# ---------------------------------------------------------------- monogram (exact SVG paths)
svg = open(os.path.join(HERE, 'monogram.svg')).read()
layers = re.findall(r'<g data-logo-layer="[^"]+".*?</g></g></g>', svg, re.S)    # [the I, the script C]

def parse(d):
    toks = re.findall(r'[MLCZ]|-?\d*\.?\d+(?:e-?\d+)?', d)
    subs, cur, i, cmd = [], None, 0, None
    def num():
        nonlocal i
        v = float(toks[i]); i += 1; return v
    while i < len(toks):
        if toks[i] in 'MLCZ':
            cmd = toks[i]; i += 1
            if cmd == 'Z':
                if cur and len(cur) > 1 and (cur[-1][0] - cur[0][0]).length < 1e-3:
                    cur[0][1] = cur[-1][1]; cur.pop()
                elif cur and len(cur) > 1:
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
            cur[-1][2] = c1; cur.append([p, c2, p.copy()])
    if cur: subs.append(cur)
    return subs

layer_paths = [[parse(d) for d in re.findall(r' d="([^"]+)"', g)] for g in layers]
allpts = [n[0] for lp in layer_paths for path in lp for sub in path for n in sub]
xs, ys = [p.x for p in allpts], [p.y for p in allpts]

CAM_D = 13.6                               # camera → mark distance
FRAME_H = CAM_D * 36 / 85 * 9 / 16         # frame height at the mark plane (85 mm, 16:9)
MARK_H = 0.40 * FRAME_H                    # owner: monogram = 40% of the screen height
K = MARK_H / 2.0                           # thickness scales with the mark
S = MARK_H / (max(ys) - min(ys))
CX, CY = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
to3 = lambda p: Vector(((p.x - CX) * S, -(p.y - CY) * S))

mark_coll = coll('Mark')
def letter(name, paths, mat):
    pts = [to3(n[0]) for path in paths for sub in path for n in sub]
    c = Vector(((max(p.x for p in pts) + min(p.x for p in pts)) / 2, (max(p.y for p in pts) + min(p.y for p in pts)) / 2))
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.resolution_u = 24
    cu.extrude = 0.034 * K; cu.bevel_depth = 0.004 * K; cu.bevel_resolution = 4; cu.offset = -0.004 * K
    for path in paths:
        for sub in path:
            sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(sub) - 1)
            for bp, (co, l, r) in zip(sp.bezier_points, sub):
                bp.handle_left_type = bp.handle_right_type = 'FREE'
                bp.co = (*(to3(co) - c), 0); bp.handle_left = (*(to3(l) - c), 0); bp.handle_right = (*(to3(r) - c), 0)
            sp.use_cyclic_u = True
    cu.materials.append(mat)
    ob = link(bpy.data.objects.new(name, cu), mark_coll)
    ob.location = (c.x, 0, c.y); ob.rotation_euler = (math.radians(90), 0, 0)
    return ob

MARK_Z = 0.24                              # lifted so the names fit underneath
VIEW_Z = -0.06                             # camera aims at the whole lock-up (mark + names + date)
root = link(bpy.data.objects.new('Mark root', None)); root.location = (0, 0, MARK_Z)
obj_I = letter('I', layer_paths[0], gold_I)
obj_C = letter('C', layer_paths[1], gold_C)
obj_C.location.y = -0.03 * K              # just above the I: close enough that the app's gaps read as one woven piece from any angle
for o in (obj_I, obj_C): o.parent = root

# ---------------------------------------------------------------- names + date
gold_T, bsdf_T = principled('Gold type', **{'Base Color': (0.95, 0.72, 0.38, 1), 'Metallic': 1.0, 'Roughness': 0.28})
f_reg = bpy.data.fonts.load(os.path.join(HERE, 'fonts', 'PlayfairDisplay-400.ttf'))
f_ita = bpy.data.fonts.load(os.path.join(HERE, 'fonts', 'PlayfairDisplay-400-italic.ttf'))
def words(name, body, size, z, spacing=1.0):
    cu = bpy.data.curves.new(name, 'FONT'); cu.body = body
    cu.font = f_reg; cu.font_italic = f_ita
    cu.size = size; cu.space_character = spacing; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    cu.extrude = 0.005; cu.bevel_depth = 0.0012; cu.bevel_resolution = 3; cu.resolution_u = 16
    cu.materials.append(gold_T)
    ob = link(bpy.data.objects.new(name, cu), mark_coll)
    ob.location = (0, -0.02, z); ob.rotation_euler = (math.radians(90), 0, 0)
    return ob
TEXT_TOP = MARK_Z - MARK_H / 2 - 0.30
names = words('Names', 'Indalecio & Claire', 0.21, TEXT_TOP)
amp = names.data.body.index('&'); names.data.body_format[amp].use_italic = True
date = words('Date', '12.18.26', 0.115, TEXT_TOP - 0.27, spacing=1.5)

# ---------------------------------------------------------------- drapes
# Frame at the backdrop (y≈1.1, 14.7 m from camera): about 6.2 m wide × 3.5 m tall, x ±3.1, z ±1.75.
drape_coll = coll('Drapes')
breeze_tex = bpy.data.textures.new('Breeze', 'CLOUDS'); breeze_tex.noise_scale = 1.3; breeze_tex.noise_depth = 1
breeze = link(bpy.data.objects.new('Breeze field', None))
# Displace moves a vertex by (texture − 0.5) × strength, and Clouds only spans ~0.3–0.7, so the real
# swing is about ±0.2 × strength. v2/v3 used 0.028 along Y (depth) = ±6 mm toward the lens: invisible.
BREEZE = float(os.environ.get('BREEZE', 0.30))      # depth billow  → ≈ ±6 cm at the hems
BREEZE_X = float(os.environ.get('BREEZE_X', 0.40))  # sideways sway → ≈ ±8 cm at the hems (~25 px)

def mesh_obj(name, verts, faces, mat):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    me.shade_smooth(); me.materials.append(mat)
    ob = link(bpy.data.objects.new(name, me), drape_coll)
    ob.modifiers.new('sub', 'SUBSURF').levels = 1
    vg = ob.vertex_groups.new(name='hang')               # 0 at the rail, 1 at the hem
    for i, (x, y, z) in enumerate(verts):
        vg.add([i], min(1.0, max(0.0, (2.0 - z) / 3.2)) ** 1.3, 'REPLACE')
    dm = ob.modifiers.new('breeze', 'DISPLACE')
    dm.texture = breeze_tex; dm.texture_coords = 'OBJECT'; dm.texture_coords_object = breeze
    dm.direction = 'Y'; dm.strength = BREEZE; dm.vertex_group = 'hang'
    dx = ob.modifiers.new('breeze x', 'DISPLACE')        # same field, so layered drapes move together, no clipping
    dx.texture = breeze_tex; dx.texture_coords = 'OBJECT'; dx.texture_coords_object = breeze
    dx.direction = 'X'; dx.strength = BREEZE_X; dx.vertex_group = 'hang'
    return ob

def grid(nu, nv, fn):
    verts = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
    faces = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i)
             for j in range(nv) for i in range(nu)]
    return verts, faces

def pleats(u, n, phase=0.0):
    # soft rounded pleats (not a pure sine): satin folds have broad crowns and tight valleys
    x = u * n * 2 * math.pi + phase
    return 0.8 * math.sin(x) + 0.2 * math.sin(2 * x + 1.3)

# 1 · back wall: deep vertical satin pleats, full width
def back_wall():
    waves = [(rnd.uniform(0.0, 6.28), rnd.uniform(0.8, 1.2)) for _ in range(3)]
    def f(u, v):
        x = -5 + 10 * u
        uw = u + 0.006 * math.sin(u * 37 + waves[2][0]) + 0.004 * math.sin(u * 91)   # uneven spacing
        y = 1.7 + 0.10 * pleats(uw, 24, waves[0][0]) + 0.04 * math.sin(u * 11 + waves[1][0]) * (0.7 + 0.3 * v)
        return (x, y, 2.6 - 5.2 * v)
    mesh_obj('Back wall', *grid(900, 24, f), satin_back)

# 2 · festoon swag between two anchors: nested U-folds gathered at both ends (baroque scallop)
def swag(a, b, y, sag, depth, n_folds=6, bulge=0.16, name='Swag'):
    ax, az = a; bx, bz = b
    def f(u, v):
        bell = 4 * u * (1 - u)
        x = ax + (bx - ax) * u
        z = az + (bz - az) * u - (sag + depth * v) * bell ** 0.85
        fold = 0.085 * pleats(v, n_folds) * bell ** 0.6
        yy = y - bulge * bell * (0.5 + 0.5 * math.sin(v * math.pi)) + fold
        return (x, yy, z)
    mesh_obj(name, *grid(90, 60, f), satin)

# 3 · cascade tail (jabot) hanging from an anchor: zig-zag pleats, diagonal hem
def jabot(x0, ztop, y, width, length, side, name='Jabot'):
    def f(u, v):
        x = x0 + side * (u - 0.2) * width * (1 + 0.25 * v)
        z = ztop - v * length * (1 - 0.45 * u)
        yy = y - 0.05 * pleats(u, 2.0) - 0.03 * v
        return (x, yy, z)
    mesh_obj(name, *grid(80, 50, f), satin)

# 4 · side panel tied back into an hourglass
def tieback(side):
    def f(u, v):
        tie = 0.55                                         # height of the tie, as a fraction
        width = 1.5 - 1.25 * math.sin(min(v / tie, 1) * math.pi / 2) if v < tie else 0.25 + 0.9 * ((v - tie) / (1 - tie)) ** 1.3
        outer = side * 3.25
        x = outer - side * width * (1 - u)
        x += side * 0.15 * math.sin(v * math.pi)          # the gather pulls toward the wall
        z = 2.0 - 4.4 * v
        yy = 1.25 - 0.08 * (width / 1.5 + 0.3) * pleats(u, 4.5) - 0.15 * math.exp(-((v - tie) / 0.12) ** 2)
        return (x, yy, z)
    mesh_obj(f'Tie-back {"L" if side < 0 else "R"}', *grid(160, 90, f), satin)

back_wall()
tieback(-1); tieback(1)
# crossed diagonal swags behind the valance (ref: crossing drapes)
swag((-3.4, 2.0), (0.6, 1.55), 1.38, 0.45, 0.35, n_folds=3, bulge=0.16, name='Cross swag L')
swag((-0.6, 1.55), (3.4, 2.0), 1.33, 0.45, 0.35, n_folds=3, bulge=0.16, name='Cross swag R')
# front valance: four scalloped swags with cascades at the anchors (ref: pleated baroque)
anchors = [-3.3, -1.65, 0.0, 1.65, 3.3]
for i in range(4):
    swag((anchors[i], 1.92), (anchors[i + 1], 1.92), 1.12, 0.22, 0.26, n_folds=3.5, bulge=0.2, name=f'Valance {i + 1}')
for i, x in enumerate(anchors[1:-1]):
    jabot(x, 1.92, 1.06, 0.26, 0.75, -1 if i % 2 else 1, name=f'Cascade {i + 1}')

# ---------------------------------------------------------------- lights (dark, pools and shadows)
def light(name, kind, loc, target, energy, color, **kw):
    li = bpy.data.lights.new(name, kind); li.energy = energy; li.color = color
    for k, v in kw.items(): setattr(li, k, v)
    ob = link(bpy.data.objects.new(name, li)); ob.location = loc; look_at(ob, target)
    return ob

# key: a hard-ish spot from upper left that lights the mark AND throws its shadow onto the drapes
key_spot = light('Key spot', 'SPOT', (-2.4, -7.5, 3.4), (0.1, 0, -0.1), 1500, (1.0, 0.86, 0.72),
                 spot_size=math.radians(21), spot_blend=0.55, shadow_soft_size=0.06)
key_spot.light_linking.receiver_collection = mark_coll
# downlights grazing the valance swags so every fold has a highlight and a shadow
downs = [light(f'Swag downlight {i}', 'SPOT', (x, 0.1, 3.6), (x * 0.95, 1.2, 1.5), 260, (1.0, 0.5, 0.6),
               spot_size=math.radians(34), spot_blend=0.7, shadow_soft_size=0.1) for i, x in enumerate((-2.2, 0.0, 2.2))]
# low rakes up the tie-backs
rakes = [light(f'Tie-back rake {s}', 'SPOT', (s * 1.6, -1.5, -2.4), (s * 2.7, 1.2, 0.0), 300, (1.0, 0.45, 0.58),
               spot_size=math.radians(40), spot_blend=0.8, shadow_soft_size=0.2) for s in (-1, 1)]
# the gold's reflection on the curtains: a warm gold glow behind the mark, falling only on the drapes
# a wider screen keeps the SAME height (mark stays 40% of it) and spreads the drape set and the lights
# that graze it sideways, so the tie-backs still frame the edges
if abs(XS - 1) > 1e-6:
    for ob in drape_coll.objects:
        ob.location.x *= XS; ob.scale.x *= XS
    for i, (ob, x) in enumerate(zip(downs, (-2.2, 0.0, 2.2))):
        ob.location.x = x * XS; look_at(ob, (x * 0.95 * XS, 1.2, 1.5))
    for ob, sgn in zip(rakes, (-1, 1)):
        ob.location.x = sgn * 1.6 * XS; look_at(ob, (sgn * 2.7 * XS, 1.2, 0.0))
glow = light('Gold reflection on drapes', 'SPOT', (0, -0.6, MARK_Z), (0, 2, MARK_Z), 900, (1.0, 0.78, 0.45),
             spot_size=math.radians(130), spot_blend=0.0, shadow_soft_size=0.0)
glow.data.use_shadow = False
glow.light_linking.receiver_collection = drape_coll
GOBO_TAN = float(os.environ.get('GOBO_TAN', 1.36))     # half-width of the image, as tan(angle)
gl_d = glow.data; gl_d.use_nodes = True; gt = gl_d.node_tree; gn = gt.nodes
emis = gn.get('Emission') or next(n for n in gn if n.type == 'EMISSION')
tco_g = gn.new('ShaderNodeTexCoord'); sep = gn.new('ShaderNodeSeparateXYZ'); gt.links.new(tco_g.outputs['Normal'], sep.inputs[0])
negz = gn.new('ShaderNodeMath'); negz.operation = 'MULTIPLY'; negz.inputs[1].default_value = -2 * GOBO_TAN
gt.links.new(sep.outputs['Z'], negz.inputs[0])
uvs = []
for axis in ('X', 'Y'):
    dv = gn.new('ShaderNodeMath'); dv.operation = 'DIVIDE'; gt.links.new(sep.outputs[axis], dv.inputs[0]); gt.links.new(negz.outputs[0], dv.inputs[1])
    ad = gn.new('ShaderNodeMath'); ad.operation = 'ADD'; ad.inputs[1].default_value = 0.5; gt.links.new(dv.outputs[0], ad.inputs[0])
    uvs.append(ad)
comb = gn.new('ShaderNodeCombineXYZ'); gt.links.new(uvs[0].outputs[0], comb.inputs['X']); gt.links.new(uvs[1].outputs[0], comb.inputs['Y'])
img = gn.new('ShaderNodeTexImage'); img.image = bpy.data.images.load(os.path.join(HERE, 'gobo_monogram.png')); img.extension = 'CLIP'
img.image.colorspace_settings.name = 'Non-Color'
gt.links.new(comb.outputs[0], img.inputs['Vector'])
gt.links.new(img.outputs['Color'], emis.inputs['Strength'])

# studio lights for the gold only
def area(name, loc, target, energy, size, color, size_y=None):
    li = bpy.data.lights.new(name, 'AREA'); li.energy = energy; li.color = color
    if size_y: li.shape = 'RECTANGLE'; li.size = size; li.size_y = size_y
    else: li.size = size
    ob = link(bpy.data.objects.new(name, li)); ob.location = loc; look_at(ob, target)
    ob.light_linking.receiver_collection = mark_coll
    return ob
rim_l = area('Rim L', (-2.2, 1.0, 1.4), (0, 0, MARK_Z), 120, 0.8, (1.0, 0.92, 0.82))
rim_r = area('Rim R', (2.2, 1.0, -0.8), (0, 0, MARK_Z), 90, 0.8, (1.0, 0.92, 0.82))
front = area('Gold front fill', (0.6, -9.0, 1.2), (0, 0, VIEW_Z), float(os.environ.get('FILL', 55)), 3.0, (1.0, 0.88, 0.7))
sweep = area('Glint sweep', (-2.2, -4.0, 0.4), (0, 0, MARK_Z), 60, 0.15, (1.0, 0.95, 0.88), 2.2)

# warm reflection card behind the camera: what the gold faces mirror (top bright → bottom dark)
card_m = bpy.data.materials.new('Reflection card'); card_m.use_nodes = True
nt = card_m.node_tree; cn = nt.nodes; cn.remove(cn['Principled BSDF'])
em = cn.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = float(os.environ.get('CARD', 4.2))
tco = cn.new('ShaderNodeTexCoord'); mapn = cn.new('ShaderNodeMapping'); mapn.inputs['Rotation'].default_value = (0, 0, math.radians(90))
grad = cn.new('ShaderNodeTexGradient'); ramp = cn.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].color = (0.02, 0.012, 0.004, 1); ramp.color_ramp.elements[1].color = (1.0, 0.78, 0.5, 1)
nt.links.new(tco.outputs['Generated'], mapn.inputs['Vector']); nt.links.new(mapn.outputs['Vector'], grad.inputs['Vector'])
nt.links.new(grad.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], em.inputs['Color'])
nt.links.new(em.outputs['Emission'], cn['Material Output'].inputs['Surface'])
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -CAM_D - 3.5, 1.2))
card = bpy.context.active_object; card.name = 'Reflection card'
card.scale = (10, 6, 1); card.rotation_euler = (math.radians(-98), 0, 0)
card.data.materials.append(card_m)
card.visible_camera = False; card.visible_diffuse = False      # the gold mirrors it; it lights nothing

# a very dark room so the drapes fall off into shadow
world = bpy.data.worlds.new('World'); scene.world = world; world.use_nodes = True
bg = world.node_tree.nodes['Background']; bg.inputs['Strength'].default_value = 0.02
hdr = (glob.glob('/Applications/Blender.app/Contents/Resources/*/datafiles/studiolights/world/interior.exr') or [None])[0]
if hdr:
    env = world.node_tree.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(hdr)
    world.node_tree.links.new(env.outputs['Color'], bg.inputs['Color'])

# ---------------------------------------------------------------- camera
cam_data = bpy.data.cameras.new('Cam'); cam_data.lens = 85
cam_data.sensor_fit = 'VERTICAL'; cam_data.sensor_height = 36 * 9 / 16    # the frame HEIGHT is fixed at any aspect
cam_data.dof.use_dof = True; cam_data.dof.focus_distance = CAM_D; cam_data.dof.aperture_fstop = 4.0
cam = link(bpy.data.objects.new('Cam', cam_data)); cam.location = (0, -CAM_D, VIEW_Z)
aim = link(bpy.data.objects.new('Aim', None)); aim.location = (0, 0, VIEW_Z)
tc = cam.constraints.new('TRACK_TO'); tc.target = aim; tc.track_axis = 'TRACK_NEGATIVE_Z'; tc.up_axis = 'UP_Y'
scene.camera = cam

# ---------------------------------------------------------------- 1 · reveal (frames 1–120)
R = math.radians
def alpha(bsdf, frame, v):
    bsdf.inputs['Alpha'].default_value = v
    bsdf.inputs['Alpha'].keyframe_insert('default_value', frame=frame)
def energy(ob, frame, v):
    ob.data.energy = v; ob.data.keyframe_insert('energy', frame=frame)

# the room comes up first, then the key finds the mark
for d in downs + rakes:
    full = d.data.energy; energy(d, 1, full * 0.35); energy(d, 50, full)
full = key_spot.data.energy; energy(key_spot, 1, 0.0); energy(key_spot, 14, 0.0); energy(key_spot, 60, full)
full = glow.data.energy; energy(glow, 1, 0.0); energy(glow, 40, 0.0); energy(glow, 100, full)

alpha(bsdf_I, 1, 0.0); alpha(bsdf_I, 14, 0.0); alpha(bsdf_I, 55, 1.0)
key(obj_I, 'rotation_euler', 14, R(-75), 2); key(obj_I, 'rotation_euler', 66, 0.0, 2)
z_I = obj_I.location.z
key(obj_I, 'location', 14, z_I - 0.12 * K, 2); key(obj_I, 'location', 66, z_I, 2)

alpha(bsdf_C, 1, 0.0); alpha(bsdf_C, 38, 0.0); alpha(bsdf_C, 88, 1.0)
key(obj_C, 'rotation_euler', 38, R(-165), 2); key(obj_C, 'rotation_euler', 108, 0.0, 2)
key(obj_C, 'scale', 38, (0.86,) * 3); key(obj_C, 'scale', 108, (1.0,) * 3)

alpha(bsdf_T, 1, 0.0); alpha(bsdf_T, 84, 0.0); alpha(bsdf_T, 116, 1.0)   # fully in BEFORE the loop starts at 120
for ob in (names, date):
    z0 = ob.location.z; key(ob, 'location', 84, z0 - 0.05, 2); key(ob, 'location', 116, z0, 2)

# ---------------------------------------------------------------- 2 · hold loop (frames 120–420, period 300)
# Every value is a pure function of the loop phase, keyed on every frame, so f(420) == f(120).
for f in range(REVEAL_END, FRAMES + 3):   # keyed past 420 so frame 420's motion blur matches frame 120's
    t = (f - REVEAL_END) / LOOP
    key(root, 'rotation_euler', f, R(5.5) * math.sin(2 * math.pi * t), 2)          # slow sway
    key(sweep, 'location', f, -2.2 * math.cos(2 * math.pi * t), 0)                   # glint across and back
    key(cam, 'location', f, -0.10 * math.cos(2 * math.pi * t), 0)                    # a breath of parallax
for f in range(1, FRAMES + 3):                                                        # breeze: a slow circle, period 300
    th = 2 * math.pi * (f - REVEAL_END) / LOOP
    breeze.location = (0.55 * math.cos(th), 0.0, 0.35 * math.sin(th)); breeze.keyframe_insert('location', frame=f)
for f in range(1, REVEAL_END):
    key(sweep, 'location', f, -2.2, 0); key(cam, 'location', f, -0.10, 0)

# ---------------------------------------------------------------- 3 · falling rose petals (periodic, seamless)
# Each petal falls on a period that divides the 300-frame loop. When it reaches the bottom it is
# moved, out of sight, behind the back wall and up, then re-enters above the frame — so motion blur
# never streaks a petal across the picture, and frame 420 == frame 120 for every petal.
import bmesh
petal_coll = coll('Petals')
petal_mats = [principled(n, **{'Base Color': c, 'Roughness': 0.45, 'Sheen Weight': 0.6, 'Sheen Roughness': 0.4,
                               'Sheen Tint': (1.0, 0.45, 0.45, 1), 'Subsurface Weight': 0.25})[0]
              for n, c in (('Petal red', (0.32, 0.006, 0.02, 1)), ('Petal wine', (0.16, 0.004, 0.018, 1)), ('Petal rose', (0.45, 0.02, 0.04, 1)))]

def petal_mesh(name, cup=0.22, curl=0.18):
    bm = bmesh.new(); nu, nv = 8, 10; vs = []
    for j in range(nv + 1):
        v = j / nv
        w = 0.5 * math.sin(math.pi * (0.12 + 0.88 * v)) ** 0.55 * (0.55 + 0.45 * v)
        row = []
        for i in range(nu + 1):
            u = (i / nu - 0.5) * 2 * w
            row.append(bm.verts.new((u, v, cup * u * u * 2 + curl * v ** 3)))
        vs.append(row)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.shade_smooth()
    me.materials.append(petal_mats[0])
    return me
petal_meshes = [petal_mesh('petal_a'), petal_mesh('petal_b', 0.3, 0.1), petal_mesh('petal_c', 0.15, 0.25)]

bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
Z_TOP, Z_BOT, HIDE_Y = 2.6, -2.6, 6.0
N_PETALS = int(os.environ.get('PETALS', 50))
for n in range(N_PETALS):
    ob = link(bpy.data.objects.new(f'petal {n}', rnd.choice(petal_meshes)), petal_coll)
    ob.material_slots[0].link = 'OBJECT'; ob.material_slots[0].material = rnd.choice(petal_mats)
    sz = rnd.uniform(0.09, 0.14); ob.scale = (sz, sz, sz)
    P = rnd.choice((300, 300, 150))
    phase = rnd.random()
    y0 = rnd.uniform(-6.5, 0.9); x0 = rnd.uniform(-1, 1) * (3.0 + 0.1 * y0) * 0.95
    kx, sway, psi = rnd.choice((1, 2, 3)), rnd.uniform(0.12, 0.3), rnd.uniform(0, 6.28)
    spin = [rnd.choice((-2, -1, 1, 2)) for _ in range(3)]; rot0 = [rnd.uniform(0, 6.28) for _ in range(3)]
    for f in range(1, FRAMES + 3):
        q = ((f - REVEAL_END) / P + phase) % 1.0
        st = int(round(q * P)) % P                      # frames since this petal last wrapped
        t = (f - REVEAL_END) / LOOP
        x = x0 + sway * math.sin(2 * math.pi * kx * t + psi)
        if st == 0:   loc = (x, HIDE_Y, Z_BOT)           # slip behind the wall, below the frame
        elif st == 1: loc = (x, HIDE_Y, Z_TOP)           # rise behind the wall
        else:
            z = Z_TOP - (Z_TOP - Z_BOT) * (st - 2) / (P - 2)
            loc = (x, y0 + 0.05 * math.sin(2 * math.pi * t * 2 + psi), z)
        ob.location = loc; ob.keyframe_insert('location', frame=f)
        ob.rotation_euler = [r0 + 2 * math.pi * sp * t for r0, sp in zip(rot0, spin)]
        ob.keyframe_insert('rotation_euler', frame=f)

# a soft light for the petals alone, so they glow deep red without lifting the drapes
pl = bpy.data.lights.new('Petal light', 'AREA'); pl.energy = 520; pl.size = 5.0; pl.color = (1.0, 0.82, 0.75)
pl_ob = link(bpy.data.objects.new('Petal light', pl)); pl_ob.location = (0.5, -7.5, 3.5); look_at(pl_ob, (0, -1.5, 0))
pl_ob.light_linking.receiver_collection = petal_coll

# ---------------------------------------------------------------- render settings
r = scene.render
r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = W, H; r.resolution_percentage = 100
r.use_motion_blur = True; r.motion_blur_shutter = 0.4
r.use_persistent_data = True
c = scene.cycles
c.samples = int(os.environ.get('SAMPLES', 32)); c.use_adaptive_sampling = True; c.use_denoising = True
c.max_bounces = 8
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = True
    c.device = 'GPU'
except Exception as e:
    print('GPU setup failed, CPU render:', e)
try:
    scene.view_settings.view_transform = os.environ.get('VIEW', 'Khronos PBR Neutral')   # keeps burgundy burgundy (AgX pushes it orange)
except Exception as e:
    print('colour management:', e)
r.image_settings.file_format = 'PNG'

try:   # soft glow on the brightest gold highlights
    if hasattr(scene, 'compositing_node_group'):
        tree = bpy.data.node_groups.new('Glow', 'CompositorNodeTree'); scene.compositing_node_group = tree
        rl = tree.nodes.new('CompositorNodeRLayers'); out = tree.nodes.new('NodeGroupOutput')
        tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    else:
        scene.use_nodes = True; tree = scene.node_tree; rl = tree.nodes['Render Layers']; out = tree.nodes['Composite']
    gl = tree.nodes.new('CompositorNodeGlare')
    for name, val in (('Threshold', 1.2), ('Strength', 0.35), ('Size', 0.6)):
        if name in gl.inputs: gl.inputs[name].default_value = val
    if 'Type' in gl.inputs:
        try: gl.inputs['Type'].default_value = 'Bloom'
        except Exception: pass
    tree.links.new(rl.outputs['Image'], gl.inputs['Image']); tree.links.new(gl.outputs['Image'], out.inputs[0])
except Exception as e:
    print('GLOW skipped:', e)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, f"cale-ice-monogram-{os.environ.get('OUT', 'v2')}.blend"))

if '--still' in ARGS:
    f = int(ARGS[ARGS.index('--still') + 1]); scene.frame_set(f)
    r.filepath = os.path.join(HERE, f'v2_still_f{f:03d}.png'); bpy.ops.render.render(write_still=True)
elif '--frames' in ARGS:
    r.resolution_percentage = int(os.environ.get('PCT', 50))
    CK = os.environ.get('CHECKS', 'checks_v2'); os.makedirs(os.path.join(HERE, CK), exist_ok=True)
    for f in map(int, ARGS[ARGS.index('--frames') + 1].split(',')):
        scene.frame_set(f); r.filepath = os.path.join(HERE, CK, f'f{f:03d}.png')
        bpy.ops.render.render(write_still=True)
elif '--redo' in ARGS:   # re-render chosen frames at full size into frames/$OUT
    OUT = os.environ.get('OUT', 'v2')
    for f in map(int, ARGS[ARGS.index('--redo') + 1].split(',')):
        scene.frame_set(f); r.filepath = os.path.join(HERE, 'frames', OUT, f'f_{f:04d}.png')
        bpy.ops.render.render(write_still=True)
elif '--anim' in ARGS:
    OUT = os.environ.get('OUT', 'v2')
    os.makedirs(os.path.join(HERE, 'frames', OUT), exist_ok=True)
    r.filepath = os.path.join(HERE, 'frames', OUT, 'f_'); bpy.ops.render.render(animation=True)
