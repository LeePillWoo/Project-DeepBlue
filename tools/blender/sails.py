# A full suit of worn canvas for the Poly Haven galleon (hull and rigging: dutch_ship_medium, CC0). Own model and cloth, no outside source.
# Dev-time only:  blender -b --factory-startup --python tools/blender/sails.py
# Ship's own coordinates: bow +x, y up, and the wind from astern; the yards were measured on the ship itself.
import bpy, sys, os, math, base64
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boatkit import *
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = np.random.default_rng(11); K = Kit(); S = []


def cloth(rows, flip=False, v0=1.0, v1=0.0):      # rows from head to foot, with UVs over the one canvas
    n, k = rows.shape[:2]; me = bpy.data.meshes.new('sail'); F = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(n - 1) for j in range(k - 1)]
    me.from_pydata([tuple(map(float, p)) for p in rows.reshape(-1, 3)], [], F); uv = me.uv_layers.new(name='UVMap'); vi = np.empty(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', vi)
    u = np.tile(np.linspace(0, 1, k), n); v = np.repeat(np.linspace(v0, v1, n), k); u = 1 - u if flip else u; uv.data.foreach_set('uv', np.stack([u[vi], v[vi]], 1).ravel()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    ob = bpy.data.objects.new('sail', me); bpy.context.scene.collection.objects.link(ob); S.append(ob); return rows


def square(ha, hb, fa, fb, belly, arch, flip=False, n=17, k=21, v1=0.0):
    ha, hb, fa, fb = map(A, (ha, hb, fa, fb)); d = hb - ha; f = A((d[2], 0, -d[0])); f = f / np.linalg.norm(f); f = f if f[0] > 0 else -f; R = np.empty((n, k, 3)); ph = rng.uniform(0, 6, 3)
    for i in range(n):
        v = i / (n - 1)
        for j in range(k):
            u = j / (k - 1); s = math.sin(math.pi * u); a = mix(ha, hb, u); b = mix(fa, fb, u); hol = 0.10 * math.sin(math.pi * v) * (1 - 2 * u); w = a + (b - a) * v + (hb - ha) * hol * 0.35      # leeches cut a little hollow
            full = s ** 0.75 * (1 - (1 - v) ** 2.4) * (1 - 0.42 * v ** 2.2); slack = 0.035 * math.sin(u * 23 + ph[0] + v * 3) * (1 - v) ** 3 + 0.03 * math.sin((u + v) * 13 + ph[1]) * v * s      # gathered at the head, drawn to the clews
            R[i, j] = w + f * (belly * full + slack + 0.10) + A((0, arch * s ** 1.3 * v ** 3, 0))
    cloth(R, flip, 1.0, v1)
    for c in (R[:, 0], R[:, -1], R[0]): K.sweep(c[::2] if len(c) > 18 else c, 0.028, 'rope', n=5)
    for c, e in ((R[-1, 0], -1), (R[-1, -1], 1)): K.sweep([c, c + f * -0.25 + (0, -0.35, 0), mix(ha, hb, 0.5 + e * 0.52) * A((1, 0, 1)) + (0, c[1] - 0.75, 0)], 0.018, 'rope', n=5)
    for u in np.linspace(0.04, 0.96, 11): p = mix(ha, hb, u); K.sweep([p + f * a + (0, b, 0) for a, b in ((0.12, -0.02), (0.13, 0.16), (-0.02, 0.27), (-0.15, 0.14), (-0.10, -0.04), (0.10, -0.06))], 0.016, 'rope', n=4)      # robands round the yard
    return R


yard = lambda a, b, k: (mix(mix(a, b, 0.5), a, k), mix(mix(a, b, 0.5), b, k)); A2 = lambda *p: [A(q) for q in p]
mc, mt = A2((-0.94, 8.52, -3.49), (0.81, 8.52, 3.32)), A2((-1.50, 16.62, -2.43), (-0.23, 16.62, 2.53)); fc, ft = A2((5.80, 7.60, -2.94), (7.32, 7.60, 3.01)), A2((6.0, 15.58, -2.53), (7.27, 15.58, 2.39)); sp = A2((11.67, 4.42, -2.9), (11.67, 4.42, 2.9))
dn = lambda p, y, x=0.0: tuple(q * A((1, 0, 1)) + (x, y, 0) for q in p)
square(*yard(*mc, 0.94), *dn(yard(*mc, 0.98), 5.35, 0.25), 0.85, 0.45, v1=0.34)
square(*yard(*mt, 0.90), *dn(yard(*mc, 0.92), 8.98, 0.05), 1.45, 0.75, True)
square(*yard(*fc, 0.94), *dn(yard(*fc, 0.98), 4.95, 0.25), 0.75, 0.40, True, v1=0.40)
square(*yard(*ft, 0.90), *dn(yard(*fc, 0.92), 8.05, 0.05), 1.35, 0.75)
square(*yard(*sp, 0.92), *dn(yard(*sp, 0.86), 2.35, 0.30), 0.45, 0.30, n=9, v1=0.55)
# the lateen on the mizzen: three-cornered, laced along its slanting yard, sheeted aft
lo, pk, cl = A2((-3.35, 3.95, 0.24), (-9.20, 11.86, 0.24), (-9.75, 4.75, 0.35)); n = 17; R = np.empty((n, n, 3))
for i in range(n):
    v = i / (n - 1)
    for j in range(n): u = j / (n - 1); a = mix(pk, lo, u); b = mix(pk * 0.02 + cl * 0.98, cl * 0.12 + lo * 0.88, u); R[i, j] = mix(a, b, v) + (0, 0.20 * math.sin(math.pi * u) * v ** 2, 0.62 * math.sin(math.pi * min(v * 0.8, 1)) * math.sin(math.pi * u) ** 0.8 + 0.02 * math.sin(u * 19))
cloth(R, True)
for c in (R[0], R[:, 0]): K.sweep(c, 0.026, 'rope', n=5)
for u in np.linspace(0.05, 0.95, 13): p = mix(pk, lo, u) + (0, 0, -0.06); K.sweep([p + (0.12 * math.cos(t) * 0.8, 0.12 * math.cos(t) * 0.6, 0.12 * math.sin(t)) for t in np.linspace(0, 5.6, 6)], 0.015, 'rope', n=4)
K.sweep([R[-1, 0], (-10.6, 4.4, 0.25)], 0.018, 'rope', n=5)
# ---------------------------------------------------------------- canvas: cloths sewn edge to edge, reef bands and points, damp, rust, patches, holes, and a frayed foot
N = 1024; g = (np.arange(N) + 0.5) / N; U, V = np.meshgrid(g, g); P2 = lambda sx, sy, s=0: noise3(np.stack([U.ravel() * sx, V.ravel() * sy, np.full(N * N, 0.5)], 1), s).reshape(N, N)      # V = 0 at the head
fb = lambda f, s, q=1.0: P2(f, f * q, s) * 0.5 + P2(f * 2.1, f * 2.1 * q, s + 1) * 0.3 + P2(f * 4.3, f * 4.3 * q, s + 2) * 0.2
C = 9; cu = U * C + 0.02 * (P2(2, 6, 3) - 0.5); cid = np.floor(cu).astype(int); fr = cu - cid; seam = np.exp(-((np.minimum(fr, 1 - fr)) / 0.030) ** 2); tone = rng.uniform(0.86, 1.05, C + 2)[cid]
col = lin(0xBDAE8C)[None, None, :] * tone[..., None]; big = fb(3, 10); damp = smooth(0.50, 0.72, fb(4, 20, 0.6)); run = smooth(0.52, 0.8, P2(46, 2.2, 30)) * smooth(0.0, 0.25, V) * (1 - 0.5 * V); wv = 0.96 + 0.08 * (P2(330, 60, 40) + P2(60, 330, 41) - 1)
col = col * (0.74 + 0.5 * big)[..., None] * wv[..., None]; col = mix(col, lin(0x6E5C40)[None, None], (0.55 * damp)[..., None]); col = mix(col, lin(0x54452F)[None, None], (0.40 * run)[..., None]); col = mix(col, lin(0x4B4A3A)[None, None], (0.55 * smooth(0.80, 1.0, V + 0.2 * (big - 0.5)))[..., None]); hgt = -0.9 * seam + 0.5 * fb(22, 60)
for (a, b, w, h) in ((0.16, 0.30, 0.13, 0.10), (0.68, 0.52, 0.10, 0.14), (0.40, 0.72, 0.16, 0.09), (0.83, 0.80, 0.09, 0.09)):      # patches
    dx, dy = np.abs(U - a) / (w / 2), np.abs(V - b) / (h / 2); m_ = np.maximum(dx, dy); i_ = (m_ < 1).astype(float); st = np.exp(-((m_ - 0.92) / 0.03) ** 2) * (np.sin((U + V) * 420) > 0); col = mix(col, col.mean((0, 1))[None, None] * rng.uniform(0.7, 1.15) * (0.85 + 0.3 * big)[..., None], (0.85 * i_)[..., None]); col = col * (1 - 0.6 * st)[..., None]; hgt = hgt + 0.7 * smooth(1.04, 0.96, m_)
for v in (0.17, 0.31):      # reef bands with their points
    b = smooth(0.014, 0.010, np.abs(V - v)); col = col * (1 - 0.16 * b)[..., None]; hgt = hgt + 0.7 * b; px = np.abs(((U * 26) % 1) - 0.5) / 26; sway = 0.003 * np.sin(np.floor(U * 26) * 2.3); pt = smooth(0.0030, 0.0018, np.abs(px + sway * (V - v) * 20)) * (V > v) * (V < v + 0.055 + 0.01 * np.sin(np.floor(U * 26) * 5)); col = mix(col, lin(0x8C7A56)[None, None], (0.85 * pt)[..., None]); hgt = hgt + 1.4 * pt
col = col * (1 - 0.42 * seam)[..., None]; hem = np.maximum(smooth(0.022, 0.014, U), smooth(0.978, 0.986, U)); hem = np.maximum(hem, smooth(0.020, 0.014, V)); col = col * (1 - 0.18 * hem)[..., None]; hgt = hgt + 0.5 * hem
al = np.ones((N, N)); fray = 0.968 - 0.055 * P2(7, 1, 50) - 0.045 * P2(38, 1, 51) - 0.03 * P2(150, 1, 52); al[V > fray] = 0
for (a, b, r, q) in ((0.29, 0.86, 0.045, 2.4), (0.61, 0.90, 0.06, 1.9), (0.90, 0.62, 0.022, 1.6), (0.52, 0.42, 0.020, 2.2), (0.12, 0.60, 0.028, 2.6), (0.76, 0.30, 0.016, 1.5)): d = np.hypot((U - a), (V - b) / q) / r + 0.9 * (P2(60, 24, 60) - 0.5) + 0.5 * (P2(160, 20, 61) - 0.5); al[d < 0.8] = 0; col = col * (0.62 + 0.38 * smooth(0.8, 1.5, d))[..., None]
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - 0.055)


def save(name, rgb, a, size, q):
    im = bpy.data.images.new(name, N, N, alpha=a is not None); im.colorspace_settings.name = 'Non-Color'; px = np.ones((N, N, 4), np.float32); px[..., :3] = np.clip(rgb, 0, 1); px[..., 3] = 1 if a is None else a; im.alpha_mode = 'CHANNEL_PACKED'; im.pixels.foreach_set(px[::-1].ravel()); im.update()
    if size != N: im.scale(size, size)
    p = os.path.join(OUT, name + '.webp'); s = bpy.context.scene.render.image_settings; s.file_format = 'WEBP'; s.quality = q; s.color_mode = 'RGB' if a is None else 'RGBA'; bpy.context.scene.view_settings.view_transform = 'Raw'; im.save_render(p, scene=bpy.context.scene); print('TEX', name, os.path.getsize(p), flush=True); return 'data:image/webp;base64,' + base64.b64encode(open(p, 'rb').read()).decode()


gx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)); gy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)); n_ = np.stack([-gx * 2.2, gy * 2.2, np.ones_like(gx)], -1); n_ /= np.linalg.norm(n_, axis=-1, keepdims=True)
diff, nor = save('sails_diff', srgb(col), al, N, 78), save('sails_nor', n_ * 0.5 + 0.5, None, 512, 74)
# ---------------------------------------------------------------- one mesh, upright for Blender while it is packed
ropes = K.join('ropes'); uv = ropes.data.uv_layers.active or ropes.data.uv_layers.new(name='UVMap'); uv.name = 'UVMap'; uv.data.foreach_set('uv', [0.5, 0.992] * len(ropes.data.loops))
for o in S: o.data.materials.clear()
ropes.data.materials.clear(); only(*S, ropes); bpy.ops.object.join(); ob = bpy.context.view_layer.objects.active; ob.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'X'); bpy.context.view_layer.update(); only(ob); bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
write('sails', dict(variants=dict(sails=dict(parts=[part(ob, 'sails')], mats=[dict(name='sails', diff=diff, nor=nor, orm=None, metal=False, rough=0.95, metalF=0, cut=0.5)]))))
