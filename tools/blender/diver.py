# The diver's body and gear: wetsuit and hood over the same scanned body the arms come from, with vest, tank, hoses, belt, knife, mask and fins. Dev-time only.
#   blender -b human_base_meshes_bundle.blend --factory-startup --python tools/blender/diver.py
# Body: "Body Female - Realistic" by Dan Ulrich, Blender Studio Human Base Meshes v1.4.1 (CC0). The gear is our own. The arms are left off (hands.py makes them). Writes raw/rig/diver.json.
import bpy, sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from kit import *
SRC = bpy.data.objects['GEO-body_female_realistic']; ARM_SETS = [9, 12, 21] + list(range(64, 84))
SH = np.array([0.158, 0.022, 1.325])
unit = lambda v: v / np.linalg.norm(v)


def body_mesh(level, name):
    for m in SRC.modifiers:
        if m.type == 'MULTIRES': m.levels = m.render_levels = m.sculpt_levels = level
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); me = bpy.data.meshes.new_from_object(SRC.evaluated_get(dg), depsgraph=dg)
    base = np.empty(len(SRC.data.polygons), np.int32); SRC.data.attributes['.sculpt_face_set'].data.foreach_get('value', base)
    if level: corners = np.empty(len(base), np.int32); SRC.data.polygons.foreach_get('loop_total', corners); base = np.repeat(base, corners * 4 ** (level - 1))
    c = np.empty(len(me.polygons) * 3); me.polygons.foreach_get('center', c); c = c.reshape(-1, 3)
    # the other arm: the mirror image of the marked one
    arm = np.isin(base, ARM_SETS) & (c[:, 0] > 0)
    if level == 0: body_mesh.box = None
    kd = np.round(np.abs(c[arm]) if False else c[arm] * [-1, 1, 1], 3); from mathutils import kdtree
    t = kdtree.KDTree(len(kd)); [t.insert(p, i) for i, p in enumerate(kd)]; t.balance(); left = np.array([p[0] < -0.12 and t.find(p)[2] < 0.004 for p in c])
    print('ARMS', arm.sum(), left.sum())
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f, k in zip(bm.faces, arm | left) if k], context='FACES')
    bm.to_mesh(me); bm.free()
    for a in ('custom_normal', 'sharp_face'):
        if me.attributes.get(a): me.attributes.remove(me.attributes[a])
    me.materials.clear(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.update(); print('BODY', name, len(me.vertices), len(me.polygons)); return ob


low = body_mesh(0, 'low'); high = body_mesh(2, 'high')
for o in list(bpy.data.objects):
    if o not in (low, high): bpy.data.objects.remove(o)
P0 = coords(low.data)
def slice_(z, x0=0.0, x1=9.0, h=0.012): m = (np.abs(P0[:, 2] - z) < h) & (P0[:, 0] > x0) & (P0[:, 0] < x1); q = P0[m]; return (q.min(0) + q.max(0)) / 2, q
HIP = np.array([0.088, slice_(0.86)[0][1], 0.865]); KNEE = slice_(0.455, 0.02)[0]; ANK = slice_(0.09, 0.02)[0]
foot = P0[(P0[:, 2] < 0.07) & (P0[:, 0] > 0)]; TOE = np.array([foot[foot[:, 1].argmin()][0], foot[:, 1].min(), 0.02]); HEEL = np.array([ANK[0], foot[:, 1].max(), 0.03])
face = P0[(np.abs(P0[:, 0]) < 0.01) & (P0[:, 2] > 1.42)]; NOSE = face[face[:, 1].argmin()]; HEAD = P0[P0[:, 2] > 1.45]; TOP = P0[:, 2].max()
back = lambda z: slice_(z, -0.05, 0.05)[1][:, 1].max(); front = lambda z: slice_(z, -0.05, 0.05)[1][:, 1].min()
print('MARKS hip', HIP, 'knee', KNEE, 'ankle', ANK, 'toe', TOE, 'heel', HEEL, 'nose', NOSE, 'top', TOP, 'back', back(1.2), back(1.35), 'front', front(1.2), 'head', HEAD.min(0), HEAD.max(0))


def suit(ob, fine):
    """Neoprene: smoothed, thickened, panelled, with a hood and the bare face."""
    me = ob.data; e = edges(me); A = coords(me); headk = smooth(1.40, 1.44, A[:, 2]); facek = 0
    ey = NOSE[2] + 0.028; q = np.hypot(A[:, 0] / 0.056, (A[:, 2] - (NOSE[2] + 0.004)) / 0.078); front_ = A[:, 1] < HEAD[:, 1].mean() - 0.012; facek = np.where(front_, smooth(1.03, 0.97, q), 0) * (A[:, 2] > 1.38)
    P = relax(A, e, 50 if fine else 4, 0.5); P = P + (A - P) * np.clip(facek + smooth(0.09, 0.05, A[:, 2]), 0, 1)[:, None]; me.vertices.foreach_set('co', P.ravel()); me.update(); N = relax(normals(me), e, 6 if fine else 1, 0.5); N /= np.linalg.norm(N, axis=1)[:, None]
    ax_, z = np.abs(P[:, 0]), P[:, 2]; n = len(P); mix = lambda c, col, k: c + (col - c) * np.clip(k, 0, 1)[:, None]; c = np.tile(lin(0x2B333B), (n, 1)) * (0.92 + 0.16 * noise3(P * 90))[:, None]; h = np.full(n, 0.0026)
    def seam(d, col=None): return np.exp(-(d / 0.0011) ** 2)
    arm_d = np.linalg.norm(P - np.where(P[:, :1] < 0, SH * [-1, 1, 1], SH), axis=1); sd = seam(z - 0.985) + seam(z - (0.80 + ax_ * 0.55)) * (z < 0.95) + seam(P[:, 0]) * (P[:, 1] > 0) * (z > 0.9) * (z < 1.40) + seam(z - 1.405); legs = z < 0.80
    la = np.arctan2(P[:, 1] - np.interp(z, [ANK[2], KNEE[2], HIP[2]], [ANK[1], KNEE[1], HIP[1]]), ax_ - np.interp(z, [ANK[2], KNEE[2], HIP[2]], [ANK[0], KNEE[0], HIP[0]]))
    side = smooth(0.42, 0.40, np.abs(la)) * smooth(0.985, 0.98, z) * smooth(0.10, 0.11, z); body_side = smooth(0.985, 0.99, z) * smooth(0.72, 0.75, np.abs(N[:, 0])) * smooth(1.27, 1.25, z)
    c = mix(c, lin(0x1E8F8B), side); c = mix(c, lin(0x1E8F8B), body_side); edge = np.exp(-((np.abs(la) - 0.41) / 0.03) ** 2) * (z < 0.98) * (z > 0.1); c = mix(c, lin(0x0D1114), edge * 0.8)
    knee = smooth(0.062, 0.058, np.hypot(ax_ - KNEE[0], (z - KNEE[2] - 0.005) * 0.72)) * (N[:, 1] < -0.1) * (z < 0.65); ribs = 0.5 + 0.5 * np.cos((z + 4 * (ax_ - KNEE[0]) ** 2) / 0.0105 * 6.283); c = mix(c, lin(0x15191D), knee); c = mix(c, lin(0x47525C), knee * ribs * 0.55)
    zipk = (np.abs(P[:, 0]) < 0.0055) * (P[:, 1] < 0) * smooth(0.99, 1.0, z) * smooth(1.40, 1.39, z); c = mix(c, lin(0x7B8790), zipk * (0.5 + 0.5 * np.cos(z / 0.0035 * 6.283))); c = mix(c, lin(0x0D1114), (np.abs(np.abs(P[:, 0]) - 0.0075) < 0.0018) * (P[:, 1] < 0) * (z > 0.99) * (z < 1.40) * 0.8)
    f = lambda z0, w, k: np.exp(-((z - z0) / w) ** 2) * k; wob = noise3(P * 24) * 6
    fold = (np.sin(z * 260 + wob + 2 * la) * 0.5 + 0.5) ** 2 * (f(KNEE[2], 0.05, 0.9) * (N[:, 1] > 0) + f(ANK[2] + 0.05, 0.03, 0.8) + f(0.86, 0.04, 0.5) + f(1.06, 0.05, 0.5) + 0.12)
    h = h - 0.0006 * np.clip(sd, 0, 1) + knee * (0.0012 + 0.0008 * ribs) + fold * 0.0022 - edge * 0.0004 + zipk * 0.001; c = mix(c, lin(0x0B0E10), np.clip(sd, 0, 1) * 0.7); c = c * (1 - 0.3 * smooth(0.6, 0.1, fold) * smooth(0.2, 0.9, f(KNEE[2], 0.05, 1)))[:, None]
    # face in the hood's opening, with a rolled edge
    sk = np.tile(lin(0xDDA68A), (n, 1)) * (0.94 + 0.12 * noise3(P * 60))[:, None]; lips = smooth(1.0, 0.7, np.hypot(P[:, 0] / 0.023, (z - (NOSE[2] - 0.030)) / 0.009)); sk = mix(sk, lin(0xB65A55), lips * 0.8); c = mix(c, sk, facek); rim = np.where(front_ & (z > 1.38), np.exp(-((q - 1.06) / 0.045) ** 2), 0); c = mix(c, lin(0x1E8F8B), rim * 0.9)
    h = h * (1 - facek) + rim * 0.0025; me.vertices.foreach_set('co', (P + N * h[:, None]).ravel()); me.update(); set_color(me, np.clip(c, 0, 1))


# skeleton: x > 0 is her left
BONES = ['hips', 'chest', 'head'] + [b + s for s in 'LR' for b in ('thigh', 'shin', 'foot', 'finA', 'finB')]
FIN = 0.56; mir = lambda p: np.array(p) * [-1, 1, 1]; J = dict(hips=np.array([0, HIP[1], 0.93]), chest=np.array([0, 0.02, 1.08]), head=np.array([0, 0.035, 1.40]))
fd = unit(np.array([TOE[0] - HEEL[0], TOE[1] - HEEL[1], 0])); FA = TOE + fd * 0.03 + [0, 0, 0.012]; FB = FA + fd * FIN * 0.45
for s, m in (('L', np.array), ('R', mir)): J.update({'thigh' + s: m(HIP), 'shin' + s: m(KNEE), 'foot' + s: m(ANK), 'finA' + s: m(FA), 'finB' + s: m(FB)})
tails = dict(hips=J['chest'], chest=J['head'], head=np.array([0, 0.02, TOP]))
for s, m in (('L', np.array), ('R', mir)): tails.update({'thigh' + s: m(KNEE), 'shin' + s: m(ANK), 'foot' + s: m(TOE)})
only(low); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=0.006); bpy.ops.object.mode_set(mode='OBJECT')
ad = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', ad); bpy.context.scene.collection.objects.link(rig); only(rig); bpy.ops.object.mode_set(mode='EDIT')
for b, t in tails.items(): x = ad.edit_bones.new(b); x.head, x.tail = Vector(J[b]), Vector(t); par = {'chest': 'hips', 'head': 'chest'}.get(b) or ('hips' if b.startswith('thigh') else b.replace('foot', 'shin') if b.startswith('foot') else b.replace('shin', 'thigh') if b.startswith('shin') else None); x.parent = ad.edit_bones.get(par) if par else None
bpy.ops.object.mode_set(mode='OBJECT'); only(low, rig); bpy.ops.object.parent_set(type='ARMATURE_AUTO'); low.modifiers.clear(); low.parent = None; bpy.data.objects.remove(rig)
print('UNWEIGHTED', sum(1 for v in low.data.vertices if sum(g.weight for g in v.groups) < 0.5))
skin0 = low.copy(); skin0.data = low.data.copy()      # the untouched torso, for cutting the vest
suit(high, True); suit(low, False)
bd, bn = bake(low, high, 1024, 'COLOR', os.path.join(OUT, 'diver_diff.webp'), 0.006, 0.02, 82), bake(low, high, 1024, 'NORMAL', os.path.join(OUT, 'diver_nor.webp'), 0.006, 0.02, 82)
only(low); mod = low.modifiers.new('d', 'DECIMATE'); mod.ratio = 0.62; bpy.ops.object.modifier_apply(modifier='d')

# ---------------------------------------------------------------- gear
mat('bcd', 0x20262C, 0x2A3138, 40, wear=0x3D4852, bump=('weave', 420, 0.0003)); mat('teal', 0x178F8A, 0x1FA39D, 30, wear=0x8FD8D2); mat('strap', 0x14181C, 0x1B2025, 80, bump=('lines', 420, 0.0005)); mat('tank', 0xC9CDC6, 0xE0E2DA, 18, wear=0x8A8F8C, ao=0.6); mat('tankband', 0xE0A81E, 0xEDB92F, 25, wear=0xF6DFA0)
mat('metal', 0x7F8A93, 0x98A3AB, 60, wear=0xDFE7EC); mat('black', 0x15181B, 0x1E2327, 50, wear=0x4A535B); mat('hose', 0x101315, 0x191D20, 60, bump=('lines', 260, 0.0008)); mat('lens', 0x0B2A38, 0x18516A, 14, ao=0.1); mat('orange', 0xD9581B, 0xE66A28, 40, wear=0xF3B08A); mat('lead', 0x3D444A, 0x4D565D, 40, wear=0x9AA5AD); mat('fin', 0x1C2227, 0x272E34, 14, wear=0x4E5963, bump=('grain', 500, 0.0003)); mat('finteal', 0x178F8A, 0x22AAA3, 12, wear=0x9FE0DB)
K = Kit(); H = Kit()
# vest: the torso's own surface pushed out, open in front, smoothed and given thickness
bm = bmesh.new(); bm.from_mesh(skin0.data); kill = []
for f in bm.faces:
    c = f.calc_center_median(); a = np.linalg.norm(np.array(c) * [np.sign(c.x) or 1, 1, 1] - SH - [0, 0, -0.01]); openw = 0.030 + 0.045 * float(smooth(1.10, 1.36, c.z))
    if not (1.02 < c.z < 1.385) or a < 0.092 or (c.y < 0.01 and abs(c.x) < openw) or (c.z > 1.35 and abs(c.x) < 0.062): kill.append(f)
bmesh.ops.delete(bm, geom=kill, context='FACES'); [bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True) for _ in range(14)]
bm.normal_update(); [setattr(v, 'co', v.co + v.normal * 0.020) for v in bm.verts]; [bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True) for _ in range(6)]
me = bpy.data.meshes.new('vest'); bm.to_mesh(me); bm.free(); v = bpy.data.objects.new('vest', me); bpy.context.scene.collection.objects.link(v); only(v)
d = v.modifiers.new('d', 'DECIMATE'); d.ratio = 0.5; s = v.modifiers.new('s', 'SOLIDIFY'); s.thickness = 0.017; s.offset = -0.2; b = v.modifiers.new('b', 'BEVEL'); b.width = 0.006; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = 1.0; [bpy.ops.object.modifier_apply(modifier=x) for x in ('d', 's', 'b')]
while v.data.uv_layers: v.data.uv_layers.remove(v.data.uv_layers[0])
v.data.materials.clear(); v.data.materials.append(bpy.data.materials.new('bcd')); v.vertex_groups.clear(); v.vertex_groups.new(name='chest').add(list(range(len(v.data.vertices))), 1, 'REPLACE'); v.data.polygons.foreach_set('use_smooth', [True] * len(v.data.polygons)); print('VEST', len(v.data.polygons)); K.obs.append(v)
W = coords(v.data); vy = lambda x, z, r=0.02: W[(np.abs(W[:, 0] - x) < r) & (np.abs(W[:, 2] - z) < r) & (W[:, 1] < 0.03)][:, 1].min() if ((np.abs(W[:, 0] - x) < r) & (np.abs(W[:, 2] - z) < r) & (W[:, 1] < 0.03)).any() else front(z) - 0.02
for s in (-1, 1):
    for z in (1.10, 1.285):      # pockets' straps, buckles and rings
        x = s * (0.085 if z < 1.2 else 0.098); y = vy(x, z); K.box((0.040, 0.006, 0.022), 'strap', (x, y - 0.002, z), (0, 0, s * 0.35), 0.002, 1, 'chest'); K.box((0.026, 0.008, 0.030), 'black', (x, y - 0.006, z), (0, 0, s * 0.35), 0.003, 1, 'chest')
    x = s * 0.105; y = vy(x, 1.17); K.box((0.070, 0.022, 0.085), 'bcd', (x, y + 0.001, 1.165), (0, 0, s * 0.45), 0.009, 1, 'chest'); K.box((0.066, 0.006, 0.010), 'teal', (x + s * 0.002, y - 0.012, 1.195), (0, 0, s * 0.45), 0.002, 1, 'chest')
    t = np.arange(14) / 14 * 6.283; y = vy(s * 0.095, 1.245); K.sweep(np.stack([s * 0.098 + np.cos(t) * 0.0125, np.full(14, y - 0.007), 1.235 + np.sin(t) * 0.0145], 1), 0.0019, 'metal', 'chest', 6, True)
y = min(front(1.13), front(1.09)) - 0.012; K.sweep(curve([(-0.10, vy(-0.10, 1.115) + 0.004, 1.115), (-0.045, y + 0.004, 1.115), (0, y, 1.115), (0.045, y + 0.004, 1.115), (0.10, vy(0.10, 1.115) + 0.004, 1.115)], 5), 0.0032, 'strap', 'chest', 8, flat=5.0); K.box((0.046, 0.010, 0.036), 'black', (0, y - 0.004, 1.115), r=0.004, bone='chest')
# tank on the back, with boot, bands, valve and first stage
ty = back(1.22) + 0.028 + 0.083; T0 = np.array([0, ty, 0.80]); K.lathe([(0.030, 0.010), (0.070, 0.012), (0.082, 0.035), (0.0825, 0.10), (0.0825, 0.50), (0.079, 0.535), (0.062, 0.575), (0.032, 0.600), (0.021, 0.606), (0.021, 0.625)], 'tank', T0, n=28, bone='chest')
K.lathe([(0.078, 0.0), (0.0865, 0.004), (0.0865, 0.082), (0.084, 0.088)], 'black', T0, n=28, bone='chest'); K.lathe([(0.0832, 0.40), (0.0838, 0.402), (0.0838, 0.455), (0.0832, 0.457)], 'tankband', T0, n=28, bone='chest')
for z in (0.26, 0.355): K.lathe([(0.083, -0.020), (0.0872, -0.018), (0.0872, 0.018), (0.083, 0.020)], 'strap', T0 + [0, 0, z], n=28, bone='chest'); K.box((0.05, 0.012, 0.030), 'metal', T0 + [0.0, 0.089, z], r=0.003, bone='chest')
K.box((0.11, 0.035, 0.30), 'black', (0, back(1.22) + 0.022, 1.12), r=0.012, bone='chest'); V0 = T0 + [0, 0, 0.645]; K.lathe([(0.017, -0.02), (0.019, 0.0), (0.019, 0.030), (0.012, 0.036)], 'metal', V0, n=14, bone='chest'); K.lathe([(0.008, 0), (0.008, 0.022), (0.019, 0.024), (0.0205, 0.030), (0.0205, 0.044), (0.016, 0.048)], 'black', V0 + [0.016, 0, 0.010], (1, 0, 0), 14, 'chest'); K.lathe([(0.016, 0), (0.021, 0.004), (0.021, 0.034), (0.015, 0.040)], 'metal', V0 + [0, -0.018, 0.010], (0, -1, 0), 16, 'chest')
# hoses: second stage over the right shoulder, spare on the right, inflator on the left, gauge on the left
F1 = V0 + [0, -0.042, 0.012]; M = np.array([0, NOSE[1] - 0.012, NOSE[2] - 0.040])
H.sweep(curve([F1 + [-0.016, 0, 0], F1 + [-0.075, -0.010, 0.010], (-0.140, F1[1] - 0.075, F1[2] - 0.010), (-0.150, -0.045, F1[2] - 0.005), (-0.105, M[1] - 0.012, M[2] + 0.002), M + [-0.034, -0.004, 0]], 5), 0.0058, 'hose', 'head', 8)
K.sweep(curve([F1 + [-0.012, 0.004, -0.012], (-0.115, 0.115, 1.35), (-0.170, 0.075, 1.22), (-0.150, -0.055, 1.08), (-0.098, vy(-0.095, 1.06) - 0.012, 1.10)], 5), 0.0055, 'tankband', 'chest', 8); K.lathe([(0.012, 0), (0.030, 0.004), (0.032, 0.014), (0.024, 0.022), (0.008, 0.024)], 'tankband', (-0.098, vy(-0.095, 1.06) - 0.014, 1.095), (0, -1, 0.2), 18, 'chest')
K.sweep(curve([F1 + [0.012, 0.002, 0.0], (0.075, 0.085, 1.415), (0.098, 0.010, 1.402), (0.088, vy(0.092, 1.33) - 0.012, 1.33), (0.076, vy(0.08, 1.23) - 0.016, 1.215)], 5), 0.0085, 'hose', 'chest', 9); K.box((0.024, 0.026, 0.058), 'black', (0.075, vy(0.08, 1.2) - 0.020, 1.188), (0.1, 0, 0.1), 0.007, 1, 'chest'); K.lathe([(0.007, 0), (0.007, 0.005), (0.005, 0.006)], 'orange', (0.075, vy(0.08, 1.2) - 0.032, 1.200), (0, -1, 0), 10, 'chest')
K.sweep(curve([F1 + [0.012, 0.004, -0.012], (0.120, 0.110, 1.32), (0.168, 0.060, 1.16), (0.150, -0.060, 1.03), (0.110, -0.105, 0.99)], 5), 0.0050, 'hose', 'chest', 8); K.box((0.052, 0.022, 0.095), 'black', (0.108, -0.112, 0.965), (0.25, 0, 0.35), 0.010, 1, 'chest')
for z in (0.988, 0.944): K.lathe([(0.020, 0), (0.020, 0.002), (0.017, 0.003)], 'finteal' if z > 0.96 else 'metal', np.array([0.1125, -0.124 - (0.988 - z) * -0.25, z]), (0.34, -0.9, 0.24), 16, 'chest')
# weight belt
r_ = []
for a in np.arange(28) / 28 * 6.283:
    m = slice_(0.965, -9, 9)[1]; d_ = np.array([np.cos(a), np.sin(a)]); r_.append(max((m[:, :2] - [0, m[:, 1].mean()]) @ d_)); my = m[:, 1].mean()
ring = lambda a, k=0.012: np.array([np.cos(a) * (np.interp(a % 6.283, np.arange(29) / 28 * 6.283, r_ + r_[:1]) + k), my + np.sin(a) * (np.interp(a % 6.283, np.arange(29) / 28 * 6.283, r_ + r_[:1]) + k), 0.955])
K.sweep([ring(a, 0.010) for a in np.arange(28) / 28 * 6.283], 0.0034, 'strap', 'hips', 8, True, flat=7.0)
for a in (0.35, 0.95, 2.19, 2.79, 3.9, 5.5): p = ring(a, 0.020); K.box((0.058, 0.024, 0.056), 'lead', p, (0, 0, a - 1.571), 0.008, 1, 'hips')
K.box((0.055, 0.010, 0.048), 'metal', ring(-1.571, 0.016), r=0.003, bone='hips')
# knife on the right calf
kx = np.array([-(ANK[0] * 0.45 + KNEE[0] * 0.55), 0, 0]); kc = slice_(0.27, 0.02)[1]; ko = -kc[:, 0].max() - 0.010; ky = kc[:, 1].mean()
K.box((0.016, 0.034, 0.165), 'black', (ko, ky, 0.255), r=0.006, bone='shinR'); K.box((0.018, 0.026, 0.085), 'orange', (ko - 0.001, ky, 0.375), r=0.007, bone='shinR'); K.box((0.020, 0.040, 0.008), 'metal', (ko, ky, 0.335), r=0.002, bone='shinR')
for z in (0.20, 0.31):
    m = slice_(z, 0.02)[1]; cx, cy = (m[:, 0].min() + m[:, 0].max()) / 2, (m[:, 1].min() + m[:, 1].max()) / 2; t = np.arange(18) / 18 * 6.283; K.sweep(np.stack([-(cx + np.cos(t) * ((m[:, 0].max() - m[:, 0].min()) / 2 + 0.006)), cy + np.sin(t) * ((m[:, 1].max() - m[:, 1].min()) / 2 + 0.006), np.full(18, z)], 1), 0.0024, 'strap', 'shinR', 6, True, flat=4.0)
def low_co(o, k): return o.data.vertices[k].co
def quadrow(ps):      # which row of the blade a face belongs to (the tip bows out, so go by the edge-relative length)
    t = []
    for p in ps: x = p @ fd / FIN; u = np.clip(p @ np.array([-fd[1], fd[0], 0]) / (0.102 + 0.012 * x), -1, 1); t.append(x / (0.93 + 0.045 / FIN * (1 - u * u) - 0.02 / FIN * (abs(u) < 0.25)))
    return int(np.floor(np.mean(t) * 14 + 0.02))
# fins: foot pocket, side rails, ribbed blade with a teal tip
for s, S_ in ((1, 'L'), (-1, 'R')):
    mm = lambda p: np.array(p) * [s, 1, 1]; lat = np.array([-fd[1], fd[0], 0]); flen = np.linalg.norm((TOE - HEEL)[:2]); rings = []
    pc = lambda t: HEEL + fd * flen * t; sect = [(0.10, 0.034, 0.030, 0.034), (0.30, 0.037, 0.040, 0.044), (0.48, 0.042, 0.038, 0.040), (0.70, 0.050, 0.030, 0.032), (0.90, 0.052, 0.023, 0.025), (1.06, 0.050, 0.017, 0.018), (1.16, 0.048, 0.009, 0.013)]
    for t, w, h, z in sect: a = np.arange(20) / 20 * 6.283; rings.append(np.array([mm(pc(t) * [1, 1, 0] + lat * np.cos(x) * w + [0, 0, z + np.sin(x) * h * (1 if np.sin(x) > 0 else 0.92)]) for x in a]))
    K.loft(rings, 'black', 'foot' + S_)
    K.sweep(curve([mm(pc(0.30) + lat * 0.040 + [0, 0, 0.018]), mm(pc(0.05) + lat * 0.035 + [0, 0, 0.030]), mm(HEEL - fd * 0.006 + [0, 0, 0.032]), mm(pc(0.05) - lat * 0.035 + [0, 0, 0.030]), mm(pc(0.30) - lat * 0.040 + [0, 0, 0.018])], 5), 0.0036, 'strap', 'foot' + S_, 8, flat=3.2)
    base_ = TOE * [1, 1, 0] - fd * 0.045 + [0, 0, 0.014]; wd = lambda t: 0.050 + 0.052 * float(smooth(0, 0.45, t)) + 0.012 * t; NT, NW = 15, 13; Vt, Vb, Fc = [], [], []
    for i in range(NT):
        t = i / (NT - 1)
        for j in range(NW):
            u = j / (NW - 1) * 2 - 1; tip = 0.045 * (1 - u * u) * t - 0.02 * t * (abs(u) < 0.25); rib = 0.0022 * np.cos(u * 3.5 * 2 * np.pi) * smooth(0.05, 0.25, t); p = base_ + fd * (t * FIN * 0.93 + tip) + lat * u * wd(t); th = 0.0045 - 0.0028 * t; Vt.append(mm(p + [0, 0, rib + th])); Vb.append(mm(p + [0, 0, rib - th]))
    n = NT * NW; quad = lambda i, j: (i * NW + j, i * NW + j + 1, (i + 1) * NW + j + 1, (i + 1) * NW + j); Fc = [quad(i, j) for i in range(NT - 1) for j in range(NW - 1)]; Fc = Fc + [tuple(n + k for k in q[::-1]) for q in Fc]; rimv = [j for j in range(NW)] + [i * NW + NW - 1 for i in range(1, NT)] + [(NT - 1) * NW + j for j in range(NW - 2, -1, -1)] + [i * NW for i in range(NT - 2, 0, -1)]; Fc += [(rimv[k], rimv[k - 1], n + rimv[k - 1], n + rimv[k]) for k in range(len(rimv))]
    ob = K.mesh(Vt + Vb, Fc, 'fin', 'finA' + S_); ob.data.materials.append(bpy.data.materials.get('finteal') or bpy.data.materials.new('finteal'))
    for f in ob.data.polygons: row = min(quadrow([(np.array(low_co(ob, k)) * [s, 1, 1] - base_) for k in f.vertices]), NT - 2); f.material_index = 1 if row >= NT - 4 else 0
    rails = [K.sweep([mm(base_ + fd * t * FIN * 0.90 + lat * q * wd(t) + [0, 0, 0.002]) for t in np.linspace(0, 1, 9)], np.linspace(0.0062, 0.0030, 9), 'black', 'finA' + S_, 7, flat=1.7) for q in (-1, 1)]
    for ob in [ob] + rails:      # the blade bends: weight runs foot → finA → finB
        ob.vertex_groups.clear(); g = [ob.vertex_groups.new(name=x + S_) for x in ('foot', 'finA', 'finB')]
        for v_ in ob.data.vertices: t = float((np.array(v_.co) * [s, 1, 1] - base_) @ fd / FIN); kb = float(smooth(0.25, 0.75, t)); ka = float(smooth(0.0, 0.22, t)); g[0].add([v_.index], 1 - ka, 'REPLACE'); g[1].add([v_.index], ka * (1 - kb), 'REPLACE'); g[2].add([v_.index], ka * kb, 'REPLACE')
# mask, strap, second stage
E_ = np.array([0, NOSE[1] + 0.012, NOSE[2] + 0.030]); sq = lambda w, h, y, p=3.2, n=28, drop=0.0: np.stack([np.sign(np.cos(a := np.arange(n) / n * 6.283)) * np.abs(np.cos(a)) ** (2 / p) * w, E_[1] + y + 0.030 * (np.abs(np.cos(a)) ** 3) * (w / 0.07), E_[2] + np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / p) * h - drop * (np.sin(a) < 0) * (np.abs(np.cos(a)) < 0.45)], 1)
H.loft([sq(0.066, 0.036, 0.030, drop=0.012), sq(0.070, 0.039, 0.010, drop=0.012), sq(0.074, 0.041, -0.010, drop=0.010), sq(0.076, 0.042, -0.020, drop=0.008), sq(0.076, 0.042, -0.027, drop=0.008), sq(0.070, 0.037, -0.030, drop=0.007)], 'black', 'head', cap=False); H.loft([sq(0.0705, 0.0375, -0.0275, drop=0.007), sq(0.066, 0.033, -0.0285, drop=0.006), sq(0.035, 0.017, -0.0325, drop=0.0)], 'lens', 'head')
H.loft([sq(0.0765, 0.0425, -0.0165, drop=0.008), sq(0.0785, 0.0445, -0.0185, drop=0.008), sq(0.0785, 0.0445, -0.0245, drop=0.008), sq(0.0765, 0.0425, -0.0262, drop=0.008)], 'teal', 'head', cap=False); H.box((0.010, 0.006, 0.030), 'teal', E_ + [0, -0.031, 0.0], r=0.002, bone='head')
hw = np.abs(P0[(np.abs(P0[:, 2] - E_[2]) < 0.01)][:, 0]).max(); hb = P0[(np.abs(P0[:, 2] - E_[2]) < 0.01)][:, 1].max()
H.sweep(curve([(0.074, E_[1] - 0.005, E_[2]), (hw + 0.010, 0.02 + E_[1] * 0.4, E_[2] + 0.002), (hw + 0.005, 0.05, E_[2] + 0.006), (hw * 0.6, hb - 0.004, E_[2] + 0.012), (0, hb + 0.010, E_[2] + 0.014), (-hw * 0.6, hb - 0.004, E_[2] + 0.012), (-hw - 0.005, 0.05, E_[2] + 0.006), (-hw - 0.010, 0.02 + E_[1] * 0.4, E_[2] + 0.002), (-0.074, E_[1] - 0.005, E_[2])], 6), 0.0022, 'strap', 'head', 6, flat=5.5)
H.lathe([(0.018, -0.030), (0.022, -0.012), (0.033, -0.004), (0.0365, 0.004), (0.0365, 0.014), (0.031, 0.022)], 'black', M, (0, -1, -0.12), 22, 'head', (1.0, 1.0)); H.lathe([(0.027, 0.0), (0.028, 0.004), (0.020, 0.0065), (0.006, 0.007)], 'teal', M + [0, -0.0215, -0.003], (0, -1, -0.12), 20, 'head'); H.sweep(curve([M + [-0.044, 0.006, -0.030], M + [-0.022, -0.004, -0.036], M + [0.022, -0.004, -0.036], M + [0.044, 0.006, -0.030]], 5), 0.0085, 'black', 'head', 8, flat=0.7)

gear = K.join('gear'); hg = H.join('hg'); nh = len(hg.data.polygons); hg.data.attributes.new('sh', 'INT', 'FACE').data.foreach_set('value', [1] * nh); gear.data.attributes.new('sh', 'INT', 'FACE'); only(hg, gear); bpy.ops.object.join(); ob = bpy.context.view_layer.objects.active
for o in list(bpy.data.objects):
    if o not in (ob, low): bpy.data.objects.remove(o)
unwrap(ob, 0.003); gd, gn = bake_self(ob, 1024, 'divergear', samples=5)
if '--preview' in sys.argv:
    cs = []
    for o, t in ((ob, 'divergear'), (low, 'diver')): c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c); m = bpy.data.materials.new(t); m.use_nodes = True; nt = m.node_tree; x = nt.nodes.new('ShaderNodeTexImage'); x.image = bpy.data.images.load(os.path.join(OUT, t + '_diff.webp')); nt.nodes.active = x; c.data.materials.clear(); c.data.materials.append(m); o.hide_render = True; cs.append(c)
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'; sc.display.shading.show_cavity = True; sc.view_settings.view_transform = 'Standard'; cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; sc.render.resolution_x, sc.render.resolution_y = 600, 900; sc.render.image_settings.file_format = 'JPEG'
    for i, (p, t, s) in enumerate([((0.9, -3, 1.3), (0, 0, 0.85), 1.85), ((-1.4, 3, 1.6), (0, 0, 0.85), 1.85), ((0.6, -2, 1.5), (0, 0, 1.3), 0.75), ((1.5, -1.2, 0.9), (0.05, -0.3, 0.1), 1.1)]): cam.location = p; cam.data.ortho_scale = s; cam.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{sys.argv[-1]}{i}.jpg'; bpy.ops.render.render(write_still=True)
    for c in cs: bpy.data.objects.remove(c)
def cut(o, keep, name, m):
    c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c); bm = bmesh.new(); bm.from_mesh(c.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f, k in zip(bm.faces, keep) if not k], context='FACES'); bm.to_mesh(c.data); bm.free(); p = part(c, name, BONES); p['mat'] = m; return p
v = np.empty(len(ob.data.polygons), np.int32); ob.data.attributes['sh'].data.foreach_get('value', v); fc = np.array([f.center[:] for f in low.data.polygons]); cz = fc[:, 2]; toes = (cz < 0.075) & (fc[:, 1] < ANK[1] - 0.012)      # the toes are inside the fins
parts = [cut(low, (cz < 1.405) & ~toes, 'body', 0), cut(low, cz >= 1.405, 'head', 0), cut(ob, v == 0, 'gear', 1), cut(ob, v == 1, 'headgear', 1)]
write('diver', dict(bones=BONES, joints={k: yup(p) for k, p in J.items()}, shoulder=yup(SH), eye=yup(E_ + [0, 0.03, 0]), variants=dict(diver=dict(parts=parts, mats=[dict(name='suit', diff=bd, nor=bn, orm=None, metal=False, rough=0.6, metalF=0), dict(name='gear', diff=gd, nor=gn, orm=None, metal=False, rough=0.45, metalF=0)]))))
