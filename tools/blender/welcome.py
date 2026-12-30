"""The welcome picture: a telescope on a hill, with the real Orion rising behind it.
blender --background --factory-startup --python tools/blender/welcome.py -- stars.json img"""
import sys, os, json, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
stars, out = json.load(open(sys.argv[-2])), sys.argv[-1]
random.seed(7)
s = fresh(1080, 460, 72, clear=False); LOOK = 121 # the compass direction in the middle of the picture
t = s.world.node_tree; bg = t.nodes['Background']; ramp = t.nodes.new('ShaderNodeValToRGB'); sep = t.nodes.new('ShaderNodeSeparateXYZ'); co = t.nodes.new('ShaderNodeTexCoord')
t.links.new(co.outputs['Generated'], sep.inputs[0]); t.links.new(sep.outputs['Z'], ramp.inputs[0]); t.links.new(ramp.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 1
el = ramp.color_ramp.elements; el[0].position = 0; el[0].color = rgb('#4b5f8c'); el[1].position = .75; el[1].color = rgb('#070d1a')
for pos, col in ((.07, '#33497a'), (.2, '#1b2c52'), (.42, '#0e1a33')): q = el.new(pos); q.color = rgb(col)
def there(az, alt, d): a, h = math.radians(az - LOOK), math.radians(alt); return Vector((math.sin(a) * math.cos(h) * d, math.cos(a) * math.cos(h) * d, math.sin(h) * d))
eye = Vector((0, -4.9, .42)); inks = {}
def star_paint(col, power):
    key = (col, power)
    if key not in inks:
        m = bpy.data.materials.new('star'); n = m.node_tree; n.nodes.clear(); N = n.nodes.new; L = n.links.new
        c = N('ShaderNodeTexCoord'); g = N('ShaderNodeVectorMath'); g.operation = 'LENGTH'; L(c.outputs['UV'], g.inputs[0]); r = N('ShaderNodeValToRGB'); L(g.outputs['Value'], r.inputs[0])
        e = r.color_ramp.elements; e[0].color = (1, 1, 1, 1); e[1].position = 1; e[1].color = (0, 0, 0, 1); a = e.new(.2); a.color = (.85, .85, .85, 1); b = e.new(.34); b.color = (.12, .12, .12, 1)
        em = N('ShaderNodeEmission'); em.inputs[0].default_value = rgb(col); em.inputs[1].default_value = power; tr = N('ShaderNodeBsdfTransparent'); mix = N('ShaderNodeMixShader'); L(r.outputs[0], mix.inputs[0]); L(tr.outputs[0], mix.inputs[1]); L(em.outputs[0], mix.inputs[2]); L(mix.outputs[0], N('ShaderNodeOutputMaterial').inputs[0]); inks[key] = m
    return inks[key]
# all stars of one colour and brightness become one mesh; each disc carries its own middle in its UV map
groups = {}
for az, alt, mag, col in stars: groups.setdefault(star_paint(col, 3 if mag < 1.7 else 1.6 if mag < 3.2 else .95 if mag < 4.6 else .5), []).append((there(az, alt, 900), 900 * math.radians(.16 + max(0, 4.6 - mag) * .085)))
RIM = [(math.cos(i * math.pi / 8), math.sin(i * math.pi / 8)) for i in range(16)]
for m, some in groups.items():
    V, F, U = [], [], []
    for v, size in some:
        q = v.to_track_quat('Z', 'Y'); F.append(tuple(range(len(V), len(V) + 16))); V += [eye + v + q @ Vector((a * size, b * size, 0)) for a, b in RIM]; U += RIM
    me = bpy.data.meshes.new('stars'); me.from_pydata(V, [], F); me.materials.append(m); uv = me.uv_layers.new(name='UVMap')
    for k, l in enumerate(me.loops): uv.data[k].uv = U[l.vertex_index]
    o = bpy.data.objects.new('stars', me); bpy.context.collection.objects.link(o); o.visible_diffuse = o.visible_glossy = o.visible_shadow = False
# hills, paler with distance, with pines on the nearer ones
def hill(y, base, bumps, col, wide):
    def top(x): return base + sum(h * math.sin(x / w + f) for h, w, f in bumps)
    n = 160; xs = [-wide + 2 * wide * i / n for i in range(n + 1)]; shape('hill', [(x, y, top(x)) for x in xs] + [(x, y, -60) for x in xs], [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)], flat('h', col)); return top
hill(420, 14, ((11, 58, 1.1), (5, 23, .3)), '#24365f', 700); hill(230, 4, ((8, 41, 2.6), (2.5, 13, 1)), '#182748', 420); near = hill(95, -.6, ((3.4, 21, .4), (1, 7, 2)), '#0e1a33', 190); pine = flat('pine', '#0e1a33')
V, F = [], []
for _ in range(190):
    x = random.uniform(-95, 95); h = random.uniform(2.2, 5.4) * (1.25 if abs(x + 40) < 24 or x > 40 else .7); z = near(x) - .5
    for k in range(5): a, w, q = z + h * k * .17, h * (.19 - .03 * k), len(V); V += [(x - w, 94.8, a), (x + w, 94.8, a), (x, 94.8, a + h * .34)]; F.append((q, q + 1, q + 2))
shape('pines', V, F, pine)
# the hill you stand on
grass = mat('grass', '#22395a', .95); n = 90; V = []; F = []
def ground(x, y): return -.62 * ((x - 1.6) / 6) ** 2 - .05 * max(0, y - 2) ** 1.6 + .035 * math.sin(3.1 * x + y) + .03 * math.sin(2.3 * y - 1.7 * x)
for j in range(n + 1):
    for i in range(n + 1): x, y = -16 + 32 * i / n, -8 + 24 * j / n; V.append((x, y, ground(x, y) + random.uniform(-.008, .008)))
for j in range(n):
    for i in range(n): a = j * (n + 1) + i; F.append((a, a + 1, a + n + 2, a + n + 1))
g = shape('ground', V, F, grass); [setattr(f, 'use_smooth', True) for f in g.data.polygons]
b = grass.node_tree; noise = b.nodes.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 55; bump = b.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .7; b.links.new(noise.outputs[0], bump.inputs['Height']); b.links.new(bump.outputs[0], b.nodes['Principled BSDF'].inputs['Normal'])
p = paints(); x, y = 2.3, -.9; z = ground(x, y); dobson((x, y, z + .76), (-.7, .25, .72), p, side=(.6, 1, 0))
# a step for someone small, and a red lamp that keeps eyes used to the dark
q = 1.42; sz = ground(q, -1.05); box((q, -1.05, sz + .24), (.42, .3, .035), p['wood'], None, .01, .2)
for dx in (-.16, .16):
    for dy in (-.1, .1): rod((q + dx * 1.15, -1.05 + dy * 1.15, sz - .02), (q + dx, -1.05 + dy, sz + .23), .02, p['wood'])
l = (.86, -1.35, ground(.86, -1.35)); red = mat('red', '#ff3b26', .5, 0, 2.1); rod(l, (l[0], l[1], l[2] + .04), .075, p['dark'], bevel=.01); rod((l[0], l[1], l[2] + .04), (l[0], l[1], l[2] + .19), .052, red); rod((l[0], l[1], l[2] + .19), (l[0], l[1], l[2] + .23), .068, p['dark'], bevel=.01)
light('POINT', (l[0], l[1] - .12, l[2] + .3), 26, '#ff5a3c', .1); light('AREA', (-6, -7, 6), 210, '#9fc0ff', 4, (2.4, -.6, .8)); light('AREA', (7, 5, 4), 260, '#86adff', 3, (2.4, -.6, .8))
camera(eye, eye + there(LOOK, 13.6, 10), fov=80)
save(os.path.join(out, 'welcome.webp'), 84); print('PICTURES done')
