# Hard-surface kit for the gear: lofts, sweeps, rounded boxes, and one-mesh baking of procedural materials
# (colour with contact shadow and worn edges, plus a normal map that rounds every edge and carries the surface relief).
import bpy, bmesh, math, time, os, base64
import numpy as np
from mathutils import Vector, Matrix
from common import *

MATS = {}


def mat(name, color, color2=None, scale=60, wear=None, bump=None, ao=0.75, edge=0.0012):
    """color/color2: sRGB hex mottled by noise; wear: hex shown on edges; bump: ('dots'|'lines'|'weave'|'grain', cells per metre, depth m)."""
    MATS[name] = dict(color=color, color2=color2 or color, scale=scale, wear=wear, bump=bump, ao=ao, edge=edge); return name


def _node_mat(name, kind):
    if callable(MATS[name]): return MATS[name](kind)      # a material that brings its own nodes
    d = MATS[name]; m = bpy.data.materials.new(f'{name}_{kind}'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; L = nt.links.new
    out = N('ShaderNodeOutputMaterial'); geo = N('ShaderNodeNewGeometry'); tc = N('ShaderNodeTexCoord'); bev = N('ShaderNodeBevel'); bev.samples = 6; bev.inputs['Radius'].default_value = d['edge']
    h = None
    if d['bump']:
        k, f, depth = d['bump']; mp = N('ShaderNodeMapping'); L(tc.outputs['Object'], mp.inputs[0])
        if k == 'dots':
            t = N('ShaderNodeTexVoronoi'); t.inputs['Scale'].default_value = f; t.inputs['Randomness'].default_value = 0.0; mp.inputs['Rotation'].default_value = (0.6, 0.6, 0.5); L(mp.outputs[0], t.inputs['Vector']); r = N('ShaderNodeMapRange'); L(t.outputs['Distance'], r.inputs[0]); r.inputs[1].default_value = 0.25; r.inputs[2].default_value = 0.4; r.inputs[3].default_value = 1; r.inputs[4].default_value = 0; h = r.outputs[0]
        elif k in ('lines', 'weave'):
            t = N('ShaderNodeTexWave'); t.inputs['Scale'].default_value = f / 6.283 * 2; t.bands_direction = 'Y' if k == 'lines' else 'DIAGONAL'; L(mp.outputs[0], t.inputs['Vector']); h = t.outputs['Fac']
        else:
            t = N('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = f; L(mp.outputs[0], t.inputs['Vector']); h = t.outputs['Fac']
    if kind == 'nor':
        b = N('ShaderNodeBsdfDiffuse'); L(b.outputs[0], out.inputs[0]); n = bev.outputs[0]
        if h: bp = N('ShaderNodeBump'); bp.inputs['Distance'].default_value = d['bump'][2]; bp.inputs['Strength'].default_value = 1; L(h, bp.inputs['Height']); L(n, bp.inputs['Normal']); n = bp.outputs[0]
        L(n, b.inputs['Normal']); return m
    rgb = lambda x: tuple(lin(x)) + (1,)
    no = N('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = d['scale']; no.inputs['Detail'].default_value = 4; L(tc.outputs['Object'], no.inputs['Vector'])
    cr = N('ShaderNodeMapRange'); L(no.outputs['Fac'], cr.inputs[0]); cr.inputs[1].default_value = 0.35; cr.inputs[2].default_value = 0.65
    mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = rgb(d['color']); mx.inputs[7].default_value = rgb(d['color2']); L(cr.outputs[0], mx.inputs[0]); c = mx.outputs[2]
    if h:
        mh = N('ShaderNodeMix'); mh.data_type = 'RGBA'; mh.blend_type = 'MULTIPLY'; mh.inputs[0].default_value = 1; L(c, mh.inputs[6]); r = N('ShaderNodeMapRange'); L(h, r.inputs[0]); r.inputs[3].default_value = 0.72; r.inputs[4].default_value = 1.15; cc = N('ShaderNodeCombineColor'); [L(r.outputs[0], cc.inputs[i]) for i in range(3)]; L(cc.outputs[0], mh.inputs[7]); c = mh.outputs[2]
    if d['wear'] is not None:
        dt = N('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; L(bev.outputs[0], dt.inputs[0]); L(geo.outputs['Normal'], dt.inputs[1]); r = N('ShaderNodeMapRange'); L(dt.outputs['Value'], r.inputs[0]); r.inputs[1].default_value = 0.995; r.inputs[2].default_value = 0.93
        nm = N('ShaderNodeMath'); nm.operation = 'MULTIPLY'; L(r.outputs[0], nm.inputs[0]); L(cr.outputs[0], nm.inputs[1]); mw = N('ShaderNodeMix'); mw.data_type = 'RGBA'; L(nm.outputs[0], mw.inputs[0]); L(c, mw.inputs[6]); mw.inputs[7].default_value = rgb(d['wear']); c = mw.outputs[2]
    ao = N('ShaderNodeAmbientOcclusion'); ao.samples = 8; ao.inputs['Distance'].default_value = 0.05; r = N('ShaderNodeMapRange'); L(ao.outputs['AO'], r.inputs[0]); r.inputs[3].default_value = 1 - d['ao']; r.inputs[4].default_value = 1
    ma = N('ShaderNodeMix'); ma.data_type = 'RGBA'; ma.blend_type = 'MULTIPLY'; ma.inputs[0].default_value = 1; L(c, ma.inputs[6]); cc = N('ShaderNodeCombineColor'); [L(r.outputs[0], cc.inputs[i]) for i in range(3)]; L(cc.outputs[0], ma.inputs[7])
    em = N('ShaderNodeEmission'); L(ma.outputs[2], em.inputs[0]); L(em.outputs[0], out.inputs[0]); return m


class Kit:
    def __init__(self): self.obs = []

    def mesh(self, V, F, m, bone=None, smooth_=True):
        me = bpy.data.meshes.new(m); me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(int(i) for i in f) for f in F]); me.update()
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new(m, me); bpy.context.scene.collection.objects.link(ob); slot = bpy.data.materials.get(m) or bpy.data.materials.new(m); me.materials.append(slot)
        me.polygons.foreach_set('use_smooth', [smooth_] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(38))
        if bone: ob.vertex_groups.new(name=bone).add(list(range(len(me.vertices))), 1, 'REPLACE')
        self.obs.append(ob); return ob

    def loft(self, rings, m, bone=None, cap=True):
        """rings: list of (n, 3) arrays with the same n."""
        n = len(rings[0]); V = np.concatenate(rings); F = []
        for i in range(len(rings) - 1):
            for j in range(n): k = (j + 1) % n; F.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
        if cap: F += [tuple(range(n))[::-1], tuple(range((len(rings) - 1) * n, len(rings) * n))]
        return self.mesh(V, F, m, bone)

    def sweep(self, P, r, m, bone=None, n=10, closed=False, flat=1.0, up=(0, 0, 1)):
        """tube along the points P (Catmull-Rom smoothed by the caller); r scalar or one per point; flat squashes it along `up`."""
        P = np.array(P, float); r = np.broadcast_to(np.array(r, float), (len(P),)); T_ = np.roll(P, -1, 0) - np.roll(P, 1, 0) if closed else np.gradient(P, axis=0); T_ /= np.linalg.norm(T_, axis=1)[:, None]
        u = np.array(up, float); u = u - T_[0] * (u @ T_[0]); u = u if np.linalg.norm(u) > 1e-4 else np.cross(T_[0], (1, 0, 0)); u /= np.linalg.norm(u); rings = []
        for p, t, q in zip(P, T_, r):
            u = u - t * (u @ t); u /= np.linalg.norm(u); s = np.cross(t, u); a = np.arange(n) / n * 2 * np.pi; rings.append(p + np.outer(np.cos(a) * q, s) + np.outer(np.sin(a) * q * flat, u))
        if closed: rings.append(rings[0])
        return self.loft(rings, m, bone, cap=not closed)

    def lathe(self, prof, m, o=(0, 0, 0), axis=(0, 0, 1), n=20, bone=None, scale=(1, 1)):
        """prof: (radius, height) pairs, bottom to top."""
        q = Vector((0, 0, 1)).rotation_difference(Vector(axis)).to_matrix(); q = np.array(q); a = np.arange(n) / n * 2 * np.pi
        return self.loft([np.stack([np.cos(a) * max(r, 1e-4) * scale[0], np.sin(a) * max(r, 1e-4) * scale[1], np.full(n, h)], 1) @ q.T + np.array(o) for r, h in prof], m, bone)

    def box(self, size, m, o=(0, 0, 0), rot=(0, 0, 0), r=0.004, seg=2, bone=None):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=size, verts=bm.verts); r = min(r, min(size) * 0.49)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, profile=0.5, affect='EDGES'); from mathutils import Euler
        bmesh.ops.transform(bm, matrix=Matrix.Translation(o) @ Euler(rot).to_matrix().to_4x4(), verts=bm.verts); bm.verts.index_update(); V = [v.co[:] for v in bm.verts]; F = [[v.index for v in f.verts] for f in bm.faces]; bm.free(); return self.mesh(V, F, m, bone)

    def join(self, name):
        only(*self.obs); bpy.ops.object.join(); ob = bpy.context.view_layer.objects.active; ob.name = name; self.obs = [ob]; return ob


def curve(pts, n=8, closed=False):
    """Catmull-Rom through the points."""
    P = np.array(pts, float); k = len(P); out = []
    for i in range(k if closed else k - 1):
        g = lambda j: P[j % k] if closed else P[min(max(j, 0), k - 1)]
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for t in np.arange(n) / n: out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed: out.append(P[-1])
    return np.array(out)


def unwrap(ob, margin=0.004, angle=60):
    only(ob); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, scale_to_bounds=False); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=margin); bpy.ops.object.mode_set(mode='OBJECT')


def bake_self(ob, size, stem, q=(82, 84), samples=4):
    """Bake the mesh's own procedural materials: returns (diffuse, normal) data URIs."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; names = [s.name for s in ob.data.materials]; res = []
    for kind, qual in (('col', q[0]), ('nor', q[1])):
        t0 = time.time(); im = bpy.data.images.new(f'{stem}_{kind}', size, size); im.colorspace_settings.name = 'sRGB' if kind == 'col' else 'Non-Color'
        for i, n in enumerate(names):
            m = _node_mat(n.split('.')[0], kind); t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t; ob.data.materials[i] = m
        only(ob); bpy.ops.object.bake(type='EMIT' if kind == 'col' else 'NORMAL', use_selected_to_active=False, margin=5, normal_space='TANGENT')
        path = os.path.join(OUT, f'{stem}_{"diff" if kind == "col" else "nor"}.webp'); s = sc.render.image_settings; s.file_format = 'WEBP'; s.quality = qual; s.color_mode = 'RGB'; sc.view_settings.view_transform = 'Standard' if kind == 'col' else 'Raw'
        im.save_render(path, scene=sc); print('BAKED', stem, kind, size, os.path.getsize(path), round(time.time() - t0), 's', flush=True); res.append('data:image/webp;base64,' + base64.b64encode(open(path, 'rb').read()).decode())
    return res


def preview(ob, tex, path, views, size=(900, 500)):
    """Workbench stills of the baked result, for checking without the game."""
    m = bpy.data.materials.new('pv'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(tex); nt.nodes.active = t; ob.data.materials.clear(); ob.data.materials.append(m)
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'; sc.display.shading.show_cavity = True; sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.clip_start = 0.001; sc.render.resolution_x, sc.render.resolution_y = size
    for i, (p, t, s) in enumerate(views):
        cam.location = p; cam.data.ortho_scale = s; cam.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.render.image_settings.file_format = 'JPEG'; sc.render.filepath = f'{path}{i}.jpg'; bpy.ops.render.render(write_still=True)
