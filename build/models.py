"""怪物3種・ボス・銃つきの腕を GLB にする。python models.py 名前 出力先 [preview.png]"""
import sys; sys.path.insert(0, '.')
from mh import *; from pose import *
import math, bmesh
from PIL import Image, ImageFilter, ImageEnhance, ImageChops
R = math.radians; T = S + '/tex/'
U = 'expression/units/caucasian/'

def tex(src, out, size=1024, sat=1, val=1, tint=(1, 1, 1), con=1, dirt=0, seed=1):
    im = Image.open(ARA + 'textures/' + src).convert('RGB').resize((size, size), Image.LANCZOS)
    im = ImageEnhance.Color(im).enhance(sat); im = ImageEnhance.Contrast(im).enhance(con); a = np.asarray(im).astype('f4') / 255 * val * np.array(tint)
    if dirt:
        g = np.random.default_rng(seed); n = np.zeros((size, size))
        for k, w in ((8, 1), (20, .7), (55, .5), (160, .35)):
            n += w * np.asarray(Image.fromarray((g.random((k, k)) * 255).astype('u1')).resize((size, size), Image.BICUBIC)).astype('f4') / 255
        n /= 2.55; m = np.clip((n - .50) * 5, 0, 1)[..., None] * dirt; a = a * (1 - m) + np.array([.055, .05, .04]) * m
    p = T + out; Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).save(p, quality=86); return lambda: bpy.data.images.load(p)
def ntex(src, size=1024):
    p = T + src; Image.open(ARA + 'textures/' + src).convert('RGB').resize((size, size), Image.LANCZOS).save(p, quality=88); im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; return im

def scale_bones(r, objs, sc):
    """骨の長さを変えて、そのまま基本姿勢にする"""
    for b in r.data.bones: b.inherit_scale = 'NONE'
    for k, v in sc.items(): r.pose.bones[k].scale = v
    bpy.context.view_layer.update()
    for o in objs:
        bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
        bpy.ops.object.modifier_apply(modifier='arm')
    bpy.context.view_layer.objects.active = r; bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.armature_apply(); bpy.ops.object.mode_set(mode='OBJECT')
    for o in objs: m = o.modifiers.new('arm', 'ARMATURE'); m.object = r
def lr(**k): return {f'{b}_{s}': v for b, v in k.items() for s in 'lr'}
def ao(objs, dist=.25, spp=24):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = spp
    w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = dist
    for o in objs:
        a = o.data.color_attributes.new('Col', 'BYTE_COLOR', 'POINT'); o.data.color_attributes.active_color = a; o.data.attributes.render_color_index = 0
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
def decimate(o, ratio):
    m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio; bpy.context.view_layer.objects.active = o
    while o.modifiers[0] != m: bpy.ops.object.modifier_move_up(modifier='dec')
    bpy.ops.object.modifier_apply(modifier='dec')
def roughen(o, amt, sc, seed=0, group=None):
    from mathutils import noise
    for v in o.data.vertices: v.co += v.normal * amt * noise.noise(v.co * sc + Vector((seed, 0, 0)))

OLD = {'macrodetails/caucasian-male-old': 1, 'macrodetails/universal-male-old-minmuscle-minweight': 1}
GAPE = {U + 'mouth-open': 1.7, 'chin/chin-jaw-drop-incr': 1.6, 'mouth/mouth-scale-horiz-decr': .8, U + 'eye-left-opened-up': 1.1, U + 'eye-right-opened-up': 1.1,
        'head/head-fat-decr': 1, 'cheek/l-cheek-volume-decr': 1.2, 'cheek/r-cheek-volume-decr': 1.2, 'nose/nose-volume-decr': 1.3, 'nose/nose-scale-depth-decr': 1.4, 'eyes/l-eye-scale-incr': 1.6, 'eyes/r-eye-scale-incr': 1.6}

def creature(name, shp, outfit, skin, cloth_tex, bones, teeth=True, rough=.55):
    clear(); P = shape(shp); m, _ = pack(f'proxies/outfit_{outfit}.pack'); mt = m['material']
    c, h, _ = proxy(P, 'outfit_' + outfit, material('cloth', cloth_tex, None, rough=.9), 'cloth')
    if mt.get('normal'):
        mm = c.data.materials[0]; n, l = mm.node_tree.nodes, mm.node_tree.links; t = n.new('ShaderNodeTexImage'); t.image = ntex(mt['normal'], 512); q = n.new('ShaderNodeNormalMap'); l.new(t.outputs[0], q.inputs['Color']); l.new(q.outputs[0], n['Principled BSDF'].inputs['Normal'])
    b = body(P, material('skin', skin, None, rough=rough), 'skin', hide=h); objs = [b, c]
    if teeth: t, _, _ = proxy(P, 'teeth_teeth_base', material('teeth', 'teeth_teeth_base.png', color=(.6, .5, .3), rough=.35), 'teeth'); objs.append(t)
    r = rig(P)
    for o in objs: bind(o, r)
    if bones: scale_bones(r, objs, bones)
    return r, objs, P

def build(name):
    if name == 'worker':     # 廊下の奥から歩いてくる・横穴から走ってくる
        r, o, P = creature(name, {**OLD, **GAPE}, 'male_worksuit01', tex('skin_old_caucasian_male.jpg', 'worker_s.jpg', sat=.28, val=.92, tint=(.93, 1, .98), con=1.25, dirt=.45), tex('outfit_male_worksuit01.jpg', 'worker_c.jpg', sat=.35, val=.62, tint=(1.05, .92, .72), dirt=.75, seed=4),
            lr(upperarm=(1, 1.22, 1), lowerarm=(.92, 1.42, .92), hand=(1.12, 1.25, 1.12), **{f'{f}_0{k}': (.9, 1.35, .9) for f in FING for k in (1, 2, 3)}) | {'neck_01': (.85, 1.25, .85)})
    if name == 'crawler':    # 天井から落ちてくる
        r, o, P = creature(name, {**OLD, **GAPE, 'mouth/mouth-scale-horiz-incr': 1.6, 'mouth/mouth-scale-horiz-decr': 0, 'head/head-back-scale-depth-incr': 1.3}, 'male_casualsuit04', tex('skin_old_caucasian_male.jpg', 'crawler_s.jpg', sat=.15, val=.60, tint=(.95, .93, 1.06), con=1.35, dirt=.55, seed=9), tex('outfit_male_casualsuit04_solid.jpg', 'crawler_c.jpg', sat=.1, val=.42, tint=(1, .95, .85), dirt=.8, seed=7),
            lr(upperarm=(.85, 1.5, .85), lowerarm=(.8, 1.7, .8), hand=(1.2, 1.4, 1.2), thigh=(.85, 1.12, .85), calf=(.8, 1.25, .8), **{f'{f}_0{k}': (.9, 1.5, .9) for f in FING for k in (1, 2, 3)}) | {'neck_01': (.75, 2.1, .75)})
    if name == 'riser':      # 床から生えてくる。首が長い
        r, o, P = creature(name, {**OLD, **GAPE, 'head/head-scale-vert-incr': 1.2, 'chin/chin-jaw-drop-incr': 2.4}, 'male_casualsuit01', tex('skin_old_asian_male.jpg', 'riser_s.jpg', sat=.22, val=.95, tint=(1, .98, .9), con=1.2, dirt=.5, seed=12), tex('outfit_male_casualsuit01.jpg', 'riser_c.jpg', sat=.12, val=1.0, tint=(1, .97, .88), dirt=.7, seed=15),
            lr(upperarm=(.85, 1.35, .85), lowerarm=(.8, 1.5, .8), hand=(1.15, 1.35, 1.15), **{f'{f}_0{k}': (.9, 1.3, .9) for f in FING for k in (1, 2, 3)}) | {'neck_01': (.62, 4.2, .62)})
        # 腰から下は床の中。いらない面を捨てる
        for x in o:
            me = bmesh.new(); me.from_mesh(x.data); z = B(P[8000])[2]; hip = (r.data.bones['pelvis'].head_local.z) - .12
            bmesh.ops.delete(me, geom=[v for v in me.verts if v.co.z < hip and abs(v.co.x) < .30], context='VERTS'); me.to_mesh(x.data); me.free()
    if name == 'boss':
        shp = {'macrodetails/caucasian-male-young': 1, 'macrodetails/universal-male-young-maxmuscle-averageweight': 1, 'head/head-fat-decr': 1, 'cheek/l-cheek-bones-incr': 1, 'cheek/r-cheek-bones-incr': 1, 'chin/chin-width-incr': .4, 'torso/torso-vshape-incr': .8}
        r, o, P = creature(name, shp, 'male_elegantsuit01', tex('skin_middleage_caucasian_male.jpg', 'boss_s.jpg', sat=.3, val=.74, tint=(.92, .97, 1.08), con=1.2), tex('outfit_male_elegantsuit01.jpg', 'boss_c.jpg', sat=.5, val=.9, con=1.1),
            lr(upperarm=(1.05, 1.12, 1.05), lowerarm=(1, 1.25, 1), hand=(1.2, 1.25, 1.2), thigh=(1, 1.1, 1), calf=(1, 1.15, 1), **{f'{f}_0{k}': (.95, 1.45, .95) for f in FING for k in (1, 2, 3)}), teeth=False, rough=.42)
        e, _, _ = proxy(P, 'eyes_high-poly', material('eye', 'eyes_ice.png', rough=.08, alpha=True), 'eye'); bind(e, r); o.append(e)
        # 骨を伸ばした分だけ目も動く: 頭の骨の移動に合わせる
        hd = r.data.bones['head'].head_local; J = _base[0]['joints'] if 0 else None
        bind_fix(r, o, e, P)
        o += boss_parts(r, o[0]); s, _, _ = proxy(P, 'shoes_shoes01', material('shoe', color=(.02, .02, .022), rough=.25), 'shoe'); bind(s, r); bind_fix(r, o, s, P); o.append(s)
    if name == 'arms': return arms()
    for x in o:
        if x.name in ('skin',) and name != 'boss': decimate(x, .62)
    ao([x for x in o if x.name.split('.')[0] in ('skin', 'cloth', 'teeth')])
    return r, o

def bind_fix(r, objs, x, P):
    """先に伸ばした骨へ、あとから足した部品を合わせる（同じ伸ばし方を頂点へ適用）"""
    import mh
    tmp = rig(P, 'tmp'); bpy.context.view_layer.update(); co = np.array([v.co for v in x.data.vertices]); out = np.zeros_like(co); w = np.zeros(len(co))
    for g in x.vertex_groups:
        if g.name not in tmp.data.bones: continue
        d = r.data.bones[g.name].matrix_local @ tmp.data.bones[g.name].matrix_local.inverted()
        for v in x.data.vertices:
            for q in v.groups:
                if q.group == g.index: out[v.index] += q.weight * np.array(d @ v.co); w[v.index] += q.weight
    for v in x.data.vertices:
        if w[v.index] > 0: v.co = out[v.index] / w[v.index]
    bpy.data.objects.remove(tmp)

def attach(o, r, bone):
    g = o.vertex_groups.new(name=bone); g.add(list(range(len(o.data.vertices))), 1, 'REPLACE'); bind(o, r)
def newmesh(name, bm, mat, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(mat)
    if smooth: me.shade_smooth()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def boss_parts(r, skin):
    out = []; H = r.data.bones['head'].head_local; top = r.data.bones['head'].tail_local
    # 仮面: 顔の前側の面をなめらかに押し出す
    bpy.context.view_layer.update(); cs = [v.co for v in skin.data.vertices if v.co.z > H.z - .02]; cx = 0; zt = max(c.z for c in cs); yf = min(c.y for c in cs); hw = max(c.x for c in cs if c.z > H.z + .08)
    zc = zt - .132; hh = .118; nx, ny = 40, 52; bm = bmesh.new(); V = {}
    for j in range(ny + 1):
        for i in range(nx + 1):
            u, v = i / nx * 2 - 1, j / ny * 2 - 1; w = math.sqrt(max(0, 1 - abs(v) ** 2.6)); taper = 1 - .30 * max(0, -v) ** 1.5
            x = u * hw * 1.0 * w * taper; z = zc + v * hh * 1.02; y = yf - .014 + (abs(u) ** 2.3) * hw * .92 * w + .10 * max(0, v) ** 3 * hh * 3 + .07 * max(0, -v) ** 3
            y -= .016 * math.exp(-(u / .16) ** 2 - ((v + .10) / .28) ** 2)          # 鼻すじ
            y += .013 * sum(math.exp(-((u - k * .42) / .26) ** 2 - ((v - .14) / .09) ** 2) for k in (-1, 1))   # 目のくぼみ
            V[i, j] = bm.verts.new((x, y, z))
    def eye(i, j): u, v = (i + .5) / nx * 2 - 1, (j + .5) / ny * 2 - 1; k = abs(u) - .42; return abs(k) < .22 and abs(v - .14 - k * .22) < .045
    for j in range(ny):
        for i in range(nx):
            if not eye(i, j): bm.faces.new((V[i, j], V[i + 1, j], V[i + 1, j + 1], V[i, j + 1]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    m = material('mask', color=(.80, .79, .76), rough=.22); o = newmesh('mask', bm, m); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .006; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='s'); attach(o, r, 'head'); out.append(o)
    # 目の光
    bm = bmesh.new()
    for k in (-1, 1):
        q = bmesh.ops.create_cube(bm, size=1); 
        for v in q['verts']: v.co = Vector((k * hw * .40 + v.co.x * hw * .40, yf + .012 + v.co.y * .004, zc + .14 * hh + v.co.z * .022))
    m = material('glow', color=(1, .1, .05)); m.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (1, .12, .05, 1); m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 6
    o = newmesh('eyes_glow', bm, m, False); attach(o, r, 'head'); out.append(o)
    # 4つの弱点: 黒い結晶に包まれた赤い核
    blk = material('crystal', color=(.015, .014, .02), rough=.18, metal=.6); g = np.random.default_rng(5)
    b = r.data.bones; chest = b['spine_03'].head_local.lerp(b['neck_01'].head_local, .45)
    def surf_y(x, z):
        c = bpy.data.objects['cloth']; h, loc, n, _ = c.ray_cast(Vector((x, -2, z)), Vector((0, 1, 0))); return loc.y if h else -.1
    shl = b['upperarm_l'].head_local; kn = b['calf_l'].head_local
    spots = [('upperarm_r', Vector((-shl.x - .015, shl.y - .035, shl.z + .045)), .075, Vector((-.5, -.5, .7))), ('upperarm_l', Vector((shl.x + .015, shl.y - .035, shl.z + .045)), .075, Vector((.5, -.5, .7))),
             ('spine_02', Vector((.0, surf_y(0, chest.z - .20) - .005, chest.z - .20)), .085, Vector((0, -1, 0))), ('head', Vector((0, yf + .012, zt - .004)), .043, Vector((0, -.6, .8)))]
    for i, (bone, p, rad, nrm) in enumerate(spots):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=rad * .62)
        for v in bm.verts: v.co = v.co * (1 + .06 * math.sin(v.co.x * 190) * math.sin(v.co.z * 170)) + p + nrm.normalized() * rad * .25
        mm = material(f'core{i}', color=(.5, .01, .01), rough=.2); q = mm.node_tree.nodes['Principled BSDF']; q.inputs['Emission Color'].default_value = (1, .08, .03, 1); q.inputs['Emission Strength'].default_value = 3
        o = newmesh(f'core{i}', bm, mm); attach(o, r, bone); out.append(o)
        bm = bmesh.new(); nr = nrm.normalized(); a = nr.orthogonal().normalized(); c = nr.cross(a)
        for k in range(15):
            th = k / 15 * 6.283 + g.uniform(-.15, .15); d = (a * math.cos(th) + c * math.sin(th)); bp = p + d * rad * g.uniform(.72, .98) - nr * rad * .3; dr = (nr * g.uniform(.5, 1.0) + d * g.uniform(.25, .7)).normalized(); L = rad * g.uniform(.8, 2.0); wd = rad * g.uniform(.16, .30)
            s1 = dr.orthogonal().normalized(); s2 = dr.cross(s1); ring = [bm.verts.new(bp + (s1 * math.cos(q * 1.2566) + s2 * math.sin(q * 1.2566)) * wd) for q in range(5)]; mid = [bm.verts.new(bp + dr * L * .55 + (s1 * math.cos(q * 1.2566) + s2 * math.sin(q * 1.2566)) * wd * .85) for q in range(5)]; tip = bm.verts.new(bp + dr * L)
            for q in range(5): bm.faces.new((ring[q], ring[(q + 1) % 5], mid[(q + 1) % 5], mid[q])); bm.faces.new((mid[q], mid[(q + 1) % 5], tip))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = newmesh(f'shard{i}', bm, blk, False); attach(o, r, bone); out.append(o)
    return out

# ---- 銃と腕 ----
def gun():
    """銃口 -Y、上 +Z、握りの中心が原点"""
    st = material('steel', color=(.045, .048, .055), rough=.30, metal=1); po = material('polymer', color=(.030, .031, .034), rough=.62); gl = material('gunglow', color=(.05, .8, 1)); q = gl.node_tree.nodes['Principled BSDF']; q.inputs['Emission Color'].default_value = (.1, .85, 1, 1); q.inputs['Emission Strength'].default_value = 4; br = material('barrel', color=(.35, .34, .33), rough=.22, metal=1); dk = material('hole', color=(.002, .002, .002), rough=1)
    def prof(name, pts, w, mat, bev=.002, seg=3):   # (y,z) の輪郭を x 方向に厚くする
        bm = bmesh.new(); a = [bm.verts.new((-w / 2, y, z)) for y, z in pts]; b = [bm.verts.new((w / 2, y, z)) for y, z in pts]; n = len(pts); bm.faces.new(a); bm.faces.new(b[::-1])
        for i in range(n): bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = newmesh(name, bm, mat); m = o.modifiers.new('b', 'BEVEL'); m.width = bev; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = R(28); m.harden_normals = False
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='b')
        w2 = o.modifiers.new('w', 'WEIGHTED_NORMAL'); bpy.ops.object.modifier_apply(modifier='w'); return o
    def cyl(name, y0, y1, z, rad, mat, x=0, seg=24):
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=rad, radius2=rad, depth=abs(y1 - y0)); 
        for v in bm.verts: v.co = Vector((x + v.co.x, (y0 + y1) / 2 + v.co.z, z + v.co.y))
        return newmesh(name, bm, mat, False)
    sl = [prof('slide', [(-.150, .060), (-.154, .066), (-.154, .088), (-.148, .094), (.036, .094), (.042, .088), (.042, .060)], .0285, st, .0028)]
    for k in range(7): sl.append(prof('ser', [(.004 + k * .0052, .064), (.0066 + k * .0052, .064), (.0092 + k * .0052, .091), (.0066 + k * .0052, .091)], .0302, dk, .0003, 1))
    for k in range(4): sl.append(prof('serf', [(-.140 + k * .0052, .064), (-.1374 + k * .0052, .064), (-.1348 + k * .0052, .086), (-.1374 + k * .0052, .086)], .0300, dk, .0003, 1))
    sl += [prof('port', [(-.052, .078), (-.052, .0948), (-.012, .0948), (-.012, .078)], .0290, br, .0006, 1), prof('rs1', [(.022, .094), (.026, .103), (.036, .103), (.036, .094)], .018, dk, .0006, 1), prof('fs', [(-.146, .094), (-.143, .1025), (-.138, .1025), (-.136, .094)], .004, dk, .0004, 1),
           prof('dot', [(-.1405, .0985), (-.1405, .1015), (-.1372, .1015), (-.1372, .0985)], .0026, gl, .0002, 1), prof('d1', [(.0355, .0975), (.0355, .1005), (.0366, .1005), (.0366, .0975)], .0126, gl, .0002, 1)]
    fr = [prof('frame', [(-.146, .058), (-.146, .040), (-.140, .036), (-.058, .034), (-.050, .030), (-.030, .028), (.006, .030), (.034, .042), (.050, .050), (.050, .056), (.044, .060)], .0262, po, .003),
          prof('grip', [(-.026, .034), (-.020, .010), (-.006, -.045), (-.002, -.062), (.046, -.056), (.044, -.046), (.034, .000), (.030, .030), (.040, .046)], .0290, po, .0065, 4),
          prof('mag', [(-.004, -.060), (-.005, -.070), (.050, -.064), (.047, -.054)], .0270, st, .002),
          prof('rail', [(-.138, .037), (-.138, .031), (-.092, .031), (-.092, .037)], .022, po, .001, 1),
          prof('strip', [(-.132, .0465), (-.132, .0492), (-.050, .0492), (-.050, .0465)], .0268, gl, .0003, 1)]
    for k in range(9): fr.append(prof('gt', [(-.0145 + k * .0021, .012 - k * .0068), (-.0140 + k * .0021, .0094 - k * .0068), (.0300 + k * .0012, .0094 - k * .0066), (.0305 + k * .0012, .012 - k * .0066)], .0298, dk, .0004, 1))
    fr += [prof('muz', [(-.158, .066), (-.158, .084), (-.150, .084), (-.150, .066)], .0, br) if 0 else cyl('barrel', -.160, -.12, .076, .0078, br), cyl('bore', -.1604, -.1602, .076, .0052, dk)]
    # 引き金の輪
    bm = bmesh.new(); cpts = [(-.022, .030), (-.024, .012), (-.034, .003), (-.050, .001), (-.064, .008), (-.068, .022), (-.064, .034)]; prev = None
    for i, (y, z) in enumerate(cpts):
        t = Vector((0, cpts[min(i + 1, 6)][0] - cpts[max(i - 1, 0)][0], cpts[min(i + 1, 6)][1] - cpts[max(i - 1, 0)][1])).normalized(); n = Vector((0, -t.z, t.y)); ring = [bm.verts.new(Vector((sx * .0055, y, z)) + n * sn * .0018) for sx, sn in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        if prev: [bm.faces.new((prev[k], prev[(k + 1) % 4], ring[(k + 1) % 4], ring[k])) for k in range(4)]
        prev = ring
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = newmesh('guard', bm, po); m = o.modifiers.new('s', 'SUBSURF'); m.levels = 2; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='s'); fr.append(o)
    fr.append(prof('trig', [(-.040, .030), (-.043, .018), (-.046, .010), (-.0425, .010), (-.037, .018), (-.034, .030)], .006, st, .001, 2))
    def join(n, l):
        bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in l]; bpy.context.view_layer.objects.active = l[0]; bpy.ops.object.join(); l[0].name = n; return l[0]
    s = join('gun_slide', sl); f = join('gun_frame', fr); s.parent = f; return f

def cuffs(c, along, ends, color=(.036, .046, .082), N=96, thick=1, rib=1):
    """袖口。細い筋の入った帯を、袖の先に足す"""
    out = [c]; mat = material('sleeve_cuff', None, None, color=color, rough=.95)
    for s in 'lr':
        a, e = ends[s]; d = (e - a).normalized(); L = (e - a).length; near = lambda p: (p.x > 0) == (e.x > 0) and .4 < along(p, s) < 1.2 and (p - a - d * (p - a).dot(d)).length < .10; vs = [v.co.copy() for v in c.data.vertices if near(v.co)]; ts = [along(p, s) for p in vs]; end = min(.93, max(ts)); ring = [p for p, t in zip(vs, ts) if end - .10 < t <= end + .02]
        cen = sum(ring, Vector()) / len(ring); cen -= d * (cen - a).dot(d); x = Vector((0, 0, 1)); x = (x - d * x.dot(d)).normalized(); y = d.cross(x)
        # 向きごとの半径（袖の先の形をなぞる）
        rad = []; pol = [(math.atan2((p - cen).dot(y), (p - cen).dot(x)) % (2 * math.pi), ((p - cen) - d * (p - cen).dot(d)).length) for p in ring]
        for i in range(N): t = i / N * 2 * math.pi; w = [(math.exp(-(((t - q + math.pi) % (2 * math.pi) - math.pi) / .35) ** 2), R0) for q, R0 in pol]; rad.append(sum(u * v for u, v in w) / sum(u for u, _ in w))
        prof_ = [(end - .080, -.0025), (end - .072, .0030), (end - .066, .0040), (end - .03, .0034), (end + .015, .0022), (end + .048, .0014), (end + .054, -.0004), (end + .052, -.0026), (end + .02, -.0032), (end - .03, -.0034)]; pts = []
        for t, off in prof_:
            for i in range(N): q = i / N * 2 * math.pi; rr = rad[i] * (1 - .05 * max(0, (t - end + .03) / .08)) + off * (thick if off > 0 else 1) + rib * (.0009 if i % 4 < 2 else -.0005) * (off > 0 and t > end - .06); pts.append(cen + d * (t * L) + x * math.cos(q) * rr + y * math.sin(q) * rr)
        me = bpy.data.meshes.new('cuff'); me.from_pydata(pts, [], [(j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i) for j in range(len(prof_) - 1) for i in range(N)]); me.materials.append(mat); me.shade_smooth(); me.uv_layers.new(name=c.data.uv_layers[0].name)
        o = bpy.data.objects.new('cuff_' + s, me); bpy.context.collection.objects.link(o); g = o.vertex_groups.new(name='lowerarm_tw3_' + s); g.add(range(len(pts)), 1, 'REPLACE'); out.append(o)
        for v in c.data.vertices:   # 帯の下に入る布は、少し細くして隠す
            t = along(v.co, s)
            if near(v.co) and t > end - .068: ax = a + d * (t * L); v.co = ax + (v.co - ax) * .90
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in out]; bpy.context.view_layer.objects.active = c; bpy.ops.object.join(); return c

def forearm(r):
    """肘と手首の位置と、その間のどこか（肘0 → 手首1）を返す関数"""
    ends = {s: (r.data.bones['lowerarm_' + s].head_local.copy(), r.data.bones['hand_' + s].head_local.copy()) for s in 'lr'}
    def along(p, s): a, e = ends[s]; d = e - a; return (Vector(p) - a).dot(d) / d.length_squared
    return ends, along
def twist_bones(r):
    """前腕のねじれを4か所に分ける骨。手首1か所に集まると、細くつぶれて見えるため"""
    bpy.context.view_layer.objects.active = r; bpy.ops.object.mode_set(mode='EDIT')
    for s in 'lr':
        q = r.data.edit_bones['lowerarm_' + s]
        for k in (1, 2, 3): t = r.data.edit_bones.new(f'lowerarm_tw{k}_{s}'); t.head, t.tail, t.roll = q.head, q.tail, q.roll; t.parent = q
    bpy.ops.object.mode_set(mode='OBJECT')
def twist_weights(o, along):
    for s in 'lr':
        g0 = o.vertex_groups.get('lowerarm_' + s)
        if not g0: continue
        gs = [g0] + [o.vertex_groups.get(f'lowerarm_tw{k}_{s}') or o.vertex_groups.new(name=f'lowerarm_tw{k}_{s}') for k in (1, 2, 3)]
        for v in o.data.vertices:
            w = next((x.weight for x in v.groups if x.group == g0.index), 0)
            if w <= 0: continue
            t = min(2.999, max(0, (along(v.co, s) - .12) / .80 * 3)); i = int(t); g0.remove([v.index])
            for j, x in ((i, 1 - t + i), (i + 1, t - i)):
                if x * w > .002: gs[j].add([v.index], x * w, 'REPLACE')
def bend(r, s):   # 前腕と手の向きの差（度）
    d = (r.pose.bones['hand_' + s].head - r.pose.bones['lowerarm_' + s].head).normalized(); f, _ = hand_frame(r, s); q = r.pose.bones['hand_' + s].matrix.to_3x3() @ r.data.bones['hand_' + s].matrix_local.to_3x3().inverted(); return d, math.degrees(d.angle(q @ f))
def twist_pose(r, s, ends, prev=0):
    """手のねじれを測り、前腕の骨へ少しずつ配る"""
    L, H = r.pose.bones['lowerarm_' + s], r.pose.bones['hand_' + s]; D = lambda p: p.matrix.to_3x3() @ p.bone.matrix_local.to_3x3().inverted()
    q = (D(L).inverted() @ D(H)).to_quaternion(); ax = (ends[s][1] - ends[s][0]).normalized(); t = 2 * math.atan2(q.x * ax.x + q.y * ax.y + q.z * ax.z, q.w); t = prev + (t - prev + math.pi) % (2 * math.pi) - math.pi
    for i in (1, 2, 3): p = r.pose.bones[f'lowerarm_tw{i}_{s}']; p.rotation_mode = 'QUATERNION'; p.rotation_quaternion = Quaternion(p.bone.matrix_local.to_3x3().inverted() @ ax, t * i / 3)
    return t

def arms():
    clear(); sc = bpy.context.scene; sc.render.fps = 30; P = shape(ASIAN); W = base_weights()
    AB = [k for k in W if k[:5] in ('upper', 'lower', 'hand_', 'index', 'middl', 'ring_', 'pinky', 'thumb')]
    keep = sum(W[k] for k in AB) > .5
    c, h, _ = proxy(P, 'outfit_male_casualsuit02', material('sleeve', tex('outfit_male_casualsuit02_solid.jpg', 'sleeve.jpg', 1024, sat=0, val=.50, tint=(.56, .65, .90)), None, rough=.95), 'sleeve')
    mm = c.data.materials[0]; n, l = mm.node_tree.nodes, mm.node_tree.links; t = n.new('ShaderNodeTexImage'); t.image = ntex('outfit_male_casualsuit02_normal.jpg', 1024); q = n.new('ShaderNodeNormalMap'); l.new(t.outputs[0], q.inputs['Color']); l.new(q.outputs[0], n['Principled BSDF'].inputs['Normal'])
    r = rig(P); ends, along = forearm(r); BP = B(P)
    h = {i for i in h if i < 13380 and not any(W['lowerarm_' + s][i] + W['hand_' + s][i] > .4 and along(BP[i], s) > .80 for s in 'lr')}   # 袖の中まで手首を残す
    b = body(P, material('hand', tex('skin_young_asian_male.jpg', 'hand.jpg', 1024, sat=.9, val=1.05), None, rough=.5), 'hand', hide=h, keep=keep)
    gi = {g.index for g in c.vertex_groups if g.name in AB}
    bm = bmesh.new(); bm.from_mesh(c.data); dl = bm.verts.layers.deform.active; bmesh.ops.delete(bm, geom=[v for v in bm.verts if sum(w for k, w in v[dl].items() if k in gi) < .35], context='VERTS'); bm.to_mesh(c.data); bm.free()
    twist_bones(r); AB += [f'lowerarm_tw{k}_{s}' for k in (1, 2, 3) for s in 'lr']; c = cuffs(c, along, ends)
    for o in (b, c): twist_weights(o, along)
    for o in (b, c): bind(o, r)
    bpy.context.view_layer.update(); eye = B(P[13606:13614].mean(0)); eye = Vector((0, eye[1], eye[2])); print('EYE', tuple(eye))
    A = {s: Arm(r, s) for s in 'lr'}; g = gun(); g.rotation_mode = 'QUATERNION'
    # 銃の位置（目から見て）と、握った手の位置を先に決め、銃を右手の骨へ付ける
    gp = eye + Vector((-.05, -.37, -.165)); g.location = gp; bpy.context.view_layer.update()
    HR = lambda p: p + Vector((-.030, .074, .010)); FR = ((.16, -1, -.12), (1, .16, .05))
    HL = lambda p: p + Vector((.062, .048, -.022)); FL = ((-.30, -.95, -.10), (-1, .28, .25))
    pr, pl = eye + Vector((-.55, -.05, -.75)), eye + Vector((.55, -.05, -.75))
    def aimf(n, s, k, *ds):   # 指の節を、決めた向きへそろえる（銃の横に沿わせる）
        bpy.context.view_layer.update()
        for i, d in enumerate(ds, 1):
            p = r.pose.bones[f'{n}_0{i}_{s}']; e = r.pose.bones[f'{n}_0{i + 1}_{s}'].head if i < 3 else p.tail; G = r.pose.bones['hand_r'].matrix.to_3x3() @ hr0['m'] if hr0 else Matrix.Identity(3); q = (e - p.head).rotation_difference(G @ Vector(d)); p.rotation_mode = 'QUATERNION'
            m = (q.to_matrix() @ p.matrix.to_3x3()).to_4x4(); m.translation = p.head; q0 = p.rotation_quaternion.copy(); q1 = r.convert_space(pose_bone=p, matrix=m, from_space='POSE', to_space='LOCAL').to_quaternion(); q1 = -q1 if q0.dot(q1) < 0 else q1; p.rotation_quaternion = q0.slerp(q1, k); bpy.context.view_layer.update()
    hr0 = {}; TH = {'r': ((1, -.22, .42), (.42, -1, .16), (.06, -1, .0)), 'l': ((-.42, -1, .20), (-.10, -1, .10), (-.04, -1, -.08))}
    IX = ((-.42, -1, -.12), (.80, -.52, -.06), (.62, .78, -.04))   # 引き金にかける指
    def rest(kr=1, kl=1):   # 構えた時の指。銃の横に親指を沿わせる。k で、握りこぶしから移す
        if kr > 0: aimf('index', 'r', kr, *IX); aimf('thumb', 'r', kr, *TH['r'])
        if kl > 0: aimf('thumb', 'l', kl, *TH['l'])
    def grip(side, f=None):
        if side == 'r': A['r'].fist(62, 78, 48, 12, frame_no=f); A['r'].curl('index', 1, 14, frame_no=f); A['r'].curl('index', 2, 42, frame_no=f); A['r'].curl('index', 3, 30, frame_no=f)
        else: A['l'].fist(58, 66, 40, 8, frame_no=f)
    A['r'].to(HR(gp), *FR, pr); grip('r'); bpy.context.view_layer.update()
    M = g.matrix_world.copy(); g.parent = r; g.parent_type = 'BONE'; g.parent_bone = 'hand_r'; bpy.context.view_layer.update(); g.matrix_world = M; bpy.context.view_layer.update(); hr0['m'] = r.pose.bones['hand_r'].matrix.to_3x3().inverted()
    r['eye'] = list(eye)
    if os.environ.get('QUICK'): A['l'].to(HL(gp), *FL, pl); grip('l'); rest(); bpy.context.view_layer.update(); return r, [b, c, g] + list(g.children) + [gp]
    clips = {}; pt = {'l': 0, 'r': 0}; stat = {}
    bent = lambda s: bend(r, s)
    def soft(s, pos, f, n, pole, lim=24):   # 手首が折れすぎないよう、手の向きを前腕に寄せる
        A[s].to(pos, f, n, pole); bpy.context.view_layer.update(); d, a = bent(s)
        if a > lim: f = Vector(f).normalized().slerp(d, 1 - lim / a); A[s].to(pos, f, n, pole)
    def twist(name):
        for s in 'lr':
            t = pt[s] = twist_pose(r, s, ends, pt[s])
            k = (name, s); a = math.degrees(t); m = stat.get(k, (999, -999, 0)); stat[k] = (min(m[0], a), max(m[1], a), max(m[2], bent(s)[1]))
        bpy.context.view_layer.update()
    def bake(name, n, fn):
        """fn(f) が IK の目標を置く → 各コマの骨の角度を書き取る"""
        data = []
        for f in range(n + 1):
            fn(f); bpy.context.view_layer.update(); twist(name); data.append({p.name: (r.convert_space(pose_bone=p, matrix=p.matrix, from_space='POSE', to_space='LOCAL')).to_quaternion() for p in r.pose.bones if p.name in AB})
        clips[name] = data
    ss = lambda a, b, t: (lambda k: k * k * (3 - 2 * k))(min(1, max(0, (t - a) / (b - a))))
    mix = lambda a, b, k: Vector(a).lerp(Vector(b), k)
    def two(f):    # 手を見る: 0-1.0 上げる / てのひら / 指を曲げる / 甲へ返す / ふるえ / 下げる
        t = f / 30; up = ss(.0, 1.1, t) * (1 - ss(7.0, 7.9, t)); fl = ss(3.0, 3.7, t) - ss(5.1, 5.8, t); g = close(t, 1.25, 2.0, 2.2, 2.95)[1]; tr = (ss(5.4, 6, t) - ss(6.9, 7.2, t)) * .004
        for s, k in (('r', -1), ('l', 1)):
            p = mix(eye + Vector((k * .30, -.28, -.62)), eye + Vector((k * .125, -.36, -.215)), up) + Vector((tr * math.sin(t * 61 + k), 0, tr * math.sin(t * 73 + k)))
            a = fl * math.pi; pn = mix((0, .3, 1), Vector((k * -.15, math.cos(a), .35 * math.cos(a))) + Vector((-k * math.sin(a), 0, 0)), ss(0, .7, up)); soft(s, p, mix((0, -.9, .2), (k * -.06, -.22 + .22 * g, 1), up), pn, eye + Vector((k * .30, -.10, -1.3)))
            A[s].hand(close(t - .05 * (k < 0), 1.25, 2.0, 2.2, 2.95), t + k)
    bake('look', 240, two)
    def lose(f):   # 銃が消えて、空いた両手を見る。最後の姿のまま止まる
        t = f / 30; k = ss(.25, 1.35, t); op = ss(0, .35, t)
        for s, m, H0, F0 in (('r', -1, HR(gp), FR), ('l', 1, HL(gp), FL)):
            p = mix(H0 + Vector((m * .03 * op, 0, .015 * op)), eye + Vector((m * .125, -.36, -.215)), k); soft(s, p, mix(F0[0], (m * -.06, -.22, 1), k), mix(F0[1], (m * -.15, 1, .35), k), mix(pr if s == 'r' else pl, eye + Vector((m * .30, -.10, -1.3)), k), 24 if k > 0 else 60)
            a, b2, c2, th = (62, 78, 48, 12) if s == 'r' else (58, 66, 40, 8); o = max(op * .72, k); A[s].fist(a + (12 - a) * o, b2 + (15 - b2) * o, c2 + (10 - c2) * o, th + (4 - th) * o)
        rest(1 - ss(0, .3, t), 1 - ss(0, .3, t))
    bake('lose', 48, lose)
    def hold(f):
        A['r'].to(HR(gp), *FR, pr); grip('r'); A['l'].to(HL(gp), *FL, pl); grip('l'); rest()
    bake('hold', 1, hold)
    def grab(f):   # 右手を床の銃へ伸ばして、構える
        t = f / 30; k = ss(0, .55, t) - ss(.8, 1.45, t); d = ss(.8, 1.45, t); lo = eye + Vector((-.10, -.52, -.58))
        A['r'].to(mix(mix(eye + Vector((-.30, -.28, -.62)), HR(gp), d), lo, k), mix(FR[0], (.1, -.75, -.6), k), mix(FR[1], (.35, .25, -1), k), pr); grip('r')
        o = 1 - ss(.45, .72, t); A['r'].fist(62 - 40 * o, 78 - 55 * o, 48 - 35 * o, 12 - 6 * o)
        if o < .05: grip('r')
        A['l'].to(mix(eye + Vector((.30, -.28, -.66)), HL(gp), ss(1.0, 1.6, t)), mix((0, -.9, .2), FL[0], ss(1, 1.6, t)), FL[1], pl); A['l'].fist(20 + 38 * d, 20 + 46 * d, 15 + 25 * d, 8); rest(1 - o, ss(1.0, 1.6, t))
    bake('grab', 54, grab)
    def reload(f):  # 左手で弾倉を抜いて入れ、上の部品を引く
        t = f / 30; dn = ss(.05, .35, t) - ss(.55, .85, t); tilt = ss(0, .2, t) - ss(1.0, 1.25, t); sl = ss(.92, 1.05, t) - ss(1.15, 1.35, t)
        p = gp + Vector((.02, .03, -.01)) * tilt; A['r'].to(HR(p), mix(FR[0], (.35, -1, .25), tilt), mix(FR[1], (1, .3, .55), tilt), pr); grip('r')
        A['l'].to(HL(p) + Vector((.02, .03, -.38)) * dn + Vector((-.01, .03, .12)) * sl, FL[0], mix(FL[1], (-.5, .4, -.9), sl), pl); grip('l'); rest(1, 1 - max(ss(0, .3, dn), ss(0, .3, sl)))
    bake('reload', 42, reload)
    for k, v in stat.items(): print('TWIST', *k, *(round(x) for x in v))
    for s in 'lr': [r.pose.bones[k + s].constraints.remove(c) for k in ('lowerarm_', 'hand_') for c in list(r.pose.bones[k + s].constraints)]; bpy.data.objects.remove(A[s].t); bpy.data.objects.remove(A[s].p)
    r.animation_data_create()
    for name, data in clips.items():
        a = bpy.data.actions.new(name); r.animation_data.action = a; pq = {}
        for f, d in enumerate(data):
            for k, q in d.items():
                if k in pq and pq[k].dot(q) < 0: q = -q
                pq[k] = q; p = r.pose.bones[k]; p.rotation_mode = 'QUATERNION'; p.rotation_quaternion = q; p.keyframe_insert('rotation_quaternion', frame=f)
        tr = r.animation_data.nla_tracks.new(); tr.name = name; tr.strips.new(name, 0, a); tr.mute = True
    r.animation_data.action = None
    e = bpy.data.objects.new('eye', None); bpy.context.collection.objects.link(e); e.location = eye
    ao([b, c], .06); return r, [b, c, g] + list(g.children) + [e]

def preview(path, name):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 20; sc.cycles.use_denoising = True; w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .42, .45, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .5
    def la(p, e, z, c=(1, 1, 1)): l = bpy.data.lights.new('k', 'AREA'); l.energy = e; l.size = z; l.color = c; o = bpy.data.objects.new('k', l); bpy.context.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector((0, 0, 0)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
    la((.6, -1.5, 3), 120, .8); la((-2, 1.5, 1), 60, 1, (.6, .8, 1)); c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); sc.camera = o; sc.render.resolution_x = sc.render.resolution_y = 560
    if name == 'arms':
        e = bpy.data.objects['eye'].location; o.location = e; o.rotation_euler = (R(90), 0, R(180)); c.lens = 24; c.clip_start = .02; r = bpy.data.objects['rig']
        for i, (cl, f) in enumerate((('look', 45), ('look', 63), ('look', 105), ('look', 130), ('hold', 0), ('reload', 14), ('reload', 30), ('grab', 18), ('lose', 14), ('lose', 47))):
            for t in r.animation_data.nla_tracks: t.mute = t.name != cl
            for q in bpy.data.objects:
                if q.name.startswith('gun'): q.hide_render = cl in ('look', 'lose')
            sc.frame_set(f); sc.render.filepath = path.replace('.png', f'{i}.png'); bpy.ops.render.render(write_still=True)
    else:
        z = bpy.data.objects['rig'].data.bones['head'].tail_local.z
        for i, (p, t, le) in enumerate((((.9, -4.4, z - .6), (0, 0, z - 1.0), 50), ((.25, -1.1, z - .06), (0, 0, z - .14), 50))):
            o.location = p; o.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); c.lens = le; sc.render.filepath = path.replace('.png', f'{i}.png'); bpy.ops.render.render(write_still=True)

def eye_of(r): return Vector(r['eye'])
def quick(path):
    r, o = arms(); gp = o[-1]; sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 10; sc.cycles.use_denoising = True; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.6, .65, .7, 1)
    l = bpy.data.lights.new('k', 'AREA'); l.energy = 8; l.size = .5; q = bpy.data.objects.new('k', l); bpy.context.collection.objects.link(q); q.location = gp + Vector((.3, -.6, .8)); q.rotation_euler = (gp - q.location).to_track_quat('-Z', 'Y').to_euler()
    c = bpy.data.cameras.new('c'); q = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(q); sc.camera = q; sc.render.resolution_x = sc.render.resolution_y = 420; c.lens = 50; c.clip_start = .01
    ey = eye_of(r)
    for i, d in enumerate((None, (.45, 0, .02), (.35, .25, .25), (-.45, 0, .02))):
        if d is None: q.location = ey; c.lens = 62; q.rotation_euler = (gp + Vector((.01, 0, -.05)) - ey).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = path + f'{i}.png'; bpy.ops.render.render(write_still=True); c.lens = 50; continue
        if i == 3:
            for k in ('upperarm_l',): r.pose.bones[k].scale = (.01,) * 3
            d = (.42, .05, .08)
        q.location = gp + Vector(d); q.rotation_euler = (gp - q.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = path + f'{i}.png'; bpy.ops.render.render(write_still=True)
if __name__ == '__main__' and os.environ.get('QUICK'): quick(sys.argv[1]); sys.exit()
if __name__ == '__main__':
    name, out = sys.argv[1:3]; r, o = build(name); print('TRIS', {x.name: sum(len(p.vertices) - 2 for p in x.data.polygons) for x in o if x.type == 'MESH'})
    for x in list(bpy.data.objects):
        if x.type == 'MESH' and x not in o: bpy.data.objects.remove(x)
    bpy.ops.export_scene.gltf(filepath=f'{out}/{name}.glb', export_format='GLB', export_image_format='JPEG', export_jpeg_quality=82, export_animations=name == 'arms', export_animation_mode='NLA_TRACKS', export_vertex_color='ACTIVE', export_all_influences=False, export_yup=True, export_optimize_animation_size=True, export_tangents=False)
    if len(sys.argv) > 3: preview(sys.argv[3], name)
