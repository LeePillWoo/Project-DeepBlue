# The rival's race boat (own model, no outside source). Dev-time only:  blender -b --factory-startup --python tools/blender/racer.py
# Game axes: +x starboard, +y up, +z aft; the waterline is y=0, the cockpit sole y=0.10. The driver stands at x=-0.36, z=0.95.
import bpy, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boatkit import *
bpy.ops.wm.read_factory_settings(use_empty=True)
K = Kit(); both = (-1, 1)
BOW, STERN = -5.3, 3.7
HB = lambda z: 1.24 * (1 - sat((-z - 0.2) / 5.1) ** 2.5) * (1 - 0.06 * sat((z - 1) / 2.7))
YS = lambda z: 0.66 + 0.20 * sat((-z + 0.5) / 5.8) ** 1.6
YC = lambda z: -0.10 + 0.78 * sat((-z - 1.6) / 3.7) ** 2.1
HC = lambda z: HB(z) * 0.90
YK = lambda z: -0.62 + 1.42 * sat((-z - 2.0) / 3.3) ** 2.3
zs = [max(STERN - 0.36 * i, BOW) for i in range(26)]
side = lambda z, s: (mix(HC(z), HB(z), s ** mix(0.8, 1.6, float(smooth(-1.0, -4.6, z)))), mix(YC(z), YS(z), s), z)
# ---------------------------------------------------------------- hull: deep-V bottom with strakes; red topsides cut by a white flash that rises to the bow
f0 = lambda z: 0.10 + 0.38 * sat((3.7 - z) / 9.0) ** 1.4; f1 = lambda z: f0(z) + 0.22 * (0.25 + 0.75 * sat((3.7 - z) / 5)) * (1 - 0.55 * sat((-z - 2) / 3.3)); f2 = lambda z: f1(z) + 0.055
for sx in both:
    X = lambda p: (p[0] * sx, p[1], p[2])
    sheet(K, [[X((0, YK(z), z)), X((HC(z) * 0.5, mix(YK(z), YC(z), 0.5) - 0.03 * HC(z), z)), X((HC(z), YC(z), z))] for z in zs], 'dark', (sx, -1.5, 0))
    for a, b, m, k in ((lambda z: 0, f0, 'red', 2), (f0, f1, 'white', 2), (f1, f2, 'dark', 1), (f2, lambda z: 1, 'red', 3)): sheet(K, [[X(side(z, mix(a(z), b(z), i / k))) for i in range(k + 1)] for z in zs], m, (sx, 0, 0))
    K.sweep([X((HC(z) + 0.014, YC(z) - 0.004, z)) for z in zs if z > -4.6], [0.034 * float(smooth(-4.65, -3.2, z)) + 0.004 for z in zs if z > -4.6], 'dark', n=6, flat=0.5)
    for f, z1 in ((0.36, -3.9), (0.68, -3.3)): Z = [z for z in zs if z > z1]; K.sweep([X((HC(z) * f, mix(YK(z), YC(z), f) - 0.03 * HC(z) * (1 - abs(2 * f - 1)) - 0.008, z)) for z in Z], [0.028 * float(smooth(z1, z1 + 1.2, z)) + 0.003 for z in Z], 'dark', n=5, flat=0.8)
    K.sweep([X((HB(z) + 0.010, YS(z) - 0.03, z)) for z in zs], 0.022, 'dark', n=8)
    # number plate, vents, exhaust-side scoop
    sheet(K, [[X(A(side(z, s)) + (0.006, 0, 0)) for s in np.linspace(0.42, 0.94, 5)] for z in np.linspace(1.35, 0.35, 7)], 'plateS' if sx > 0 else 'plateP', (sx, 0, 0))
    for i in range(4): p = side(2.55 + i * 0.16, 0.70); K.box((0.022, 0.13, 0.05), 'dark', (sx * (p[0] - 0.004), p[1], p[2]), rot=(0.5, 0, 0), r=0.006, seg=1)
h_, c_, y_ = HB(STERN), HC(STERN), YS(STERN); sheet(K, [[(-h_, y_, STERN), (-h_ + 0.09, y_ + 0.045, STERN), (-h_ + 0.24, y_ + 0.055, STERN), (0, y_ + 0.055, STERN), (h_ - 0.24, y_ + 0.055, STERN), (h_ - 0.09, y_ + 0.045, STERN), (h_, y_, STERN)], [(c_ * k, YC(STERN) - 0.1 * (1 - abs(k)), STERN) for k in (-1, -0.92, -0.8, 0, 0.8, 0.92, 1)]], 'red', (0, 0, 1)); sheet(K, [[(-HC(STERN), YC(STERN), STERN), (0, YC(STERN) - 0.1, STERN), (HC(STERN), YC(STERN), STERN)], [(-HC(STERN) * 0.5, mix(YK(STERN), YC(STERN), 0.5), STERN), (0, YK(STERN), STERN), (HC(STERN) * 0.5, mix(YK(STERN), YC(STERN), 0.5), STERN)]], 'dark', (0, 0, 1))
# ---------------------------------------------------------------- deck: crowned foredeck with a white centre band and an air scoop, side decks round the cockpit
CW = lambda z: HB(z) - 0.27; ZF, ZR = -0.75, 2.72      # cockpit opening
crown = lambda x, z: YS(z) + (0.10 + 0.13 * float(smooth(-4.6, -1.0, z))) * (1 - x * x) ** 0.8
fz = [ZF - 0.42 * i for i in range(11)] + [BOW + 0.02]
for x0, x1, m in ((-1, -0.30, 'red'), (-0.30, -0.24, 'dark'), (-0.24, 0.24, 'white'), (0.24, 0.30, 'dark'), (0.30, 1, 'red')):
    k = 5 if m == 'red' else 1 if m == 'dark' else 4; sheet(K, [[(x * max(HB(z), 0.012), crown(x, z), z) for x in np.linspace(x0, x1, k + 1)] for z in fz], m, (0, 1, 0))
cz = [mix(ZF, STERN, i / 13) for i in range(14)]
for sx in both:
    sheet(K, [[(sx * HB(z), YS(z), z), (sx * (HB(z) - 0.09), YS(z) + 0.045, z), (sx * (CW(z) + 0.03), YS(z) + 0.055, z), (sx * CW(z), YS(z) + 0.03, z)] for z in cz], 'red', (0, 1, 0))
    K.sweep([(sx * CW(z), YS(z) + 0.045, z) for z in cz if z < ZR + 0.1], 0.030, 'vinyl', n=8)
    sheet(K, [[(sx * CW(z), YS(z) + 0.03, z), (sx * (CW(z) + 0.02), 0.36, z), (sx * (CW(z) - 0.05), 0.12, z), (sx * (CW(z) - 0.10), 0.10, z)] for z in cz if z < ZR + 0.12], 'dark', (-sx, 0, 0))
sheet(K, [[(-CW(z) + 0.09, 0.10, z), (0, 0.10, z), (CW(z) - 0.09, 0.10, z)] for z in cz if z < ZR + 0.12], 'mat', (0, 1, 0))
xb = np.linspace(-0.97, 0.97, 11); sheet(K, [[(x * HB(ZF), y, ZF + 0.002) for x in xb] for y in (0.10, 0.5)] + [[(x * HB(ZF), crown(x, ZF) - 0.004, ZF + 0.002) for x in xb]], 'dark', (0, 0, 1))
slab(K, -CW(ZR) - 0.05, CW(ZR) + 0.05, [(ZR, 0.10), (ZR - 0.02, 0.62), (ZR + 0.05, 0.80), (ZR + 0.30, 0.86), (STERN - 0.12, 0.80), (STERN, 0.70), (STERN, 0.10)], 'red', 0.06)      # engine well cover
for x in (-0.5, 0, 0.5): K.box((0.26, 0.018, 0.34), 'dark', (x, 0.866, ZR + 0.42), rot=(0.10, 0, 0), r=0.006); [K.box((0.24, 0.012, 0.022), 'steel', (x, 0.880 - i * 0.007, ZR + 0.32 + i * 0.07), rot=(0.4, 0, 0), r=0.003, seg=1) for i in range(4)]
K.loft([A([(math.cos(a) * w, crown(0, z) - 0.03 + max(math.sin(a), 0) * h, z) for a in np.linspace(0, np.pi, 9)]) for z, w, h in ((-3.05, 0.03, 0.03), (-2.75, 0.13, 0.10), (-2.25, 0.18, 0.15), (-1.95, 0.19, 0.155))], 'white'); K.box((0.30, 0.085, 0.02), 'dark', (0, crown(0, -1.94) + 0.035, -1.943), r=0.008)
for z in (-4.2, 3.2):
    for sx in both: x = sx * (HB(z) - 0.12); y = YS(z) + 0.05 + (0.05 if z < 0 else 0); K.sweep([(x, y + 0.03, z + t) for t in (-0.08, -0.05, 0.05, 0.08)], [0.006, 0.010, 0.010, 0.006], 'steel', n=8); [K.lathe([(0.012, 0), (0.009, 0.03)], 'steel', (x, y, z + t), (0, 1, 0), 8) for t in (-0.03, 0.03)]
K.lathe([(0.045, 0), (0.045, 0.012), (0.03, 0.03), (0.008, 0.034)], 'steel', (0, crown(0, -5.05), -5.05), (0, 1, 0), 14); K.sweep(curve([(0, crown(0, -5.05) + 0.03, -5.05), (0, YS(-5.3) + 0.03, -5.28), (0, YK(-5.2) + 0.3, -5.30)], 5), 0.018, 'steel', n=8)
# ---------------------------------------------------------------- windscreen: low, raked, wrapped round
def screen(y, back, w, n=13): return A([(math.sin(a) * w, y + (0.07 if y < 0.95 else 0.02) * math.cos(a) * 0.6, -0.42 - 0.62 * math.cos(a) ** 1.2 * (1 - back * 0.35) + back) for a in np.linspace(-1.35, 1.35, n)])
lo, hi = screen(0.76, 0.0, 0.985), screen(1.20, 0.34, 0.86); sheet(K, [lo, lo * 0.5 + hi * 0.5 + (0, 0.015, 0), hi], 'glass', (0, 0.4, -1)); K.sweep(hi, 0.013, 'steel', n=8); K.sweep(lo - (0, 0.004, 0), 0.020, 'dark', n=8)
for i in (3, 9): K.sweep([lo[i], (lo[i] + hi[i]) / 2 + (0, 0.015, 0), hi[i]], 0.010, 'steel', n=6)
# ---------------------------------------------------------------- dash, wheel, throttles, bolsters
slab(K, -0.94, 0.94, [(-0.74, 0.34), (-0.74, 0.86), (-0.44, 0.90), (-0.30, 0.80), (-0.24, 0.62), (-0.42, 0.34)], 'dark', 0.05)
n_ = A((0, 0.55, 0.83)); 
for x, y, r in ((-0.62, 0.79, 0.055), (-0.36, 0.80, 0.075), (-0.10, 0.79, 0.055), (0.12, 0.80, 0.040), (0.24, 0.80, 0.040)): o = A((x, y - 0.02, -0.305)); K.lathe([(r, 0), (r * 1.08, 0.006), (r * 1.08, 0.016), (r * 0.92, 0.020), (r * 0.90, 0.012)], 'steel', o, n_, 20); K.lathe([(r * 0.9, 0.010), (0.001, 0.0101)], 'gauge', o, n_, 18)
w0 = A((-0.36, 0.84, -0.06)); ax = A((0, 0.42, 0.907)); u = A((1, 0, 0)); v = np.cross(ax, u); a = np.arange(28) / 28 * 2 * np.pi; K.sweep(w0 + np.outer(np.cos(a) * 0.185, u) + np.outer(np.sin(a) * 0.185, v), 0.016, 'dark', n=8, closed=True)
for t in (0.5, 2.6, 4.71): d = u * math.cos(t) + v * math.sin(t); K.sweep([w0 - ax * 0.02 + d * 0.03, w0 + d * 0.18], 0.009, 'steel', n=6, flat=2)
K.lathe([(0.040, -0.03), (0.042, 0.0), (0.022, 0.012)], 'steel', w0 - ax * 0.015, ax, 14); K.sweep([w0 - ax * 0.03, w0 - ax * 0.24], 0.024, 'dark', n=8)
K.box((0.10, 0.10, 0.22), 'dark', (0.10, 0.72, -0.16), r=0.02)
for x in (0.075, 0.125): K.sweep([(x, 0.76, -0.16), (x, 0.92, -0.20)], 0.009, 'steel', n=6); K.lathe([(0.004, -0.022), (0.018, -0.012), (0.018, 0.012), (0.004, 0.022)], 'red', (x, 0.93, -0.203), (1, 0, 0), 10)
for x in (-0.40, 0.42):      # stand-up bolster seats
    K.box((0.52, 0.52, 0.42), 'dark', (x, 0.36, 1.78), r=0.05, seg=3); K.box((0.54, 0.16, 0.46), 'vinyl', (x, 0.68, 1.76), r=0.06, seg=3); K.box((0.54, 0.62, 0.15), 'vinyl', (x, 0.96, 2.02), rot=(0.16, 0, 0), r=0.06, seg=3)
    for sx in both: K.box((0.13, 0.42, 0.34), 'vinyl', (x + sx * 0.25, 0.88, 1.88), rot=(0.1, 0, 0), r=0.055, seg=3)
    K.box((0.30, 0.34, 0.02), 'red', (x, 0.99, 1.936), rot=(0.16, 0, 0), r=0.008); K.box((0.34, 0.07, 0.03), 'dark', (x, 1.20, 2.055), rot=(0.16, 0, 0), r=0.012)
# ---------------------------------------------------------------- roll arch with a small wing and lights
arch = curve([(-1.02, YS(2.7) + 0.04, 2.92), (-1.00, 1.15, 2.80), (-0.80, 1.72, 2.62), (-0.40, 1.84, 2.58), (0.40, 1.84, 2.58), (0.80, 1.72, 2.62), (1.00, 1.15, 2.80), (1.02, YS(2.7) + 0.04, 2.92)], 6)
K.sweep(arch, 0.042, 'white', n=12, flat=0.7); K.sweep(arch + (0, -0.02, 0.26), 0.030, 'white', n=10, flat=0.7)
for x, y in ((-0.93, 1.38), (0.93, 1.38), (-0.5, 1.80), (0.5, 1.80)): K.sweep([(x, y, 2.68), (x, y - 0.02, 2.94)], 0.018, 'white', n=8)
wing = lambda x, k=1: A([(x, 1.98 + y * k, 2.72 + z * k) for z, y in ((-0.24, 0), (-0.16, 0.028), (0.02, 0.036), (0.24, 0.002), (0.02, 0.006), (-0.16, -0.012))]); K.loft([wing(x) for x in (-0.95, -0.4, 0.4, 0.95)], 'dark')
for sx in both: K.box((0.014, 0.16, 0.54), 'red', (sx * 0.955, 1.98, 2.73), r=0.005); K.sweep([(sx * 0.45, 1.84, 2.60), (sx * 0.45, 1.98, 2.70)], 0.014, 'steel', n=6)
for x in (-0.14, 0.14): K.lathe([(0.035, -0.05), (0.055, -0.02), (0.058, 0.03), (0.050, 0.035)], 'dark', (x, 1.90, 2.52), (0, 0, -1), 14); K.lathe([(0.050, 0.030), (0.03, 0.036), (0.001, 0.037)], 'lamp', (x, 1.90, 2.52), (0, 0, -1), 14)
# ---------------------------------------------------------------- twin outboards on a bracket
slab(K, -0.80, 0.80, [(STERN - 0.02, 0.36), (STERN + 0.34, 0.33), (STERN + 0.36, 0.28), (STERN + 0.30, 0.10), (STERN - 0.02, -0.14)], 'white', 0.05)
for x in (-0.44, 0.44):
    o = A((x, 0, STERN + 0.48)); ell = lambda y, w, l, dz=0.0: A([(math.copysign(abs(math.cos(t)) ** 0.75, math.cos(t)) * w, y, dz + math.copysign(abs(math.sin(t)) ** 0.75, math.sin(t)) * l) for t in np.arange(20) / 20 * 2 * np.pi]) + o
    K.loft([ell(0.42, 0.17, 0.24), ell(0.46, 0.195, 0.29), ell(0.62, 0.20, 0.31), ell(0.70, 0.198, 0.31)], 'dark'); K.loft([ell(0.70, 0.200, 0.312), ell(0.755, 0.200, 0.312)], 'white', cap=False); K.loft([ell(0.755, 0.198, 0.31), ell(0.95, 0.190, 0.295, 0.01), ell(1.06, 0.165, 0.25, 0.03), ell(1.115, 0.115, 0.17, 0.05), ell(1.125, 0.03, 0.05, 0.06)], 'red')
    K.box((0.10, 0.03, 0.22), 'dark', o + (0, 1.09, -0.10), r=0.01); K.loft([ell(0.42, 0.10, 0.17), ell(0.10, 0.075, 0.15), ell(-0.36, 0.060, 0.135), ell(-0.62, 0.035, 0.12)], 'dark'); K.box((0.30, 0.016, 0.44), 'dark', o + (0, -0.34, 0.06), r=0.005); K.box((0.20, 0.34, 0.22), 'steel', o + (0, 0.24, -0.22), r=0.03)
    K.lathe([(0.004, -0.26), (0.045, -0.18), (0.062, -0.05), (0.058, 0.10), (0.050, 0.16)], 'dark', o + (0, -0.60, 0), (0, 0, 1), 14); K.box((0.016, 0.20, 0.16), 'dark', o + (0, -0.74, -0.02), r=0.005); hub = o + (0, -0.60, 0.21); K.lathe([(0.044, -0.05), (0.044, 0.04), (0.02, 0.09)], 'steel', hub, (0, 0, 1), 12)
    for b in range(4):
        th = b * math.pi / 2 + 0.4; e1 = A((math.cos(th), math.sin(th), 0)); e2 = A((-math.sin(th), math.cos(th), 0)); R = []
        for t in np.linspace(0, 1, 5): r = 0.035 + 0.135 * t; ch = 0.07 * (0.6 + 1.3 * t * (1.2 - t)); p = mix(1.0, 0.45, t); f = e2 * math.cos(p) + A((0, 0, math.sin(p))); m = hub + e1 * r; R.append(A([m - f * ch, m + (0, 0, 0.005), m + f * ch, m - (0, 0, 0.005)]))
        K.loft(R, 'steel')
finish(K, 'racer', 512, dict(red=0xC8201C, white=0xEEEEE8, dark=0x1A1D22, glass=0x20303A, steel=0xB9C0C6, vinyl=0xD8D4C8, mat=0x3A3F45, lamp=0xFFF3C8, gauge=0xE8E8E0, plateS=0xF6F6F0, plateP=0xF6F6F0),
       (((6.2, 6.6, 3.0), (0, 0.4, 0.4)), ((-4.8, -6.6, 3.4), (0, -0.6, 0.4)), ((-1.0, -4.2, 2.8), (0, 0.6, 0.7)), ((4.5, -6.5, -0.6), (0, -1.0, 0.2))), quality=72)
