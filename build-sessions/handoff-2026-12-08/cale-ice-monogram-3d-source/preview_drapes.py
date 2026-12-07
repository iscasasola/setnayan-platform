# preview_drapes.py — the drape set alone, through the real camera, lit by the real drape key + fill. Fast
# (no logo, no domes, no sparks): for judging folds before a full-scene test.
#   blender -b -y -P preview_drapes.py -- out.png [pct] [samples]
import bpy, math, os, sys, random
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__))
ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.join(HERE, ARGS[0]); PCT = int(ARGS[1]) if len(ARGS) > 1 else 50; SAMP = int(ARGS[2]) if len(ARGS) > 2 else 24
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
def link(o, c=None): (c or scene.collection).objects.link(o); return o
def look_at(o, t): o.rotation_euler = (Vector(t) - o.location).to_track_quat('-Z', 'Y').to_euler()
def principled(name, **inputs):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    for k, v in inputs.items(): b.inputs[k].default_value = v
    return m, b
satin, _ = principled('Burgundy satin drape', **{
    'Base Color': (0.085, 0.004, 0.020, 1), 'Roughness': 0.44, 'Specular IOR Level': 0.5,
    'Sheen Weight': 0.55, 'Sheen Roughness': 0.35, 'Sheen Tint': (0.9, 0.3, 0.36, 1)})
satin_back, _ = principled('Burgundy back panel', **{
    'Base Color': (0.06, 0.003, 0.015, 1), 'Roughness': 0.5, 'Specular IOR Level': 0.4,
    'Sheen Weight': 0.5, 'Sheen Roughness': 0.4, 'Sheen Tint': (0.8, 0.28, 0.32, 1)})
def grid(nu, nv, fn):
    verts = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
    faces = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i)
             for j in range(nv) for i in range(nu)]
    return verts, faces
drape_coll = bpy.data.collections.new('Drapes'); scene.collection.children.link(drape_coll)
breeze_tex = bpy.data.textures.new('Breeze', 'CLOUDS'); breeze_tex.noise_scale = 1.0; breeze_tex.noise_depth = 1
breeze = link(bpy.data.objects.new('Breeze field', None))
BREEZE, BREEZE_X = 0.15, 0.05
exec(open(os.path.join(HERE, 'drapes_royal.py')).read(), globals())
def area(name, loc, target, energy, size, size_y, color):
    li = bpy.data.lights.new(name, 'AREA'); li.energy = energy; li.color = color; li.shape = 'RECTANGLE'
    li.size = size; li.size_y = size_y
    o = link(bpy.data.objects.new(name, li)); o.location = loc; look_at(o, target); return o
DK = float(os.environ.get('DRAPE_KEY', 900))
area('Drape key', (-6.0, -3.2, 4.2), (-0.6, 1.5, 0.1), DK, 4.0, 2.0, (1.0, 0.78, 0.58))
area('Drape fill', (5.6, -4.2, 2.4), (0.6, 1.5, -0.4), DK * float(os.environ.get('DRAPE_FILL', 0.3)), 5.0, 3.0, (1.0, 0.72, 0.62))
for i, x in enumerate((-3.3, 0.0, 3.3)):                       # the swag downlights the scene keeps (scene_v2)
    li = bpy.data.lights.new(f'down {i}', 'SPOT'); li.energy = 260; li.color = (1.0, 0.5, 0.6)
    li.spot_size = math.radians(34); li.spot_blend = 0.7; li.shadow_soft_size = 0.1
    o = link(bpy.data.objects.new(f'down {i}', li)); o.location = (x, 0.1, 3.6); look_at(o, (x * 0.95, 1.2, 1.5))
w = bpy.data.worlds.new('W'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0
cd = bpy.data.cameras.new('Cam'); cd.lens = 85; cd.sensor_fit = 'VERTICAL'; cd.sensor_height = 36 * 9 / 16
cam = link(bpy.data.objects.new('Cam', cd)); cam.location = (0, -13.6, -0.06); look_at(cam, (0, 0, -0.06)); scene.camera = cam
r = scene.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = 1920, 720, PCT
scene.cycles.device = 'GPU'; scene.cycles.samples = SAMP; scene.cycles.use_denoising = True
prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'METAL'; prefs.get_devices()
for d in prefs.devices: d.use = True
scene.view_settings.view_transform = 'Khronos PBR Neutral'
r.filepath = OUT; bpy.ops.render.render(write_still=True)
