"""寝室のコマをつないで media/*.mp4 を作る。 python edit.py <コマの置き場所> <opening|ending> <出力.mp4>"""
import sys, os, glob, subprocess, tempfile, math, numpy as np
from PIL import Image
SRC, WHAT, OUT = sys.argv[1:4]; W, H, FPS = 960, 540, 30; rng = np.random.default_rng(4)
yy, xx = np.mgrid[0:H, 0:W].astype('f4'); u = xx / W - .5; v = yy / H - .5; vig = 1 - np.clip((u * u + v * v * .6) * 1.1, 0, .5)
def seq(shot, a, b):
    """a〜b コマ(15fps)を、動きを補って30fpsにする。1コマおきでも動く"""
    fr = [f for f in range(a, b + 1) if os.path.exists(f'{SRC}/f/{shot}{f:04d}.jpg')]; st = 1 if len(fr) > (b - a) * .8 else 2
    if st == 1:                                     # 欠けたコマは隣で埋める
        pick = [min(fr, key=lambda q: abs(q - f)) for f in range(a, b + 1)]
    else: pick = [min(fr, key=lambda q: abs(q - f)) for f in range(a, b + 1, 2)]
    pick += [pick[-1]] * 2; d = tempfile.mkdtemp()
    for i, f in enumerate(pick): os.symlink(os.path.abspath(f'{SRC}/f/{shot}{f:04d}.jpg'), f'{d}/{i:04d}.jpg')
    n = (b - a + 1) * 2; raw = subprocess.run(['ffmpeg', '-v', 'error', '-framerate', str(15 / st), '-i', f'{d}/%04d.jpg', '-vf', f'scale={W}:{H},minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=none', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE, check=True).stdout
    a = np.frombuffer(raw, 'u1').reshape(-1, H, W, 3); return [a[min(i, len(a) - 1)] for i in range(n)]
def still(path, sec, amp=1, z0=1.06, z1=1.10):
    """1枚の絵を、寝たまま見ているくらいゆっくり動かす"""
    im = Image.open(path).convert('RGB'); w, h = im.size; o = []
    for i in range(int(sec * FPS)):
        t = i / FPS; z = z0 + (z1 - z0) * t / sec; cw, ch = w / z, h / z; mx, my = (w - cw) / 2, (h - ch) / 2
        x = mx + mx * .75 * amp * (math.sin(t * .55) * .6 + math.sin(t * 1.7) * .08); y = my + my * .75 * amp * (math.sin(t * .8 + 1) * .5 + math.sin(t * 1.55) * .10)
        o.append(np.asarray(im.transform((W, H), Image.AFFINE, (cw / W, 0, x, 0, ch / H, y), Image.BICUBIC)))
    return o
def lid(f, k):
    """まぶた。k=1 で閉じる"""
    if k <= 0: return f
    e = np.abs(v + .06) * 2 + 1.1 * u * u; o = (1 - k) * 1.45; return f * np.clip((o - e) / .34 + .15, 0, 1)[..., None]
def ease(a, b, t): k = min(1, max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k)
def blink(t, c, w=.16): return max(0, 1 - abs(t - c) / w) ** .7 if abs(t - c) < w else 0
if WHAT == 'opening':
    fr = seq('a', 1, 66) + seq('b', 1, 60) + seq('b', 61, 75) + still(f'{SRC}/f/c0020.jpg', 4.8)
    L = lambda t: max(blink(t, 4.4, .14), blink(t, 9.42, .16), .75 * (ease(10.7, 11.2, t) - ease(11.3, 11.9, t)), .9 * (ease(12.0, 12.6, t) - ease(12.7, 13.0, t) * .55) if t < 13 else .4 + .6 * ease(13.0, 13.8, t))
else:
    fr = still(glob.glob(f'{SRC}/still/d*.jpg')[0], 5.1333, .9, 1.10, 1.05) + seq('d', 78, 208) + seq('d', 209, 235) + seq('d', 236, 290)
    L = lambda t: max(1 - .5 * ease(.7, 1.3, t) - .5 * ease(1.75, 2.3, t) + .45 * (ease(1.35, 1.5, t) - ease(1.6, 1.8, t)), blink(t, 3.5, .13), blink(t, 5.13, .17), blink(t, 11.4, .12), blink(t, 16.1, .13), ease(18.0, 18.9, t))
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT], stdin=subprocess.PIPE)
for i, f in enumerate(fr):
    t = i / FPS; f = f.astype('f4')
    f = lid(f * vig[..., None], L(t)); lum = f.mean(-1, keepdims=True); f = f + rng.normal(0, 1, (H // 2, W // 2, 1)).repeat(2, 0).repeat(2, 1) * (1.6 + 1.6 * (1 - lum / 255)) + rng.normal(0, 1.6, (H, W, 1)); p.stdin.write(np.clip(f, 0, 255).astype('u1').tobytes())
p.stdin.close(); p.wait(); print(OUT, round(len(fr) / FPS, 2), '秒', os.path.getsize(OUT) // 1024, 'KB')
