# The manta ray (own model, no outside source). Dev-time only:  blender -b --factory-startup --python tools/blender/manta.py
# Fish space of the game: +x = head, the disc is about 1 long and 2.2 across. The skin and its relief are painted straight from formulas onto
# a plan-view layout: the back on the upper half of the texture, the belly on the lower half.
import bpy, sys, os, math, base64
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from kit import *
bpy.ops.wm.read_factory_settings(use_empty=True)
K = Kit(); A = np.array; HALF, X0, X1 = 1.1, -0.52, 0.52
sm = lambda a, b, x: np.where(np.asarray(a) < b, smooth(a, b, x), 1 - smooth(b, a, x))
lead = lambda s: 0.45 - 0.60 * s ** 1.55 + 0.012 * np.exp(-(s / 0.11) ** 2)
trail = lambda s: -0.47 + 0.32 * s ** 0.62 + 0.035 * np.sin(np.pi * np.clip(s / 0.22, 0, 1)) - 0.045 * np.sin(np.pi * s) ** 2
HEAD = 0.150      # half width of the head (of the half span: /1.1)


def thick(s, v):      # half thickness of back and belly over half span s and chord v (0 = front)
    foil = np.sin(np.pi * np.clip(v, 0, 1) ** 0.58) ** 0.85; h = np.exp(-(s / 0.20) ** 2); w = np.exp(-(s / 0.42) ** 2)
    t = (0.010 + 0.030 * w + 0.085 * h) * (1 - 0.55 * s) * foil * (1 - s ** 6)
    head = sm(HEAD / HALF + 0.03, HEAD / HALF - 0.02, s) * sm(0.30, 0.0, v)      # the head is blunt: the mouth is as wide as it is
    return np.maximum(t * 1.12, 0.036 * head), np.maximum(t * 0.72, 0.030 * head)


NS, NV = 30, 17; ss = np.sin(np.linspace(-1, 1, NS * 2 + 1) * np.pi / 2 * 0.86) / np.sin(np.pi / 2 * 0.86); vv = np.linspace(0, 1, NV) ** 1.18
UVS = {}      # vertex position -> texture point, by part
def uvtop(p): return ((p[2] / HALF) * 0.485 + 0.5, 0.5 + 0.5 * ((p[0] - X0) / (X1 - X0)) * 0.98 + 0.005)
def uvbot(p): return ((p[2] / HALF) * 0.485 + 0.5, 0.5 * ((p[0] - X0) / (X1 - X0)) * 0.98 + 0.005)
DARK, PALE, BLACK = (0.030, 0.965), (0.030, 0.465), (0.970, 0.965)      # swatches in the empty corners beside the head
obs = []
def add(V, F, uvf):
    ob = K.mesh(V, F, 'skin'); me = ob.data; uv = me.uv_layers.new(name='uv'); co = coords(me); vi = np.empty(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', vi); uv.data.foreach_set('uv', np.array([uvf(co[i]) for i in vi]).ravel()); return ob


def loft_(rings, uvf):
    n = len(rings[0]); V = np.concatenate(rings); F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rings) - 1) for j in range(n)]; F += [tuple(range(n))[::-1], tuple(range((len(rings) - 1) * n, len(rings) * n))]; return add(V, F, uvf)


def sheet(top):
    V = []
    for sg in ss:
        s = abs(sg); x0, x1 = float(lead(s)), float(trail(s)); 
        for v in vv: t, b = thick(A(s), A(v)); V.append((x0 + (x1 - x0) * v, (float(t) if top else -float(b)) + 0.035 * s * s, sg * HALF))
    n = len(ss); F = [((i * NV + j), (i * NV + j + 1), ((i + 1) * NV + j + 1), ((i + 1) * NV + j)) for i in range(n - 1) for j in range(NV - 1)]; ob = add(V, F, uvtop if top else uvbot)
    if sum(p.normal[1] for p in ob.data.polygons) * (1 if top else -1) < 0: ob.data.flip_normals()
    return ob


sheet(True); sheet(False)
# inside of the mouth: from the upper lip back and round to the lower one
idx = [i for i, sg in enumerate(ss) if abs(sg) * HALF < HEAD + 0.035]; V = []
for i in idx:
    s = abs(ss[i]); t, b = [float(q) for q in thick(A(s), A(0.0))]; x = float(lead(s)); y0 = 0.035 * s * s
    for d, y in ((0, t), (0.012, t * 0.72), (0.07, t * 0.4), (0.09, 0), (0.07, -b * 0.4), (0.012, -b * 0.72), (0, -b)): V.append((x - d, y0 + y, ss[i] * HALF))
F = [(i * 7 + j, (i + 1) * 7 + j, (i + 1) * 7 + j + 1, i * 7 + j + 1) for i in range(len(idx) - 1) for j in range(6)]; ob = add(V, F, lambda p: BLACK)
if sum(p.normal[0] for p in ob.data.polygons) < 0: ob.data.flip_normals()
# cephalic fins: broad paddles at the corners of the mouth, reaching forward and down, the tips curling in
for sd in (-1, 1):
    P = curve([(0.395, 0.004, 0.158), (0.460, -0.002, 0.172), (0.530, -0.018, 0.174), (0.595, -0.045, 0.158), (0.630, -0.072, 0.136)], 4); R = []
    for i, p in enumerate(P):
        t = i / (len(P) - 1); w = 0.030 + 0.022 * math.sin(math.pi * min(t * 1.15, 1)) - 0.026 * t ** 4; th = 0.0135 * (1 - 0.6 * t); tw = 0.25 + 1.05 * t      # from flat to standing on edge
        a = np.arange(12) / 12 * 2 * np.pi; q = np.cos(a) * w; n = np.sin(a) * th - 0.35 * q * q / 0.05; z = p[2] - q * math.cos(tw) * -1 - n * math.sin(tw); y = p[1] - q * math.sin(tw) + n * math.cos(tw); R.append(np.stack([np.full(12, p[0]) - 0.10 * q * q / 0.05, y, sd * z], 1))
    c = [r.mean(0) for r in R]; loft_(R, lambda p: DARK)
    # eye on the side of the head, with a brow
    e = A((0.375, 0.012, sd * 0.205)); a = np.arange(12) / 12 * 2 * np.pi
    for r, col in ((0.020, DARK), (0.0125, BLACK)):
        o = e + (0, 0, sd * (0.0 if r > 0.015 else 0.0135)); loft_([o + np.stack([np.cos(a) * r * math.cos(l), np.sin(a) * r * 0.8 * math.cos(l), np.full(12, sd * r * math.sin(l) * 0.75)], 1) for l in np.linspace(-0.5, 1.45, 6)], lambda p, col=col: col)
# whip tail, the little dorsal fin at its root, pelvic lobes
P = curve([(-0.42, 0.016, 0), (-0.55, 0.014, 0.0), (-0.85, 0.004, 0.012), (-1.18, 0.012, -0.008), (-1.42, 0.004, 0.0)], 5); a = np.arange(8) / 8 * 2 * np.pi
loft_([p + np.stack([a * 0, np.sin(a) * r, np.cos(a) * r], 1) for p, r in zip(P, np.interp(np.linspace(0, 1, len(P)), (0, 0.12, 0.4, 1), (0.026, 0.0125, 0.0062, 0.0014)))], lambda p: DARK)
loft_([A([(-0.40 - l * 0.6 * t - c * (0.075 - 0.05 * t), 0.018 + 0.062 * t, w * (1 - t * 0.7)) for c, w in ((0, 0), (0.3, 0.007), (0.7, 0.005), (1, 0), (0.7, -0.005), (0.3, -0.007))]) for t in np.linspace(0, 1, 5) for l in (0.075,)], lambda p: DARK)
for sd in (-1, 1): loft_([A([(-0.43 - l + 0.028 * math.cos(b) * (1 - l * 4), 0.006 + 0.006 * math.sin(b), sd * (0.040 + l * 0.35) + 0.020 * math.cos(b) * sd)  for b in a]) for l in (0, 0.04, 0.08, 0.11)], lambda p: uvtop((max(p[0], -0.47), 0, p[2] * 0.6)))

ob = K.join('manta'); me = ob.data
print('TRIS', sum(len(p.vertices) - 2 for p in me.polygons))
# ---- the skin
W = 1024; H = 512; u, w = np.meshgrid((np.arange(W) + 0.5) / W, (np.arange(H) + 0.5) / H); Z = (u - 0.5) / 0.485 * HALF; X = X0 + (w - 0.01) / 0.98 * (X1 - X0); S = np.clip(np.abs(Z) / HALF, 0, 1); V_ = np.clip((lead(S) - X) / np.maximum(lead(S) - trail(S), 1e-3), -0.2, 1.2)
nz = lambda f, sd=0: noise3(np.stack([X.ravel() * f, Z.ravel() * f, np.zeros(X.size)], 1), sd).reshape(X.shape); fb = lambda f, sd=0: (nz(f, sd) + 0.5 * nz(f * 2.1, sd + 1) + 0.25 * nz(f * 4.3, sd + 2)) / 1.75
L = lambda h: lin(h)[None, None, :]; mixc = lambda a, b, t: a + (b - a) * t[..., None]
top = mixc(L(0x14181D) * np.ones(X.shape + (3,)), L(0x262C33), fb(9)); d = V_ + (S - 0.30) * 0.75 + (fb(7, 5) - 0.5) * 0.16
bar = sm(0.13, 0.20, S) * sm(0.62, 0.40, S) * sm(0.10, 0.17, d) * sm(0.46, 0.27, d); top = mixc(top, L(0x8A939B), bar * (0.65 + 0.35 * fb(14, 3)))      # the pale shoulder chevrons
top = mixc(top, L(0x5A636B), sm(0.72, 0.98, S) * sm(0.55, 0.9, V_) * 0.5); top = mixc(top, L(0x07090B), sm(0.80, 1.0, V_) * 0.5 + sm(0.05, 0.0, V_) * 0.4)
spk = (nz(130, 8) > 0.86) * (fb(6, 4) > 0.5); top = mixc(top, L(0x6A737A), spk * 0.35)
bot = mixc(L(0xE9E8E2) * np.ones(X.shape + (3,)), L(0xD2D2CC), fb(8, 11)); gr = np.clip(sm(0.74, 0.98, V_) * (0.55 + 0.6 * fb(11, 9)) + sm(0.70, 1.0, S) * 0.6, 0, 1); bot = mixc(bot, L(0x4E575F), gr)
slitv = (0.40 - X - 0.055 * np.abs(Z) / 0.2) / 0.052; k = np.floor(slitv); fr = slitv - k; inside = (k >= 1) & (k < 6); zc = 0.060 + 0.004 * k; slit = inside * sm(zc - 0.004, zc + 0.012, np.abs(Z)) * sm(zc + 0.115 - 0.010 * k, zc + 0.095 - 0.010 * k, np.abs(Z)) * np.exp(-((fr - 0.5) / 0.16) ** 2)
bot = mixc(bot, L(0x15181C), np.clip(slit * 1.2, 0, 1) * 0.92); sp = sm(0.60, 0.68, fb(16, 21)) * sm(0.36, 0.55, V_) * sm(0.42, 0.10, S); bot = mixc(bot, L(0x1C2126), sp * 0.9)      # belly spots, different on every ray in life
bot = mixc(bot, L(0x20262C), sm(0.05, 0.0, V_) * sm(0.16, 0.3, S) * 0.7)
corner = lambda img, x0, x1, c: img.__setitem__((slice(int(H * 0.86), H), slice(int(W * x0), int(W * x1))), L(c))
corner(top, 0, 0.06, 0x12161A); corner(top, 0.94, 1, 0x040506); corner(bot, 0, 0.06, 0xD8D8D2)
hT = 0.0016 * fb(60, 31) + 0.0010 * nz(170, 33) + 0.004 * np.exp(-(Z / 0.012) ** 2) * sm(0.25, 0.5, V_); hB = 0.0010 * fb(60, 41) - 0.009 * slit + 0.003 * np.roll(slit, 4, 0)
def nor(h):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * HALF / 0.485 / 2 / W * 2); gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * (X1 - X0) / 0.98 / H); n = np.stack([-gx, -gy, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5
sc = bpy.context.scene; res = []
for name, lo, hi, q, size in (('diff', bot, top, 80, 1024), ('nor', nor(hB), nor(hT), 82, 512)):
    a = np.concatenate([lo, hi], 0); im = bpy.data.images.new(name, W, W, float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709' if name == 'diff' else 'Non-Color'; im.pixels.foreach_set(np.concatenate([a, np.ones(a.shape[:2] + (1,))], -1).astype(np.float32).ravel()); im.update()
    if size != W: im.scale(size, size)
    s = sc.render.image_settings; s.file_format = 'WEBP'; s.quality = q; s.color_mode = 'RGB'; sc.view_settings.view_transform = 'Standard' if name == 'diff' else 'Raw'; path = os.path.join(OUT, f'manta_{name}.webp'); im.save_render(path, scene=sc); print(name, os.path.getsize(path)); res.append('data:image/webp;base64,' + base64.b64encode(open(path, 'rb').read()).decode())
ob.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'X'); bpy.context.view_layer.update(); only(ob); bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
if '--preview' in sys.argv: c = ob.copy(); c.data = me.copy(); sc.collection.objects.link(c); ob.hide_render = True; preview(c, os.path.join(OUT, 'manta_diff.webp'), sys.argv[-1], [((1.6, -1.6, 1.2), (0, 0, 0), 2.4), ((1.6, -0.5, -0.5), (0.1, 0, 0), 1.6), ((-1.0, 0.8, -1.6), (0, 0, 0), 2.4)]); bpy.data.objects.remove(c)
write('manta', dict(variants=dict(manta=dict(parts=[part(ob, 'manta')], mats=[dict(name='manta', diff=res[0], nor=res[1], orm=None, metal=False, rough=0.5, metalF=0)]))))
