# What lies at the salvage marks: a strapped crate, a small ship's engine, a bronze gun on what is left of its carriage (own models, no outside source).
# Dev-time only:  blender -b --factory-startup --python tools/blender/cargo.py
# Each stands on z=0 round the origin, y up in the game; one skin for all three. The guns by the wreck are the same model.
import bpy, sys, os, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boatkit import *
bpy.ops.wm.read_factory_settings(use_empty=True)
both = (-1, 1)
mat('wood', 0x6E5236, 0x4A3826, 26, wear=0x9A8462, bump=('lines', 60, 0.0016), ao=0.8, edge=0.004)
mat('slat', 0x7E6244, 0x57442E, 22, wear=0xA8926E, bump=('lines', 70, 0.0014), ao=0.8, edge=0.004)
mat('iron', 0x4A3A30, 0x7A4A2C, 34, wear=0x9A6A44, bump=('grain', 90, 0.0014), ao=0.8, edge=0.003)
mat('block', 0x3E5A50, 0x6A4C38, 14, wear=0x9A7A5C, bump=('grain', 80, 0.0010), ao=0.85, edge=0.004)
mat('brass', 0x8A7A4A, 0x5E8A78, 16, wear=0xC8AC68, bump=('grain', 60, 0.0008), ao=0.8, edge=0.003)
mat('bronze', 0x6E7A5A, 0x4E8A7A, 9, wear=0xA8986A, bump=('grain', 50, 0.0012), ao=0.85, edge=0.004)
mat('rope', 0xD8B050, 0xB88C38, 60, bump=('weave', 90, 0.0016), ao=0.6)
mat('bore', 0x0C0E0D, ao=0.2)
rng = np.random.default_rng(4); kits = []


def strap(K, P, w=0.028, closed=False): K.sweep(P, w * 0.5, 'rope', n=6, closed=closed, flat=0.45)


# ---------------------------------------------------------------- crate: planks between corner battens, iron corners, one board sprung open
K = Kit(); W_, D_, H_ = 0.92, 0.66, 0.62
for sy in both:
    for i in range(5): z = 0.07 + i * 0.122; j = rng.normal(0, 0.004, 3); K.box((W_ - 0.02, 0.024, 0.113), 'wood', (j[0], sy * (D_ / 2 - 0.02) + j[1], z), rot=(j[2] * 2, 0, j[2]), r=0.005)
for sx in both:
    for i in range(5): z = 0.07 + i * 0.122; j = rng.normal(0, 0.004, 3); K.box((0.024, D_ - 0.05, 0.113), 'wood', (sx * (W_ / 2 - 0.02), j[0], z), r=0.005)
for i in range(6):
    x = -W_ / 2 + 0.08 + i * 0.152; lift = 0.05 if i == 4 else 0; K.box((0.143, D_ + 0.02, 0.026), 'wood', (x, 0.01 * lift, H_ + 0.022 + lift * 0.5), rot=(-0.09 if lift else rng.normal(0, 0.006), 0, rng.normal(0, 0.006)), r=0.005); K.box((0.143, D_, 0.024), 'wood', (x, 0, 0.012), r=0.004)
for sx in both:
    for sy in both: K.box((0.075, 0.034, H_ + 0.01), 'slat', (sx * (W_ / 2 - 0.05), sy * (D_ / 2 + 0.006), H_ / 2 + 0.012), r=0.006); K.box((0.034, 0.075, H_ + 0.01), 'slat', (sx * (W_ / 2 + 0.006), sy * (D_ / 2 - 0.04), H_ / 2 + 0.012), r=0.006)
for sy in both: K.box((W_ + 0.03, 0.026, 0.07), 'slat', (0, sy * (D_ / 2 + 0.010), 0.10), r=0.006); K.box((W_ + 0.03, 0.026, 0.07), 'slat', (0, sy * (D_ / 2 + 0.010), H_ - 0.05), r=0.006); K.box((0.92, 0.022, 0.066), 'slat', (0, sy * (D_ / 2 + 0.008), H_ / 2 + 0.02), rot=(0, sy * 0.44, 0), r=0.006)
for sx in both:
    for sy in both:
        for z in (0.03, H_ - 0.012): K.box((0.12, 0.018, 0.10), 'iron', (sx * (W_ / 2 - 0.025), sy * (D_ / 2 + 0.030), z), r=0.004); K.box((0.018, 0.12, 0.10), 'iron', (sx * (W_ / 2 + 0.030), sy * (D_ / 2 - 0.025), z), r=0.004)
    K.sweep(curve([(sx * (W_ / 2 + 0.02), -0.11, 0.40), (sx * (W_ / 2 + 0.055), -0.09, 0.37), (sx * (W_ / 2 + 0.06), 0, 0.33), (sx * (W_ / 2 + 0.055), 0.09, 0.37), (sx * (W_ / 2 + 0.02), 0.11, 0.40)], 5), 0.014, 'rope', n=7)
top = A((0, 0, 1.18))
for x in (-0.27, 0.27):
    r, h = D_ / 2 + 0.05, H_ + 0.055; strap(K, curve([(x, -r, 0.02), (x, -r, h * 0.5), (x, -r + 0.02, h), (x, 0, h + 0.022), (x, r - 0.02, h), (x, r, h * 0.5), (x, r, 0.02), (x, 0, -0.004)], 4, True), closed=True)
    for sy in both: K.sweep(curve([(x, sy * (r - 0.03), h + 0.005), (x * 0.55, sy * r * 0.5, h + 0.26), top], 4), 0.012, 'rope', n=6)
kits.append(('crate', K, 0.40))
# ---------------------------------------------------------------- engine: four cylinders in line, head and rocker cover, flywheel housing, gearbox, manifold, pump, half a shaft
K = Kit(); y0 = 0.10
K.box((0.86, 0.30, 0.16), 'iron', (0, 0, y0 + 0.02), r=0.04, seg=3); K.box((0.84, 0.36, 0.20), 'block', (0, 0, y0 + 0.19), r=0.03, seg=3); K.box((0.80, 0.27, 0.22), 'block', (0, 0, y0 + 0.38), r=0.02, seg=2); K.box((0.82, 0.30, 0.035), 'iron', (0, 0, y0 + 0.505), r=0.008); K.box((0.80, 0.25, 0.10), 'block', (0, 0, y0 + 0.57), r=0.02, seg=2); K.box((0.74, 0.17, 0.09), 'brass', (0, 0, y0 + 0.655), r=0.04, seg=3)
for i in range(4):
    x = -0.285 + i * 0.19; K.box((0.012, 0.29, 0.20), 'block', (x + 0.095, 0, y0 + 0.38), r=0.004, seg=1); K.lathe([(0.030, 0), (0.030, 0.03), (0.018, 0.035), (0.016, 0.075), (0.022, 0.08), (0.022, 0.10), (0.008, 0.105)], 'brass', (x, 0.105, y0 + 0.60), (0, 0.5, 0.87), 10)
    K.sweep(curve([(x, 0.13, y0 + 0.70), (x + 0.01, 0.19, y0 + 0.66), (x * 0.8, 0.235, y0 + 0.50), (x * 0.6 - 0.02, 0.23, y0 + 0.36)], 4), 0.0065, 'brass', n=5); K.sweep(curve([(x, -0.12, y0 + 0.56), (x, -0.19, y0 + 0.56), (x + 0.02, -0.225, y0 + 0.50)], 4), 0.032, 'iron', n=9); K.lathe([(0.018, 0), (0.018, 0.012), (0.010, 0.014)], 'iron', (x + 0.05, 0, y0 + 0.695), (0, 0, 1), 6)
K.sweep([(-0.36, -0.225, y0 + 0.50), (0.30, -0.225, y0 + 0.50), (0.42, -0.225, y0 + 0.50)], 0.050, 'iron', n=12); K.sweep(curve([(0.42, -0.225, y0 + 0.50), (0.52, -0.225, y0 + 0.52), (0.56, -0.225, y0 + 0.66)], 5), 0.046, 'iron', n=12); K.lathe([(0.066, 0), (0.066, 0.018), (0.040, 0.02), (0.038, -0.03)], 'iron', (0.562, -0.225, y0 + 0.665), (0.08, 0, 1), 14)
K.box((0.34, 0.09, 0.12), 'brass', (-0.05, 0.225, y0 + 0.33), r=0.02); K.lathe([(0.055, 0), (0.060, 0.02), (0.060, 0.20), (0.045, 0.23), (0.012, 0.235)], 'block', (0.26, 0.23, y0 + 0.16), (0, 0, 1), 16); K.lathe([(0.055, 0), (0.058, 0.01), (0.058, 0.17), (0.04, 0.18)], 'iron', (-0.34, -0.235, y0 + 0.20), (1, 0, 0), 14)
K.lathe([(0.235, 0), (0.25, 0.01), (0.25, 0.10), (0.19, 0.13)], 'block', (0.42, 0, y0 + 0.26), (1, 0, 0), 26); K.lathe([(0.17, 0), (0.165, 0.10), (0.13, 0.16), (0.13, 0.27), (0.09, 0.30), (0.045, 0.31)], 'block', (0.54, 0, y0 + 0.22), (1, 0, 0), 20); K.lathe([(0.095, 0), (0.095, 0.025), (0.034, 0.03), (0.034, 0.24), (0.030, 0.25)], 'iron', (0.86, 0, y0 + 0.20), (1, 0, 0), 16)
K.lathe([(0.115, 0), (0.115, 0.012), (0.098, 0.018), (0.098, 0.030), (0.115, 0.036), (0.115, 0.05), (0.03, 0.055)], 'iron', (-0.43, 0, y0 + 0.22), (-1, 0, 0), 20); K.lathe([(0.066, 0), (0.066, 0.012), (0.054, 0.018), (0.066, 0.036), (0.066, 0.05), (0.02, 0.055)], 'iron', (-0.43, 0.02, y0 + 0.50), (-1, 0, 0), 16); K.box((0.05, 0.20, 0.30), 'block', (-0.425, 0, y0 + 0.36), r=0.02)
P = [(-0.462, 0.115 * math.cos(t), y0 + 0.22 + 0.110 * math.sin(t)) for t in np.linspace(-math.pi, 0, 9)] + [(-0.462, 0.02 + 0.062 * math.cos(t), y0 + 0.50 + 0.060 * math.sin(t)) for t in np.linspace(0, math.pi, 7)]; K.sweep(P, 0.012, 'bore', n=6, closed=True)
for sx in both: K.box((0.10, 0.50, 0.022), 'iron', (sx * 0.31, 0, y0 + 0.10), r=0.005); [K.lathe([(0.022, 0), (0.022, 0.018), (0.012, 0.02), (0.012, 0.04)], 'iron', (sx * 0.31, sy * 0.215, y0 + 0.11), (0, 0, 1), 6) for sy in both]
for sy in both: K.box((1.10, 0.09, 0.085), 'wood', (0.02, sy * 0.215, 0.045), rot=(0, 0.012 * sy, 0), r=0.012)
top = A((0, 0, 1.24))
for x in (-0.22, 0.24):
    r, h = 0.235, y0 + 0.725; strap(K, curve([(x, -0.27, 0.06), (x, -0.285, y0 + 0.40), (x, -0.16, h - 0.02), (x, 0, h), (x, 0.17, h - 0.02), (x, 0.27, y0 + 0.40), (x, 0.265, 0.06), (x, 0, 0.012)], 4, True), closed=True)
    for sy in both: K.sweep(curve([(x, sy * 0.15, h - 0.015), (x * 0.5, sy * 0.09, h + 0.22), top], 4), 0.012, 'rope', n=6)
kits.append(('engine', K, 0.42))
# ---------------------------------------------------------------- gun: a bronze barrel with rings, dolphins and trunnions, lying in a broken naval carriage
def gun(K, o=(0, 0, 0), tilt=0.10, m='bronze'):
    ax = A((math.cos(tilt), 0, math.sin(tilt))); o = A(o); prof = [(0.006, -0.155), (0.030, -0.150), (0.044, -0.120), (0.034, -0.090), (0.030, -0.070), (0.080, -0.045), (0.128, -0.018), (0.142, 0.0), (0.142, 0.030), (0.126, 0.042), (0.122, 0.17), (0.131, 0.178), (0.131, 0.200), (0.120, 0.208), (0.110, 0.50), (0.120, 0.508), (0.120, 0.535), (0.106, 0.545), (0.086, 1.02), (0.094, 1.030), (0.094, 1.048), (0.084, 1.056), (0.092, 1.14), (0.108, 1.185), (0.108, 1.205), (0.096, 1.215), (0.052, 1.217)]
    K.lathe(prof, m, o, ax, 26); K.lathe([(0.052, 1.2165), (0.050, 1.05), (0.004, 1.03)], 'bore', o, ax, 18)
    c = o + ax * 0.52; K.sweep([c + (0, -0.215, -0.02), c + (0, -0.09, -0.02), c + (0, 0.09, -0.02), c + (0, 0.215, -0.02)], 0.046, m, n=14); up = np.cross((0, 1, 0), ax) * -1
    for sy in both: K.sweep(curve([o + ax * 0.55 + up * 0.095 + (0, sy * 0.045, 0), o + ax * 0.59 + up * 0.155 + (0, sy * 0.050, 0), o + ax * 0.66 + up * 0.160 + (0, sy * 0.050, 0), o + ax * 0.70 + up * 0.090 + (0, sy * 0.042, 0)], 5), 0.015, m, n=8)
    K.lathe([(0.020, 0), (0.020, 0.012), (0.008, 0.013)], 'bore', o + ax * 0.09 + up * 0.118, up, 10)
K = Kit(); gun(K, (-0.52, 0, 0.335), 0.06)
for sy in both: K.loft([A([(x, sy * y, z) for x, z in ((-0.62, 0.075), (0.30, 0.075), (0.34, 0.16), (0.30, 0.36), (0.12, 0.38), (-0.06, 0.30), (-0.06, 0.24), (-0.28, 0.24), (-0.30, 0.18), (-0.60, 0.17))]) for y in (0.135, 0.140, 0.190, 0.195)], 'wood')
K.box((0.10, 0.52, 0.09), 'wood', (0.14, 0, 0.085), r=0.012); K.box((0.10, 0.44, 0.09), 'wood', (-0.44, 0.03, 0.085), r=0.012); K.box((0.14, 0.27, 0.05), 'wood', (-0.40, 0, 0.17), rot=(0, 0.15, 0), r=0.01); K.box((0.05, 0.26, 0.16), 'slat', (0.22, 0, 0.22), r=0.01)
for x, y, t in ((0.14, 0.275, 0), (0.14, -0.275, 0), (-0.44, 0.275, 0.0)): K.lathe([(0.02, -0.036), (0.085, -0.034), (0.092, -0.026), (0.092, 0.026), (0.085, 0.034), (0.02, 0.036)], 'wood', (x, y, 0.088), (0, 1, 0), 18); K.lathe([(0.026, 0.034), (0.026, 0.055), (0.01, 0.057)], 'iron', (x, y, 0.088), (0, math.copysign(1, y), 0), 10)
for x in (-0.18, 0.04, 0.24):
    for sy in both: K.lathe([(0.016, 0), (0.014, 0.010), (0.004, 0.012)], 'iron', (x, sy * 0.195, 0.14), (0, sy, 0), 8)
for sy in both: K.box((0.13, 0.05, 0.012), 'iron', (0.02, sy * 0.165, 0.392), r=0.003); K.sweep([(0.02 + 0.03 * math.cos(t), sy * 0.205, 0.22 + 0.03 * math.sin(t)) for t in np.arange(12) / 12 * 2 * np.pi], 0.006, 'iron', n=5, closed=True)
top = A((0.05, 0, 1.20))
for x, r, zc in ((-0.30, 0.150, 0.345), (0.44, 0.106, 0.395)):
    strap(K, [(x, math.cos(t) * r, zc + math.sin(t) * r) for t in np.arange(18) / 18 * 2 * np.pi], closed=True); K.sweep(curve([(x, 0, zc + r), (x * 0.6 + 0.02, 0, zc + r + 0.32), top], 5), 0.013, 'rope', n=6)
kits.append(('cannon', K, 0.40))
K = Kit(); gun(K); kits.append(('gun', K, 0.1))      # the bare barrel, and an anchor, for the wreck
K = Kit(); K.loft([A([(math.cos(t) * r, math.sin(t) * r, z) for t in np.arange(8) / 8 * 2 * np.pi]) for z, r in ((0, 0.075), (0.9, 0.060), (1.9, 0.050), (1.95, 0.046))], 'iron')
arm = curve([(-0.72, 0, 0.46), (-0.52, 0, 0.16), (0, 0, -0.03), (0.52, 0, 0.16), (0.72, 0, 0.46)], 5); K.sweep(arm, 0.062, 'iron', n=8)
for sx in both: K.box((0.05, 0.30, 0.30), 'iron', (sx * 0.62, 0, 0.36), rot=(0, sx * 0.62, 0), r=0.012); K.box((0.10, 0.72, 0.13), 'wood', (0, sx * 0.40, 1.74), r=0.02); [K.box((0.115, 0.04, 0.145), 'iron', (0, sx * q, 1.74), r=0.005) for q in (0.18, 0.55)]
K.sweep([(0.17 * math.cos(t), 0, 2.06 + 0.17 * math.sin(t)) for t in np.arange(18) / 18 * 2 * np.pi], 0.028, 'iron', n=7, closed=True); kits.append(('anchor', K, 0.1))
# ---------------------------------------------------------------- one skin
obs = [k.join(n) for n, k, _ in kits]; only(*obs); bpy.ops.object.duplicate(); dup = list(bpy.context.selected_objects); tag = 0
for ob, d in zip(obs, dup): d.name = ob.name + '_u'; v = d.data.attributes.new('kind_id', 'INT', 'FACE'); v.data.foreach_set('value', [tag] * len(d.data.polygons)); d.location.x = tag * 3; tag += 1
for o in obs: o.hide_render = True
only(*dup); bpy.ops.object.transform_apply(location=True); bpy.ops.object.join(); al = bpy.context.view_layer.objects.active; unwrap(al, 0.0025, 66); tex = bake_self(al, 1024, 'cargo', (74, 72), 4); me = al.data; parts = []
ids = np.empty(len(me.polygons), np.int32); me.attributes['kind_id'].data.foreach_get('value', ids)
if '--preview' in sys.argv: c = al.copy(); c.data = me.copy(); bpy.context.scene.collection.objects.link(c); al.hide_render = True; preview(c, os.path.join(OUT, 'cargo_diff.webp'), sys.argv[-1], [((k * 3 + 1.4, -2.2, 1.5), (k * 3 + 0.05, 0, 0.45), 1.9) for k in range(3)], (800, 620)); bpy.data.objects.remove(c)
for k, (n, _, _) in enumerate(kits):
    c = al.copy(); c.data = me.copy(); bpy.context.scene.collection.objects.link(c); bm = bmesh.new(); bm.from_mesh(c.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f, q in zip(bm.faces, ids) if q != k], context='FACES'); bmesh.ops.translate(bm, vec=(-3 * k, 0, 0), verts=bm.verts); bm.to_mesh(c.data); bm.free(); parts.append(part(c, n))
write('cargo', dict(variants=dict(cargo=dict(parts=parts, mats=[dict(name='cargo', diff=tex[0], nor=tex[1], orm=None, metal=False, rough=0.8, metalF=0)]))))
