"""Small pictures for the question "Where do you look into the telescope itself?".
blender --background --factory-startup --python tools/blender/telescopes.py -- img"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
out = sys.argv[-1]
def studio(aim, scale):
    s = fresh(240, 240, 80); w = s.world.node_tree.nodes['Background'].inputs; w[0].default_value = rgb('#9db8e6'); w[1].default_value = .35
    light('AREA', (-2.2, -3.2, 3.4), 210, '#fff3dd', 2.2, aim); light('AREA', (3.2, 1.6, 2.4), 190, '#7fb0ff', 1.6, aim); light('AREA', (1.5, -3, .2), 40, '#ffffff', 2, aim)
    camera((aim[0] - .9, aim[1] - 6, aim[2] + 1.3), aim, ortho=scale); return paints()
p = studio((-.13, 0, .1), 1.98); e, spot, s = dobson((0, 0, 0), (.72, -.12, .8), p); look_here(e, spot, s, p); save(os.path.join(out, 'scope-side.webp'))
p = studio((-.13, 0, -.13), 1.96); e, spot, s = refractor((0, 0, 0), (.85, -.12, .55), p); look_here(e, spot, s, p, size=.95); save(os.path.join(out, 'scope-bent.webp'))
p = studio((-.17, 0, -.15), 2.04); e, spot, s = refractor((0, 0, 0), (.85, -.12, .55), p, bent=False); look_here(e, spot, s, p, size=.95); save(os.path.join(out, 'scope-straight.webp'))
# a house and a tree, the right way up, seen through the eyepiece
p = studio((0, 0, .42), 1.56); wall = mat('wall', '#e9edf5', .7); roof = mat('roof', '#c96a4a', .6); leaf = mat('leaf', '#4f8f6b', .8); lawn = mat('lawn', '#2d4a5f', .9)
ring((0, -.3, .42), .7, .05, p['dark'], axis=(-.15, -1, .2)); rod((0, 0, -.1), (0, 0, 0), .52, lawn, bevel=.03)
box((-.12, 0, .2), (.46, .36, .4), wall, None, .01); shape('roof', [(-.4, -.23, .38), (.16, -.23, .38), (.16, .23, .38), (-.4, .23, .38), (-.4, 0, .66), (.16, 0, .66)], [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4), (3, 2, 1, 0)], roof, None, .01)
box((-.2, -.185, .12), (.1, .02, .24), p['wood'], None, .004); box((0, -.185, .22), (.12, .02, .12), p['lamp'], None, .004); rod((.3, 0, 0), (.3, 0, .2), .025, p['wood']); rod((.3, 0, .14), (.3, 0, .42), .15, leaf, r2=.04); rod((.3, 0, .32), (.3, 0, .62), .11, leaf, r2=.003)
save(os.path.join(out, 'scope-upright.webp'))
print('PICTURES done')
