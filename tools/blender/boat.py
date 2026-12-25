# The player's sport-fisher (own model, no outside source). Dev-time only:  blender -b --factory-startup --python tools/blender/boat.py
# Built in the game's own axes (+x starboard, +y up, +z aft; deck sole y=0, waterline y=-0.72) and turned upright for Blender at the end.
# The game paints it with its own materials (one part per material, first UVs in metres); only the contact shadows are baked, into second UVs.
# HB, YS, YC, YK must stay the same as in src/game/boat.js: the cap rail, the buoyancy and the hole cut in the sea follow them.
import bpy, bmesh, sys, os, math, base64, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from kit import *
bpy.ops.wm.read_factory_settings(use_empty=True)
sat = lambda v: min(max(v, 0.0), 1.0); mix = lambda a, b, t: a + (b - a) * t
HB = lambda z: 1.55 * (1 - sat((-z - 0.6) / 5.0) ** 2.3)
YS = lambda z: 0.74 + 0.38 * sat((-z + 1) / 6.6) ** 1.5
YC = lambda z: -0.85 + 0.98 * sat((-z - 1.5) / 4.1) ** 2
HC = lambda z: HB(z) * 0.88
YK = lambda z: -1.28 + 1.25 * sat((-z - 2.4) / 3.2) ** 2.2
K = Kit(); A = np.array


def sheet(rows, m, out):      # an open surface whose front looks along `out`
    n, k = len(rows), len(rows[0]); F = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(n - 1) for j in range(k - 1)]
    ob = K.mesh([p for r in rows for p in r], F, m); me = ob.data
    if sum(p.normal.dot(Vector(out)) * p.area for p in me.polygons) < 0: me.flip_normals()
    return ob


both = (-1, 1)
# ---------------------------------------------------------------- hull: bottom with strakes, boot stripe, flared topsides with an accent line
zs = [max(4.0 - 0.32 * i, -5.6) for i in range(31)]
def side_(z, s):      # topsides: full aft, hollow and flared toward the bow
    b = smooth(-1.5, -5.0, z); return (mix(HC(z), HB(z), mix(s ** 0.8, s ** 1.75, b)), mix(YC(z), YS(z), s), z)
for sx in both:
    X = lambda p: (p[0] * sx, p[1], p[2])
    sheet([[X((0, YK(z), z)), X((HC(z) * 0.5, mix(YK(z), YC(z), 0.5) - 0.035 * HC(z), z)), X((HC(z), YC(z), z))] for z in zs], 'bottom', (sx, -1.5, 0))
    for a, b, m, k in ((0, 0.2, 'stripe', 2), (0.2, 0.775, 'hull', 5), (0.775, 0.835, 'stripe', 1), (0.835, 1, 'hull', 2)): sheet([[X(side_(z, mix(a, b, i / k))) for i in range(k + 1)] for z in zs], m, (sx, 0, 0))
    K.sweep([X((HC(z) + 0.012, YC(z) - 0.004, z)) for z in zs if z > -4.9], [0.030 * smooth(-4.95, -3.8, z) + 0.004 for z in zs if z > -4.9], 'stripe', n=6, flat=0.55)      # chine rail
    for f, z1 in ((0.40, -4.2), (0.72, -3.7)):
        Z = [z for z in zs if z > z1]; K.sweep([X((HC(z) * f, mix(YK(z), YC(z), f) - 0.035 * HC(z) * (1 - abs(2 * f - 1)) - 0.006, z)) for z in Z], [0.026 * smooth(z1, z1 + 1.2, z) + 0.003 for z in Z], 'bottom', n=5, flat=0.8)
    K.sweep([X((HB(z) + 0.012, YS(z) - 0.07, z)) for z in zs], 0.027, 'rubber', n=8); K.sweep([X((HB(z) + 0.036, YS(z) - 0.07, z)) for z in zs if z > -5.4], 0.008, 'steel', n=6)      # rub rail with a bright strip
    # portlights, freeing ports, engine vents
    for z in (-2.05, -2.75, -3.45):
        s = 0.55; p, q, r = A(side_(z, s)), A(side_(z - 0.1, s)), A(side_(z, s + 0.05)); n = np.cross(q - p, r - p); n /= np.linalg.norm(n); n *= np.sign(n[0]); t = (q - p) / np.linalg.norm(q - p); u = np.cross(n, t); a = np.arange(24) / 24 * 2 * np.pi
        ring = lambda w, h, d: (p + n * d + np.outer(np.sign(np.cos(a)) * np.abs(np.cos(a)) ** 0.7 * w, t) + np.outer(np.sin(a) * h, u)) * (sx, 1, 1)
        K.loft([ring(0.158, 0.066, -0.006), ring(0.158, 0.066, 0.008), ring(0.148, 0.057, 0.014), ring(0.138, 0.048, 0.007), ring(0.136, 0.046, 0.002)], 'steel', cap=False); K.loft([ring(0.139, 0.049, -0.004), ring(0.139, 0.049, 0.005)], 'glass')
    for z in (0.9, 2.9): p = side_(z, 0.60); K.box((0.02, 0.05, 0.22), 'black', (sx * (p[0] - 0.004), p[1], z), r=0.008)
    for i in range(5): p = side_(1.9, 0.66); K.box((0.03, 0.012, 0.36), 'steel', (sx * (p[0] - 0.003), 0.10 + i * 0.030, 1.9), rot=(0, 0, sx * -0.5), r=0.003, seg=1)
# transom: panel, door, exhausts, trim tabs
zt = 4.0; sheet([[(-HB(zt), YS(zt), zt), (0, YS(zt), zt), (HB(zt), YS(zt), zt)], [(-HC(zt) - 0.06, -0.3, zt), (0, -0.3, zt), (HC(zt) + 0.06, -0.3, zt)]], 'hull', (0, 0, 1))
sheet([[(-HC(zt) - 0.06, -0.3, zt), (0, -0.3, zt), (HC(zt) + 0.06, -0.3, zt)], [(-HC(zt), YC(zt), zt), (0, YK(zt), zt), (HC(zt), YC(zt), zt)]], 'bottom', (0, 0, 1))
K.box((0.66, 0.70, 0.012), 'black', (0.86, 0.33, 4.0), r=0.004, seg=1); K.box((0.645, 0.685, 0.03), 'hull', (0.86, 0.33, 4.0), r=0.010); K.lathe([(0.030, 0), (0.030, 0.006), (0.022, 0.010), (0.018, 0.004)], 'steel', (0.62, 0.52, 4.014), (0, 0, 1), 16)
for y in (0.12, 0.54): K.box((0.028, 0.07, 0.018), 'steel', (1.195, y, 4.012), r=0.004)
for sx in both:
    K.lathe([(0.075, 0), (0.085, 0.002), (0.085, 0.05), (0.072, 0.055), (0.066, 0.05), (0.066, 0.004)], 'steel', (sx * 0.95, -0.60, 3.99), (0, 0, 1), 20); K.box((0.5, 0.018, 0.24), 'steel', (sx * 0.86, -1.02, 4.12), rot=(0.1, 0, sx * 0.30), r=0.005)
    K.sweep([(sx * 0.86, -0.72, 4.01), (sx * 0.86, -0.96, 4.16)], 0.014, 'steel', n=8)

# ---------------------------------------------------------------- cockpit: teak sole with hatches, moulded liner with lockers, bolsters, transom bench
zc = [min(-1.2 + 0.45 * i, 3.75) for i in range(12)]; W = lambda z: HB(z) - 0.2
sheet([[(-W(z), 0, z), (0, 0, z), (W(z), 0, z)] for z in zc], 'deck', (0, 1, 0))
for sx in both:
    sheet([[(sx * (W(z) - 0.055), 0, z), (sx * (W(z) - 0.055), 0.085, z), (sx * (W(z) - 0.045), 0.098, z), (sx * W(z), 0.104, z), (sx * (W(z) + 0.012), YS(z) * 0.5, z), (sx * W(z), YS(z) - 0.004, z)] for z in zc], 'gel', (-sx, 0, 0))
    K.sweep([(sx * (W(z) - 0.012), YS(z) - 0.085, z) for z in np.linspace(-0.55, 3.35, 16)], [0.02] + [0.052] * 14 + [0.02], 'vinyl', n=10)
    for z in (-0.35, 0.62, 1.60, 2.58):      # locker doors
        x = sx * (W(z) + 0.004); K.box((0.02, 0.352, 0.792), 'black', (x, 0.325, z), r=0.004, seg=1); K.box((0.034, 0.345, 0.785), 'gel', (x, 0.325, z), r=0.012); K.lathe([(0.021, 0), (0.021, 0.004), (0.014, 0.008), (0.012, 0.003)], 'steel', (x - sx * 0.016, 0.44, z), (-sx, 0, 0), 14)
        for i in both: K.box((0.012, 0.030, 0.05), 'steel', (x - sx * 0.017, 0.165, z + i * 0.27), r=0.003, seg=1)
wt = W(3.75); sheet([[(-wt, 0, 3.75), (0, 0, 3.75), (wt, 0, 3.75)], [(-wt, YS(3.75), 3.75), (0, YS(3.75), 3.75), (wt, YS(3.75), 3.75)]], 'gel', (0, 0, -1))
K.box((1.16, 0.46, 0.30), 'gel', (-0.28, 0.36, 3.63), r=0.03, seg=3); K.box((1.10, 0.05, 0.27), 'gel', (-0.28, 0.612, 3.622), r=0.016); K.box((0.62, 0.20, 0.012), 'steel', (-0.40, 0.36, 3.480), r=0.005); K.box((0.58, 0.165, 0.014), 'glass', (-0.40, 0.36, 3.476), r=0.005)      # live well with a window
K.box((0.022, 0.012, 0.09), 'steel', (0.16, 0.36, 3.476), rot=(0, 1.571, 0), r=0.004)
for z, w, l in ((0.62, 0.92, 0.86), (2.42, 0.92, 0.70)):      # hatches in the sole
    for sx in both: K.box((0.012, 0.006, l), 'black', (sx * w / 2, 0.001, z), r=0.002, seg=1); K.box((w, 0.006, 0.012), 'black', (0, 0.001, z + sx * l / 2), r=0.002, seg=1)
    K.lathe([(0.030, 0), (0.030, 0.003), (0.024, 0.004), (0.020, 0.001)], 'steel', (0.0, 0.001, z - l / 2 + 0.09), (0, 1, 0), 16)

# ---------------------------------------------------------------- foredeck, trunk cabin, ground tackle, pulpit rail
fz = [max(-1.2 - 0.34 * i, -5.54) for i in range(14)]
camber = lambda x, z: YS(z) - 0.012 + 0.05 * (1 - (x / max(HB(z) - 0.03, 0.01)) ** 2); hs = lambda z: 1.208 * max(1 - sat((-z - 2.15) / 1.965) ** 2.4, 0) ** (1 / 2.4)      # half width of the cabin at deck height: the deck stops at its walls
fc = [z for z in np.linspace(-1.2, -3.95, 12)]; sheet([[(x * max(HB(z) - 0.03, 0.01), camber(x * max(HB(z) - 0.03, 0.01), z), z) for x in (-1, -0.75, -0.4, 0, 0.4, 0.75, 1)] for z in [-3.95] + [z for z in fz if z < -4.0]], 'gel', (0, 1, 0))
for sx in both: sheet([[(sx * x, camber(x, z), z) for x in np.linspace(HB(z) - 0.03, min(hs(z) if z > -3.94 else 0, HB(z) - 0.1), 4)] for z in fc], 'gel', (0, 1, 0))
def outline(w, zf, zs_, za, p=2.4, n=9, flat=3):      # plan of the house: straight sides, rounded nose; starboard aft -> bow -> port aft
    a = np.linspace(0, np.pi / 2, n); R = [(w, z) for z in np.linspace(za, zs_, flat, endpoint=False)] + [(w * max(np.cos(t), 0) ** (2 / p), zs_ + (zf - zs_) * np.sin(t) ** (2 / p)) for t in a]; return R + [(-x, z) for x, z in R[-2::-1]]
ring = lambda y, *o, **k: A([(x, y(x, z) if callable(y) else y, z) for x, z in outline(*o, **k)])
deckY = lambda x, z: YS(z) - 0.03
tk = lambda i, up: ring(lambda x, z: up + 0.03 * smooth(-4.9, -3.6, z) - 0.02 * abs(x) if up else deckY(x, z), 0.66 - i, -4.92 + i, -4.1, -3.5, p=2.6)
K.loft([tk(0, 0), tk(0.030, 1.20), tk(0.045, 1.235), tk(0.075, 1.25)], 'gel'); K.loft([tk(0.13, 1.2495), tk(0.14, 1.256), tk(0.15, 1.257)], 'skid')
K.box((0.54, 0.05, 0.50), 'gel', (0, 1.272, -4.42), rot=(-0.03, 0, 0), r=0.018, seg=3); K.box((0.45, 0.03, 0.41), 'glass', (0, 1.292, -4.42), rot=(-0.03, 0, 0), r=0.010)
for sx in both: K.box((0.05, 0.02, 0.05), 'steel', (sx * 0.17, 1.30, -4.18), r=0.005)
dy = lambda z: YS(z) + 0.035
K.lathe([(0.075, 0), (0.075, 0.02), (0.050, 0.03), (0.046, 0.055), (0.058, 0.085), (0.060, 0.10), (0.040, 0.115), (0.012, 0.118)], 'steel', (0, dy(-5.08), -5.08), (0, 1, 0), 20)
K.sweep(curve([(0.02, dy(-5.1) + 0.05, -5.13), (0.01, dy(-5.3) + 0.035, -5.3), (0, YS(-5.6) + 0.075, -5.55)], 6), 0.012, 'steel', n=6)
for sx in both: K.box((0.016, 0.10, 0.42), 'steel', (sx * 0.045, YS(-5.6) + 0.055, -5.62), r=0.006)
K.lathe([(0.030, -0.04), (0.022, 0), (0.030, 0.04)], 'black', (0, YS(-5.6) + 0.045, -5.78), (1, 0, 0), 14)
K.sweep(curve([(0, YS(-5.6) + 0.085, -5.45), (0, YS(-5.6) + 0.085, -5.78), (0, YS(-5.6) - 0.02, -5.90), (0, YS(-5.6) - 0.19, -5.86)], 5), [0.016] * 11 + [0.014, 0.013, 0.012, 0.011, 0.010], 'alu', n=8)
for sx in both: K.loft([A([(0, yb, zb), (sx * wd, yb + 0.02, zb + 0.02), (sx * wd * 0.9, yb + 0.03, zb + 0.035), (0, yb + 0.012, zb + 0.02)]) for yb, zb, wd in ((YS(-5.6) - 0.02, -5.885, 0.03), (YS(-5.6) - 0.12, -5.86, 0.12), (YS(-5.6) - 0.25, -5.77, 0.06), (YS(-5.6) - 0.31, -5.72, 0.008))], 'alu')
rail = lambda z, h: (max(HB(z) - 0.10, 0.045), YS(z) + 0.045 + h, z)
hr = lambda z: 0.60 * float(smooth(-2.05, -2.9, z)) + 0.02
top = [rail(z, hr(z)) for z in np.linspace(-2.05, -5.42, 18)]; nose = [(x * 0.20, top[-1][1] + 0.004, -5.42 - 0.20 * math.cos(x * 1.5)) for x in np.linspace(1, -1, 7)]
K.sweep(top[:-1] + nose + [(-x, y, z) for x, y, z in top[-2::-1]], 0.0145, 'steel', n=8)
mid = [rail(z, hr(z) * 0.5) for z in np.linspace(-2.9, -5.40, 10)]
for sx in both:
    K.sweep([(x * sx, y, z) for x, y, z in mid], 0.007, 'steel', n=6)
    for z in (-2.9, -3.7, -4.5, -5.25): a, b = A(rail(z, 0)), A(rail(z, hr(z))); K.sweep([a * (sx, 1, 1), b * (sx, 1, 1)], 0.0115, 'steel', n=8); K.lathe([(0.032, 0), (0.032, 0.006), (0.016, 0.014)], 'steel', a * (sx, 1, 1), (0, 1, 0), 12)
    # cleats on the foredeck and by the transom
    for x, y, z in ((HB(-4.75) - 0.1, YS(-4.75) + 0.045, -4.75), (1.12, YS(3.86) + 0.045, 3.875)):
        d = (0, 0, 1) if z < 0 else (1, 0, 0); e = A(d) * 0.05; K.sweep([A((sx * x, y + 0.044, z)) + A(d) * t for t in (-0.098, -0.085, -0.04, 0.04, 0.085, 0.098)], [0.005, 0.0095, 0.0115, 0.0115, 0.0095, 0.005], 'steel', n=8)
        for s in both: K.lathe([(0.017, 0), (0.0115, 0.012), (0.0105, 0.04)], 'steel', A((sx * x, y, z)) + e * s * 0.8, (0, 1, 0), 10)
    for z in (0.95, 2.25): hy = YS(z) + 0.047; K.lathe([(0.044, 0), (0.044, 0.004), (0.036, 0.008), (0.028, 0.005), (0.027, -0.03)], 'steel', (sx * (HB(z) - 0.1), hy, z), (0, 1, 0), 20); K.lathe([(0.028, 0), (0.028, 0.002)], 'black', (sx * (HB(z) - 0.1), hy - 0.012, z), (0, 1, 0), 14)

# ---------------------------------------------------------------- house: raked, wrapped in dark glass between a belt and a brow
ZA = -1.2; hw = lambda y: 1.215 - (y - 0.8) * 0.07; zn = lambda y: -4.12 + (y - 1.0) * 0.58
hr_ = lambda y, i=0.0, yy=None: ring(yy if yy is not None else y, hw(y) - i, zn(y) + i, -2.15, ZA)
def open_aft(ob):      # the rings close on themselves: take away the faces that would wall up the door
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.co.z > ZA - 0.03 for v in f.verts)], context='FACES'); bm.to_mesh(ob.data); bm.free()
open_aft(K.loft([hr_(1.0, 0, lambda x, z: YS(z) - 0.04), hr_(1.0, -0.004, lambda x, z: YS(z) + 0.02), hr_(1.20), hr_(1.46), hr_(1.475, -0.014), hr_(1.495, -0.014), hr_(1.51, 0.012)], 'gel', cap=False))
open_aft(K.loft([hr_(1.505, 0.022), hr_(1.72, 0.022), hr_(1.945, 0.022)], 'window', cap=False))
open_aft(K.loft([hr_(1.93, 0.012), hr_(1.94, -0.006), hr_(2.09, -0.006)], 'gel', cap=False))
lo, up = hr_(1.50, 0.010), hr_(1.94, 0.010); n = len(lo)
for j in (1, 3, 6, 8): 
    for k in {j, n - 1 - j}: K.sweep([lo[k], (lo[k] + up[k]) / 2, up[k]], 0.020 if j < 5 else 0.016, 'gel', n=6)
for sx in both:      # wipers, grab rails along the house, vents
    a = hr_(1.51, 0.002)[n // 2 - sx * 2]; b = hr_(1.80, 0.004)[n // 2 - sx * 1]; K.sweep([a, (a + b) / 2 + (0, 0, -0.012), b], [0.007, 0.005, 0.004], 'black', n=6)
    P = [(sx * (hw(2.02) + 0.045), 2.0, z) for z in np.linspace(-1.5, -2.6, 6)]; K.sweep([(sx * hw(2.0), 2.0, -1.47)] + P + [(sx * hw(2.0), 2.0, -2.63)], 0.011, 'steel', n=8)
    for i in range(4): K.box((0.016, 0.014, 0.30), 'gel', (sx * (hw(1.2) + 0.004), 1.16 + i * 0.034, -1.72), rot=(0, 0, sx * 0.5), r=0.004, seg=1)
# bulkhead: door, side window, frames
def wall(holes, z, m):      # the bulkhead as one skin with openings: wide below the rail, as wide as the house above it
    xs = sorted({-1.36, -1.23, 1.23, 1.36, *[h for q in holes for h in q[:2]]}); ys = sorted({0.0, 0.80, 2.07, *[h for q in holes for h in q[2:]]})
    for zz, o in ((z + 0.045, 1), (z - 0.045, -1)):
        V, F, ix = [], [], {}
        def v(x, y): return ix.setdefault((x, y), len(ix))
        for x0, x1 in zip(xs, xs[1:]):
            for y0, y1 in zip(ys, ys[1:]):
                cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
                if (cy > 0.8 and abs(cx) > 1.23) or any(a < cx < b and c < cy < d for a, b, c, d in holes): continue
                F.append([v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)])
        ob = K.mesh([(x, y, zz) for x, y in ix], F, m); me = ob.data
        if sum(p.normal.z * p.area for p in me.polygons) * o < 0: me.flip_normals()
    for a, b, c, d in holes: K.loft([A([(a, c, q), (b, c, q), (b, d, q), (a, d, q)]) for q in (z - 0.045, z + 0.045)], m, cap=False)
    for sx in both: K.box((0.03, 0.82, 0.09), m, (sx * 1.35, 0.41, z), r=0.008); K.box((0.03, 1.28, 0.09), m, (sx * 1.222, 1.43, z), r=0.008); K.box((0.15, 0.03, 0.09), m, (sx * 1.29, 0.80, z), r=0.008)
wall([(-0.43, 0.19, 0.10, 1.70), (0.33, 1.19, 1.51, 1.87)], ZA, 'gel')
def frame(cx, cy, w, h, z, m, t=0.022, d=0.022):
    for s in both: K.box((t, h + t * 2, d), m, (cx + s * (w + t) / 2, cy, z), r=0.006); K.box((w, t, d), m, (cx, cy + s * (h + t) / 2, z), r=0.006)
K.box((0.62, 1.60, 0.012), 'window', (-0.12, 0.90, -1.158), r=0.008); frame(-0.12, 0.90, 0.62, 1.60, -1.150, 'gel', 0.035, 0.034); K.box((0.028, 1.60, 0.03), 'alu', (-0.12, 0.90, -1.147), r=0.006)
K.box((0.80, 0.030, 0.10), 'gel', (-0.12, 0.05, -1.13), r=0.010); K.sweep(curve([(-0.35, 1.05, -1.142), (-0.35, 1.03, -1.10), (-0.35, 0.80, -1.10), (-0.35, 0.78, -1.142)], 4), 0.010, 'steel', n=8)
K.box((0.86, 0.36, 0.012), 'window', (0.76, 1.69, -1.158), r=0.008); frame(0.76, 1.69, 0.86, 0.36, -1.150, 'gel', 0.028, 0.03)
K.box((0.42, 0.30, 0.02), 'gel', (-0.86, 1.80, -1.152), r=0.008); K.box((0.36, 0.24, 0.02), 'black', (-0.86, 1.80, -1.146), r=0.008)      # chart lamp panel / speaker

# ---------------------------------------------------------------- the cabin behind the glass: sole, liner, settee with a table to port, galley to starboard, steps down forward
cw = lambda z: min(hs(z), HB(z) - 0.10) - 0.01; zi = list(np.linspace(-1.24, -3.42, 9)); fw_ = lambda z: min(cw(z), HB(z) - 0.32)
sheet([[(x * fw_(z), 0.06, z) for x in (-1, 0, 1)] for z in zi], 'deck', (0, 1, 0))
for sx in both: sheet([[(sx * fw_(z), 0.06, z), (sx * (fw_(z) + 0.02), 0.45, z), (sx * cw(z), camber(cw(z), z), z)] for z in zi], 'gel', (-sx, 0, 0))
z = zi[-1]; sheet([[(x * cw(z), y, z) for x in (-1, -0.3, 0.3, 1)] for y in (0.06, 0.8, 1.50)], 'gel', (0, 0, 1)); K.box((0.62, 1.12, 0.02), 'deck', (0.05, 0.62, z + 0.012), r=0.006); K.box((0.52, 1.02, 0.02), 'vinyl', (0.05, 0.62, z + 0.020), r=0.010); K.box((0.62, 0.05, 0.03), 'deck', (-0.62, 1.10, z + 0.02), r=0.006); K.box((0.30, 0.22, 0.012), 'stripe', (-0.62, 1.28, z + 0.012), r=0.004); K.lathe([(0.018, 0), (0.018, 0.02), (0.010, 0.03)], 'steel', (0.27, 0.55, z + 0.02), (0, 0, 1), 10)
K.box((0.50, 0.34, 1.62), 'gel', (-0.80, 0.23, -2.22), r=0.02); K.box((0.40, 0.34, 0.46), 'gel', (-0.38, 0.23, -2.82), r=0.02)
for zz in (-1.70, -2.24, -2.78): K.box((0.50, 0.11, 0.52), 'vinyl', (-0.79, 0.455, zz), r=0.035, seg=3); K.box((0.11, 0.38, 0.52), 'vinyl', (-0.99 + 0.10 * sat((-zz - 2.3) / 0.6), 0.70, zz), rot=(0, 0, 0.12), r=0.035, seg=3)
K.box((0.36, 0.11, 0.44), 'vinyl', (-0.37, 0.455, -2.82), r=0.035, seg=3); K.box((0.24, 0.24, 0.08), 'stripe', (-0.82, 0.63, -1.62), rot=(-0.35, 0.5, 0), r=0.035, seg=3); K.box((0.24, 0.24, 0.08), 'stripe', (-0.80, 0.63, -2.86), rot=(-0.3, -0.5, 0), r=0.035, seg=3)
K.box((0.50, 0.030, 0.74), 'deck', (-0.29, 0.74, -2.16), r=0.012); K.lathe([(0.10, 0), (0.10, 0.012), (0.034, 0.03), (0.030, 0.62), (0.06, 0.665)], 'steel', (-0.29, 0.065, -2.16), (0, 1, 0), 14)
K.box((0.52, 0.80, 1.46), 'gel', (0.80, 0.46, -2.32), r=0.012); K.box((0.56, 0.035, 1.50), 'black', (0.80, 0.878, -2.32), r=0.010); K.box((0.34, 0.012, 0.40), 'steel', (0.80, 0.892, -1.98), r=0.004); K.box((0.28, 0.010, 0.34), 'black', (0.80, 0.896, -1.98), r=0.004); K.sweep(curve([(0.98, 0.89, -1.98), (0.98, 1.10, -1.98), (0.86, 1.14, -1.98), (0.82, 1.06, -1.98)], 5), 0.011, 'steel', n=8)
for zz in (-1.84, -2.32, -2.80): K.box((0.014, 0.62, 0.45), 'deck', (0.536, 0.46, zz), r=0.006); K.box((0.018, 0.016, 0.12), 'steel', (0.524, 0.70, zz), r=0.004)
for zz in (-2.52, -2.80): K.lathe([(0.085, 0), (0.085, 0.008), (0.05, 0.010)], 'steel', (0.80, 0.896, zz), (0, 1, 0), 18)
K.lathe([(0.028, 0), (0.034, 0.05), (0.036, 0.085)], 'port', (-0.20, 0.755, -2.00), (0, 1, 0), 14); K.box((0.26, 0.004, 0.36), 'vinyl', (-0.30, 0.758, -2.30), rot=(0, 0.25, 0), r=0.001, seg=1)      # a mug and the chart on the table
for zz in (-1.75, -2.75): K.lathe([(0.10, 0), (0.10, 0.012), (0.080, 0.022)], 'gold', (0, 2.060, zz), (0, -1, 0), 20); K.lathe([(0.078, 0.018), (0.05, 0.034), (0.002, 0.038)], 'lamp', (0, 2.060, zz), (0, -1, 0), 18)

# ---------------------------------------------------------------- one roof over house and helm, with a crown and rounded edges
def roof(i, y, crown=0.0, sc=1.0):
    R = []
    for z in np.linspace(0.93, -1.9, 8): R.append((mix(1.42, 1.235, float(smooth(-0.5, -1.9, z))) - i, z))
    for t in np.linspace(0, np.pi / 2, 10)[1:]: R.append(((1.235 - i) * max(np.cos(t), 0) ** (2 / 2.4), -1.9 + (-3.66 + i + 1.9) * np.sin(t) ** (2 / 2.4)))
    R = [(1.0 - i, 1.08 - i), (1.32 - i, 1.055 - i)] + R; R = R + [(-x, z) for x, z in R[-2::-1]]; c = -1.2
    return A([(x * sc, y + crown * (1 - (x * sc / 1.42) ** 2), c + (z - c) * sc) for x, z in R])
K.loft([roof(0.10, 2.062, 0, 0.02), roof(0.10, 2.062, 0, 0.4), roof(0.10, 2.062, 0, 0.75), roof(0.10, 2.062), roof(0.02, 2.066), roof(0, 2.085), roof(0, 2.118), roof(0.02, 2.140), roof(0.06, 2.146), roof(0, 2.146, 0.024, 0.90)], 'gel', cap=False)
K.loft([roof(0, 2.146, 0.024, 0.90), roof(0, 2.149, 0.024, 0.895), roof(0, 2.149, 0.024, 0.6), roof(0, 2.149, 0.024, 0.3), roof(0, 2.149, 0.024, 0.02)], 'skid', cap=False)
for x, z in ((-0.7, 0.45), (0.7, 0.45), (0, -0.35)): K.lathe([(0.055, 0), (0.055, 0.006), (0.040, 0.012)], 'steel', (x, 2.063, z), (0, -1, 0), 18); K.lathe([(0.040, 0.010), (0.036, 0.013), (0.002, 0.014)], 'lamp', (x, 2.063, z), (0, -1, 0), 16)
for sx in both:
    for z0, z1, z2, r in ((0.90, 1.00, 1.05, 0.024), (0.15, 0.30, 0.42, 0.020)): K.sweep(curve([(sx * 1.31, 2.075, z0), (sx * 1.36, 1.55, z1), (sx * 1.44, YS(z2) + 0.04, z2)], 5), r, 'steel', n=10); K.lathe([(0.052, 0), (0.052, 0.006), (0.030, 0.014)], 'steel', (sx * 1.44, YS(z2) + 0.045, z2), (0, 1, 0), 16)
    K.sweep([(sx * 1.372, 1.42, 0.31), (sx * 1.372, 1.42, 1.01)], 0.012, 'steel', n=8); K.sweep([(sx * 1.34, 1.75, 0.27), (sx * 1.38, 1.36, 1.02)], 0.010, 'steel', n=8)
    # outriggers with their spreaders, whips, side lights
    base = A((sx * 1.36, 2.17, -0.5)); tip_ = A((sx * 3.05, 5.2, 1.0)); D = tip_ - base; K.sweep([base + D * t for t in (0, 0.2, 0.5, 0.8, 1)], [0.018, 0.016, 0.013, 0.009, 0.005], 'alu', n=7); K.box((0.09, 0.09, 0.14), 'steel', base - (0, 0.015, 0), r=0.015)
    for t in (0.33, 0.62): q = base + D * t; K.sweep([q, q + (sx * 0.05, 0.14, -0.10)], 0.006, 'steel', n=5)
    K.sweep([base + (0, 0.05, 0), base + D * 0.33 + (sx * 0.05, 0.14, -0.10), base + D * 0.62 + (sx * 0.05, 0.14, -0.10), tip_], 0.0028, 'alu', n=4)
    K.lathe([(0.024, 0), (0.024, 0.05), (0.013, 0.07), (0.008, 0.5), (0.0045, 2.6)], 'gel', (sx * 0.92, 2.15, -1.05), (sx * 0.03, 1, 0.06), 8); K.box((0.03, 0.06, 0.12), 'black', (sx * 1.225, 1.99, -2.95), rot=(0, sx * 0.42, 0), r=0.008); K.box((0.02, 0.042, 0.09), 'starboard' if sx > 0 else 'port', (sx * 1.236, 1.99, -2.955), rot=(0, sx * 0.42, 0), r=0.008)
# radar on a short mast, horn, searchlight, rocket launchers with the spare rods
K.loft([ring(y, w, -0.95 - l, -0.95, -0.95 + l, p=2, n=6, flat=2) for y, w, l in ((2.155, 0.13, 0.17), (2.20, 0.11, 0.14), (2.30, 0.09, 0.11))], 'gel'); K.lathe([(0.10, 0), (0.24, 0.012), (0.305, 0.05), (0.31, 0.10), (0.290, 0.16), (0.22, 0.20), (0.02, 0.215)], 'gel', (0, 2.29, -0.95), (0, 1, 0), 28); K.lathe([(0.311, 0.066), (0.314, 0.070), (0.314, 0.080), (0.311, 0.084)], 'stripe', (0, 2.29, -0.95), (0, 1, 0), 28)
K.lathe([(0.012, 0), (0.012, 0.32), (0.024, 0.33), (0.024, 0.40), (0.012, 0.41)], 'steel', (0.0, 2.48, -0.95), (0, 1, 0), 10); K.lathe([(0.0225, 0.335), (0.0225, 0.395)], 'lamp', (0.0, 2.482, -0.95), (0, 1, 0), 10)
K.lathe([(0.022, 0), (0.020, 0.10), (0.030, 0.17), (0.055, 0.22), (0.050, 0.215), (0.020, 0.15)], 'steel', (0.45, 2.21, -2.35), (0, 0, -1), 16); K.lathe([(0.02, 0), (0.05, 0.02), (0.085, 0.09), (0.09, 0.13), (0.08, 0.135)], 'steel', (-0.45, 2.27, -2.75), (0, 0, -1), 18); K.lathe([(0.082, 0), (0.05, 0.012), (0.002, 0.016)], 'lamp', (-0.45, 2.27, -2.875), (0, 0, -1), 16); K.sweep([(-0.45, 2.15, -2.82), (-0.45, 2.24, -2.82)], 0.016, 'steel', n=8)
RX = A((0, math.cos(0.42), math.sin(0.42)))
K.sweep([(-1.12, 2.19, 0.985), (1.12, 2.19, 0.985)], 0.012, 'steel', n=8); K.sweep([(-1.12, 2.33, 1.05), (1.12, 2.33, 1.05)], 0.012, 'steel', n=8)
for i in range(5):
    x = -1.0 + i * 0.5; o = A((x, 2.12, 0.94)); K.lathe([(0.030, 0), (0.030, 0.27), (0.037, 0.29), (0.033, 0.292), (0.026, 0.27), (0.026, 0.02)], 'steel', o, RX, 14)
    if i in (1, 2, 4):
        K.lathe([(0.017, 0.02), (0.017, 0.42), (0.0145, 0.44), (0.0145, 0.50), (0.0160, 0.52), (0.0155, 0.66), (0.0110, 0.68)], 'black', o, RX, 10); K.lathe([(0.0108, 0.68), (0.008, 1.2), (0.0035, 2.15)], 'black', o, RX, 7); r = o + RX * 0.50 + (0, -0.02, 0.05); K.lathe([(0.012, -0.045), (0.043, -0.043), (0.043, -0.032), (0.030, -0.028), (0.030, 0.028), (0.043, 0.032), (0.043, 0.043), (0.012, 0.045)], 'gold', r, (1, 0, 0), 18); K.sweep([r + (0.05, 0, 0), r + (0.056, 0.03, 0.02)], 0.005, 'steel', n=6)
        for t in (0.95, 1.30, 1.62, 1.90, 2.12): K.lathe([(0.013 - t * 0.004, -0.0012), (0.0145 - t * 0.004, 0), (0.013 - t * 0.004, 0.0012)], 'steel', o + RX * t + (0, -0.006, 0.014), RX, 8)

# ---------------------------------------------------------------- helm: console, instrument panel (its face is drawn by the game), compass, levers, seat
def slab(x0, x1, prof, m):      # a side profile (z, y) pushed across from x0 to x1, corners eased
    w = x1 - x0; e = min(0.018, w * 0.2); P = A(prof); c = P.mean(0); K.loft([A([(x, y, z) for z, y in c + (P - c) * k]) for x, k in ((x0, 0.955), (x0 + e * 0.35, 0.985), (x0 + e, 1), (x1 - e, 1), (x1 - e * 0.35, 0.985), (x1, 0.955))], m)
slab(0.26, 1.26, [(-1.17, 0.70), (-1.17, 1.335), (-1.09, 1.345), (-1.035, 1.315), (-0.905, 1.050), (-0.885, 1.000), (-0.905, 0.950), (-1.04, 0.760), (-1.10, 0.70)], 'gel')
K.box((0.92, 0.74, 0.15), 'gel', (0.76, 0.40, -1.10), r=0.02); K.box((0.36, 0.52, 0.02), 'black', (0.55, 0.40, -1.022), r=0.004, seg=1); K.box((0.345, 0.505, 0.026), 'gel', (0.55, 0.40, -1.020), r=0.010); K.lathe([(0.021, 0), (0.021, 0.004), (0.014, 0.008), (0.012, 0.003)], 'steel', (0.68, 0.46, -1.008), (0, 0, 1), 14)      # the locker under the console
q = A((0, 0.440, 0.898)); q /= np.linalg.norm(q); RT = (-1.115, 0, 0)      # the slope of the panel
K.box((0.60, 0.022, 0.215), 'black', A((0.62, 1.182, -0.970)) + q * 0.004, rot=(1.115, 0, 0), r=0.008)
K.lathe([(0.070, 0), (0.072, 0.012), (0.062, 0.025), (0.056, 0.030)], 'black', (0.92, 1.335, -1.09), (0, 1, 0), 20); K.lathe([(0.056, 0.026), (0.054, 0.045), (0.040, 0.066), (0.020, 0.077), (0.002, 0.080)], 'glass', (0.92, 1.335, -1.09), (0, 1, 0), 18)
K.lathe([(0.035, -0.02), (0.035, 0.01), (0.022, 0.03), (0.020, 0.06)], 'black', A((0.92, 1.1, -0.79)) - (0, 0.046, 0.085), (0, 0.479, 0.878), 14)
K.box((0.11, 0.05, 0.16), 'black', (1.185, 1.125, -0.935), rot=(0.46, 0, 0), r=0.016)
for x, t in ((1.16, 0.42), (1.21, 0.28)): a = A((x, 1.14, -0.93)); d = A((0, math.cos(t), math.sin(t))); K.sweep([a, a + d * 0.12], 0.0075, 'steel', n=8); K.lathe([(0.004, -0.024), (0.016, -0.018), (0.018, 0), (0.016, 0.018), (0.004, 0.024)], 'black', a + d * 0.132, (1, 0, 0), 12)
for lx in (0.66, 1.16): K.sweep(curve([(lx, 0.0, 0.20), (lx, 0.45, 0.14), (lx, 0.90, 0.12)], 4), 0.020, 'steel', n=10); K.lathe([(0.05, 0), (0.05, 0.006), (0.026, 0.016)], 'steel', (lx, 0, 0.20), (0, 1, 0), 14); K.sweep([(lx, 0.02, -0.10), (lx, 0.28, -0.06), (lx, 0.45, 0.14)], 0.013, 'steel', n=8)
K.sweep([(0.66, 0.27, -0.062), (1.16, 0.27, -0.062)], 0.015, 'steel', n=8); K.box((0.62, 0.115, 0.30), 'vinyl', (0.91, 0.955, 0.13), r=0.040, seg=3); K.box((0.60, 0.05, 0.28), 'gel', (0.91, 0.890, 0.13), r=0.012)
K.sweep(curve([(0.62, 0.90, 0.26), (0.63, 1.15, 0.31), (0.91, 1.19, 0.32), (1.19, 1.15, 0.31), (1.20, 0.90, 0.26)], 5), 0.014, 'steel', n=8); K.box((0.46, 0.13, 0.055), 'vinyl', (0.91, 1.145, 0.31), rot=(0.12, 0, 0), r=0.024, seg=3)

# ---------------------------------------------------------------- stowage: two tanks in a rack, the cooler
for tx in (-1.02, -0.8):
    K.lathe([(0.060, 0.045), (0.092, 0.055), (0.0925, 0.52), (0.088, 0.575), (0.070, 0.625), (0.040, 0.650), (0.030, 0.655)], 'tank', (tx, 0, -0.98), (0, 1, 0), 22); K.lathe([(0.097, 0.0), (0.097, 0.085), (0.092, 0.09)], 'black', (tx, 0, -0.98), (0, 1, 0), 22)
    K.lathe([(0.022, 0.645), (0.022, 0.69), (0.030, 0.695), (0.030, 0.735), (0.022, 0.74)], 'steel', (tx, 0, -0.98), (0, 1, 0), 12); K.lathe([(0.010, 0), (0.010, 0.035), (0.020, 0.037), (0.020, 0.058), (0.014, 0.060)], 'black', (tx + 0.022, 0.715, -0.98), (1, 0, 0), 12); K.lathe([(0.0945, 0.40), (0.0955, 0.402), (0.0955, 0.438), (0.0945, 0.44)], 'black', (tx, 0, -0.98), (0, 1, 0), 22)
K.box((0.50, 0.05, 0.03), 'black', (-0.91, 0.30, -0.868), r=0.010); K.box((0.52, 0.05, 0.27), 'black', (-0.91, 0.022, -0.985), r=0.010)
K.box((0.46, 0.33, 0.82), 'vinyl', (1.03, 0.185, 1.2), r=0.035, seg=3); K.box((0.49, 0.095, 0.86), 'vinyl', (1.03, 0.400, 1.2), r=0.030, seg=3); K.box((0.465, 0.012, 0.825), 'black', (1.03, 0.350, 1.2), r=0.004, seg=1)
for z in (0.95, 1.45): K.box((0.022, 0.095, 0.045), 'black', (0.790, 0.365, z), r=0.007)
for z in (0.80, 1.60): K.box((0.10, 0.025, 0.05), 'black', (1.03, 0.012, z), r=0.005, seg=1)
K.sweep(curve([(1.03, 0.30, 0.785), (1.03, 0.31, 0.755), (1.03, 0.22, 0.735), (1.03, 0.12, 0.765)], 4), 0.011, 'black', n=6)

# ---------------------------------------------------------------- under the stern: platform, ladder, shafts, props, rudders
K.box((2.30, 0.05, 0.58), 'deck', (0, -0.44, 4.31), r=0.012); K.sweep([(-1.16, -0.45, 4.03), (-1.16, -0.45, 4.57), (-1.12, -0.45, 4.61), (1.12, -0.45, 4.61), (1.16, -0.45, 4.57), (1.16, -0.45, 4.03)], 0.028, 'gel', n=8)
for sx in both: K.sweep([(sx * 0.75, -0.47, 4.45), (sx * 0.75, -0.80, 4.02)], 0.018, 'steel', n=8)
for lx in (-0.24, 0.24): K.sweep(curve([(lx, -0.18, 4.50), (lx, -0.20, 4.60), (lx, -0.60, 4.655), (lx, -1.72, 4.655)], 4), 0.016, 'steel', n=8)
for i in range(4): K.box((0.47, 0.022, 0.055), 'steel', (0, -0.72 - i * 0.3, 4.655), r=0.007, seg=1)
for sx in both:
    c = A((sx * 0.55, -1.325, 3.22)); ax_ = A((0, -0.15, 0.989)); K.lathe([(0.019, -1.4), (0.019, 0.0)], 'steel', c, ax_, 8); K.sweep([(sx * 0.55, -0.92, 2.72), c - ax_ * 0.28], 0.022, 'steel', n=8, flat=1.8); K.lathe([(0.030, -0.33), (0.034, -0.31), (0.034, -0.23), (0.030, -0.21)], 'steel', c, ax_, 12)
    K.lathe([(0.032, -0.055), (0.043, -0.03), (0.043, 0.03), (0.030, 0.07), (0.004, 0.115)], 'gold', c, ax_, 14)
    for b in range(4):
        th = b * math.pi / 2; e1 = A((math.cos(th), math.sin(th), 0)); e2 = np.cross(ax_, e1); R = []
        for t in np.linspace(0, 1, 7):
            r = 0.035 + 0.165 * t; ch = 0.085 * (0.55 + 1.5 * t * (1.25 - t)) * (1 if t < 0.95 else 0.35); pitch = mix(1.05, 0.38, t) * sx; f = e2 * math.cos(pitch) + ax_ * math.sin(pitch); nn = np.cross(e1, f); m = c + e1 * r + e2 * (0.02 * t * t)
            R.append(A([m - f * ch, m + nn * 0.006 * (1.2 - t), m + f * ch, m - nn * 0.006 * (1.2 - t)]))
        K.loft(R, 'gold')
    K.loft([A([(sx * 0.55 + x * k, y, z0 + z * l) for x, z in ((0, -0.5), (0.018, -0.2), (0.012, 0.2), (0, 0.5), (-0.012, 0.2), (-0.018, -0.2))]) for y, z0, l, k in ((-1.02, 3.62, 0.24, 1), (-1.30, 3.63, 0.27, 1), (-1.56, 3.65, 0.22, 0.7))], 'steel')

# ---------------------------------------------------------------- second UVs + contact shadows, then one part per material
ob = K.join('boat'); print('TRIS', sum(len(p.vertices) - 2 for p in ob.data.polygons), flush=True)
me = ob.data; ob.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'X'); bpy.context.view_layer.update(); only(ob); bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
names = [m.name.split('.')[0] for m in me.materials]
me.uv_layers.new(name='AO'); me.uv_layers.active = me.uv_layers['AO']; unwrap(ob, 0.0022, 66)
u0 = me.uv_layers.new(name='M'); co = coords(me); vi = np.empty(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', vi); C = co[vi]; N = np.empty(len(me.polygons) * 3); me.polygons.foreach_get('normal', N); N = np.abs(N.reshape(-1, 3)); cnt = np.empty(len(me.polygons), np.int64); me.polygons.foreach_get('loop_total', cnt); D = np.repeat(N.argmax(1), cnt)
U = np.where((D == 2)[:, None], C[:, [0, 1]], np.where((D == 0)[:, None], C[:, [1, 2]], C[:, [0, 2]])); u0.data.foreach_set('uv', U.ravel())      # metres, by the dominant axis
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 110; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = 0.45
SIZE = 1024; im = bpy.data.images.new('ao', SIZE, SIZE); im.colorspace_settings.name = 'Non-Color'
for i in range(len(me.materials)):
    m = bpy.data.materials.new('b'); m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; uvn = m.node_tree.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'AO'; m.node_tree.links.new(uvn.outputs[0], t.inputs[0]); m.node_tree.nodes.active = t; me.materials[i] = m
me.uv_layers.active = me.uv_layers['AO']; me.uv_layers['AO'].active_render = True; only(ob); t0 = time.time(); bpy.ops.object.bake(type='AO', margin=4)
s = sc.render.image_settings; s.file_format = 'WEBP'; s.quality = 70; s.color_mode = 'RGB'; sc.view_settings.view_transform = 'Raw'; path = os.path.join(OUT, 'boat_ao.webp'); im.save_render(path, scene=sc); print('AO', os.path.getsize(path), round(time.time() - t0), 's', flush=True)
if '--preview' in sys.argv:
    COL = dict(gel=0xEFEEE8, hull=0xF3F2EE, bottom=0x16324E, stripe=0x12305A, glass=0x0A0E12, window=0x31424A, steel=0xB9C0C6, black=0x15171A, rubber=0x151515, vinyl=0xE6E0D2, deck=0xB08C62, skid=0xD5D6D2, alu=0xA7ADB2, gold=0xC79A3C, tank=0xD8B21E, lamp=0xFFF3C8, port=0xD02020, starboard=0x20B050)
    pv = ob.copy(); pv.data = me.copy(); sc.collection.objects.link(pv); ob.hide_render = True; pv.data.materials.clear()
    for nme in names: m = bpy.data.materials.new(nme); m.diffuse_color = tuple(lin(COL[nme])) + (1,); pv.data.materials.append(m)
    sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_cavity = True; sh.cavity_type = 'BOTH'; sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 38; sc.render.resolution_x, sc.render.resolution_y = 1000, 600
    for i, (p, t) in enumerate((((7.5, 8.0, 3.6), (0, 0.6, 0.6)), ((-6.5, -8.0, 4.2), (0, -0.4, 0.5)), ((-0.35, -3.3, 1.9), (0.25, 1.2, 1.0)), ((6.0, -6.5, -2.6), (0, -1.0, -0.4)))):
        cam.location = p; cam.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.render.image_settings.file_format = 'JPEG'; sc.render.filepath = f'{sys.argv[-1]}{i}.jpg'; bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(pv)
me.uv_layers.active = me.uv_layers['M']; mi = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', mi); parts = []
for nme in dict.fromkeys(names):
    ids = [i for i, x in enumerate(names) if x == nme]; keep = np.isin(mi, ids); c = ob.copy(); c.data = me.copy(); sc.collection.objects.link(c); bm = bmesh.new(); bm.from_mesh(c.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f, k in zip(bm.faces, keep) if not k], context='FACES'); bm.to_mesh(c.data); bm.free(); parts.append(part(c, nme, uv1='AO'))
write('boat', dict(variants=dict(boat=dict(parts=parts, mats=[dict(name='boat', diff=None, nor=None, orm='data:image/webp;base64,' + base64.b64encode(open(path, 'rb').read()).decode(), metal=False)]))))
