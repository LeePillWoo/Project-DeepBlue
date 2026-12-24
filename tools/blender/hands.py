# The first-person arm: bare skin and dive glove + sleeve, one skeleton. Dev-time only.
#   blender -b human_base_meshes_bundle.blend --factory-startup --python tools/blender/hands.py
# Source: "Body Female - Realistic" by Dan Ulrich in Blender Studio's Human Base Meshes bundle v1.4.1 (CC0),
#   https://download.blender.org/demo/asset-bundles/human-base-meshes/
# The left arm is cut off the scan; its own fine sculpt (multires level 3) is baked onto level 1. Writes raw/rig/hands.json.
import bpy, sys, os, time
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

SRC = bpy.data.objects['GEO-body_female_realistic']
ARM_SETS = [9, 12, 21, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83]
# joints, read off the borders between the scan's face sets (metres, body space, z up)
J = dict(shoulder=(0.158, 0.022, 1.325), elbow=(0.2371, 0.0276, 1.0643), wrist=(0.343, -0.0249, 0.865))
LOOPS = [  # web, middle joint, end joint, nail
    [(0.3891, -0.0912, 0.7855), (0.3999, -0.1094, 0.7636), (0.4038, -0.1236, 0.7410), (0.4099, -0.1314, 0.7280)],
    [(0.3962, -0.0709, 0.7765), (0.4084, -0.0834, 0.7495), (0.4139, -0.0967, 0.7208), (0.4203, -0.1033, 0.7054)],
    [(0.3940, -0.0478, 0.7710), (0.4072, -0.0570, 0.7424), (0.4088, -0.0658, 0.7173), (0.4137, -0.0713, 0.7023)],
    [(0.3852, -0.0253, 0.7694), (0.3967, -0.0239, 0.7429), (0.4004, -0.0253, 0.7255), (0.4062, -0.0262, 0.7128)]]
F = []
for w, p, d, n in LOOPS:
    w, p, d, n = map(np.array, (w, p, d, n)); u = (w - p) / np.linalg.norm(w - p); F.append([w + u * 0.014, p, d, n + (n - d) * 0.28])
NAILS = [l[3] for l in LOOPS] + [(0.3544, -0.1385, 0.7982)]
W = np.array(J['wrist'])
t0, t1, t2, t3 = map(np.array, ((0.3468, -0.0808, 0.8258), (0.3452, -0.0979, 0.8246), (0.3504, -0.1234, 0.8036), (0.3544, -0.1385, 0.7982)))
F.append([W + (t0 - W) * 0.42 + np.array([0, -0.004, 0]), t1, t2, t3 + (t3 - t2) * 0.2])
BONES = ['upper', 'fore', 'twist', 'hand'] + [f'f{i}{k}' for i in range(5) for k in range(3)]


def arm_mesh(level, name):
    for m in SRC.modifiers:
        if m.type == 'MULTIRES': m.levels = m.render_levels = m.sculpt_levels = level
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); me = bpy.data.meshes.new_from_object(SRC.evaluated_get(dg), depsgraph=dg)
    base = np.empty(len(SRC.data.polygons), np.int32); SRC.data.attributes['.sculpt_face_set'].data.foreach_get('value', base)
    c = np.empty(len(me.polygons) * 3); me.polygons.foreach_get('center', c); c = c.reshape(-1, 3)
    corners = np.empty(len(base), np.int32); SRC.data.polygons.foreach_get('loop_total', corners); fs = np.repeat(base, corners * 4 ** (level - 1)); keep = np.isin(fs, ARM_SETS) & (c[:, 0] > 0)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f, k in zip(bm.faces, keep) if not k], context='FACES'); bm.to_mesh(me); bm.free()
    if me.attributes.get('custom_normal'): me.attributes.remove(me.attributes['custom_normal'])
    if me.attributes.get('sharp_face'): me.attributes.remove(me.attributes['sharp_face'])
    at = me.attributes.new('fs', 'INT', 'FACE'); at.data.foreach_set('value', fs[keep].astype(np.int32))
    me.materials.clear(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.update()
    print('ARM', name, len(me.vertices), len(me.polygons)); return ob


unit = lambda v: v / np.linalg.norm(v)
Lat = unit(F[0][0] - F[3][0]); Fwd = unit(np.mean([f[0] for f in F[:4]], 0) - W); Dor = unit(np.cross(Lat, Fwd)); Dor = Dor if Dor[0] > 0 else -Dor; Lat = unit(Lat - Dor * (Lat @ Dor))
E_, S_ = np.array(J['elbow']), np.array(J['shoulder'])


def nail_mask(me):
    """Per vertex: 1 on the scan's own nail plates (each is a face set of its own), feathered by one ring."""
    fs = np.empty(len(me.polygons), np.int32); me.attributes['fs'].data.foreach_get('value', fs); c = np.empty(len(fs) * 3); me.polygons.foreach_get('center', c); c = c.reshape(-1, 3)
    ids = [s for s in np.unique(fs) if s >= 64]; cen = {s: c[fs == s].mean(0) for s in ids}; pick = [min(ids, key=lambda s: np.linalg.norm(cen[s] - q)) for q in NAILS]
    vi = np.empty(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', vi); n = np.empty(len(fs), np.int64); me.polygons.foreach_get('loop_total', n); on = np.repeat(np.isin(fs, pick), n)
    print('NAILS', pick); return np.bincount(vi, on.astype(float), len(me.vertices)) / np.maximum(np.bincount(vi, minlength=len(me.vertices)), 1)


def frame(P):
    """Per vertex: nearest finger, joint, distance along it, angle from the back of the hand, radius; and how far up the arm it is (m from the wrist, + toward the elbow)."""
    best = np.full(len(P), 9.0); fi = np.zeros(len(P), int); ji = fi.copy(); tt = np.zeros(len(P)); ang = tt.copy(); rad = tt.copy()
    for i, f in enumerate(F):
        for k in range(3):
            a, b = f[k], f[k + 1]; d = b - a; L2 = d @ d; t = np.clip((P - a) @ d / L2, 0, 1); r = P - a - t[:, None] * d; q = np.linalg.norm(r, axis=1)
            u = unit(d); dn = unit(Dor - u * (Dor @ u)) if i < 4 else unit(np.cross(unit(F[4][2] - F[4][1]), unit(Fwd)) if False else (Dor * 0.55 + Lat * 0.8) - u * ((Dor * 0.55 + Lat * 0.8) @ u)); s = np.cross(u, dn)
            m = q < best; best[m] = q[m]; fi[m] = i; ji[m] = k; tt[m] = t[m]; ang[m] = np.arctan2(r[m] @ s, r[m] @ dn); rad[m] = q[m]
    up = unit(E_ - W); arm = (P - W) @ up; return dict(f=fi, j=ji, t=tt, a=ang, r=rad, arm=arm, finger=smooth(0.012, -0.004, arm))


def creases(P, N, fr):
    """Folds over the finger joints: fine wrinkles on the back, one or two deeper creases on the palm side."""
    h = np.zeros(len(P))
    for i, f in enumerate(F):
        for k in (1, 2):
            d = unit(f[k + 1] - f[k - 1]); s = (P - f[k]) @ d; m = (fr['f'] == i) & (np.linalg.norm(P - f[k], axis=1) < 0.017); up = np.cos(fr['a']); wob = (noise3(P * 420, i) - 0.5) * 0.0016
            h = np.minimum(h, np.where(m, -0.00022 * smooth(0.25, 0.8, up) * np.exp(-(s / 0.0042) ** 2) * (0.5 + 0.5 * np.cos((s + wob) / 0.0019 * 6.283)) - 0.0004 * smooth(0.2, -0.4, up) * np.exp(-((np.abs(s + wob * 0.5) - (0.0011 if k == 1 else 0)) / 0.0005) ** 2), 0))
    return h


def skin(ob):
    me = ob.data; P, N, e = coords(me), normals(me), edges(me); fr = frame(P); n = len(P)
    dig = creases(P, N, fr); me.vertices.foreach_set('co', (P + N * dig[:, None]).ravel()); me.update()
    cav = ((relax(P, e, 6, 0.6) - P) * N).sum(1); wide = ((relax(P, e, 60, 0.6) - P) * N).sum(1)
    back = N @ Dor; c = np.tile(lin(0xD8A283), (n, 1)); mix = lambda c, col, k: c + (col - c) * np.clip(k, 0, 1)[:, None]
    big = noise3(P * 55) * 0.6 + noise3(P * 140, 2) * 0.4; c = c * (0.93 + 0.14 * big)[:, None]
    onhand = smooth(0.03, -0.02, fr['arm']); c = mix(c, lin(0xE0A48C), onhand * smooth(0.0, -0.5, back) * 0.75)                         # palm: pinker
    for f in F:                                                                                                                             # blood under the knuckles and fingertips
        for k, (w, r) in enumerate([(0.42, 0.013), (0.5, 0.010), (0.34, 0.008), (0.55, 0.011)]):
            c = mix(c, lin(0xC4705C), w * np.exp(-(np.linalg.norm(P - f[k], axis=1) / r) ** 2 * 0.8) * (0.45 + 0.55 * smooth(-0.3, 0.5, back) if k < 3 else 1))
    vein = np.abs(noise3(P * np.array([75, 75, 38]) + noise3(P * 40, 5)[:, None] * 1.6, 9) - 0.5); c = mix(c, lin(0xA08C86), smooth(0.03, 0.0, vein) * smooth(0.2, 0.7, back) * smooth(-0.075, -0.05, fr['arm']) * 0.12); c = mix(c, lin(0x9A5644), smooth(0, 0.0003, -dig) * 0.5)
    c = mix(c, lin(0x8E4A3A), smooth(0.00008, 0.0006, cav) * 0.55); c = mix(c, lin(0xEFC3A8), smooth(0.00006, 0.0005, -cav) * 0.3); c = c * (1 - 0.3 * smooth(0.0005, 0.004, wide))[:, None]
    k = nail_mask(me); c = mix(c, lin(0xA85A4A), smooth(0, 0.5, relax(k, e, 3, 0.6)) * 0.35); c = mix(c, lin(0xB81E33), smooth(0.18, 0.42, relax(k, e, 2, 0.6)))
    set_color(me, np.clip(c, 0, 1))


def glove(ob, fine):
    """Neoprene over the same arm: smoothed, thickened, with seams, a ribbed knuckle guard, grip dots in the palm and a strap."""
    me = ob.data; e = edges(me); P0 = coords(me); fr = frame(P0); on = fr['arm']
    P = relax(P0, e, 40 if fine else 5, 0.5); me.vertices.foreach_set('co', P.ravel()); me.update(); N = normals(me)
    N = relax(N, e, 10 if fine else 1, 0.5); N /= np.linalg.norm(N, axis=1)[:, None]
    back = N @ Dor; n = len(P); h = np.full(n, 0.0021); c = np.tile(lin(0x3B444D), (n, 1)); mix = lambda c, col, k: c + (col - c) * np.clip(k, 0, 1)[:, None]
    hand = smooth(0.004, -0.012, on); fing = hand * np.where((fr['f'] < 4) | (fr['j'] > 0), smooth(0.022, 0.012, fr['r']), 0) * np.where(fr['j'] == 0, smooth(0.25, 0.5, fr['t']), 1)
    arc = np.abs(np.abs(fr['a']) - 1.57) * fr['r']; seam = fing * np.exp(-(arc / 0.0009) ** 2)
    palm = hand * smooth(-0.25, -0.6, back)
    u, v = P @ Lat, P @ Fwd; g = 0.0042; row = np.floor(v / (g * 0.866)); du = (u / g + row * 0.5) % 1 - 0.5; dv = (v / (g * 0.866)) % 1 - 0.5; dots = smooth(0.34, 0.22, np.hypot(du, dv * 0.866)) * palm
    # knuckle guard: a pad over the four knuckles, ribbed across
    Kd = np.min([np.hypot((P - f[0]) @ Lat, ((P - f[0]) @ Fwd + 0.004) * 0.62) for f in F[:4]], 0); guard = smooth(0.0125, 0.0112, Kd) * smooth(0.15, 0.4, back) * hand; ribs = 0.5 + 0.5 * np.cos((P @ Fwd) / 0.0042 * 6.283)
    flex = np.zeros(n)
    for i, f in enumerate(F):
        for k in (1, 2):
            s = (P - f[k]) @ unit(f[k + 1] - f[k - 1]); flex = np.maximum(flex, np.where(fr['f'] == i, np.exp(-(s / 0.0065) ** 2) * (0.5 + 0.5 * np.cos(s / 0.0031 * 6.283)), 0) * smooth(0.1, 0.6, N @ Dor if i < 4 else np.cos(fr['a'])))
    strap = smooth(0.004, 0.006, on) * smooth(0.031, 0.029, on); hem = smooth(0.062, 0.0605, on); sleeve = 1 - hem
    fold = sleeve * (np.sin(on * 210 + 2.2 * noise3(P * 26) * 3 + 1.4 * np.arctan2(N @ Dor, N @ Lat)) * 0.5 + 0.5) ** 2 * (0.35 + 0.65 * np.exp(-((on - 0.225) / 0.05) ** 2) + 0.4 * np.exp(-((on - 0.085) / 0.03) ** 2))
    side = N @ Lat; stripe = sleeve * smooth(0.80, 0.83, side); edge = sleeve * np.exp(-((side - 0.80) / 0.03) ** 2)
    h = h + 0.0004 * seam + 0.0005 * dots + guard * (0.0009 + 0.0006 * ribs) + 0.0007 * flex + strap * 0.0014 + hem * 0.0011 + fold * 0.0011 - edge * 0.0003 + 0.00012 * (noise3(P * 900) - 0.5)
    c = c * (0.92 + 0.16 * noise3(P * 120))[:, None]; c = mix(c, lin(0x272D34), palm); c = mix(c, lin(0x15191D), guard); c = mix(c, lin(0x4A555F), guard * ribs * 0.5); c = mix(c, lin(0x59656F), dots * 0.8)
    c = mix(c, lin(0x35B5AE), seam * 0.95); c = mix(c, lin(0x12161A), strap); c = mix(c, lin(0x35B5AE), smooth(0.0011, 0.0005, np.abs(on - 0.0615))); c = mix(c, lin(0x35B5AE), smooth(0.0010, 0.0005, np.minimum(np.abs(on - 0.009), np.abs(on - 0.026))) * 0.6)
    c = mix(c, lin(0x2B333B), sleeve); c = mix(c, lin(0x1E8F8B), stripe); c = mix(c, lin(0x0D1114), edge * 0.8); c = c * (1 - 0.35 * sleeve * (1 - fold) * 0.5)[:, None]
    me.vertices.foreach_set('co', (P + N * h[:, None]).ravel()); me.update(); set_color(me, np.clip(c, 0, 1))


low = arm_mesh(1, 'low'); high = arm_mesh(3, 'high')
for o in list(bpy.data.objects):      # the full bodies would otherwise be fed to every bake
    if o not in (low, high): bpy.data.objects.remove(o)
P_ = coords(low.data)
for f, nail in zip(F, NAILS):      # the last bone ends inside the fingertip, not on the nail
    d = f[2]; u = unit(np.array(nail) - f[1]); s = (P_ - d) @ u; r = np.linalg.norm(P_ - d - s[:, None] * u, axis=1); m = (s > 0) & (r < 0.012) & (s < 0.035); q = P_[m & (s > 0.35 * s[m].max())]; ax = unit(q.mean(0) - d); f[3] = d + ax * (((q - d) @ ax).max() - 0.0055)
    print('TIP', np.linalg.norm(f[3] - d))
only(low); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
def favour_hand(me, k):
    """Give the hand's UV islands k times the texture of the arm's."""
    nl = len(me.loops); vi = np.empty(nl, np.int64); me.loops.foreach_get('vertex_index', vi); d = me.uv_layers.active.data; uv = np.empty(nl * 2); d.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    _, node = np.unique(np.concatenate([vi[:, None], np.round(uv * 1e5).astype(np.int64)], 1), axis=0, return_inverse=True); node = node.ravel(); root = np.arange(node.max() + 1)
    st = np.empty(len(me.polygons), np.int64); me.polygons.foreach_get('loop_start', st); face = np.searchsorted(st, np.arange(nl), 'right') - 1
    while True:      # label propagation over faces
        fm = np.full(len(st), 1 << 40); np.minimum.at(fm, face, root[node]); new = root.copy(); np.minimum.at(new, node, fm[face])
        if (new == root).all(): break
        root = new
    lab = root[node]; along = (coords(me)[vi] - W) @ unit(E_ - W)
    for l in np.unique(lab):
        m = lab == l; near = np.median(along[m]) < 0.02; print('ISLAND', l, m.sum(), 'hand' if near else 'arm')
        if near: uv[m] *= k
    d.foreach_set('uv', uv.ravel())
favour_hand(low.data, 1.55)
only(low); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=0.008); bpy.ops.object.mode_set(mode='OBJECT')

# skeleton + heat weights
ad = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', ad); bpy.context.scene.collection.objects.link(rig); only(rig); bpy.ops.object.mode_set(mode='EDIT')
def bone(name, a, b, parent):
    x = ad.edit_bones.new(name); x.head, x.tail = Vector(a), Vector(b); x.parent = ad.edit_bones.get(parent) if parent else None
bone('upper', S_, E_, None); bone('fore', E_, W, 'upper'); bone('hand', W, W + (F[1][0] - W) * 0.9, 'fore')
for i, f in enumerate(F):
    for k in range(3): bone(f'f{i}{k}', f[k], f[k + 1], f'f{i}{k - 1}' if k else 'hand')
bpy.ops.object.mode_set(mode='OBJECT'); only(low, rig); bpy.ops.object.parent_set(type='ARMATURE_AUTO')
low.modifiers.clear(); low.parent = None
# the wrist's roll is spread down the forearm: a second bone takes over toward the hand
tw = low.vertex_groups.new(name='twist'); fg = low.vertex_groups['fore']; k = 1 - np.clip(((coords(low.data) - W) @ unit(E_ - W)) / np.linalg.norm(E_ - W), 0, 1); k = smooth(0.1, 0.95, k)
for v in low.data.vertices:
    for g in list(v.groups):
        if g.group == fg.index: w = g.weight; fg.add([v.index], w * (1 - k[v.index]), 'REPLACE'); tw.add([v.index], w * k[v.index], 'REPLACE')
print('UNWEIGHTED', sum(1 for v in low.data.vertices if sum(g.weight for g in v.groups) < 0.5))

def copy(o, name):
    c = o.copy(); c.data = o.data.copy(); c.name = name; bpy.context.scene.collection.objects.link(c); return c

lowG, highG = copy(low, 'lowG'), copy(high, 'highG')
out = dict(bones=BONES, joints=dict(shoulder=yup(S_), elbow=yup(E_), wrist=yup(W), fingers=[[yup(q) for q in f] for f in F]), axes=dict(lat=yup(Lat), fwd=yup(Fwd), dor=yup(Dor)), variants={})
skin(high); glove(highG, True); glove(lowG, False)
for key, lo, hi, cage in (('bare', low, high, 0.0012), ('glove', lowG, highG, 0.0018)):
    T = os.path.join(OUT, key)
    diff = bake(lo, hi, 1024, 'COLOR', T + '_diff.webp', cage, cage * 3, 82); nor = bake(lo, hi, 1024, 'NORMAL', T + '_nor.webp', cage, cage * 3, 84)
    out['variants'][key] = dict(parts=[part(lo, key, BONES)], mats=[dict(name=key, diff=diff, nor=nor, orm=None, metal=False, rough=0.5, metalF=0)])
write('hands', out)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'hands.blend'), copy=True)
