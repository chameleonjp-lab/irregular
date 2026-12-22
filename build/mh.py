"""MakeHuman (CC0) の人体・服・骨を Blender に組み立てる。"""
import bpy, gzip, struct, json, os, numpy as np
from mathutils import Vector
S = os.environ['IRR_SRC']            # 素材置き場 (README 参照)
ARA, MPFB = S + '/ara/', S + '/mpfb/'

def pack(path):
    b = gzip.open(ARA + path).read()
    n = struct.unpack('<I', b[4:8])[0]
    h = json.loads(b[8:8 + n]); o = 8 + n
    d = {a['name']: np.frombuffer(b, dtype={'Float32Array': '<f4', 'Uint32Array': '<u4', 'Uint8Array': 'u1', 'Uint16Array': '<u2'}[a['type']],
         count=a['length'], offset=o + a['offset']) for a in h['arrays']}
    return h['meta'], d

_base = pack('base.pack')
def base_pos():
    d = _base[1]; k = [k for k in d if len(d[k]) == 19158 * 3][0]
    return d[k].reshape(-1, 3).astype('f8').copy()

def target(P, name, w):
    for l in gzip.open(MPFB + 'targets/' + name + '.target.gz', 'rt'):
        if l[0] == '#' or not l.strip(): continue
        i, x, y, z = l.split(); P[int(i)] += w * np.array([float(x), float(y), float(z)])

def shape(targets):
    P = base_pos()
    for k, w in targets.items(): target(P, k, w)
    return P

def B(p):   # MakeHuman(dm, Y上, +Z前) -> Blender(m, Z上, -Y前)
    p = np.asarray(p); return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1) * .1

def image(name, noncolor=False):
    im = bpy.data.images.load(ARA + 'textures/' + name, check_existing=True)
    if noncolor: im.colorspace_settings.name = 'Non-Color'
    return im

def material(name, diffuse=None, normal=None, color=(1, 1, 1), rough=.6, metal=0, alpha=False, sss=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n = m.node_tree.nodes; l = m.node_tree.links; p = n['Principled BSDF']
    p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    p.inputs['Base Color'].default_value = (*color, 1)
    if sss:
        p.inputs['Subsurface Weight'].default_value = sss; p.inputs['Subsurface Radius'].default_value = (.012, .005, .003); p.inputs['Subsurface Scale'].default_value = 1
    if diffuse:
        t = n.new('ShaderNodeTexImage'); t.image = image(diffuse) if isinstance(diffuse, str) else diffuse()
        l.new(t.outputs[0], p.inputs['Base Color'])
        if alpha: l.new(t.outputs[1], p.inputs['Alpha'])
    if normal:
        t = n.new('ShaderNodeTexImage'); t.image = image(normal, True); q = n.new('ShaderNodeNormalMap')
        l.new(t.outputs[0], q.inputs['Color']); l.new(q.outputs[0], p.inputs['Normal'])
    return m

def mesh(name, pos, fs, fv, fu, uv, mat, W):
    me = bpy.data.meshes.new(name); fs = np.asarray(fs); st = np.concatenate([[0], np.cumsum(fs)[:-1]]).astype(int)
    keep = np.unique(fv); mp = np.full(len(pos), -1); mp[keep] = np.arange(len(keep))
    me.from_pydata(B(pos[keep]).tolist(), [], [mp[fv[s:s + c]].tolist() for s, c in zip(st, fs)])
    if fu is not None:
        u = me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', uv.reshape(-1, 2)[fu].astype('f4').ravel())
    me.materials.append(mat); me.shade_smooth()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for b, vals in W.items():
        v = vals[keep]; nz = np.nonzero(v > .004)[0]
        if len(nz):
            g = o.vertex_groups.new(name=b)
            for i in nz: g.add([int(i)], float(v[i]), 'REPLACE')
    return o

_w = None
def base_weights():
    global _w
    if _w is None:
        _w = {}
        for b, l in json.load(open(MPFB + 'rigs/standard/weights.game_engine.json'))['weights'].items():
            a = np.zeros(19158); 
            for i, x in l: a[i] = x
            _w[b] = a
    return _w

def body(P, mat, name='body', hide=(), keep=None):
    d = _base[1]; fs = np.full(len(d['faceVerts']) // 4, 4) if 'faceSizes' not in d else d['faceSizes']
    fv, fu = d['faceVerts'].astype(int), d['faceUVs'].astype(int)
    bad = np.zeros(19158, bool); bad[13380:] = True; bad[list(hide)] = True
    q = fv.reshape(-1, 4); ok = ~bad[q].any(1) 
    if keep is not None: ok &= keep[q].any(1)
    return mesh(name, P, np.full(ok.sum(), 4), q[ok].ravel(), fu.reshape(-1, 4)[ok].ravel(), d['uvs'], mat, base_weights())

def proxy(P, id, mat, name=None):
    m, d = pack('proxies/' + id + '.pack'); r = d['refs'].reshape(-1, 3).astype(int); w = d['weights'].reshape(-1, 3); of = d['offsets'].reshape(-1, 3)
    sc = np.array([abs(P[a][k] - P[b][k]) / den for k, (a, b, den) in enumerate(m['scale'])])
    pos = (P[r] * w[..., None]).sum(1) + of * sc
    W = {b: (a[r] * w).sum(1) for b, a in base_weights().items()}
    fs = d['faceSizes'].astype(int); fv = d['faceVerts'].astype(int); fu = d['faceUVs'].astype(int)
    if len(fv) == len(fs) * 4 and (fs == 3).any():      # 3角は4つ目が詰め物
        kk = np.ones(len(fv), bool); kk[np.nonzero(fs == 3)[0] * 4 + 3] = False; fv, fu = fv[kk], fu[kk]
    o = mesh(name or id, pos, fs, fv, fu, d['uvs'], mat, W)
    return o, set(d['deleteVerts'].astype(int).tolist()), m

def rig(P, name='rig'):
    R = json.load(open(MPFB + 'rigs/standard/rig.game_engine.json')); R = R.get('bones', R)
    a = bpy.data.armatures.new(name); o = bpy.data.objects.new(name, a); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT')
    J = _base[0]['joints']; grp = {}
    cur = None
    for l in open(MPFB + '3dobjs/base.obj'):
        if l.startswith('g '): cur = l.split()[1]
        elif l.startswith('f ') and cur and cur.startswith('joint'):
            grp.setdefault(cur, set()).update(int(t.split('/')[0]) - 1 for t in l.split()[1:])
    def at(e):
        s = e.get('strategy')
        if s == 'CUBE': return B(P[list(grp[e['cube_name']])].mean(0))
        if s == 'MEAN': return B(P[e['vertex_indices']].mean(0))
        if s == 'VERTEX': return B(P[e['vertex_index']])
        raise Exception(s)
    for k, v in R.items():
        b = a.edit_bones.new(k); b.head = at(v['head']); b.tail = at(v['tail']); b.roll = v['roll']
    for k, v in R.items():
        if v['parent']: a.edit_bones[k].parent = a.edit_bones[v['parent']]
    bpy.ops.object.mode_set(mode='OBJECT')
    return o

def bind(o, r):
    o.parent = r; m = o.modifiers.new('arm', 'ARMATURE'); m.object = r

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)

ASIAN = {'macrodetails/asian-male-young': 1, 'macrodetails/universal-male-young-averagemuscle-averageweight': 1}
