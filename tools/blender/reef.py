# Corals, sponge, kelp and boulders for the reef (own models, no outside source). Dev-time only:
#   blender -b --factory-startup --python tools/blender/reef.py [-- --rocks | --coral]
# Metres, foot at the origin, z up. Each kind comes as pairs of parts: near and far (a decimated copy on the same texture).
# The coral skins are nearly white: the game tints every piece; vertex colours carry the growth gradient (dull foot, pale tips).
import bpy, bmesh, sys, os, math, base64
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from kit import *
A = np.array; TAU = 2 * math.pi
unit = lambda v: v / (np.linalg.norm(v) + 1e-9)


def finish(kits, atlas, size, file, colour, samples=6, far=0.16, mats=1, sharp=None):
    """join all, unwrap and bake together, then split again into near and far parts."""
    obs = []
    for i, (name, k, ratio) in enumerate(kits):
        o = k.join(name); o.data.attributes.new('kind_id', 'INT', 'FACE').data.foreach_set('value', [i] * len(o.data.polygons)); o.location.x = i * 6.0; print('NEAR', name, sum(len(p.vertices) - 2 for p in o.data.polygons), flush=True); obs.append(o)
    only(*obs); bpy.ops.object.transform_apply(location=True, rotation=False, scale=False); bpy.ops.object.join(); ob = bpy.context.view_layer.objects.active
    unwrap(ob, 0.003, 70); diff, nor = bake_self(ob, size, atlas, q=(80, 80), samples=samples)
    if '--preview' in sys.argv:
        c = ob.copy(); c.data = ob.data.copy(); bpy.context.scene.collection.objects.link(c); ob.hide_render = True; n = len(kits); preview(c, os.path.join(OUT, atlas + '_diff.webp'), sys.argv[-1] + atlas, [((i * 6.0 + 1.2, -1.8, 1.3), (i * 6.0, 0, 0.32), 1.5) for i in range(n)], size=(480, 400)); bpy.data.objects.remove(c); ob.hide_render = False
    v = np.empty(len(ob.data.polygons), np.int32); ob.data.attributes['kind_id'].data.foreach_get('value', v); out = {}
    for i, (name, k, ratio) in enumerate(kits):
        parts = []
        for lod in ('near', 'far'):
            c = ob.copy(); c.data = ob.data.copy(); bpy.context.scene.collection.objects.link(c); bm = bmesh.new(); bm.from_mesh(c.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f, x in zip(bm.faces, v) if x != i], context='FACES')
            if lod == 'far': bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
            bm.to_mesh(c.data); bm.free(); c.location.x = -i * 6.0; bpy.context.view_layer.update()
            if lod == 'far': d = c.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; only(c); bpy.ops.object.modifier_apply(modifier='d')
            co = coords(c.data); parts.append(part(c, f'{name}_{lod}', col=colour(name, co - (i * 6.0, 0, 0)) if colour else None))
        out['reef_' + name] = dict(parts=parts, mats=[0])
    rec = dict(name=atlas, diff=diff, nor=nor, orm=None, metal=False, rough=0.8, metalF=0)
    for m in out.values(): m['mats'] = [rec]
    write(file, dict(variants=out))


def stag(seed):      # staghorn: branches that fork, bend upward and end in a pale round tip
    r = np.random.default_rng(seed); K = Kit(); count = [0]
    def grow(p, d, L, w, depth):
        side = unit(np.cross(d, r.normal(size=3))); q = p + d * L * 0.5 + side * L * 0.07; e = p + d * L + A((0, 0, L * 0.12)); count[0] += 1
        P = np.array([p, q, e]); rad = np.linspace(w, w * 0.74, len(P)); 
        if depth == 0: P = np.vstack([P, P[-1] + unit(P[-1] - P[-2]) * w * 0.55]); rad = np.append(rad, w * 0.34)
        K.sweep(P, rad, 'polyp', n=6 if depth > 1 else 5)
        if depth:
            for i in range(2 + (r.random() < 0.55)): f = unit(d + A((r.uniform(-1, 1), r.uniform(-1, 1), 0.25 + r.random() * 0.45)) * 0.85); grow(e - d * w * 0.4, f, L * r.uniform(0.58, 0.84), w * 0.74, depth - 1)
    for i in range(9):
        a = i * 2.39996 + r.uniform(-0.3, 0.3); k = math.sqrt(i / 9); grow(A((math.cos(a) * 0.09 * k, math.sin(a) * 0.09 * k, -0.03)), unit(A((math.cos(a) * 0.95 * k, math.sin(a) * 0.95 * k, 0.85))), r.uniform(0.12, 0.17), 0.0215, 3 if i % 3 == 0 else 2)
    return K


def table(seed):      # acropora table: a stalk under a wavy plate whose top is crowded with short fingers
    r = np.random.default_rng(seed); K = Kit(); n = 36; a = np.arange(n) / n * TAU; ph = r.uniform(0, 6, 4)
    out = 1 + 0.10 * np.sin(a * 3 + ph[0]) + 0.05 * np.sin(a * 5 + ph[1]) + 0.025 * np.sin(a * 9 + ph[2]); zf = lambda x, y: 0.05 * np.sin(x * 5 + ph[3]) * np.cos(y * 4) + 0.10 * (x * x + y * y)
    def ring(rad, z, k=1.0): x, y = np.cos(a) * rad * (1 + (out - 1) * k), np.sin(a) * rad * (1 + (out - 1) * k); return np.stack([x, y, z + zf(x, y) * k], 1)
    K.loft([ring(0.07, -0.05, 0), ring(0.055, 0.08, 0), ring(0.075, 0.20, 0.1), ring(0.19, 0.29, 0.5), ring(0.36, 0.335), ring(0.50, 0.352), ring(0.525, 0.366), ring(0.50, 0.381), ring(0.34, 0.375), ring(0.16, 0.37), ring(0.02, 0.37)], 'polyp')
    for i in range(185):
        t = math.sqrt((i + 0.5) / 185); b = i * 2.39996; j = int(b / TAU * n) % n; R = 0.505 * t * out[j]; x, y = math.cos(b) * R, math.sin(b) * R; h = r.uniform(0.030, 0.062) * (1.1 - 0.35 * t); d = unit(A((math.cos(b) * t * 0.55 + r.uniform(-.2, .2), math.sin(b) * t * 0.55 + r.uniform(-.2, .2), 1))); o = A((x, y, 0.371 + float(zf(x, y)))); w = r.uniform(0.012, 0.0185); K.sweep([o - d * 0.006, o + d * h * 0.75, o + d * h], [w * 1.15, w, w * 0.42], 'polyp', n=5)
    return K


def soft(seed):      # dendronephthya, the soft coral of Jeju's walls: a swollen pale trunk and bunches of polyps
    r = np.random.default_rng(seed); K = Kit()
    def bunch(c, w):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1); V = A([v.co[:] for v in bm.verts]); F = [[v.index for v in f.verts] for f in bm.faces]; bm.free(); k = 0.72 + 0.60 * noise3(V * 2.6 + r.uniform(0, 50, 3)); K.mesh(V * k[:, None] * A((1, 1, 0.82)) * w + c, F, 'bud')
    def spray(c, w, out):      # a head of polyps: one ball and smaller ones crowding round it
        bunch(c, w); u = unit(np.cross(out, (0.3, 0.2, 1))); v = np.cross(out, u)
        for j in range(3): b = j * TAU / 3 + r.uniform(-.5, .5); bunch(c + (u * math.cos(b) + v * math.sin(b)) * w * 0.85 + out * w * r.uniform(-0.1, 0.7), w * r.uniform(0.50, 0.72))
    H = r.uniform(0.30, 0.36); T = curve([(0, 0, -0.04), (r.uniform(-.03, .03), 0.0, H * 0.4), (r.uniform(-.05, .05), r.uniform(-.05, .05), H), (r.uniform(-.09, .09), r.uniform(-.09, .09), H * 1.55)], 4); K.sweep(T, np.interp(np.linspace(0, 1, len(T)), (0, 0.2, 0.7, 1), (0.055, 0.044, 0.034, 0.014)), 'trunk', n=10)
    spray(T[-1] + (0, 0, 0.02), 0.050, A((0, 0, 1.0)))
    for i in range(13):
        t = 0.34 + 0.62 * i / 12; p = T[int(t * (len(T) - 1))]; a = i * 2.4 + r.uniform(-.3, .3); L = (0.20 - 0.13 * t) * r.uniform(0.8, 1.2); d = unit(A((math.cos(a), math.sin(a), 0.35 + 0.5 * t))); e = p + d * L; K.sweep([p, p + d * L * 0.5 + (0, 0, -0.008), e], [0.017, 0.013, 0.010], 'trunk', n=6); spray(e, r.uniform(0.036, 0.050), d)
        if i % 2: b = a + 0.7; bunch(p + A((math.cos(b), math.sin(b), 0.1)) * L * 0.72, r.uniform(0.032, 0.044))
    return K


def tubes(seed):      # tube sponge: hollow chimneys of different heights, ribbed and pitted
    r = np.random.default_rng(seed); K = Kit()
    for i in range(6):
        a = i * TAU / 6 + r.uniform(-.4, .4); d = 0.02 + 0.075 * (i > 0); tilt = unit(A((math.cos(a) * 0.26 * (i > 0), math.sin(a) * 0.26 * (i > 0), 1))); h = (0.62 if i == 0 else r.uniform(0.24, 0.50)); w = r.uniform(0.040, 0.056); b = A((math.cos(a) * d, math.sin(a) * d, -0.04)); n = 12; an = np.arange(n) / n * TAU; u = unit(np.cross(tilt, (0, 1, 0))); v = np.cross(tilt, u); R = []
        for t, k in ((0, 0.62), (0.18, 0.80), (0.42, 0.92), (0.68, 1.0), (0.90, 1.08), (0.985, 1.10), (1.0, 1.0), (0.985, 0.80), (0.80, 0.66), (0.55, 0.55)):
            rr = w * k * (1 + 0.07 * np.sin(an * 5 + i + t * 4) + 0.05 * math.sin(t * 17 + i)); bend = A((math.cos(a + 1), math.sin(a + 1), 0)) * 0.05 * t * t; R.append(b + tilt * h * t + bend + np.outer(np.cos(an) * rr, u) + np.outer(np.sin(an) * rr, v))
        K.loft(R, 'sponge')
    return K


def kelp(seed):      # gamtae (Ecklonia): a bare stipe with a crown of long, crinkled blades that hang outward
    r = np.random.default_rng(seed); K = Kit(); top = A((r.uniform(-.03, .03), r.uniform(-.03, .03), r.uniform(0.34, 0.44)))
    for i in range(5): a = i * TAU / 5; K.sweep([(0, 0, 0.035), (math.cos(a) * 0.035, math.sin(a) * 0.035, 0.012), (math.cos(a) * 0.065, math.sin(a) * 0.065, -0.02)], [0.008, 0.006, 0.003], 'stipe', n=5)
    K.sweep(curve([(0, 0, 0.0), (0.012, -0.008, 0.18), top], 3), [0.0105, 0.010, 0.0095, 0.009, 0.0085, 0.009, 0.012], 'stipe', n=7)
    for b in range(18):
        a = b * 2.39996 + r.uniform(-.2, .2); L = r.uniform(0.42, 0.66) * (1 if b else 0.9); w = r.uniform(0.042, 0.062); up = 1.30 - 0.058 * b; h = A((math.cos(a), math.sin(a), 0)); s = A((-h[1], h[0], 0)); n = 10; V = []; ph = r.uniform(0, 6); tw = r.uniform(-.7, .7); p = top.copy(); ang = up
        for i in range(n + 1):
            t = i / n; ang = up - 2.0 * t ** 1.3; d = h * math.cos(ang) + A((0, 0, math.sin(ang))); nn = -h * math.sin(ang) + A((0, 0, math.cos(ang))); g = tw * t; S = s * math.cos(g) + nn * math.sin(g); N = np.cross(S, d); W = w * (math.sin(math.pi * min(t * 0.92 + 0.07, 1)) ** 0.6) * (1 - 0.55 * t ** 4)
            for j, x in enumerate((-1, -0.45, 0, 0.45, 1)): V.append(p + S * x * W + N * ((0.018 if abs(x) == 1 else 0.007 if x else 0) * math.sin(i * 1.9 + ph + (x > 0) * 1.6)))
            p = p + d * L / n
        F = [(i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5) for i in range(n) for j in range(4)]; K.mesh(V, F, 'blade')
    return K


def coral():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mat('polyp', 0xE6DFD2, 0xD2C8B8, 26, bump=('dots', 120, 0.0022), ao=0.7); mat('bud', 0xF2DCD6, 0xD9AFA8, 55, bump=('dots', 95, 0.0045), ao=0.65); mat('trunk', 0xF0E8E2, 0xE2CFC9, 40, bump=('grain', 220, 0.0010), ao=0.7); mat('sponge', 0xE2D8C6, 0xC7B9A2, 40, bump=('grain', 130, 0.0035), ao=0.9)
    mat('stipe', 0x4A3A1E, 0x5A4826, 60, bump=('grain', 160, 0.0010), ao=0.6); mat('blade', 0x6B5A22, 0x8C7830, 16, wear=None, bump=('grain', 45, 0.0050), ao=0.45)
    def colour(name, p):
        t = np.clip(p[:, 2] / dict(stag=0.52, table=0.42, soft=0.5, tubes=0.55, kelp=0.7)[name[:-1]], 0, 1) ** 1.3; lo, hi = (A((0.36, 0.33, 0.32)), A((1.0, 0.98, 0.94))) if name[:4] != 'kelp' else (A((0.55, 0.55, 0.5)), A((1.0, 1.0, 0.9))); return lo + (hi - lo) * t[:, None]
    finish([('stag1', stag(3), 0.16), ('stag2', stag(11), 0.16), ('table1', table(5), 0.12), ('table2', table(8), 0.12), ('soft1', soft(2), 0.14), ('soft2', soft(9), 0.14), ('tubes1', tubes(4), 0.22), ('kelp1', kelp(6), 0.30), ('kelp2', kelp(13), 0.30)], 'coral', 1024, 'coral', colour)


def rock_nodes(kind):      # weathered stone, coralline crusts, a turf of algae on what faces up
    m = bpy.data.materials.new('rock_' + kind); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; L = nt.links.new; out = N('ShaderNodeOutputMaterial'); tc = N('ShaderNodeTexCoord'); geo = N('ShaderNodeNewGeometry')
    def noise(scale, detail=6, rough=0.6, off=0.0, dist=0.0): mp = N('ShaderNodeMapping'); mp.inputs['Location'].default_value = (off, off * 1.7, off * 0.6); L(tc.outputs['Object'], mp.inputs[0]); t = N('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail; t.inputs['Roughness'].default_value = rough; t.inputs['Distortion'].default_value = dist; L(mp.outputs[0], t.inputs['Vector']); return t.outputs['Fac']
    def rng(x, a, b, c=0.0, d=1.0): r = N('ShaderNodeMapRange'); r.interpolation_type = 'SMOOTHSTEP'; L(x, r.inputs[0]); [setattr(r.inputs[i + 1], 'default_value', q) for i, q in enumerate((a, b, c, d))]; return r.outputs[0]
    def math_(op, a, b): q = N('ShaderNodeMath'); q.operation = op; [L(v, q.inputs[i]) if hasattr(v, 'node') else setattr(q.inputs[i], 'default_value', v) for i, v in enumerate((a, b))]; return q.outputs[0]
    pits = rng(noise(28, 5, 0.65, 3.0), 0.36, 0.52); big = noise(5.5, 8, 0.62, 0.0, 0.6); crust = rng(noise(3.4, 5, 0.55, 9.0, 0.8), 0.53, 0.60); warts = noise(48, 3, 0.5, 5.0)
    if kind == 'nor':
        h = math_('ADD', math_('ADD', math_('MULTIPLY', big, 0.055), math_('MULTIPLY', pits, 0.010)), math_('MULTIPLY', math_('MULTIPLY', crust, warts), 0.010)); b = N('ShaderNodeBump'); b.inputs['Distance'].default_value = 1; b.inputs['Strength'].default_value = 1; L(h, b.inputs['Height']); s = N('ShaderNodeBsdfDiffuse'); L(b.outputs[0], s.inputs['Normal']); L(s.outputs[0], out.inputs[0]); return m
    def mix(f, a, b, op='MIX'):
        q = N('ShaderNodeMix'); q.data_type = 'RGBA'; q.blend_type = op; L(f, q.inputs[0]) if hasattr(f, 'node') else setattr(q.inputs[0], 'default_value', f)
        for i, c in ((6, a), (7, b)): L(c, q.inputs[i]) if hasattr(c, 'node') else setattr(q.inputs[i], 'default_value', tuple(lin(c)) + (1,))
        return q.outputs[2]
    c = mix(rng(big, 0.35, 0.65), 0x55544E, 0x9A9486); c = mix(math_('MULTIPLY', math_('SUBTRACT', 1.0, pits), 0.7), c, 0x2E2C2A)
    c = mix(math_('MULTIPLY', crust, 0.85), c, mix(rng(warts, 0.35, 0.65), 0x9C5F74, 0xC99AA0)); c = mix(math_('MULTIPLY', rng(noise(4.4, 4, 0.5, 21.0, 0.5), 0.60, 0.66), 0.9), c, mix(rng(warts, 0.3, 0.7), 0xB9712F, 0xD9A25A))      # pink coralline, orange sponge
    sep = N('ShaderNodeSeparateXYZ'); L(geo.outputs['Normal'], sep.inputs[0]); up = rng(math_('ADD', sep.outputs[2], math_('MULTIPLY', noise(11, 5, 0.6, 14.0), 0.9)), 0.72, 1.15); c = mix(math_('MULTIPLY', up, 0.85), c, mix(rng(noise(60, 3, 0.6, 2.0), 0.35, 0.65), 0x3F4A22, 0x7E8438))
    ao = N('ShaderNodeAmbientOcclusion'); ao.samples = 8; ao.inputs['Distance'].default_value = 0.35; cc = N('ShaderNodeCombineColor'); k = rng(ao.outputs['AO'], 0.15, 1.0, 0.25, 1.0); [L(k, cc.inputs[i]) for i in range(3)]; c = mix(1.0, c, cc.outputs[0], 'MULTIPLY'); e = N('ShaderNodeEmission'); L(c, e.inputs[0]); L(e.outputs[0], out.inputs[0]); return m


def rock(seed, sx, sy, sz, cuts, sub=4):      # a boulder: a ball cut by random planes, softened, cracked and undercut at the foot
    r = np.random.default_rng(seed); K = Kit(); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); V = A([v.co[:] for v in bm.verts]); F = [[v.index for v in f.verts] for f in bm.faces]; bm.free(); D = V.copy(); R = np.ones(len(V))
    for i in range(cuts): n = unit(r.normal(size=3) * (1, 1, 0.8)); d = r.uniform(0.62, 0.90); c = D @ n; R = np.minimum(R, np.where(c > 0.05, d / np.maximum(c, 0.05), 9))
    R = relax(R, A([(f[i], f[(i + 1) % 3]) for f in F for i in range(3)]), 2); R *= 0.90 + 0.20 * noise3(D * 2.3 + seed) + 0.09 * noise3(D * 6 + seed * 2); crack = np.abs(noise3(D * 1.9 + seed * 3) - 0.5); R *= 1 - 0.13 * np.exp(-(crack / 0.022) ** 2)
    P = D * R[:, None] * (sx, sy, sz); lay = noise3(np.stack([P[:, 2] * 7, np.full(len(P), seed), np.zeros(len(P))], 1)); P[:, :2] *= (0.95 + 0.10 * lay)[:, None]; foot = smooth(-0.15, -0.5, P[:, 2] / sz); P[:, :2] *= (1 - 0.16 * foot)[:, None]; P[:, 2] = np.maximum(P[:, 2] + sz * 0.42, -0.12); K.mesh(P, F, 'rock').data.set_sharp_from_angle(angle=math.pi); return K


def rocks():
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS['rock'] = rock_nodes
    finish([('rock1', rock(2, 0.62, 0.50, 0.44, 9, 5), 0.055), ('rock2', rock(7, 0.50, 0.46, 0.62, 11, 5), 0.055), ('rock3', rock(12, 0.74, 0.52, 0.34, 8, 5), 0.055)], 'rocks', 1024, 'rocks', None, samples=8)


if '--rocks' not in sys.argv: coral()
if '--coral' not in sys.argv: rocks()
