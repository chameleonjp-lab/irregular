"""動画生成で作った2本から、使える所だけを選んで opening を組み立てる。
python flow_open.py <1本目.mp4> <2本目.mp4> <出力先>   → opening.mp4(横) と opening_tall.mp4(縦)"""
import sys, subprocess, math, numpy as np
from PIL import Image
A, B, OUT = sys.argv[1:4]; FPS = 24; SW, SH = 720, 1280; END = 14.2; rng = np.random.default_rng(2)
def load(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-vf', f'scale={SW}:{SH}', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE, check=True).stdout, 'u1').reshape(-1, SH, SW, 3)
a, b = load(A), load(B)
def at(v, t):                                       # コマの間はなめらかに混ぜる
    x = min(len(v) - 1.001, max(0, t * FPS)); i = int(x); k = x - i; return v[i] if k < .02 else (v[i] * (1 - k) + v[i + 1] * k)
def ease(p, q, t): k = min(1, max(0, (t - p) / (q - p))); return k * k * (3 - 2 * k)
mix = lambda p, q, k: p + (q - p) * k
def blink(t, c, w): return max(0, 1 - abs(t - c) / w) ** .6
def plan(t, tall):
    """時刻 → (元の動画, その時刻, 切り抜きの中心x,y と幅)。0〜1 の割合で書く"""
    if t < 5.6:                                     # 枕の方へ近づく。足側から布団をめくる所は、寝る向きと合わないので使わない
        s = min(1.9, t * .45); k = ease(0, 4.3, t); step = math.sin(t * 5.6) * (1 - ease(3.2, 4.0, t)); sx = .006 * math.sin(t * 2.8)
        if tall: return a, s, mix(.5, .60, k) + sx, mix(.50, .46, k) + .005 * step, mix(1, .60, k)
        return a, s, mix(.5, .62, k) + sx, mix(.47, .455, k) + .006 * step, mix(1, .62, k)
    if t < 9.3: s = 1.75 + (t - 5.75) * .92; return (b, s, .73, .47, .53) if tall else (b, s, .73, .515, .53)   # 足と、足元側の枕が写る左側を外す
    s = 6.05 + (t - 9.3) * .37; g = .004 * math.sin(t * 1.6); return (b, min(s, 7.95), .5, .37 + g, .72) if tall else (b, min(s, 7.95), .5, .22 + g, .92)   # 足元の頭のようなものを外す
def render(tall, out):
    W, H = (720, 1280) if tall else (1280, 720); yy, xx = np.mgrid[0:H, 0:W].astype('f4'); u = xx / W - .5; v = yy / H - .5; vig = (1 - np.clip((u * u + v * v) * 1.0, 0, .5))[..., None]
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
    for i in range(int(END * FPS)):
        t = i / FPS; src, s, cx, cy, w = plan(t, tall); cw = SW * w; ch = cw * H / W; x = min(SW - cw, max(0, cx * SW - cw / 2)); y = min(SH - ch, max(0, cy * SH - ch / 2))
        f = np.asarray(Image.fromarray(np.asarray(at(src, s)).astype('u1')).transform((W, H), Image.AFFINE, (cw / W, 0, x, 0, ch / H, y), Image.BICUBIC)).astype('f4')
        if t < .6: f = f * ease(0, .6, t)
        if t >= 9.3: f = f * .72
        if t < 5.95: f = f * (1 - ease(3.7, 4.3, t)) if t < 5 else f * 0   # 暗い間に、布団へ入る音だけを聞かせる
        k = max(1 - ease(5.95, 6.35, t) if 5.9 < t < 6.4 else 0, blink(t, 9.3, .30), .7 * (ease(10.7, 11.2, t) - ease(11.3, 11.9, t)), ease(12.2, 13.7, t))
        if k > 0: e = np.abs(v + .05) * 2 + .9 * u * u; f = f * np.clip(((1 - k) * 1.45 - e) / .34 + .15 * (1 - k), 0, 1)[..., None]
        f = f * vig + rng.normal(0, 1, (H // 2, W // 2, 1)).repeat(2, 0).repeat(2, 1) * 2.2; p.stdin.write(np.clip(f, 0, 255).astype('u1').tobytes())
    p.stdin.close(); p.wait()
from multiprocessing import Process
ps = [Process(target=render, args=(True, OUT + '/opening_tall.mp4')), Process(target=render, args=(False, OUT + '/opening.mp4'))]; [q.start() for q in ps]; [q.join() for q in ps]
