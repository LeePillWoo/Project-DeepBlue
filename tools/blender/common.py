# Shared helpers for the Blender build scripts (dev-time only): baking, packing to the game's quantised part format.
import bpy, base64, json, os, sys, time
import numpy as np
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'raw', 'rig')
os.makedirs(OUT, exist_ok=True)


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lin(hexv):      # sRGB hex -> linear
    c = np.array([(hexv >> 16) & 255, (hexv >> 8) & 255, hexv & 255]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def noise3(p, seed=0):      # value noise 0..1 on an (n, 3) array
    p = p + seed * 17.13
    i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f)
    def h(dx, dy, dz):
        n = (i[:, 0] + dx) * 374761393 + (i[:, 1] + dy) * 668265263 + (i[:, 2] + dz) * 1274126177
        n = (n ^ (n >> 13)) * 1103515245 & 0x7fffffff
        return ((n ^ (n >> 16)) & 0xffff) / 65535.0
    r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                r = r + w * h(dx, dy, dz)
    return r


def coords(me):
    a = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', a); return a.reshape(-1, 3)


def normals(me):
    a = np.empty(len(me.vertices) * 3); me.vertex_normals.foreach_get('vector', a); return a.reshape(-1, 3)


def edges(me):
    a = np.empty(len(me.edges) * 2, np.int64); me.edges.foreach_get('vertices', a); return a.reshape(-1, 2)


def relax(v, e, n=1, k=0.5):      # Laplacian smoothing of any per-vertex array
    deg = np.bincount(e.ravel(), minlength=len(v)).astype(float); deg[deg == 0] = 1
    v = v.astype(float).copy(); shape = v.shape; v = v.reshape(len(v), -1)
    for _ in range(n):
        s = np.zeros_like(v)
        for c in range(v.shape[1]):
            s[:, c] = np.bincount(e[:, 0], v[e[:, 1], c], len(v)) + np.bincount(e[:, 1], v[e[:, 0], c], len(v))
        v += (s / deg[:, None] - v) * k
    return v.reshape(shape)


def set_color(me, rgb, name='Col'):
    at = me.color_attributes.get(name) or me.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.concatenate([rgb, np.ones((len(rgb), 1))], 1).astype(np.float32).ravel())
    me.color_attributes.active_color = at


def only(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[-1]


def bake(low, high, size, kind, path, cage=0.002, ray=0.006, quality=84, margin=6):
    """Bake `high` onto the UVs of `low`: kind 'NORMAL' (tangent space) or 'COLOR' (the high mesh's Col attribute). Writes WebP."""
    t0 = time.time(); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1 if kind == 'COLOR' else 4
    im = bpy.data.images.new('bake_' + kind, size, size, float_buffer=False); im.colorspace_settings.name = 'sRGB' if kind == 'COLOR' else 'Non-Color'
    m = bpy.data.materials.new('low'); m.use_nodes = True; nt = m.node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.nodes.active = t
    low.data.materials.clear(); low.data.materials.append(m)
    h = bpy.data.materials.new('high'); h.use_nodes = True; nt = h.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Col'
    if kind == 'COLOR':
        nt.links.new(at.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], out.inputs[0])
    else:
        nt.links.new(nt.nodes.new('ShaderNodeBsdfDiffuse').outputs[0], out.inputs[0])
    high.data.materials.clear(); high.data.materials.append(h)
    only(high, low)
    bpy.ops.object.bake(type='EMIT' if kind == 'COLOR' else 'NORMAL', use_selected_to_active=True, cage_extrusion=cage, max_ray_distance=ray, margin=margin, normal_space='TANGENT')
    im.filepath_raw = path; im.file_format = 'WEBP'; sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.quality = quality; sc.render.image_settings.color_mode = 'RGB'
    sc.view_settings.view_transform = 'Raw' if kind != 'COLOR' else 'Standard'
    im.save_render(path, scene=sc)
    print('BAKED', kind, size, os.path.getsize(path), round(time.time() - t0), 's', flush=True)
    return 'data:image/webp;base64,' + base64.b64encode(open(path, 'rb').read()).decode()


def part(ob, name, bones=None, col=None, color_fn=None, uv1=None):
    """Mesh object -> the game's packed part (y up, glTF UVs). Vertices are split where normals or UVs differ."""
    me = ob.data; me.calc_loop_triangles()
    nl = len(me.loops); vi = np.empty(nl, np.int64); me.loops.foreach_get('vertex_index', vi)
    ln = np.empty(nl * 3); me.corner_normals.foreach_get('vector', ln); ln = ln.reshape(-1, 3)
    if me.uv_layers.active:
        uv = np.empty(nl * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    else:
        uv = np.zeros((nl, 2))
    if uv1: w1 = np.empty(nl * 2); me.uv_layers[uv1].data.foreach_get('uv', w1); w1 = w1.reshape(-1, 2)      # a second UV set, 0..1
    tri = np.empty(len(me.loop_triangles) * 3, np.int64); me.loop_triangles.foreach_get('loops', tri)
    key = np.concatenate([vi[:, None], np.round(ln * 64).astype(np.int64), np.round(uv * 16384).astype(np.int64)] + ([np.round(w1 * 16384).astype(np.int64)] if uv1 else []), 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    mw = np.array(ob.matrix_world); P = coords(me)[vi[first]] @ mw[:3, :3].T + mw[:3, 3]; N = ln[first] @ np.linalg.inv(mw[:3, :3]); N /= np.linalg.norm(N, axis=1)[:, None] + 1e-12; U = uv[first].copy(); U[:, 1] = 1 - U[:, 1]
    P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1); N = np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1)
    I = inv[tri]; n = len(P); mn, mx = P.min(0), P.max(0); un, ux = U.min(0), U.max(0); d = np.where(mx - mn == 0, 1, mx - mn); du = np.where(ux - un == 0, 1, ux - un)
    o = dict(name=name, n=n, tris=len(I) // 3, bmin=[round(float(v), 5) for v in mn], bmax=[round(float(v), 5) for v in mx], uvmin=[round(float(v), 5) for v in un], uvmax=[round(float(v), 5) for v in ux],
             pos=b64(np.round((P - mn) / d * 65535).astype('<u2')), nor=b64(np.round(N * 127).astype(np.int8)), uv=b64(np.round((U - un) / du * 65535).astype('<u2')), idx=b64(I.astype('<u2' if n < 65536 else '<u4')), i32=n >= 65536, mat=0)
    if bones:      # four heaviest bones per vertex
        gi = {ob.vertex_groups[b].index: k for k, b in enumerate(bones) if b in ob.vertex_groups}
        W = np.zeros((len(me.vertices), len(bones)))
        for v in me.vertices:
            for g in v.groups:
                if g.group in gi: W[v.index, gi[g.group]] = g.weight
        W = W[vi[first]]; J = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, J, 1); w /= np.maximum(w.sum(1), 1e-9)[:, None]
        q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1)
        if J.shape[1] < 4: J = np.pad(J, ((0, 0), (0, 4 - J.shape[1]))); q = np.pad(q, ((0, 0), (0, 4 - q.shape[1])))
        o['ji'] = b64(J.astype(np.uint8)); o['jw'] = b64(q.astype(np.uint8))
    if uv1: q1 = w1[first].copy(); q1[:, 1] = 1 - q1[:, 1]; o['uv1'] = b64(np.round(np.clip(q1, 0, 1) * 65535).astype('<u2'))
    if col is not None: o['col'] = b64(np.round(np.clip(col[vi[first]], 0, 1) * 255).astype(np.uint8))
    print('PART', name, 'verts', n, 'tris', o['tris'])
    return o


def write(name, data):
    p = os.path.join(OUT, name + '.json'); json.dump(data, open(p, 'w'), separators=(',', ':')); print('WROTE', name, os.path.getsize(p))


def yup(v):
    return [round(float(v[0]), 5), round(float(v[2]), 5), round(float(-v[1]), 5)]
