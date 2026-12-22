"""手と指の姿勢づけ。f=指先の向き, n=手のひらの向き（世界座標）。"""
import bpy, math
from mathutils import Vector, Matrix, Quaternion
FING = ('index', 'middle', 'ring', 'pinky')

def hand_frame(r, s):
    b = r.data.bones; h = b['hand_' + s].head_local; i = b['index_01_' + s].head_local; p = b['pinky_01_' + s].head_local; m = b['middle_01_' + s].head_local
    f = (m - h).normalized(); n = (i - h).cross(p - h).normalized() * (1 if s == 'r' else -1)
    # 親指側と曲がりで手のひら側を確かめる
    t = b['thumb_03_' + s].tail_local - h; c = b['middle_03_' + s].tail_local - m
    if n.dot(c) < 0: n = -n
    n = (n - f * n.dot(f)).normalized()
    return f, n

def frame(f, n):
    f = Vector(f).normalized(); n = Vector(n); n = (n - f * n.dot(f)).normalized()
    return Matrix((f, n, f.cross(n))).transposed()

class Arm:
    def __init__(s, rig, side):
        s.r, s.s = rig, side; f, n = hand_frame(rig, side); s.F0 = frame(f, n); s.ax = f.cross(n)
        c = bpy.context.collection
        s.t = bpy.data.objects.new('ik_' + side, None); s.p = bpy.data.objects.new('pole_' + side, None); c.objects.link(s.t); c.objects.link(s.p)
        k = rig.pose.bones['lowerarm_' + side].constraints.new('IK'); k.target = s.t; k.pole_target = s.p; k.chain_count = 2; k.pole_angle = 0; s.k = k
        k = rig.pose.bones['hand_' + side].constraints.new('COPY_ROTATION'); k.target = s.t
        s._pole()
    def _pole(s):   # 肘の向きが pole に合う角度を数値で探す
        best = None
        s.t.location = (s.r.matrix_world @ s.r.data.bones['hand_' + s.s].head_local) * .8 + (s.r.matrix_world @ s.r.data.bones['upperarm_' + s.s].head_local) * .2
        a = s.r.matrix_world @ s.r.data.bones['upperarm_' + s.s].head_local; e = (a + s.t.location) / 2
        d = (s.t.location - a).normalized(); up = Vector((.3, .5, -1)); up = (up - d * up.dot(d)).normalized(); s.p.location = e + up * .6
        for i in range(24):
            s.k.pole_angle = math.radians(i * 15 - 180); bpy.context.view_layer.update()
            h = s.r.matrix_world @ s.r.pose.bones['lowerarm_' + s.s].head; v = (h - e).dot(up)
            if best is None or v > best[0]: best = (v, s.k.pole_angle)
        s.k.pole_angle = best[1]
    def to(s, pos, f, n, pole=None, frame_no=None):
        rw = s.r.matrix_world.to_3x3().normalized()
        R = frame(f, n) @ s.F0.transposed() @ s.r.data.bones['hand_' + s.s].matrix_local.to_3x3()
        s.t.matrix_world = Matrix.Translation(Vector(pos)) @ R.to_4x4()
        if pole: s.p.location = pole
        if frame_no is not None:
            s.t.rotation_mode = 'QUATERNION'; q = R.to_quaternion()
            if getattr(s, 'q', None) and s.q.dot(q) < 0: q = -q
            s.q = q; s.t.location = Vector(pos); s.t.rotation_quaternion = q
            for a in ('location', 'rotation_quaternion'): s.t.keyframe_insert(a, frame=frame_no)
            s.p.keyframe_insert('location', frame=frame_no)
    def curl(s, name, k, deg, axis=None, frame_no=None):
        b = s.r.data.bones[f'{name}_0{k}_{s.s}']; ax = b.matrix_local.to_3x3().inverted() @ (axis or s.ax)
        p = s.r.pose.bones[b.name]; p.rotation_mode = 'QUATERNION'; p.rotation_quaternion = Quaternion(ax, math.radians(deg))
        if frame_no is not None: p.keyframe_insert('rotation_quaternion', frame=frame_no)
    def fist(s, a, b=None, c=None, thumb=0, spread=0, frame_no=None, only=FING):
        b = a if b is None else b; c = b if c is None else c
        for i, n in enumerate(only):
            for k, d in ((1, a), (2, b), (3, c)): s.curl(n, k, d, frame_no=frame_no)
        th = s.r.data.bones['thumb_02_' + s.s]; tax = (s.F0.col[0] * .75 + s.F0.col[1] * .0 + s.F0.col[2] * -.2)
        for k, d in ((2, thumb), (3, thumb)): s.curl('thumb', k, d, frame_no=frame_no)
    # 自然な手。指ごとに曲がり方を変え、握ると中心へ寄る。親指は最後に、曲げた指の上へかぶさる
    REL = ((9, 15, 8), (12, 20, 10), (15, 24, 12), (17, 26, 13)); FULL = ((68, 98, 48), (76, 101, 54), (80, 99, 54), (80, 93, 52))
    def _setup(s):
        B = s.r.data.bones; q = lambda n: B[f'{n}_{s.s}'].head_local; s.f0, s.n0 = (v.normalized() for v in hand_frame(s.r, s.s)); s.t0 = (q('thumb_02') - q('hand')); s.t0 -= s.f0 * s.t0.dot(s.f0) + s.n0 * s.t0.dot(s.n0); s.t0.normalize(); s.add = []; s.axs = []
        for n in FING: d = q(n + '_02') - q(n + '_01'); s.add.append(math.atan2(d.dot(s.t0), d.dot(s.f0))); s.axs.append((s.f0 * math.cos(s.add[-1]) + s.t0 * math.sin(s.add[-1])).cross(s.n0) * (1 if s.f0.cross(s.n0).dot(s.ax) > 0 else -1))
        tip = B['thumb_03_' + s.s].tail_local; p = [q('thumb_01'), q('thumb_02'), q('thumb_03'), tip]; u = [(p[i + 1] - p[i]).normalized() for i in range(3)]
        v = [(s.f0 * a + s.n0 * b + s.t0 * c).normalized() for a, b, c in s.TH]; W = Quaternion(); s.thq = []
        for a, b in zip(u, v): w = (W @ a).rotation_difference(b) @ W; s.thq.append(W.inverted() @ w); W = w
    TH = ((.70, .62, .36), (.62, .52, -.58), (.30, .10, -.95))
    def hand(s, k, wob=0, frame_no=None, wide=0):
        """k: 人さし・中・薬・小・親指の握り具合 0〜1。wob: 指の小さな揺れの時刻"""
        if not hasattr(s, 'thq'): s._setup()
        b = s.r.data.bones
        def put(n, Q):
            R = b[f'{n}_{s.s}'].matrix_local.to_quaternion(); p = s.r.pose.bones[f'{n}_{s.s}']; p.rotation_mode = 'QUATERNION'; p.rotation_quaternion = R.inverted() @ Q @ R
            if frame_no is not None: p.keyframe_insert('rotation_quaternion', frame=frame_no)
        for i, n in enumerate(FING):
            g = k[i]; w = 1.6 * math.sin(wob * 2.3 + i * 1.9)
            for j in range(3):
                e = (g if j else g ** 1.25) - .16 * wide                # 先の関節から先に曲がり始める
                Q = Quaternion(s.axs[i] if j else s.ax, math.radians(s.REL[i][j] + (s.FULL[i][j] - s.REL[i][j]) * e + w))
                if j == 0: Q = Q @ Quaternion(s.f0.cross(s.t0), -s.add[i] * (.18 + 1.0 * g - 1.1 * wide))
                put(f'{n}_0{j + 1}', Q)
        for j in range(3): put(f'thumb_0{j + 1}', Quaternion().slerp(s.thq[j], min(1, .10 + .885 * k[4] + .012 * math.sin(wob * 1.7))))

def close(t, a, b, c, d):
    """a から b で握り、c から d で開く。小指から順に握り、親指と人さし指から開く"""
    ss = lambda x, y, t: (lambda k: k * k * k * (k * (6 * k - 15) + 10))(min(1, max(0, (t - x) / (y - x)))); u, v = b - a, d - c; o = []
    for p, q in ((.24, .06), (.16, .12), (.08, .18), (0, .24), (.40, .0)): o.append(ss(a + u * p, a + u * (p + .60), t) - ss(c + v * q, c + v * (q + .70), t))
    return o

def keyrot(r, bone, axis, deg):
    b = r.data.bones[bone]; p = r.pose.bones[bone]; p.rotation_mode = 'QUATERNION'
    p.rotation_quaternion = Quaternion(b.matrix_local.to_3x3().inverted() @ Vector(axis), math.radians(deg))
