"""廊下の一区画(長さ8m・くり返し)を作り、光の当たり方を焼き込む。python hall.py 出力先"""
import sys, os, math, random; sys.path.insert(0, '.')
import bpy, bmesh, numpy as np
from mathutils import Vector, noise
from PIL import Image, ImageFilter
S = os.environ['IRR_SRC']; OUT = sys.argv[1]; R = math.radians; W, H, L = 2.6, 2.75, 8.0
bpy.ops.wm.read_factory_settings(use_empty=True); random.seed(2); g = np.random.default_rng(3)

# ---- くり返せる模様の画像 ----
N = 1024
def fb(scales, seed=0, aspect=1):
    r = np.random.default_rng(seed); o = np.zeros((N, N)); t = 0
    for k, w in scales:
        a = r.random((k, max(1, int(k * aspect)))); a = np.pad(a, 3, mode='wrap'); im = Image.fromarray((a * 255).astype('f4')).resize((int(N * a.shape[1] / (a.shape[1] - 6)), int(N * a.shape[0] / k)), Image.BICUBIC)
        x = int(3 * N / (a.shape[1] - 6)); y = int(3 * N / k); o += w * np.asarray(im)[y:y + N, x:x + N] / 255; t += w
    return o / t
def nrm(h, s):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s; n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * .5 + .5
def save(a, n, size=N, q=84): Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).resize((size, size), Image.LANCZOS).save(f'{OUT}/{n}.jpg', quality=q)
mixc = lambda a, b, m: np.array(a) * (1 - m[..., None]) + np.array(b) * m[..., None]
yy, xx = np.mgrid[0:N, 0:N] / N
def lines(c, w): d = np.abs((c + .5) % 1 - .5); return np.clip(1 - d / w, 0, 1)
# 床: 60cm角のビニール床 (1枚=2x2タイル)
spk = fb([(512, 1), (256, .6)], 1); big = fb([(4, 1), (9, .8), (22, .6), (60, .3)], 2); scr = np.clip(fb([(700, 1)], 3, .02) * 1.0 - .72, 0, 1) * 3
j = np.maximum(lines(xx * 2, .006), lines(yy * 2, .006)); tid = ((xx * 2).astype(int) + (yy * 2).astype(int) * 2); tv = np.array([.0, .03, -.02, .015])[tid]
stain = np.clip((big - .52) * 4, 0, 1); col = mixc((.36, .39, .37), (.27, .29, .28), stain * .8) + (spk[..., None] - .5) * .22 + tv[..., None]; col = col * (1 - j[..., None] * .75) * (1 - .25 * np.clip(fb([(6, 1), (14, 1)], 8) - .5, 0, 1)[..., None] * 3)
save(col, 'floor_c'); rough = np.clip(.20 + .42 * stain + .10 * (spk - .5) + scr * .25 + j * .4, .06, 1); save(np.stack([rough] * 3, -1), 'floor_r', 512); save(nrm(-j * 1.2 + big * .8 + spk * .10, 3), 'floor_n', 1024)
# 壁: 塗ったコンクリート。下半分は灰緑（色は形状側で掛ける）
pit = np.clip((fb([(160, 1), (330, .7)], 5) - .66) * 9, 0, 1); wav = fb([(5, 1), (12, .6), (30, .4)], 6); drip = np.clip(fb([(200, 1), (90, .7)], 7, .03)[:, :] , 0, 1).T; drip = np.clip((drip - .56) * 5, 0, 1); 
orange = fb([(260, 1), (400, .6)], 11); c = np.ones((N, N, 3)) * .80; c = c * (.90 + .2 * wav[..., None]) * (1 - pit[..., None] * .09); c = c * (1 - .10 * np.stack([drip * .7, drip * .9, drip], -1) * np.clip(1.2 - yy, 0, 1)[..., None] * 0 - .0)
save(c, 'wall_c'); save(np.stack([np.clip(.52 + .3 * wav - .15 + pit * .2, 0, 1)] * 3, -1), 'wall_r', 512); save(nrm(orange * .30 + wav * 1.2 - pit * .16, 3), 'wall_n')
# 天井板: 60x60cm の吸音板（穴あき）
cell = lines(xx, .012) + lines(yy, .012); ho = np.clip((fb([(200, 1), (420, .8)], 21) - .60) * 14, 0, 1); st2 = np.clip((fb([(3, 1), (8, .7)], 22) - .55) * 5, 0, 1); c = mixc((.74, .74, .71), (.56, .48, .36), st2 * .45) * (1 - ho[..., None] * .55) * (1 - np.clip(cell, 0, 1)[..., None] * .5)
save(c, 'ceil_c'); save(nrm(-ho * .5 - np.clip(cell, 0, 1) * 1.5, 3), 'ceil_n', 1024)
# 金属の汚れ
mt = fb([(6, 1), (20, .8), (70, .6), (300, .4)], 31); save(np.stack([.35 + .5 * mt] * 3, -1), 'metal_r', 512, 80); rs = np.clip((fb([(7, 1), (24, .9), (90, .6)], 33) - .60) * 6, 0, 1); save(mixc((.62, .63, .62), (.28, .14, .07), rs) * (.8 + .4 * mt[..., None]), 'metal_c', 512)

# ---- 形 ----
mats = {}
def mat(n, col, rough=.6, metal=0, emit=0, img=None, nor=None, rimg=None):
    m = bpy.data.materials.new(n); m.use_nodes = True; nd, l = m.node_tree.nodes, m.node_tree.links; p = nd['Principled BSDF']; p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    if emit: p.inputs['Emission Color'].default_value = (*col, 1); p.inputs['Emission Strength'].default_value = emit
    if img: t = nd.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{OUT}/{img}.jpg'); mx = nd.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[7].default_value = (*col, 1); l.new(t.outputs[0], mx.inputs[6]); l.new(mx.outputs[2], p.inputs['Base Color'])
    mats[n] = m; return m
mat('floor', (1, 1, 1), .35, img='floor_c'); mat('wallu', (.80, .82, .77), img='wall_c'); mat('walll', (.30, .385, .36), img='wall_c'); mat('ceil', (1, 1, 1), .9, img='ceil_c'); mat('metal', (.42, .44, .43), .5, .0); mat('dark', (.012, .012, .013), .9); mat('trim', (.09, .10, .10), .5); mat('rail', (.23, .27, .26), .45); mat('tube', (1, .98, .9), emit=16); mat('red', (.35, .04, .03), .4); mat('sign', (.85, .85, .82), .5)
objs = []
def quad(p, m, uv=None):
    me = bpy.data.meshes.new('q'); me.from_pydata([tuple(q) for q in p], [], [(0, 1, 2, 3)]); me.materials.append(mats[m]); o = bpy.data.objects.new('q', me); bpy.context.collection.objects.link(o); objs.append(o); return o
def box(c, s, m, bev=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector([v.co[i] * s[i] + c[i] for i in range(3)])
    if bev: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=2, affect='EDGES')
    me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); me.materials.append(mats[m]); o = bpy.data.objects.new('b', me); bpy.context.collection.objects.link(o); objs.append(o); return o
def pipe(p0, p1, r, m, seg=12):
    d = Vector(p1) - Vector(p0); bm = bmesh.new(); bmesh.ops.create_cone(bm, segments=seg, radius1=r, radius2=r, depth=d.length); q = d.to_track_quat('Z', 'Y')
    for v in bm.verts: v.co = q @ v.co + (Vector(p0) + Vector(p1)) / 2
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); me.shade_smooth(); me.materials.append(mats[m]); o = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(o); objs.append(o)
w = W / 2
# y: 0..L が進む向き。横穴: 左壁 y 5.2-6.4, 右壁 y 1.6-2.8 (奥行1.0 高さ2.15)
quad([(-w, 0, 0), (w, 0, 0), (w, L, 0), (-w, L, 0)], 'floor')
vent = (3.45, 4.55, -.5, .5)   # 天井の穴
def ceil(x0, x1, y0, y1): quad([(x0, y0, H), (x0, y1, H), (x1, y1, H), (x1, y0, H)], 'ceil')
ceil(-w, w, 0, vent[0]); ceil(-w, w, vent[1], L); ceil(-w, vent[2], vent[0], vent[1]); ceil(vent[3], w, vent[0], vent[1])
for x0, x1, y0, y1 in ((-.5, .5, 3.45, 3.45), (-.5, .5, 4.55, 4.55)): quad([(x0, y0, H), (x1, y0, H), (x1, y0, H + .9), (x0, y0, H + .9)] if y0 < 4 else [(x1, y0, H), (x0, y0, H), (x0, y0, H + .9), (x1, y0, H + .9)], 'dark')
quad([(-.5, 4.55, H), (-.5, 3.45, H), (-.5, 3.45, H + .9), (-.5, 4.55, H + .9)], 'dark'); quad([(.5, 3.45, H), (.5, 4.55, H), (.5, 4.55, H + .9), (.5, 3.45, H + .9)], 'dark'); quad([(-.5, 3.45, H + .9), (.5, 3.45, H + .9), (.5, 4.55, H + .9), (-.5, 4.55, H + .9)], 'dark')
for c, s in (((0, 3.43, H - .015), (1.08, .05, .03)), ((0, 4.57, H - .015), (1.08, .05, .03)), ((-.52, 4, H - .015), (.05, 1.1, .03)), ((.52, 4, H - .015), (.05, 1.1, .03))): box(c, s, 'metal', .004)
def wall(sx, y0, y1, z0, z1, m):
    x = sx * w; p = [(x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)]; quad(p if sx < 0 else p[::-1], m)
SPL = 1.12
for sx, a, b in ((-1, 5.2, 6.4), (1, 1.6, 2.8)):
    for y0, y1 in ((0, a), (b, L)): wall(sx, y0, y1, 0, SPL, 'walll'); wall(sx, y0, y1, SPL, H, 'wallu')
    wall(sx, a, b, 2.15, H, 'wallu'); x, X = sx * w, sx * (w + 1.05)
    def q2(p, m): quad(p if sx < 0 else p[::-1], m)
    q2([(X, a, 0), (X, b, 0), (X, b, 2.15), (X, a, 2.15)], 'trim'); q2([(X, a, 0), (X, a, 2.15), (x, a, 2.15), (x, a, 0)], 'walll'); q2([(x, b, 0), (x, b, 2.15), (X, b, 2.15), (X, b, 0)], 'walll'); q2([(X, a, 2.15), (X, b, 2.15), (x, b, 2.15), (x, a, 2.15)], 'trim'); q2([(x, a, 0), (x, b, 0), (X, b, 0), (X, a, 0)], 'trim')
    for c, s in (((sx * (w - .012), a - .035, 1.09), (.05, .07, 2.18)), ((sx * (w - .012), b + .035, 1.09), (.05, .07, 2.18)), ((sx * (w - .012), (a + b) / 2, 2.185), (.05, b - a + .14, .07))): box(c, s, 'metal', .005)
    box((sx * (w - .005), (a + b) / 2, 2.38), (.02, .5, .16), 'sign', .003)
    for y0, y1 in ((0, a - .07), (b + .07, L)):
        box((sx * (w - .012), (y0 + y1) / 2, .055), (.024, y1 - y0, .11), 'trim'); box((sx * (w - .045), (y0 + y1) / 2, .92), (.035, y1 - y0 - .02, .13), 'rail', .01)
        for y in np.arange(y0 + .3, y1 - .1, 1.2): box((sx * (w - .02), y, .92), (.04, .05, .08), 'metal')
# 柱・配管・ケーブル棚・器具
for y in (0.0,):
    for sx in (-1, 1): box((sx * (w - .05), y + .0, H / 2), (.10, .22, H), 'wallu', .008)
    box((0, y, H - .06), (W, .22, .12), 'wallu', .008)
pipe((-1.02, 0, 2.60), (-1.02, L, 2.60), .055, 'metal'); pipe((-.88, 0, 2.64), (-.88, L, 2.64), .028, 'red'); pipe((-1.14, 0, 2.50), (-1.14, L, 2.50), .022, 'trim')
for y in np.arange(1, L, 2): box((-1.02, y, 2.67), (.32, .03, .12), 'metal')
box((1.05, L / 2, 2.62), (.26, L, .012), 'metal'); box((.92, L / 2, 2.645), (.008, L, .06), 'metal'); box((1.18, L / 2, 2.645), (.008, L, .06), 'metal')
for i in range(5):
    xs = .96 + i * .042; pr = None
    for k in range(17): p = (xs + .008 * math.sin(k * 2 * math.pi / 16 * (i + 1)), k * L / 16, 2.645); (pipe(pr, p, .011, 'dark', 6) if pr else None); pr = p
for y in (2.0, 6.0):    # 蛍光灯
    box((0, y, H - .03), (.30, 1.28, .06), 'metal', .008)
    for x in (-.07, .07): pipe((x, y - .59, H - .075), (x, y + .59, H - .075), .014, 'tube', 10)
    for d in (-.61, .61): box((0, y + d, H - .075), (.22, .03, .05), 'metal')
box((-w + .06, 3.0, 1.45), (.12, .34, .5), 'red', .01); box((-w + .125, 3.0, 1.45), (.01, .28, .44), 'metal', .003); box((w - .05, 4.6, 1.5), (.10, .42, .6), 'metal', .008); box((w - .105, 4.6, 1.62), (.01, .16, .1), 'dark')
for y in (4.45, 4.75): pipe((w - .05, y, 1.8), (w - .05, y, H), .016, 'metal', 8)
# 材質ごとの模様の貼り付け（世界座標）と、光用の展開
print('JOIN', len(objs), flush=True)
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); hall = objs[0]; hall.name = 'hall'; me = hall.data
u = me.uv_layers.new(name='UV0'); sc = {'floor': 1.2, 'ceil': .6}
for p in me.polygons:
    n = p.normal; a = max(range(3), key=lambda i: abs(n[i])); k = sc.get(me.materials[p.material_index].name, 1.6)
    for li in p.loop_indices:
        c = me.vertices[me.loops[li].vertex_index].co; q = (c.y, c.z) if a == 0 else (c.x, c.z) if a == 1 else (c.x, c.y); u.data[li].uv = (q[0] / k + (.5 if k == .6 else 0), q[1] / k)
u2 = me.uv_layers.new(name='UV1'); me.uv_layers.active = u2; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=R(66), island_margin=.0025, scale_to_bounds=False); bpy.ops.uv.pack_islands(margin=.0022, rotate=True); bpy.ops.object.mode_set(mode='OBJECT'); me = hall.data; me.uv_layers.active = me.uv_layers['UV1']; me.uv_layers['UV1'].active_render = True
print('UVOK', flush=True)
# 前後の区画を置いて焼く
sn = bpy.context.scene; sn.render.engine = 'CYCLES'
for k in (-1, 1): d = bpy.data.objects.new('n', me.copy()); d.location.y = k * L; bpy.context.collection.objects.link(d)
wd = bpy.data.worlds.new('w'); sn.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[1].default_value = 0
LM = int(os.environ.get('LM', 2048)); im = bpy.data.images.new('lm', LM, LM, float_buffer=True)
for m in me.materials: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t; uvn = m.node_tree.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'UV1'; m.node_tree.links.new(uvn.outputs[0], t.inputs[0]); [m.node_tree.links.new(q.outputs[0], x.inputs[0]) for q in [m.node_tree.nodes.new('ShaderNodeUVMap')] for x in m.node_tree.nodes if x.type == 'TEX_IMAGE' and x != t and not setattr(q, 'uv_map', 'UV0')]
bpy.ops.object.select_all(action='DESELECT'); hall.select_set(True); bpy.context.view_layer.objects.active = hall
sn.cycles.samples = int(os.environ.get('SPP', 160)); sn.cycles.max_bounces = 8; sn.cycles.diffuse_bounces = 6; sn.render.bake.margin = 6
print('BAKE', flush=True)
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, uv_layer='UV1')
a = np.zeros(LM * LM * 4, 'f4'); im.pixels.foreach_get(a); a = a.reshape(LM, LM, 4)[::-1, :, :3]; print('LM', a.max(), np.percentile(a, 50), np.percentile(a, 99))
# ノイズを消す（合成ノードの代わりに OIDN を使わず、小さな中央値）
SC = 4.0; e = np.clip(a / SC, 0, 1) ** (1 / 2.2); i8 = Image.fromarray((e * 255 + .5).astype('u1')).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(.8)); i8.save(f'{OUT}/hall_light.jpg', quality=90, subsampling=0)
for m in me.materials:      # 絵はゲーム側で貼る
    for x in [x for x in m.node_tree.nodes if x.type in ('TEX_IMAGE', 'MIX')]: m.node_tree.nodes.remove(x)
for o in list(bpy.data.objects):
    if o != hall: bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/hall.glb', export_format='GLB', export_materials='EXPORT', export_yup=True, export_animations=False)
print('TRIS', sum(len(p.vertices) - 2 for p in me.polygons))
