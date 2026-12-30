"""Small pictures for the question "What do you aim your telescope with?".
blender --background --factory-startup --python tools/blender/finders.py -- img"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
out, R, TOWARD = sys.argv[-1], .27, (.8, .62, .34)
def tube(p):
    """The upper part of a telescope, seen from behind, where you stand."""
    e = holder((0, 0, 0), TOWARD); rod((0, 0, -.62), (0, 0, .66), R, p['tube'], e, bevel=.012)
    for z in (-.6, .64): ring((0, 0, z), R + .002, .02, p['dark'], e)
    rod((0, 0, -.66), (0, 0, -.6), R - .02, p['dark'], e, bevel=.015); return e
AIM = (-.12, 0, .12)
p = studio(AIM, 1.78); e = tube(p); y = R + .19
rod((0, y, -.4), (0, y, .3), .078, p['tube'], e, bevel=.006); rod((0, y, .26), (0, y, .46), .108, p['tube'], e, bevel=.008); rod((0, y, -.54), (0, y, -.4), .058, p['black'], e, bevel=.008)
for z in (-.18, .14): ring((0, y, z), .088, .024, p['pale'], e); rod((0, R - .01, z), (0, y - .08, z), .03, p['pale'], e)
look_here(e, Vector((0, y, -.54)), (0, 0, -1), p); save(os.path.join(out, 'finder-scope.webp'))
p = studio(AIM, 1.78); e = tube(p); y = R + .27; pane = mat('pane', '#27477a', .15); red = mat('dot', '#ff3b26', .5, 0, 1.6)
box((0, R + .045, 0), (.13, .09, .56), p['pale'], e, .02); box((0, R + .11, .16), (.1, .1, .06), p['pale'], e, .015)
rod((0, y, .15), (0, y, .17), .16, pane, e); ring((0, y, .16), .165, .028, p['pale'], e); ball((0, y, .135), .042, red, e)
look_here(e, Vector((0, y, -.3)), (0, 0, -1), p); save(os.path.join(out, 'finder-dot.webp'))
p = studio(AIM, 1.78); e = tube(p); y = R + .07
for i in range(9): ball((0, y, -.5 + i * .17), .036 - i * .0018, p['lamp'], e)
look_here(e, Vector((0, y, -.58)), (0, 0, -1), p); save(os.path.join(out, 'finder-none.webp'))
print('PICTURES done')
