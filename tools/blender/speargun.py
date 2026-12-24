# The speargun (own model, no outside source). Dev-time only:  blender -b --factory-startup --python tools/blender/speargun.py
# Blender axes: +Y toward the muzzle, +Z up, origin at the top of the grip; in the game that becomes -Z and +Y. Writes raw/rig/speargun.json.
import bpy, sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from kit import *
bpy.ops.wm.read_factory_settings(use_empty=True)
SHAFT = np.array([0, -0.04, 0.029])      # where the shaft's own origin sits on the gun
mat('carbon', 0x262B31, 0x343B43, 90, wear=0x68727B, bump=('weave', 330, 0.00018)); mat('metal', 0x4A535C, 0x5C6771, 40, wear=0xAEB9C2, bump=('grain', 900, 0.00005)); mat('teal', 0x178F8A, 0x1FA39D, 50, wear=0x8FD8D2)
mat('rubber', 0x1B1F23, 0x23282D, 70, bump=('dots', 300, 0.0007)); mat('pad', 0x14171A, 0x1C2024, 70, bump=('lines', 260, 0.0006)); mat('steel', 0x9EA8B0, 0xBAC3C9, 120, wear=0xE8EEF2, ao=0.55)
mat('band', 0xA8631C, 0xC07A2A, 45, ao=0.6); mat('line', 0xE9E2CF, 0xF6F0E2, 200, bump=('lines', 1500, 0.0002), ao=0.7); mat('cord', 0x15181B, 0x20252A, 200); mat('orange', 0xD9581B, 0xE66A28, 50, wear=0xF3B08A)
K = Kit()
sec = lambda y, w, h, z=0, p=2.6, n=20: np.stack([np.sign(np.cos(a := np.arange(n) / n * 2 * np.pi)) * np.abs(np.cos(a)) ** (2 / p) * w, np.full(n, y), z + np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / p) * h], 1)
# barrel: an oval carbon tube that swells a little ahead of the reel, with metal collars
K.loft([sec(y, w, h) for y, w, h in ((0.075, 0.0165, 0.0165), (0.2, 0.0163, 0.0165), (0.42, 0.0172, 0.0172), (0.6, 0.0172, 0.0172), (0.8, 0.0160, 0.0165), (0.965, 0.0158, 0.0165))], 'carbon')
for y, m, w in ((0.098, 'metal', 0.03), (0.128, 'teal', 0.012), (0.90, 'teal', 0.012), (0.925, 'metal', 0.02)): K.loft([sec(y - w / 2, 0.0163, 0.0166), sec(y - w / 2 + 0.002, 0.0182, 0.0184), sec(y + w / 2 - 0.002, 0.0182, 0.0184), sec(y + w / 2, 0.0163, 0.0166)], m)
# the rail the shaft slides in: two lips with a groove
for s in (-1, 1): K.box((0.0034, 0.9, 0.0085), 'metal', (s * 0.0042, 0.51, 0.0205), r=0.0009, seg=1)
# receiver with side plates, screws, safety, line release
K.loft([sec(y, w, h, z, 4, 24) for y, w, h, z in ((-0.088, 0.013, 0.018, -0.003), (-0.082, 0.0175, 0.0225, -0.003), (-0.04, 0.0195, 0.0245, -0.003), (0.05, 0.0195, 0.0245, -0.003), (0.078, 0.018, 0.021, -0.001), (0.086, 0.0165, 0.017, 0))], 'metal')
for s in (-1, 1):
    K.box((0.0035, 0.094, 0.026), 'carbon', (s * 0.0197, -0.004, -0.004), r=0.0016, seg=1)
    for y in (-0.042, 0.034): K.lathe([(0.0036, 0), (0.0036, 0.0011), (0.0028, 0.0017), (0.0015, 0.0012)], 'steel', (s * 0.0212, y, -0.004), (s, 0, 0), 10)
K.lathe([(0.0062, 0), (0.0062, 0.003), (0.005, 0.0042)], 'orange', (-0.0212, -0.014, 0.003), (-1, 0, 0), 14); K.box((0.003, 0.018, 0.005), 'orange', (-0.0258, -0.006, 0.003), r=0.0014)
K.sweep(curve([(0.021, 0.052, 0.0), (0.029, 0.058, -0.002), (0.031, 0.075, -0.008), (0.029, 0.086, -0.016)], 5), [0.0026] * 10 + [0.0036] * 5 + [0.0020], 'steel', n=8)
# loading butt
K.loft([sec(y, w, h, -0.004, 3, 20) for y, w, h in ((-0.084, 0.014, 0.019), (-0.090, 0.020, 0.027), (-0.106, 0.0225, 0.031), (-0.118, 0.0205, 0.028), (-0.124, 0.013, 0.019))], 'pad')
# grip: raked back, palm swell behind, finger grooves in front
R0, R1 = np.array([0, -0.022, -0.020]), np.array([0, -0.060, -0.142]); ax = (R1 - R0) / np.linalg.norm(R1 - R0); fw = np.array([0, -ax[2], ax[1]]); rings = []
for t in np.linspace(0, 1, 22):
    sw = np.exp(-((t - 0.45) / 0.28) ** 2); gro = 0.0014 * np.cos((t - 0.13) * 4.0 * 2 * np.pi) * (0.05 < t < 0.92); w = 0.0150 + 0.0036 * sw + 0.002 * (t > 0.95); a = np.arange(20) / 20 * 2 * np.pi; f = 0.0195 + 0.001 * sw; k = 1 if t < 0.97 else 0.93
    rings.append(R0 + (R1 - R0) * t + np.outer(np.cos(a) * w * k, (1, 0, 0)) + np.outer(np.sin(a) * (f + np.where(np.sin(a) > 0, gro * np.sin(a), 0.0042 * sw * -np.sin(a))) * k, fw))
K.loft(rings, 'rubber'); K.loft([R1 + ax * d + np.outer(np.cos(a) * w, (1, 0, 0)) + np.outer(np.sin(a) * (w + 0.004), fw) for d, w in ((-0.003, 0.0158), (0.0, 0.0182), (0.006, 0.0182), (0.009, 0.0150))], 'teal')
K.box((0.028, 0.05, 0.014), 'metal', (0, -0.022, -0.026), r=0.005)
# trigger and guard
K.sweep(curve([(0, 0.044, -0.024), (0, 0.047, -0.040), (0, 0.036, -0.058), (0, 0.010, -0.063), (0, -0.014, -0.060), (0, -0.030, -0.056)], 6), 0.0034, 'metal', n=8, flat=1.0)
K.sweep(curve([(0, 0.006, -0.022), (0, 0.013, -0.034), (0, 0.011, -0.046), (0, 0.016, -0.054)], 5), np.linspace(0.0036, 0.0022, 16), 'steel', n=8)
# muzzle: open cradle for the shaft, a cross bore for the bands
K.loft([sec(y, w, h, z, 3.4, 24) for y, w, h, z in ((0.945, 0.0170, 0.0175, 0), (0.955, 0.0235, 0.0220, -0.001), (0.985, 0.0262, 0.0240, -0.001), (1.008, 0.0235, 0.0220, 0), (1.020, 0.0170, 0.0165, 0.001))], 'metal')
for s in (-1, 1): K.box((0.007, 0.052, 0.017), 'metal', (s * 0.0092, 0.985, 0.0265), r=0.003); K.lathe([(0.0125, 0), (0.0125, 0.003), (0.0098, 0.004), (0.0098, 0.001)], 'teal', (s * 0.0250, 0.985, 0.0), (s, 0, 0), 16)
K.lathe([(0.004, 0), (0.004, 0.0012), (0.001, 0.0016)], 'steel', (0, 1.019, -0.006), (0, 1, 0), 10)
# two bands a side, each pair bound to a cord wishbone: drawn back to the shaft, and hanging slack from the muzzle after the shot (parts of their own)
MUZ = np.array([0, 0.985, 0.0]); BT, BS = Kit(), Kit()
for k, (y1, out, r) in enumerate(((0.44, 0.0, 0.0078), (0.56, 0.0085, 0.0066))):
    for s in (-1, 1):
        P = curve([(s * 0.022, 0.985, 0.0), (s * (0.036 + out * 0.4), 0.972, 0.002), (s * (0.0345 + out), 0.90, 0.007 + 0.004 * k), (s * (0.027 + out * 0.8), 0.74, 0.017 + 0.003 * k), (s * (0.017 + out * 0.4), y1 + 0.07, 0.0285 + 0.002 * k)], 5); BT.sweep(P, np.linspace(r, r * 0.86, len(P)), 'band', n=9)
        q = P[-1]; d = np.array([-s * 0.0135, -0.066, 0.0005]); BT.sweep([q - d * 0.10, q + d * 0.02, q + d * 0.18, q + d * 0.2], [r * 0.95, r * 1.0, r * 0.9, r * 0.3], 'cord', n=9); BT.sweep([q + d * 0.18, q + d * 0.6, (0, y1, 0.0335)], 0.0014, 'cord', n=6)
        # slack: short and fat again, curving out and down under its own weight, the pair joined by a loose loop of cord
        L = (0.200, 0.160)[k]; e = (s * 0.0190, 0.985 - L, -0.030 - 0.010 * k)
        P = curve([(s * 0.022, 0.985, 0.0), (s * (0.037 + out * 0.5), 0.974, 0.002 + 0.003 * k), (s * (0.046 + out), 0.985 - L * 0.42, 0.006 + 0.010 * k), (s * (0.038 + out), 0.985 - L * 0.78, -0.012 + 0.004 * k), e], 5); BS.sweep(P, np.full(len(P), r * 1.28), 'band', n=9)
        q, d = P[-1], P[-1] - P[-2]; d /= np.linalg.norm(d); BS.sweep([q - d * 0.006, q + d * 0.001, q + d * 0.011, q + d * 0.0125], [r * 1.32, r * 1.38, r * 1.2, r * 0.4], 'cord', n=9); BS.sweep(curve([q + d * 0.011, q + d * 0.026 + (0, 0, -0.004), (0, q[1] - 0.044, q[2] - 0.022)], 4), 0.0014, 'cord', n=6)
# reel under the barrel: frame, spool full of line, drag knob, handle
C = np.array([0, 0.36, -0.054]); K.box((0.011, 0.075, 0.012), "metal", (0, 0.36, -0.0195), r=0.003)
for s in (-1, 1):
    K.lathe([(0.004, 0), (0.0315, 0), (0.0330, 0.0012), (0.0330, 0.0030), (0.0300, 0.0044), (0.0100, 0.0050), (0.004, 0.0050)], 'metal', C + (s * 0.0135, 0, 0), (s, 0, 0), 28); K.box((0.004, 0.018, 0.032), 'metal', C + (s * 0.0200, 0, 0.020), r=0.0015, seg=1)
K.lathe([(0.0262, -0.0137), (0.0268, -0.0100), (0.0258, -0.0040), (0.0270, 0.0020), (0.0262, 0.0080), (0.0264, 0.0137)], 'line', C, (1, 0, 0), 26)
K.lathe([(0.0115, 0), (0.0125, 0.0015), (0.0125, 0.0070), (0.0100, 0.0088), (0.002, 0.0090)], 'teal', C + (-0.0215, 0, 0), (-1, 0, 0), 12)
K.sweep([C + (0.0215, 0, 0), C + (0.0245, 0, 0), C + (0.0262, 0.012, -0.010), C + (0.0262, 0.0165, -0.0145)], [0.004, 0.004, 0.0028, 0.0028], 'steel', n=8); K.lathe([(0.0035, 0), (0.0062, 0.002), (0.0066, 0.010), (0.0050, 0.013)], 'orange', C + (0.0262, 0.0165, -0.0145), (1, 0, 0), 12)
# the shooting line: from the reel to the muzzle, back to the release and out again
for x, z0, z1 in ((0.0035, -0.031, -0.0215), (-0.0035, -0.020, -0.0225)): K.sweep([(x, 0.39 if x > 0 else 0.09, z0), (x, 0.55, -0.0195), (x, 0.95, z1), (x, 0.985, -0.0265)], 0.0011, 'line', n=5)
# shaft: slides off on its own
SB = Kit(); s0 = SHAFT; SB.lathe([(0.0030, -0.035), (0.0037, -0.032), (0.0037, 1.228), (0.0050, 1.236), (0.0050, 1.262), (0.0003, 1.312)], 'steel', s0, (0, 1, 0), 10)
for y in (0.42, 0.54): SB.box((0.0016, 0.020, 0.0075), 'steel', s0 + (0, y + 0.02, 0.0045), r=0.0006, seg=1)
SB.sweep(np.array([(0, 1.226, 0.0045), (0, 1.19, 0.0105), (0, 1.145, 0.0135), (0, 1.135, 0.0125)]) + s0, [0.0014, 0.0019, 0.0015, 0.0006], 'steel', n=6); SB.lathe([(0.0046, 0), (0.0046, 0.006)], 'orange', s0 + (0, 1.21, 0), (0, 1, 0), 10)
obs = [k.join(n) for k, n in ((K, 'gun'), (SB, 'shaft'), (BT, 'bands'), (BS, 'slack'))]
for i, o in enumerate(obs): o.data.attributes.new('sh', 'INT', 'FACE').data.foreach_set('value', [i] * len(o.data.polygons))
only(*obs); bpy.ops.object.join(); ob = bpy.context.view_layer.objects.active
unwrap(ob, 0.003); diff, nor = bake_self(ob, 1024, 'speargun', samples=6)
if '--preview' in sys.argv: c = ob.copy(); c.data = ob.data.copy(); bpy.context.scene.collection.objects.link(c); ob.hide_render = True; preview(c, os.path.join(OUT, 'speargun_diff.webp'), sys.argv[-1], [((-1.2, -0.35, 0.5), (0, 0.42, -0.02), 1.35), ((-1, -0.7, 0.35), (0, 0.05, -0.04), 0.36), ((1, 0.2, -0.2), (0, 0.12, -0.05), 0.5), ((-0.7, 0.5, 0.6), (0, 0.9, 0.01), 0.3)]); bpy.data.objects.remove(c); ob.hide_render = False
v = np.empty(len(ob.data.polygons), np.int32); ob.data.attributes['sh'].data.foreach_get('value', v)
parts = []
for name, keep, off in (('gun', v == 0, (0, 0, 0)), ('shaft', v == 1, -SHAFT), ('bands', v == 2, (0, 0, 0)), ('slack', v == 3, -MUZ)):
    c = ob.copy(); c.data = ob.data.copy(); bpy.context.scene.collection.objects.link(c); bm = bmesh.new(); bm.from_mesh(c.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f, k in zip(bm.faces, keep) if not k], context='FACES'); bm.to_mesh(c.data); bm.free(); c.location = off; bpy.context.view_layer.update(); parts.append(part(c, name))
write('speargun', dict(variants=dict(speargun=dict(parts=parts, mats=[dict(name='speargun', diff=diff, nor=nor, orm=None, metal=False, rough=0.4, metalF=0)]))))
