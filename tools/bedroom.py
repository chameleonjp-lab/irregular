"""寝室の映像（実写ではなく、写実寄りに計算したCG）。python bedroom.py shot 出力先 [開始 終了 刻み | still 番号]"""
import sys; sys.path.insert(0, '.')
from mh import *; from pose import *
import math, random
from mathutils import noise
from models import tex, forearm, twist_bones, twist_weights, twist_pose, bend, cuffs
R = math.radians
def nodes(m): return m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes['Principled BSDF']
def surf(name, col, rough=.6, nscale=0, nstr=.1, var=0, vscale=3, sheen=0, stretch=(1, 1, 1), detail=8):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l, p = nodes(m)
    p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Sheen Weight'].default_value = sheen
    tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; l.new(tc.outputs['Object'], mp.inputs[0])
    if var:
        t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = vscale; t.inputs['Detail'].default_value = detail; l.new(mp.outputs[0], t.inputs['Vector'])
        r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .35; r.color_ramp.elements[1].position = .65
        r.color_ramp.elements[0].color = (*[c * (1 - var) for c in col], 1); r.color_ramp.elements[1].color = (*[min(1, c * (1 + var)) for c in col], 1)
        l.new(t.outputs[0], r.inputs[0]); l.new(r.outputs[0], p.inputs['Base Color'])
    if nscale:
        t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = nscale; t.inputs['Detail'].default_value = 6; l.new(mp.outputs[0], t.inputs['Vector'])
        b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = nstr; b.inputs['Distance'].default_value = .002; l.new(t.outputs[0], b.inputs['Height']); l.new(b.outputs[0], p.inputs['Normal'])
    return m
def weave(name, col, rough=.9, scale=900, st=.25):
    m = surf(name, col, rough, sheen=.35, var=.06, vscale=5); n, l, p = nodes(m)
    tc = n.new('ShaderNodeTexCoord'); hs = []
    for d in 'XY':
        w = n.new('ShaderNodeTexWave'); w.bands_direction = d; w.inputs['Scale'].default_value = scale / 6; l.new(tc.outputs['UV'], w.inputs['Vector']); hs.append(w)
    a = n.new('ShaderNodeMath'); a.operation = 'MULTIPLY'; l.new(hs[0].outputs['Fac'], a.inputs[0]); l.new(hs[1].outputs['Fac'], a.inputs[1])
    b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = st; b.inputs['Distance'].default_value = .0006; l.new(a.outputs[0], b.inputs['Height']); l.new(b.outputs[0], p.inputs['Normal'])
    return m
def add(o): bpy.context.collection.objects.link(o); return o
def box(name, c, s, m, bev=.006):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c); o = bpy.context.object; o.name = name; o.scale = s; bpy.ops.object.transform_apply(location=False, scale=True)
    if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 3
    o.data.materials.append(m); o.data.shade_smooth() if bev else None
    return o
def grid(name, nx, ny, fn, m):
    v = [fn(i / nx, j / ny) for j in range(ny + 1) for i in range(nx + 1)]
    f = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); u = me.uv_layers.new()
    for p in me.polygons:
        for li, vi in zip(p.loop_indices, p.vertices): u.data[li].uv = ((vi % (nx + 1)) / nx, (vi // (nx + 1)) / ny)
    me.shade_smooth(); me.materials.append(m); return add(bpy.data.objects.new(name, me))
def light(kind, loc, e, col, size=.1, rot=(0, 0, 0), **k):
    l = bpy.data.lights.new('l', kind); l.energy = e; l.color = col
    if kind == 'AREA': l.size = size; l.shape = 'RECTANGLE'; l.size_y = k.get('sy', size)
    elif kind == 'SUN': l.angle = R(1.5)
    else: l.shadow_soft_size = size
    o = add(bpy.data.objects.new('l', l)); o.location = loc; o.rotation_euler = rot; return o

def build(night):
    clear(); random.seed(3)
    sc = bpy.context.scene
    wall = surf('wall', (.62, .59, .54), .92, 260, .35, .03, 1.2); ceil = surf('ceil', (.72, .71, .68), .95, 190, .5, .02, 1)
    wood = surf('wood', (.23, .125, .065), .42, 60, .25, .45, 3.5, stretch=(1, 14, 14)); floor = surf('floor', (.30, .185, .10), .38, 50, .2, .4, 3, stretch=(9, .8, 1))
    white = surf('white', (.75, .74, .72), .5)
    # 部屋: x -1.5..1.9, y -2.4..1.25, z 0..2.4
    def pl(n, pts, m): me = bpy.data.meshes.new(n); me.from_pydata(pts, [], [(0, 1, 2, 3)]); me.materials.append(m); return add(bpy.data.objects.new(n, me))
    pl('floor', [(-1.5, -2.4, 0), (1.9, -2.4, 0), (1.9, 1.25, 0), (-1.5, 1.25, 0)], floor)
    pl('ceil', [(-1.5, -2.4, 2.4), (-1.5, 1.25, 2.4), (1.9, 1.25, 2.4), (1.9, -2.4, 2.4)], ceil)
    pl('wn', [(-1.5, 1.25, 0), (1.9, 1.25, 0), (1.9, 1.25, 2.4), (-1.5, 1.25, 2.4)], wall); pl('ws', [(-1.5, -2.4, 0), (-1.5, -2.4, 2.4), (1.9, -2.4, 2.4), (1.9, -2.4, 0)], wall)
    pl('we', [(1.9, -2.4, 0), (1.9, -2.4, 2.4), (1.9, 1.25, 2.4), (1.9, 1.25, 0)], wall)
    # 西の壁に窓 (y -1.3..0, z .85..2.0)
    X = -1.5; Y0, Y1, Z0, Z1 = -1.35, .0, .85, 2.02
    for a, b, c, d in ((-2.4, Y0, 0, 2.4), (Y1, 1.25, 0, 2.4), (Y0, Y1, 0, Z0), (Y0, Y1, Z1, 2.4)): pl('w', [(X, a, c), (X, b, c), (X, b, d), (X, a, d)], wall)
    for c, s in (((X, (Y0 + Y1) / 2, Z0), (.1, Y1 - Y0 + .08, .04)), ((X, (Y0 + Y1) / 2, Z1), (.1, Y1 - Y0 + .08, .04)), ((X, Y0, (Z0 + Z1) / 2), (.1, .04, Z1 - Z0)), ((X, Y1, (Z0 + Z1) / 2), (.1, .04, Z1 - Z0)), ((X - .01, (Y0 + Y1) / 2, (Z0 + Z1) / 2), (.05, .05, Z1 - Z0))): box('fr', c, s, white, .004)
    for y0, y1 in ((Y0 - .15, Y0 + .32), (Y1 - .32, Y1 + .15)):
        cur = weave('curtain', (.33, .36, .40), .95, 500)
        def f(u, v, y0=y0, y1=y1): 
            y = y0 + (y1 - y0) * u; a = .03 + .015 * noise.noise((u * 4, 2, y0)); return (X + .09 + a * math.sin(u * 46 + 1.2 * noise.noise((u * 3, v * .8, y0 * 5))) * (.6 + .4 * v), y + .01 * math.sin(v * 5 + u * 9), 2.14 - v * 1.75)
        grid('curtain', 160, 30, f, cur)
    box('rod', (X + .1, (Y0 + Y1) / 2, 2.15), (.02, 1.9, .02), wood)
    box('base', (0, 1.243, .04), (3.4, .012, .08), white, .003); box('base', (1.893, -.5, .04), (.012, 3.7, .08), white, .003)
    # ベッド x -.6..0.6, y -1.05..1.0
    box('side', (0, 0, .24), (1.26, 2.12, .16), wood, .01); box('head', (0, 1.08, .52), (1.3, .045, 1.02), wood, .012)
    for x in (-.58, .58): box('leg', (x, -1, .08), (.06, .06, .16), wood)
    sheet = weave('sheet', (.70, .70, .69), .9, 1400)
    mat = box('mattress', (0, 0, .43), (1.2, 2.02, .24), sheet, .06)
    # 枕
    def pf(u, v):
        x, y = u * 2 - 1, v * 2 - 1; e = max(0, (1 - abs(x) ** 3.2) * (1 - abs(y) ** 3.2)) ** .5
        dent = .55 * math.exp(-((x * .34) ** 2 + ((y + .1) * .22) ** 2) / .013); return x, y, e, dent
    def pt(u, v): x, y, e, d = pf(u, v); w = 1 - .06 * (x * x * y * y); return (x * .34 * w, .70 + y * .22 * w, .56 + (.13 * e) * (1 - d) + .008 * e * noise.noise((x * 5, y * 6, 1)))
    def pb(u, v): x, y, e, d = pf(u, v); return (x * .34, .70 + y * .22, .555)
    pc = weave('pillow', (.76, .75, .72), .9, 1100); grid('pillow', 70, 50, pt, pc); grid('pillowb', 10, 10, pb, pc)
    # サイドテーブルとランプ (x .95)
    box('table', (.93, .82, .47), (.42, .4, .03), wood, .006); box('tb', (.93, .82, .3), (.38, .36, .3), wood, .006); box('dr', (.93, .635, .34), (.34, .012, .13), wood, .004); box('kn', (.93, .624, .34), (.09, .014, .014), surf('br', (.5, .4, .25), .3), .004)
    for x in (.76, 1.1): box('tl', (x, .68, .08), (.03, .03, .16), wood)
    ce = surf('ceramic', (.45, .50, .50), .22, 25, .1, .1, 6)
    pro = [(.0, 0), (.062, 0), (.066, .008), (.058, .02), (.072, .06), (.078, .10), (.066, .15), (.035, .185), (.016, .20), (.012, .27)]
    def lath(name, pr, c, m, seg=64):
        o = grid(name, seg, len(pr) - 1, lambda u, v: (c[0] + pr[round(v * (len(pr) - 1))][0] * math.cos(u * 2 * math.pi), c[1] + pr[round(v * (len(pr) - 1))][0] * math.sin(u * 2 * math.pi), c[2] + pr[round(v * (len(pr) - 1))][1]), m)
        return o
    L = (.95, .86, .485); o = lath('lamp', pro, L, ce); o.modifiers.new('s', 'SUBSURF').render_levels = 2
    sh = bpy.data.materials.new('shade'); sh.use_nodes = True; n, l, p = nodes(sh); tr = n.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = (.85, .74, .58, 1); df = n.new('ShaderNodeBsdfDiffuse'); df.inputs[0].default_value = (.7, .64, .54, 1); mx = n.new('ShaderNodeMixShader'); mx.inputs[0].default_value = .55; l.new(df.outputs[0], mx.inputs[1]); l.new(tr.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], n['Material Output'].inputs[0])
    lath('shade', [(.145, .21), (.105, .40)], L, sh)
    bulb = light('POINT', (L[0], L[1], L[2] + .30), 0, (1, .62, .30), .03)
    # スマホ・本・コップ
    ph = surf('phone', (.008, .008, .01), .12); box('phone', (.83, .70, .491), (.075, .15, .009), ph, .004)
    bk = surf('book', (.24, .07, .05), .6, 90, .2); box('book', (1.06, .74, .498), (.13, .19, .024), bk, .003).rotation_euler.z = R(12)
    # 天井の照明（消灯）
    lath('cl', [(0, -.075), (.12, -.07), (.19, -.05), (.215, -.02), (.215, 0)], (.15, -.55, 2.4), surf('opal', (.72, .72, .70), .35))
    # 壁の絵と棚
    box('pic', (.0, 1.24, 1.55), (.42, .02, .3), wood, .004); box('pic2', (0, 1.232, 1.55), (.37, .01, .25), surf('pr', (.25, .33, .38), .5, 0, 0, .6, 5), 0)
    box('desk', (1.62, -1.5, .7), (.55, 1.2, .035), wood, .006); box('dl', (1.62, -2.05, .35), (.5, .04, .7), wood); box('dl', (1.62, -.95, .35), (.5, .04, .7), wood)
    for i in range(9): h = random.uniform(.17, .25); box('b', (1.78, -1.95 + i * .042, .72 + h / 2), (.15, .034, h), surf('bk', [random.uniform(.05, .45) for _ in '123'], .7), .002)
    # 体
    P = shape({**ASIAN}); m, _ = pack('proxies/outfit_male_casualsuit02.pack'); cl = material('cloth', tex('outfit_male_casualsuit02_solid.jpg', 'pajama.jpg', 1024, sat=0, val=.62, tint=(.42, .52, .90)), 'outfit_male_casualsuit02_normal.jpg', rough=.92)
    n, l, p = nodes(cl); hs = n.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = .62; hs.inputs['Value'].default_value = .82
    t = [x for x in n if x.type == 'TEX_IMAGE'][0]; l.new(t.outputs[0], hs.inputs['Color']); l.new(hs.outputs[0], p.inputs['Base Color']); p.inputs['Sheen Weight'].default_value = .3
    c, h, _ = proxy(P, 'outfit_male_casualsuit02', cl)
    sk = material('skin', 'skin_young_asian_male.jpg', rough=.47, sss=.35); n, l, p = nodes(sk); hs = n.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = .78; hs.inputs['Value'].default_value = 1.35; t = [x for x in n if x.type == 'TEX_IMAGE'][0]; l.new(t.outputs[0], hs.inputs['Color']); l.new(hs.outputs[0], p.inputs['Base Color']); vo = n.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 900; tc = n.new('ShaderNodeTexCoord'); l.new(tc.outputs['Object'], vo.inputs['Vector']); no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 160; no.inputs['Detail'].default_value = 8; l.new(tc.outputs['Object'], no.inputs['Vector']); ad = n.new('ShaderNodeMath'); l.new(vo.outputs[0], ad.inputs[0]); l.new(no.outputs[0], ad.inputs[1]); bu = n.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .22; bu.inputs['Distance'].default_value = .0012; l.new(ad.outputs[0], bu.inputs['Height']); l.new(bu.outputs[0], p.inputs['Normal'])
    W = base_weights(); headless = [i for i in range(13380) if W['head'][i] + W['neck_01'][i] > .5]
    r = rig(P); ends, along = forearm(r); BP = B(P); h = {i for i in h if i >= 13380 or not any(W['lowerarm_' + s][i] + W['hand_' + s][i] > .4 and along(BP[i], s) > .80 for s in 'lr')}   # 袖の中まで手首を残す
    b = body(P, sk, hide=set(h) | set(headless)); b.modifiers.new('s', 'SUBSURF').render_levels = 2; twist_bones(r); c = cuffs(c, along, ends, (.040, .050, .082), 176, .45, .5)
    for x in (b, c): twist_weights(x, along); bind(x, r)
    b.modifiers.move(1, 0); c.modifiers.new('s', 'SUBSURF').render_levels = 2
    tx = bpy.data.textures.new('fold', 'MUSGRAVE' if False else 'CLOUDS'); tx.noise_scale = .045; tx.noise_depth = 2; q = c.modifiers.new('d', 'DISPLACE'); q.texture = tx; q.strength = .009; q.mid_level = .62
    # 仰向け: 頭を +y へ。背中が z=.55
    r.rotation_euler = (R(-90), 0, 0); bpy.context.view_layer.update()
    hd = r.matrix_world @ r.data.bones['head'].tail_local
    r.location = (0, .84 - hd.y, .67); bpy.context.view_layer.update()
    return dict(ends=ends, sc=sc, bulb=bulb, rig=r, body=b, cloth=c, wood=wood)

def stripes():
    """しま模様の布団の布。寝巻きと見分けられるようにする"""
    dv = weave('duvet', (.40, .45, .53), .93, 1500); n, l, p = nodes(dv); tc = n.new('ShaderNodeTexCoord'); wv = n.new('ShaderNodeTexWave'); wv.bands_direction = 'X'; wv.inputs['Scale'].default_value = 7; l.new(tc.outputs['UV'], wv.inputs['Vector'])
    cr = n.new('ShaderNodeValToRGB'); a, b = cr.color_ramp.elements; a.position = .80; a.color = (.52, .55, .58, 1); b.position = .86; b.color = (.10, .15, .24, 1); l.new(wv.outputs['Fac'], cr.inputs[0]); l.new(cr.outputs[0], p.inputs['Base Color'])
    return dv
def duvet(D, empty=False):
    """体の上へ掛け布団を落とし、しわを布の計算で作る"""
    r = D['rig']; W = base_weights(); P = shape(ASIAN); sc = D['sc']; cache = os.environ['IRR_SRC'] + ('/duvet0.npz' if empty else '/duvet.npz'); n = 96
    dv = stripes(); m = bpy.data.objects['mattress']
    o = grid('duvet', n, n, lambda u, v: ((-.86 + 1.72 * u, .50 - 1.68 * v, .90 + .006 * noise.noise((u * 9, v * 9, 0))) if not empty else (-.80 + 1.62 * u + .10 * v, .12 - 1.3 * v + .16 * noise.noise((u * 1.7, 3, 1)), .62 + .05 * noise.noise((u * 5, v * 4, 7)) + .03 * noise.noise((u * 11, v * 13, 4)) + .10 * math.exp(-((v - .06) / .05) ** 2))), dv)
    if not os.path.exists(cache):
        arms = [i for i in range(13380) if sum(W[k][i] for k in W if k[:5] in ('upper', 'lower', 'hand_', 'index', 'middl', 'ring_', 'pinky', 'thumb')) > .3 or W['head'][i] + W['neck_01'][i] > .5]
        others = [x for x in sc.objects if x.type == 'MESH' and x not in (o, m)]
        for x in others: x.hide_viewport = True
        col = body(P, D['wood'], 'collider', hide=arms); bind(col, r); bpy.context.view_layer.objects.active = col
        dc = col.modifiers.new('dec', 'DECIMATE'); dc.ratio = .15; bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(col.evaluated_get(bpy.context.evaluated_depsgraph_get())); col.modifiers.clear(); col.data = me
        if empty: col.location.z -= 5
        for x in (col, m): x.modifiers.new('c', 'COLLISION'); x.collision.thickness_outer = .012
        c = o.modifiers.new('cloth', 'CLOTH'); s = c.settings; s.quality = 5; s.mass = .3; s.tension_stiffness = 15; s.compression_stiffness = 12; s.shear_stiffness = 5; s.bending_stiffness = .8; s.air_damping = 2; s.shrink_min = -.12 if empty else -.07
        c.collision_settings.distance_min = .008; c.collision_settings.use_self_collision = False; c.point_cache.frame_end = 50
        for f in range(1, 51): sc.frame_set(f)
        me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); a = np.zeros(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', a); np.savez(cache, a=a)
        o.modifiers.clear(); bpy.data.objects.remove(col); m.modifiers.remove(m.modifiers['c']); sc.frame_set(1)
        for x in others: x.hide_viewport = False
    o.data.vertices.foreach_set('co', np.load(cache)['a']); o.data.update()
    so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .028; so.offset = 1; o.modifiers.new('s', 'SUBSURF').render_levels = 2
    tx = bpy.data.textures.new('fluff', 'CLOUDS'); tx.noise_scale = .06; d = o.modifiers.new('d', 'DISPLACE'); d.texture = tx; d.strength = .010
    return o

def duvet_top(D):
    """胸まで掛けた布団。体の高さをならした面に、しわを足して作る。高さを返す関数も渡す"""
    W = base_weights(); r = D['rig']; arms = [i for i in range(13380) if sum(W[k][i] for k in W if k[:5] in ('upper', 'lower', 'hand_', 'index', 'middl', 'ring_', 'pinky', 'thumb')) > .3 or W['head'][i] + W['neck_01'][i] > .5]
    col = body(shape(ASIAN), D['wood'], 'collider', hide=arms); bind(col, r); bpy.context.view_layer.update(); me = col.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); M = col.matrix_world; N = 90; X0, X1, Y0, Y1 = -1., 1., -1.3, .8
    a = np.zeros(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', a); a = a.reshape(-1, 3) @ np.array(M.to_3x3()).T + np.array(M.translation); bpy.data.objects.remove(col); H = np.full((N, N), .56)
    ix = np.clip(((a[:, 0] - X0) / (X1 - X0) * (N - 1)), 0, N - 1).astype(int); iy = np.clip(((a[:, 1] - Y0) / (Y1 - Y0) * (N - 1)), 0, N - 1).astype(int); np.maximum.at(H, (iy, ix), a[:, 2])
    xs = np.linspace(X0, X1, N); H[:, np.abs(xs) > .62] = .30
    def blur(h, k):
        for _ in range(k): h = (np.roll(h, 1, 0) + np.roll(h, -1, 0) + h * 2) / 4; h = (np.roll(h, 1, 1) + np.roll(h, -1, 1) + h * 2) / 4
        return h
    for _ in range(3): H = np.maximum(H, blur(H, 5))
    for _ in range(3): H = np.max([np.roll(H, (i, j), (0, 1)) for i in (-1, 0, 1) for j in (-1, 0, 1)], 0)   # 体が突き出ないよう一回り太らせる
    H = blur(H, 8)
    def z(x, y):
        fx = min(N - 1.001, max(0, (x - X0) / (X1 - X0) * (N - 1))); fy = min(N - 1.001, max(0, (y - Y0) / (Y1 - Y0) * (N - 1))); i, j = int(fx), int(fy); u, v = fx - i, fy - j
        return (H[j, i] * (1 - u) + H[j, i + 1] * u) * (1 - v) + (H[j + 1, i] * (1 - u) + H[j + 1, i + 1] * u) * v + .062 - .050 * min(1, max(0, (y - .30) / .16))
    def f(u, v):
        x = -.86 + 1.72 * u; y = .50 - 1.72 * v; x += .02 * noise.noise((y * 3, 1, 2)); e = .5 + .5 * math.tanh((y - .40) / .03); q = noise.noise((x * 2.2 + y * 1.4, y * 5.5 - x * 2.5, 3)); q2 = noise.noise((x * 7 - y * 3, y * 11 + x * 4, 8)); w = noise.noise((x * 3, y * 3, 1))
        rg = lambda n, w: math.exp(-(n / w) ** 2)
        q3 = noise.noise((x * 3.5 - y * 2.6, y * 3.2 + x * 1.5, 14)); fold = .030 * rg(q, .10) * (.55 + w) + .020 * rg(q3, .08) * (.6 - w) + .009 * rg(q2, .12) + .030 * w + .006 * noise.noise((x * 19, y * 23, 4)) - .012; return (x, y - .02 * noise.noise((x * 4, 9, 0)), z(x, y) + fold * (1 - e * .6) + .022 * e - .05 * max(0, (y - .47) / .03))
    dv = stripes()
    o = grid('duvet', 200, 200, f, dv); so = o.modifiers.new('t', 'SOLIDIFY'); so.thickness = .035; so.offset = -1; o.modifiers.new('s', 'SUBSURF').render_levels = 1
    return z

def cam(D, keys, lens=21, dof=None, shake=1):
    """keys: (秒, 位置, 注視点, 傾き度)。手持ちの揺れを足す"""
    sc = D['sc']; c = bpy.data.cameras.new('c'); o = add(bpy.data.objects.new('c', c)); c.lens = lens; c.clip_start = .02; sc.camera = o
    if dof: c.dof.use_dof = True; c.dof.focus_distance = dof; c.dof.aperture_fstop = 2.8
    fps = sc.render.fps; o.rotation_mode = 'QUATERNION'; pq = None
    def sm(t): return t * t * (3 - 2 * t)
    for f in range(int(keys[-1][0] * fps) + 1):
        t = f / fps; i = max(j for j in range(len(keys)) if keys[j][0] <= t); a = keys[i]; b = keys[min(i + 1, len(keys) - 1)]
        k = sm((t - a[0]) / (b[0] - a[0])) if b[0] > a[0] else 0
        p = Vector(a[1]).lerp(Vector(b[1]), k); g = Vector(a[2]).lerp(Vector(b[2]), k); ro = a[3] + (b[3] - a[3]) * k
        p += Vector([noise.noise((t * .9, j * 7, 0)) * .006 * shake + noise.noise((t * 3.1, j * 5, 2)) * .0016 * shake for j in range(3)]); p.z += math.sin(t * 1.7) * .003 * shake
        g += Vector([noise.noise((t * .8, j * 9, 5)) * .025 * shake + noise.noise((t * 3.7, j * 4, 8)) * .006 * shake for j in range(3)])
        q = (g - p).to_track_quat('-Z', 'Y') if len(a) < 5 else None
        if q is None:   # 真上付近を見る: 上向きを指定
            z = -(g - p).normalized(); up = Vector(a[4]).lerp(Vector(b[4]), k); x = up.cross(z).normalized(); q = Matrix((x, z.cross(x), z)).transposed().to_quaternion()
        q = q @ Quaternion((0, 0, 1), R(ro))
        if pq and pq.dot(q) < 0: q = -q
        pq = q; o.location = p; o.rotation_quaternion = q; o.keyframe_insert('location', frame=f + 1); o.keyframe_insert('rotation_quaternion', frame=f + 1)
    sc.frame_end = int(keys[-1][0] * fps)
    return o

def world(D, col, e):
    w = bpy.data.worlds.new('w'); D['sc'].world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (*col, 1); b.inputs[1].default_value = e
def moon(D, e=1): light('AREA', (-2.4, -.7, 1.9), 26 * e, (.45, .62, 1), 1.3, (0, R(-72), 0), sy=1.2); world(D, (.10, .16, .30), .5 * e)
FWD = (0, 1, 0)
def shot(name):
    D = build(True); sc = D['sc']; sc.render.fps = 15; r = D['rig']
    E = Vector((0, .80, .93))      # 目の位置（枕の上）
    if name == 'a':                # 寝室へ入り、ベッドへ近づく
        D['body'].hide_render = D['cloth'].hide_render = True
        o = duvet_side(D); D['bulb'].data.energy = 13; moon(D, .5)
        cam(D, [(0, (1.05, -2.05, 1.58), (.15, .35, .62), 0), (2.2, (.92, -1.35, 1.55), (.05, .45, .60), 1.5), (3.6, (.80, -.60, 1.38), (.0, .60, .60), -2), (4.4, (.62, -.25, 1.1), (-.05, .75, .62), -5)], 21, 1.9, 1.5)
    if name == 'b':                # 横になり、布団の上の両手 → ランプへ手を伸ばす
        z = duvet_top(D); D['bulb'].data.energy = 13; moon(D, .5); AL, AR = Arm(r, 'l'), Arm(r, 'r')
        # 頭が+yで足を見るので、画面右は -x、ランプ(+x)は画面左
        for i in range(0, 78, 6): AR.to((-.13, .20, z(-.13, .20) - .085 + .004 * math.sin(i / 15 * 1.7)), (.80, -.58, -.06), (.0, -.05, -1), (-.9, .5, .35), i + 1); AR.fist(10, 18, 10, 6, frame_no=i + 1)
        rest = ((.15, .16, z(.15, .16) - .085), (-.78, -.62, -.06), (.0, -.05, -1), (.9, .5, .35))
        for k in (1, 26): AL.to(*rest, k); AL.fist(9, 16, 9, 6, frame_no=k)
        AL.to((.50, .28, 1.02), (.75, .4, .1), (.1, -.2, -1), (.8, .0, .3), 42); AL.fist(10, 12, 8, 4, frame_no=42)
        AL.to((.76, .66, .76), (.72, .55, .0), (.45, -.45, -.75), (.8, .0, .3), 54); AL.fist(22, 25, 15, 6, frame_no=54); AL.curl('index', 1, 2, frame_no=54); AL.curl('index', 2, 8, frame_no=54)
        AL.to((.775, .675, .755), (.72, .55, .0), (.45, -.45, -.75), (.8, .0, .3), 60); AL.fist(22, 25, 15, 6, frame_no=60); AL.curl('index', 1, 14, frame_no=60); AL.curl('index', 2, 20, frame_no=60)
        for f, e in ((1, 13), (60, 13), (61, 0)): D['bulb'].data.energy = e; D['bulb'].data.keyframe_insert('energy', frame=f)
        for fc in curves(D['bulb'].data): 
            for k in fc.keyframe_points: k.interpolation = 'CONSTANT'
        cam(D, [(0, E + Vector((0, .02, .17)), (0, -1, .42), 2), (1.8, E + Vector((0, 0, .12)), (.0, -1, .46), 0), (3.4, E + Vector((.03, 0, .04)), (.93, .72, .74), -14), (4.2, E + Vector((.03, 0, .04)), (.93, .74, .74), -15), (5.0, E + Vector((.02, 0, .02)), (.80, .3, .9), -10)], 19, .7, .8)
    if name == 'c':                # 暗い天井
        moon(D, 1); D['body'].hide_render = D['cloth'].hide_render = True
        cam(D, [(0, E, (.35, -.5, 2.4), 0, FWD), (1.5, E, (.05, -.05, 2.4), 0, FWD), (5, E, (.0, .0, 2.4), 0, FWD)], 20, None, .6)
        for k in sc.objects: 
            pass
    if name == 'd':                # 夜のまま目が覚める。手だけを描いて、実際の天井の映像に重ねるための絵
        light('AREA', (-1.5, .35, 1.75), 14, (.68, .80, 1), .9, (0, R(-62), 0), sy=1.1); light('AREA', (.5, .2, .9), .55, (.80, .86, 1), .7, (R(20), R(35), 0)); world(D, (.42, .52, .72), .13)
        for q in D['body'].data.materials[0].node_tree.nodes:   # 月明かりで赤くなりすぎないように
            if q.type == 'HUE_SAT': q.inputs['Saturation'].default_value = .80; q.inputs['Value'].default_value = 1.36
        nodes(D['body'].data.materials[0])[2].inputs['Subsurface Weight'].default_value = .16
        AR = Arm(r, 'r'); AL = Arm(r, 'l'); AL.to((.18, .09, .955), (-.74, -.64, -.1), (-.05, .05, -1), (.9, .3, .3), 1); AL.fist(14, 20, 12, 8, frame_no=1)
        po = (-.8, .1, .3)
        def to(p, f, n, pole, fr, lim=20):   # 手首が折れすぎないよう、手の向きを前腕に寄せて置く
            AR.to(p, f, n, pole); bpy.context.view_layer.update(); d, a = bend(r, 'r'); d = r.matrix_world.to_3x3().normalized() @ d
            if a > lim: f = Vector(f).normalized().slerp(d, 1 - lim / a)
            AR.to(p, f, n, pole, fr)
        # 1秒=15コマ。悪い夢から跳ね起きて、天井へ手を突き出す
        for f in (1, 12): to((-.30, .10, .95), (.1, -.5, .6), (.1, .5, -.4), po, f)
        to((-.10, .50, 1.32), (.05, .25, 1), (.15, -1, .4), po, 15, 30)
        to((.01, .62, 1.53), (-.04, 1.2, .8), (.08, -.8, 1.2), po, 18, 52); to((.01, .61, 1.50), (-.04, 1.1, .8), (.08, -.8, 1.1), po, 21, 50)
        for i, f in enumerate(range(24, 46, 3)): to((.01 + .004 * (-1) ** i, .61, 1.505 + .003 * (i % 3)), (-.04 + .02 * (-1) ** i, 1.1, .8), (.08, -.8, 1.1), po, f, 50)
        # 息をつき、手を顔の前へ戻す
        to((.0, .57, 1.26), (.10, .34, 1), (.25, -1, .3), po, 66); to((.0, .57, 1.25), (.13, .34, 1), (.30, -1, .3), po, 94)
        # 違和感。返して手のひらを見る → 握る → ポリゴンになりながら開く
        to((.0, .565, 1.24), (.05, .35, 1), (.0, 1, -.35), po, 113); to((.0, .57, 1.235), (.05, .24, 1), (.0, 1, -.24), po, 131)
        to((.0, .56, 1.23), (.04, .35, 1), (.05, 1, -.35), po, 156); to((.0, .56, 1.235), (.10, .35, 1), (.50, 1, -.25), po, 174); to((.0, .56, 1.23), (.02, .35, 1), (-.05, 1, -.35), po, 200)
        ss = lambda a, b, x: (lambda k: k * k * (3 - 2 * k))(min(1, max(0, (x - a) / (b - a))))
        for f in range(1, 211):
            rel = .24 * ss(44, 64, f) * (1 - ss(96, 112, f)); k = close(f, 115, 132, 137, 160); tense = 1 - ss(40, 60, f)
            AR.hand([max(x * .96, rel * w) for x, w in zip(k, (.8, 1, 1.15, 1.25, .5))], f / 15 * (1 + 5 * tense), f, tense * ss(13, 19, f))
        t = 0; lo = []
        for f in range(1, 211):
            sc.frame_set(f); t = twist_pose(r, 'r', D['ends'], t); lo.append(math.degrees(t)); [r.pose.bones[f'lowerarm_tw{i}_r'].keyframe_insert('rotation_quaternion', frame=f) for i in (1, 2, 3)]
        print('TWIST', round(min(lo[12:])), round(max(lo[12:])))
        polygon(D, 128, 152)
        for o in sc.objects:
            if o.type == 'MESH': o.hide_render = not (o in (D['body'], D['cloth']) or o.name.endswith('_low'))
        cam(D, [(0, E, (-.05, .02, 2.2), 0, FWD), (20, E, (-.05, .03, 2.2), .3, FWD)], 20, None, .5)
        cc = sc.camera.data; cc.dof.use_dof = True; cc.dof.aperture_fstop = 5
        for f, d in ((1, .6), (18, .58), (45, .58), (66, .50), (200, .50)): cc.dof.focus_distance = d; cc.dof.keyframe_insert('focus_distance', frame=f)
    return D
def polygon(D, f1, f2):
    """右手の先から腕へ、荒いポリゴンの手に入れ替わっていく"""
    r = D['rig']; tip = r.data.bones['middle_03_r'].tail_local.copy(); ims = {}
    def cut(m, low):
        n, l, p = nodes(m); at = n.new('ShaderNodeAttribute'); at.attribute_name = 'reach'; T = n.new('ShaderNodeValue'); T.outputs[0].default_value = -.1; T.outputs[0].keyframe_insert('default_value', frame=f1); T.outputs[0].default_value = .55; T.outputs[0].keyframe_insert('default_value', frame=f2)
        def ma(op, a, b): q = n.new('ShaderNodeMath'); q.operation = op; [(l.new(v, q.inputs[i]) if hasattr(v, 'links') else setattr(q.inputs[i], 'default_value', v)) for i, v in enumerate((a, b))]; return q.outputs[0]
        d = ma('SUBTRACT', at.outputs['Fac'], T.outputs[0]); vis = ma('LESS_THAN' if low else 'GREATER_THAN', d, 0.); ed = ma('LESS_THAN', ma('ABSOLUTE', d, 0), .006); em = n.new('ShaderNodeEmission'); em.inputs[0].default_value = (.10, .85, 1, 1); em.inputs[1].default_value = 4.5
        out = n['Material Output']; src = p.outputs[0]; mx = n.new('ShaderNodeMixShader'); l.new(ed, mx.inputs[0]); l.new(src, mx.inputs[1]); l.new(em.outputs[0], mx.inputs[2]); src = mx.outputs[0]
        if low:   # 変わった直後だけ、面の境目の線が光る
            wi = n.new('ShaderNodeWireframe'); wi.inputs[0].default_value = .0007; g = ma('MULTIPLY', wi.outputs[0], ma('MAXIMUM', ma('SUBTRACT', 1., ma('MULTIPLY', ma('ABSOLUTE', d, 0), 9.)), .035)); m2 = n.new('ShaderNodeMixShader'); e2 = n.new('ShaderNodeEmission'); e2.inputs[0].default_value = (.12, .9, 1, 1); e2.inputs[1].default_value = 2.6; l.new(g, m2.inputs[0]); l.new(src, m2.inputs[1]); l.new(e2.outputs[0], m2.inputs[2]); src = m2.outputs[0]
        tr = n.new('ShaderNodeBsdfTransparent'); m3 = n.new('ShaderNodeMixShader'); l.new(vis, m3.inputs[0]); l.new(tr.outputs[0], m3.inputs[1]); l.new(src, m3.inputs[2]); l.new(m3.outputs[0], out.inputs[0])
    def reach(o, snap=False):
        a = o.data.attributes.new('reach', 'FLOAT', 'FACE' if snap else 'POINT')
        for i, c in enumerate([p.center for p in o.data.polygons] if snap else [v.co for v in o.data.vertices]): a.data[i].value = (c - tip).length + .02 * noise.noise(c * 60)
    for o, ratio in ((D['body'], .16), (D['cloth'], .45)):
        k = o.copy(); k.data = o.data.copy(); k.modifiers.clear(); add(k); k.name = o.name + '_low'; bm = __import__('bmesh').new(); bm.from_mesh(k.data); __import__('bmesh').ops.delete(bm, geom=[v for v in bm.verts if (v.co - tip).length > .62], context='VERTS'); bm.to_mesh(k.data); bm.free()
        dc = k.modifiers.new('dec', 'DECIMATE'); dc.ratio = ratio; bpy.context.view_layer.objects.active = k; bpy.ops.object.select_all(action='DESELECT'); k.select_set(True); bpy.ops.object.modifier_apply(modifier='dec'); k.data.shade_flat(); m = k.modifiers.new('arm', 'ARMATURE'); m.object = r
        mt = o.data.materials[0].copy(); k.data.materials[0] = mt; n, l, p = nodes(mt); p.inputs['Subsurface Weight'].default_value = 0; p.inputs['Roughness'].default_value = .6
        for q in [x for x in n if x.type == 'HUE_SAT' and o is D['body']]: q.inputs['Value'].default_value = 2.3; q.inputs['Saturation'].default_value = .95
        for q in list(p.inputs['Normal'].links): l.remove(q)
        for t in [x for x in n if x.type == 'TEX_IMAGE']:   # 絵も粗い点にする
            t.interpolation = 'Closest'; uv = n.new('ShaderNodeUVMap'); sn = n.new('ShaderNodeVectorMath'); sn.operation = 'SNAP'; sn.inputs[1].default_value = (1 / 170,) * 3; l.new(uv.outputs[0], sn.inputs[0]); l.new(sn.outputs[0], t.inputs[0])
        reach(o); reach(k, True); cut(o.data.materials[0], False); cut(mt, True)
def curves(idb):
    a = idb.animation_data.action
    try: return list(a.fcurves)
    except AttributeError: return [fc for la in a.layers for st in la.strips for cb in st.channelbags for fc in cb.fcurves]
def duvet_side(D):
    """寝る前の、半分めくれた布団"""
    return duvet(D, True)

if __name__ == '__main__':
    n, out = sys.argv[1:3]; D = shot(n); sc = D['sc']; sc.render.engine = 'CYCLES'; c = sc.cycles; c.samples = int(os.environ.get('SPP', 28)); c.use_denoising = True; c.max_bounces = 6; c.diffuse_bounces = 4; c.sample_clamp_indirect = 4; c.caustics_reflective = c.caustics_refractive = False
    sc.render.use_persistent_data = True; sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = .5
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast' ; sc.view_settings.exposure = {'a': .6, 'b': .6, 'c': 1.5, 'd': .6}[n]
    sc.render.resolution_x = int(os.environ.get('W', 1120)); sc.render.resolution_y = int(os.environ.get('H', 630)); sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 96
    ext = 'jpg'
    if n == 'd': sc.render.film_transparent = True; ext = 'png'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    fr = [float(x) for x in sys.argv[4:]] if sys.argv[3] == 'still' else range(int(sys.argv[3]), min(int(sys.argv[4]), sc.frame_end) + 1, int(os.environ.get('STEP', 1)))
    print('END', sc.frame_end)
    for f in fr:
        sc.render.filepath = f'{out}/{n}{int(f):04d}{"h" if f % 1 else ""}.{ext}'
        if os.path.exists(sc.render.filepath): continue
        sc.frame_set(int(f), subframe=f % 1); bpy.ops.render.render(write_still=True)
