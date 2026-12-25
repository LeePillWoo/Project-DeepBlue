# What the boats share: open sheets, side profiles, and the finish (contact shadows baked into second UVs, one part per material, first UVs in metres).
# Boats are built in the game's own axes (+x starboard, +y up, +z aft) and turned upright for Blender in finish().
import bpy, bmesh, sys, os, math, base64, time
import numpy as np
from common import *
from kit import *
A = np.array
sat = lambda v: min(max(v, 0.0), 1.0)
mix = lambda a, b, t: a + (b - a) * t


def sheet(K, rows, m, out):      # an open surface whose front looks along `out`
    n, k = len(rows), len(rows[0]); F = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(n - 1) for j in range(k - 1)]
    ob = K.mesh([p for r in rows for p in r], F, m); me = ob.data
    if sum(p.normal.dot(Vector(out)) * p.area for p in me.polygons) < 0: me.flip_normals()
    return ob


def slab(K, x0, x1, prof, m, ease=0.018):      # a side profile (z, y) pushed across from x0 to x1, corners eased
    w = x1 - x0; e = min(ease, w * 0.2); P = A(prof); c = P.mean(0); K.loft([A([(x, y, z) for z, y in c + (P - c) * k]) for x, k in ((x0, 0.955), (x0 + e * 0.35, 0.985), (x0 + e, 1), (x1 - e, 1), (x1 - e * 0.35, 0.985), (x1, 0.955))], m)


def finish(K, name, ao_size, cols, views, ao_dist=0.45, samples=110, quality=70, margin=0.0022):
    ob = K.join(name); print('TRIS', sum(len(p.vertices) - 2 for p in ob.data.polygons), flush=True)
    me = ob.data; ob.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'X'); bpy.context.view_layer.update(); only(ob); bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    names = [m.name.split('.')[0] for m in me.materials]
    me.uv_layers.new(name='AO'); me.uv_layers.active = me.uv_layers['AO']; unwrap(ob, margin, 66)
    u0 = me.uv_layers.new(name='M'); co = coords(me); vi = np.empty(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', vi); C = co[vi]; N = np.empty(len(me.polygons) * 3); me.polygons.foreach_get('normal', N); N = np.abs(N.reshape(-1, 3)); cnt = np.empty(len(me.polygons), np.int64); me.polygons.foreach_get('loop_total', cnt); D = np.repeat(N.argmax(1), cnt)
    U = np.where((D == 2)[:, None], C[:, [0, 1]], np.where((D == 0)[:, None], C[:, [1, 2]], C[:, [0, 2]])); u0.data.foreach_set('uv', U.ravel())      # metres, by the dominant axis
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = ao_dist
    im = bpy.data.images.new('ao', ao_size, ao_size); im.colorspace_settings.name = 'Non-Color'
    for i in range(len(me.materials)):
        m = bpy.data.materials.new('b'); m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; uvn = m.node_tree.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'AO'; m.node_tree.links.new(uvn.outputs[0], t.inputs[0]); m.node_tree.nodes.active = t; me.materials[i] = m
    me.uv_layers.active = me.uv_layers['AO']; me.uv_layers['AO'].active_render = True; only(ob); t0 = time.time(); bpy.ops.object.bake(type='AO', margin=4)
    s = sc.render.image_settings; s.file_format = 'WEBP'; s.quality = quality; s.color_mode = 'RGB'; sc.view_settings.view_transform = 'Raw'; path = os.path.join(OUT, name + '_ao.webp'); im.save_render(path, scene=sc); print('AO', os.path.getsize(path), round(time.time() - t0), 's', flush=True)
    if '--preview' in sys.argv:
        pv = ob.copy(); pv.data = me.copy(); sc.collection.objects.link(pv); ob.hide_render = True; idx = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', idx); pv.data.materials.clear()
        for nme in names: m = bpy.data.materials.new(nme); m.diffuse_color = tuple(lin(cols[nme])) + (1,); pv.data.materials.append(m)
        pv.data.polygons.foreach_set('material_index', idx); sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_cavity = True; sh.cavity_type = 'BOTH'; sc.view_settings.view_transform = 'Standard'
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 38; sc.render.resolution_x, sc.render.resolution_y = 1000, 600
        for i, (p, t) in enumerate(views):
            cam.location = p; cam.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.render.image_settings.file_format = 'JPEG'; sc.render.filepath = f'{sys.argv[-1]}{i}.jpg'; bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(pv)
    me.uv_layers.active = me.uv_layers['M']; mi = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', mi); parts = []
    for nme in dict.fromkeys(names):
        ids = [i for i, x in enumerate(names) if x == nme]; keep = np.isin(mi, ids); c = ob.copy(); c.data = me.copy(); sc.collection.objects.link(c); bm = bmesh.new(); bm.from_mesh(c.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f, k in zip(bm.faces, keep) if not k], context='FACES'); bm.to_mesh(c.data); bm.free(); parts.append(part(c, nme, uv1='AO'))
    write(name, dict(variants={name: dict(parts=parts, mats=[dict(name=name, diff=None, nor=None, orm='data:image/webp;base64,' + base64.b64encode(open(path, 'rb').read()).decode(), metal=False)])}))
