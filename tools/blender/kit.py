"""Small building blocks for Stargazer's pictures. Everything is made from code, so any picture can be rendered again."""
import bpy, math, random
from mathutils import Vector

def rgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c) + (1,)

def fresh(w, h, samples=96, clear=True, view='Standard'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 5
    s.render.threads_mode = 'FIXED'; s.render.threads = 8
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.film_transparent = clear; s.view_settings.view_transform = view
    s.world = bpy.data.worlds.new('sky')
    return s

def mat(name, color, rough=.5, metal=0, glow=0):
    m = bpy.data.materials.new(name); b = m.node_tree.nodes['Principled BSDF'].inputs
    b['Base Color'].default_value = rgb(color); b['Roughness'].default_value = rough; b['Metallic'].default_value = metal
    if glow: b['Emission Color'].default_value = rgb(color); b['Emission Strength'].default_value = glow
    return m

def flat(name, color, power=1):
    m = bpy.data.materials.new(name); t = m.node_tree; t.nodes.clear()
    e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = rgb(color); e.inputs[1].default_value = power
    t.links.new(e.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0]); return m

def finish(o, m, parent=None, bevel=0, smooth=True):
    o.data.materials.append(m)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 4; b.limit_method = 'ANGLE'
    if smooth: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    if parent: o.parent = parent
    return o

def rod(a, b, r, m, parent=None, r2=None, bevel=0, open_=False, n=72):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length, location=(a + b) / 2, end_fill_type='NOTHING' if open_ else 'NGON')
    o = bpy.context.object; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    return finish(o, m, parent, bevel)

def box(at, size, m, parent=None, bevel=.01, turn=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=(0, 0, turn)); o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return finish(o, m, parent, bevel)

def ball(at, r, m, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=r, location=at); return finish(bpy.context.object, m, parent)

def ring(at, r, thick, m, parent=None, axis=(0, 0, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=thick, major_segments=72, minor_segments=14, location=at); o = bpy.context.object
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(axis).to_track_quat('Z', 'Y'); return finish(o, m, parent)

def shape(name, verts, faces, m, parent=None, bevel=0):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(); o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
    return finish(o, m, parent, bevel, smooth=False)

def holder(at, toward):
    """An empty whose own Z axis points along the telescope; its Y axis points up."""
    e = bpy.data.objects.new('tube', None); bpy.context.collection.objects.link(e); e.location = at
    e.rotation_mode = 'QUATERNION'; e.rotation_quaternion = Vector(toward).to_track_quat('Z', 'Y'); return e

def light(kind, at, power, color='#ffffff', size=1, aim=(0, 0, 0)):
    d = bpy.data.lights.new(kind, kind); d.energy = power; d.color = rgb(color)[:3]
    if kind == 'AREA': d.size = size
    if kind == 'POINT': d.shadow_soft_size = size
    o = bpy.data.objects.new(kind, d); bpy.context.collection.objects.link(o); o.location = at
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y'); return o

def camera(at, aim, lens=None, ortho=None, fov=None):
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); bpy.context.collection.objects.link(o)
    o.location = at; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y')
    if ortho: c.type = 'ORTHO'; c.ortho_scale = ortho
    if fov: c.angle = math.radians(fov)
    c.clip_end = 5000; bpy.context.scene.camera = o; return o

def save(path, quality=86):
    s = bpy.context.scene; f = s.render.image_settings; f.file_format = 'WEBP'; f.color_mode = 'RGBA' if s.render.film_transparent else 'RGB'; f.quality = quality
    s.render.filepath = path; bpy.ops.render.render(write_still=True)

# ---------- telescopes ----------
def studio(aim, scale):
    """A small picture without a background, lit from the front left with a cool edge from behind."""
    s = fresh(240, 240, 80); w = s.world.node_tree.nodes['Background'].inputs; w[0].default_value = rgb('#9db8e6'); w[1].default_value = .35
    light('AREA', (-2.2, -3.2, 3.4), 210, '#fff3dd', 2.2, aim); light('AREA', (3.2, 1.6, 2.4), 190, '#7fb0ff', 1.6, aim); light('AREA', (1.5, -3, .2), 40, '#ffffff', 2, aim)
    camera((aim[0] - .9, aim[1] - 6, aim[2] + 1.3), aim, ortho=scale); return paints()

def paints():
    return dict(tube=mat('tube', '#e9edf5', .32), dark=mat('dark', '#1b2740', .45), black=mat('black', '#05070c', .8), wood=mat('wood', '#c08a52', .55), metal=mat('metal', '#aab6cb', .25, .9), glass=mat('glass', '#3f6fa8', .05, .3), lamp=mat('lamp', '#ffb84d', .6, 0, .38), pale=mat('pale', '#6f83a8', .4))

def dobson(at, toward, p, side=(-.25, 1, 0)):
    """A mirror telescope on a wooden turntable: the eyepiece sits at the side, near the top."""
    e = holder(at, toward); r = .17
    rod((0, 0, -.55), (0, 0, .85), r, p['tube'], e, open_=True); rod((0, 0, -.5), (0, 0, .846), r - .012, p['black'], e, open_=True)
    ring((0, 0, .85), r - .004, .016, p['dark'], e); rod((0, 0, -.6), (0, 0, -.52), r + .008, p['dark'], e, bevel=.02); rod((0, 0, -.5), (0, 0, -.49), r - .02, p['glass'], e)
    for z in (-.12, .16): ring((0, 0, z), r + .002, .013, p['dark'], e)
    s = Vector(side).normalized(); f = Vector((0, 0, .62))
    rod(f + s * (r - .01), f + s * (r + .05), .062, p['dark'], e, bevel=.008); rod(f + s * (r + .05), f + s * (r + .13), .044, p['metal'], e); rod(f + s * (r + .13), f + s * (r + .2), .036, p['black'], e, bevel=.006)
    k = Vector((s.x - .75, s.y - .35, 0)).normalized(); g = Vector((0, 0, .5))
    rod(g + k * (r + .06) - Vector((0, 0, .16)), g + k * (r + .06) + Vector((0, 0, .18)), .03, p['dark'], e); rod(g + k * (r - .01), g + k * (r + .05), .012, p['metal'], e)
    # turntable and side boards, always upright
    flat_dir = Vector((toward[0], toward[1], 0)).normalized(); a = math.atan2(flat_dir.y, flat_dir.x); n = Vector((-flat_dir.y, flat_dir.x, 0)); x, y, z = at
    for q in (-1, 1):
        c = Vector(at) + n * q * (r + .05); box((c.x, c.y, z - .33), (.42, .035, .62), p['wood'], None, .012, a); rod(c - n * .018, c + n * .018, .21, p['wood'], None, bevel=.01); rod(c + n * q * .012, c + n * q * .04, .07, p['dark'], None, bevel=.008)
    front = Vector(at) + flat_dir * .2; box((front.x, front.y, z - .47), (.035, 2 * r + .1, .34), p['wood'], None, .01, a)
    rod((x, y, z - .7), (x, y, z - .65), .36, p['wood'], None, bevel=.012); rod((x, y, z - .76), (x, y, z - .715), .33, p['dark'], None, bevel=.01)
    return e, f + s * (r + .2), s

def refractor(at, toward, p, bent=True):
    """A lens telescope on a tripod: the eyepiece sits at the back, with or without a bent piece."""
    e = holder(at, toward); r = .118
    rod((0, 0, -.55), (0, 0, .6), r, p['tube'], e); rod((0, 0, .58), (0, 0, .9), r + .025, p['tube'], e, open_=True); rod((0, 0, .6), (0, 0, .896), r + .016, p['black'], e, open_=True); ring((0, 0, .9), r + .02, .01, p['dark'], e)
    rod((0, 0, .6), (0, 0, .62), r + .012, p['glass'], e); rod((0, 0, -.66), (0, 0, -.55), .072, p['dark'], e, r2=r); rod((0, 0, -.8), (0, 0, -.66), .058, p['metal'], e); rod((-.07, 0, -.62), (.07, 0, -.62), .02, p['dark'], e)
    if bent:
        box((0, .012, -.85), (.12, .15, .15), p['pale'], e, .02); s = Vector((0, 1, 0)); f = Vector((0, .07, -.85))
    else: s = Vector((0, 0, -1)); f = Vector((0, 0, -.8))
    rod(f, f + s * .06, .046, p['metal'], e); rod(f + s * .06, f + s * .17, .052, p['black'], e, bevel=.006)
    for z in (-.12, .12): ring((0, 0, z), r + .004, .014, p['dark'], e)
    box((0, -r - .03, 0), (.06, .04, .34), p['dark'], e, .008)
    x, y, z = at; rod((x, y, z - .3), (x, y, z - .08), .035, p['dark']); rod((x, y, z - .34), (x, y, z - .27), .07, p['dark'], bevel=.01)
    for q in range(3): t = math.radians(-90 + 60 + q * 120); rod((x + .05 * math.cos(t), y + .05 * math.sin(t), z - .3), (x + .44 * math.cos(t), y + .44 * math.sin(t), z - .98), .034, p['wood'], None, r2=.024)
    return e, f + s * .17, s

def look_here(e, spot, s, p, gap=.05, size=1):
    """A warm arrow that points into the eyepiece."""
    s = Vector(s).normalized(); a = spot + s * gap
    rod(a, a + s * .2 * size, .001, p['lamp'], e, r2=.13 * size); rod(a + s * .2 * size, a + s * .4 * size, .058 * size, p['lamp'], e, bevel=.012)
