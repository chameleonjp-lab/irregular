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

def keyrot(r, bone, axis, deg):
    b = r.data.bones[bone]; p = r.pose.bones[bone]; p.rotation_mode = 'QUATERNION'
    p.rotation_quaternion = Quaternion(b.matrix_local.to_3x3().inverted() @ Vector(axis), math.radians(deg))
