"""BGMを一から合成する。python music.py 出力先 [曲名…]
title: 題名と結果の画面。狂ったオルゴール  hall: 廊下。低いうなりと、遠くの音  boss / boss2: ボス戦。2つは同じ長さで、弱点が減ったら boss2 を重ねる
どの曲も端が輪のようにつながる。前後に0.5秒の余白を付ける（再生側は 0.5秒 から長さ分をくり返す。長さは src/core/audio.js の LOOP に書く）"""
import sys, os, subprocess, tempfile, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
OUT = sys.argv[1]; ONLY = sys.argv[2:]; SR = 44100
t_ = lambda d: np.arange(int(d * SR)) / SR
hz = lambda n: 440 * 2 ** ((n - 69) / 12)
def filt(x, f, kind, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x)
class Song:
    """長さ d 秒の輪。はみ出した音は先頭へ回る"""
    def __init__(s, d, seed): s.n = int(round(d * SR)); s.dry = np.zeros((2, s.n)); s.wet = np.zeros((2, s.n)); s.g = np.random.default_rng(seed)
    def put(s, at, x, v=1, pan=0, wet=.3):
        i = (int(at * SR) + np.arange(len(x))) % s.n; a = (pan + 1) * np.pi / 4
        for c, k in enumerate((np.cos(a), np.sin(a))): np.add.at(s.dry[c], i, x * v * k); np.add.at(s.wet[c], i, x * v * k * wet)
    def noise(s, d): return s.g.standard_normal(int(d * SR))
    def ring(s, lo, hi):    # 輪になった雑音（継ぎ目なし）
        f = np.fft.rfftfreq(s.n, 1 / SR); a = np.exp(-((np.log2(np.maximum(f, 1) / np.sqrt(lo * hi))) / (np.log2(hi / lo) / 2)) ** 2)
        x = np.fft.irfft(a * np.exp(2j * np.pi * s.g.random(len(f))), s.n); return x / np.abs(x).max()
    def whole(s, f): return round(f * s.n / SR) * SR / s.n    # 輪の長さにちょうど収まる高さ
    def save(s, name, tail=2.6, lo=180, hi=4200, mono=False, br=96, drive=1.2):
        out = []
        for c in range(2):
            ir = np.zeros(s.n); m = int(min(tail * 1.6, s.n / SR) * SR); e = np.random.default_rng(90 + c).standard_normal(m) * np.exp(-np.arange(m) / SR * 5 / tail); ir[:m] = filt(e, [lo, hi], 'band'); ir /= np.sqrt((ir ** 2).sum())
            out.append(s.dry[c] + np.fft.irfft(np.fft.rfft(s.wet[c]) * np.fft.rfft(ir), s.n))
        y = np.array(out); y = np.tanh(y / np.percentile(np.abs(y), 99.8) * drive); y *= .86 / np.abs(y).max(); h = SR // 2; y = np.concatenate([y[:, -h:], y, y[:, :h]], 1)
        p = tempfile.mktemp('.wav'); sf.write(p, (y.mean(0) if mono else y.T), SR); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p, '-b:a', f'{br}k', f'{OUT}/{name}.mp3'], check=True); os.remove(p); print(name, s.n / SR, '秒', os.path.getsize(f'{OUT}/{name}.mp3') // 1024, 'KB')
def saw(f, d, det=(-.005, 0, .006)): t = t_(d); return sum(((f * (1 + e) * t + i * .37) % 1) * 2 - 1 for i, e in enumerate(det)) / len(det)
def adsr(d, a, r):    # d は秒、または元の音
    t = np.arange(len(d)) / SR if hasattr(d, '__len__') else t_(d); d = len(t) / SR; return np.minimum(1, t / a) * np.minimum(1, (d - t) / r)
def box(f, g, sick=0):    # オルゴールの1音。sick だけ音程がよろける
    t = t_(3.2); w = np.cumsum(f * (1 + sick * .012 * np.sin(2 * np.pi * 3.1 * t + g.random() * 6))) / SR
    return sum(a * np.sin(2 * np.pi * w * m) * np.exp(-t * k) for m, a, k in ((1, 1, 1.9), (2.01, .35, 3.4), (5.42, .22, 9), (9.1, .08, 18))) + filt(g.standard_normal(len(t)), 3000, 'high') * np.exp(-t * 160) * .15
def title():
    s = Song(32, 3); g = s.g; t = np.arange(s.n) / SR
    for f, v in ((36.7, .06), (55.0, .05), (73.4, .05), (77.8, .025), (146.8, .02)): w = s.whole(f); s.put(0, np.sin(2 * np.pi * w * t) * (1 + .5 * np.sin(2 * np.pi * t * 3 / 32 + f)) * v, 1, 0, .1)
    s.put(0, s.ring(220, 1100) * (.5 + .5 * np.sin(2 * np.pi * t * 2 / 32)) ** 2, .13, .3, .4)
    # 子守歌のような旋律。後半は音が抜け、外れ、つまずく
    A = [(0, 74), (1, 77), (1.5, 76), (2, 74), (3, 69), (4, 72), (5, 74), (5.5, 72), (6, 70), (8, 74), (9, 77), (9.5, 81), (10, 80), (11, 77), (12, 76), (13, 73), (14, 74)]
    for r in (0, 16):
        for b, n in A:
            if r and b in (5.5, 9.5): continue
            off = -1 if r and b in (6, 12) else 0; late = .16 if r and b in (3, 10) else 0
            s.put(r + b + late + g.normal(0, .012), box(hz(n + off), g, 1.4 if r else .5), .30, g.uniform(-.35, .35), .8)
            if b in (0, 4, 8, 12): s.put(r + b, box(hz({0: 50, 4: 53, 8: 46, 12: 45}[b]), g, .6), .26, -.2, .7)
    for _ in range(5): s.put(30.4 + _ * .09, box(hz(74), g, 2) [:int(.085 * SR)], .22, 0, .5)    # 同じ音に引っかかる
    for at in (7, 15, 23.4): x = filt(s.noise(2.4), [300, 2600], 'band') * np.linspace(0, 1, int(2.4 * SR)) ** 4; s.put(at - 2.4, x, .16, g.uniform(-.7, .7), .9)
    s.save('title', 3.4)
def hall():
    s = Song(40, 11); g = s.g; t = np.arange(s.n) / SR
    for f, v, k in ((32.7, .10, 2), (34.6, .07, 3), (49.0, .07, 5), (65.4, .08, 1), (130.8, .04, 3), (138.6, .03, 2)): w = s.whole(f); s.put(0, np.sin(2 * np.pi * w * t + .6 * np.sin(2 * np.pi * t * k / 40)) * (.65 + .35 * np.sin(2 * np.pi * t * k / 40 + f)) * v, 1, 0, .1)
    s.put(0, s.ring(130, 520) * (.6 + .4 * np.sin(2 * np.pi * t * 3 / 40)), .22, -.4, .3)
    # 近い高さの弦が、にじみながらふくらむ
    for at, d, ns, v, p in ((3, 9, (75, 76, 81.5), .10, -.6), (15, 10, (68, 69, 74.4), .12, .6), (28, 9.5, (79, 80, 85.6), .085, 0)):
        for n in ns:
            tt = t_(d); vib = 1 + .006 * np.sin(2 * np.pi * 5.3 * tt + g.random() * 6) + .02 * (tt / d) ** 3; ph = np.cumsum(hz(n) * vib) / SR; x = filt(((ph % 1) * 2 - 1) + s.noise(d) * .12, [500, 3400], 'band') * np.sin(np.pi * tt / d) ** 2.2; s.put(at, x, v, p + g.uniform(-.2, .2), 1.1)
    # 低いピアノのような一打
    for at, n in ((1, 36), (13.5, 37), (26, 36), (33.5, 31)): tt = t_(5); s.put(at, sum(np.sin(2 * np.pi * hz(n) * m * (1 + .0006 * m * m) * tt) * np.exp(-tt * (.7 + .35 * m)) / m for m in range(1, 9)), .30, g.uniform(-.3, .3), .7)
    # 遠くの鉄、引きずる音、ささやきのような息
    for at, f in ((8.2, 210), (21.7, 147), (37.1, 265)): tt = t_(3); s.put(at, sum(np.sin(2 * np.pi * f * m * tt + m) * np.exp(-tt * k) for m, k in ((1, 2.2), (1.47, 2.8), (2.09, 3.6), (2.56, 5), (3.9, 8))), .055, g.uniform(-.9, .9), 1.6)
    for at in (11.2, 30.8): d = 1.9; tt = t_(d); s.put(at, filt(s.noise(d), [700, 2300], 'band') * np.maximum(0, np.sin(2 * np.pi * 4.3 * tt)) * np.sin(np.pi * tt / d), .07, g.choice([-.8, .8]), 1.4)
    for at in np.arange(17, 27, 1.18):    # 近づく心臓
        for o, v in ((0, 1), (.26, .7)): tt = t_(.3); s.put(at + o, np.sin(2 * np.pi * np.cumsum(62 - 60 * tt) / SR) * np.exp(-tt * 17), .24 * v * np.sin(np.pi * (at - 16.5) / 11), 0, .15)
    s.save('hall', 4.2, 120, 3600)
def hall2():    # 廊下で怪物が近い時に重なる: せまる弦のふるえ、速い心臓、きしみ
    s = Song(40, 23); g = s.g
    for at in np.arange(0, 40, 10):    # 半音で重なった弦が、小刻みにふるえながら上がっていく
        for n, p in ((62, -.7), (63, .7), (68.5, -.3), (69, .4), (74.5, .1)):
            d = 10; tt = t_(d); f = hz(n + (at / 10 % 2) * .5) * (1 + .05 * (tt / d) ** 2 + .008 * np.sin(2 * np.pi * 6 * tt + n)); x = filt(((np.cumsum(f) / SR) % 1) * 2 - 1 + s.noise(d) * .25, [420, 4200], 'band'); s.put(at, x * (.35 + .65 * np.abs(np.sin(2 * np.pi * 6.5 * tt + p))) * np.sin(np.pi * tt / d) ** .5, .10, p, .7)
    for at in np.arange(0, 40, .625):
        for o, v in ((0, 1), (.2, .6)): tt = t_(.28); s.put(at + o, np.sin(2 * np.pi * np.cumsum(74 - 90 * tt) / SR) * np.exp(-tt * 18), .34 * v, 0, .1)
    for at in (3.1, 9.4, 16.2, 22.9, 27.3, 35.6): d = 1.3; tt = t_(d); f = g.uniform(900, 1500); s.put(at, filt(((np.cumsum(f * (1 + .3 * tt / d + .05 * np.sin(2 * np.pi * 19 * tt))) / SR) % 1) * 2 - 1, [800, 5200], 'band') * np.sin(np.pi * tt / d) ** 2, .11, g.choice([-.8, .8]), 1.2)
    s.save('hall2', 2.6, 200, 5200, mono=True, br=72, drive=1.3)
BPM = 150; B = 60 / BPM; BARS = 16; D = BARS * 4 * B
# 1小節ごとの低い音。i - i - bVI - bII … 半音の近い動きで追い立てる
ROOT = [38, 38, 34, 39, 38, 38, 41, 37, 38, 38, 34, 39, 43, 41, 39, 37]
def drum(f0, f1, k, d=.6, nz=0, g=None): t = t_(d); x = np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t * 26)) / SR) * np.exp(-t * k); return x + (filt(g.standard_normal(len(t)), [150, 2600], 'band') * np.exp(-t * 34) * nz if nz else 0)
def voice(f, d, vow=((700, 90), (1150, 110), (2700, 180))):    # 合唱の「ああ」
    t = t_(d); x = sum(((np.cumsum(f * (1 + e) * (1 + .007 * np.sin(2 * np.pi * (4.7 + i * .3) * t + i))) / SR) % 1) * 2 - 1 for i, e in enumerate((-.009, -.004, .003, .008)))
    return sum(filt(x, [c - w, c + w], 'band', 1) * a for (c, w), a in zip(vow, (1, .7, .3))) * adsr(d, .09, .16)
def boss():
    s = Song(D, 5); g = s.g; big = drum(130, 46, 6, .9, .5, g); tom = drum(170, 82, 10, .5, .35, g); kick = drum(190, 48, 12, .32, .25, g)
    sn = filt(g.standard_normal(int(.3 * SR)), [900, 8000], 'band') * np.exp(-t_(.3) * 17) + np.sin(2 * np.pi * 190 * t_(.3)) * np.exp(-t_(.3) * 24)
    for br in range(BARS):
        r = ROOT[br]; b0 = br * 4 * B; half = br >= 8
        for q in (0, .75, 1.5, 2.5, 3): s.put(b0 + q * B, kick, .40, 0, .05)
        s.put(b0, big, .46, -.15, .5); s.put(b0 + 2 * B, big, .3, .15, .5)
        for q in (1, 3): s.put(b0 + q * B, sn, .30, .05, .35)
        if br % 4 == 3:
            for i, q in enumerate(np.arange(2, 4, .25)): s.put(b0 + q * B, tom, .28 + .05 * i, -.6 + i * .17, .35)
        for i in range(16):    # 低い刻みと、弦の刻み
            at = b0 + i * B / 4; d = B / 4 * .92; acc = 1 if i % 4 == 0 else .62 if i % 2 == 0 else .5
            if i % 4 != 1: s.put(at, filt(np.tanh(saw(hz(r), d) * 3), 520 + 380 * (i % 8 == 0), 'low') * adsr(d, .003, .02), .26 * acc, 0, .05)
            n = r + 24 + (0, 0, 7, 0, 8, 0, 7, 3, 0, 0, 7, 0, 10, 8, 7, 3)[i] + (12 if half and i % 8 > 5 else 0); x = filt(saw(hz(n), d, (-.007, .004)), [280, 3800], 'band') * adsr(d, .006, .03); s.put(at, x, .32 * acc, -.45, .4); s.put(at + .008, filt(saw(hz(n + 12), d, (-.005, .007)), [500, 5200], 'band') * adsr(d, .006, .03), .19 * acc, .5, .4)
        for q, d in ((0, .42), (1.5, .3), (2.5, .9 if br % 2 else .3)):    # 金管の一撃
            for n in (0, 7, 12, 15): x = saw(hz(r + 12 + n), d * B * 1.6); t = np.arange(len(x)) / SR; s.put(b0 + q * B, filt(x, 1500, 'low') * adsr(x, .02, .08) * np.exp(-t * 2.4), .20, (n - 7) / 20, .5)
    # 後半は、角笛のような旋律が乗る
    M = [(0, 1.5, 62), (1.5, .5, 65), (2, 2, 69), (4, 1.5, 68), (5.5, .5, 65), (6, 2, 62), (8, 1.5, 58), (9.5, .5, 62), (10, 2, 65), (12, 1, 63), (13, 1, 67), (14, 2, 70), (16, 1.5, 74), (17.5, .5, 70), (18, 2, 67), (20, 1.5, 65), (21.5, .5, 69), (22, 2, 72), (24, 1.5, 70), (25.5, .5, 67), (26, 2, 63), (28, 1, 61), (29, 1, 65), (30, 2, 68)]
    for b, d, n in M:
        for o, v in ((0, .32), (-12, .20)): x = saw(hz(n + o), d * B * .97, (-.006, .001, .007)); s.put((32 + b) * B, filt(x, [180, 2300], 'band') * adsr(x, .035, .06), v, .15, .55)
    for br, w in ((0, 1), (8, 1.2)): t = t_(3); s.put(br * 4 * B, filt(g.standard_normal(len(t)), [2500, 12000], 'band') * np.exp(-t * 2.2), .15 * w, 0, .5)
    s.save('boss', 1.8, 220, 5200, br=112, drive=1.5)
def boss2():    # 追いつめた後に重なる: 合唱、速い足さばきの太鼓、警報
    s = Song(D, 8); g = s.g; k = drum(160, 50, 15, .2, .3, g); h = filt(g.standard_normal(int(.06 * SR)), 7000, 'high') * np.exp(-t_(.06) * 70)
    for br in range(BARS):
        r = ROOT[br]; b0 = br * 4 * B
        for i in range(16): s.put(b0 + i * B / 4, k, .34 if i % 2 else .22, 0, .04); s.put(b0 + i * B / 4, h, .12 if i % 4 == 2 else .05, .3, .1)
        for n, v in ((24, .34), (31, .28), (36, .30), (39 if br % 4 != 3 else 40, .26)): s.put(b0, voice(hz(r + n), 4 * B * .96), v, (n - 32) / 14, .8)
        for q in (0, 1.5, 3): s.put(b0 + q * B, voice(hz(r + 36), .42 * B * 1.5, ((420, 80), (900, 120), (2500, 200))), .30, -.2, .7)
        if br % 4 == 0: tt = t_(2.4); s.put(b0, sum(np.sin(2 * np.pi * hz(r + 36) * m * tt) * np.exp(-tt * q) / (i + 1) for i, (m, q) in enumerate(((1, 1.6), (2.4, 2.2), (3, 3), (4.5, 4.4)))), .22, .4, .8)
        if br % 8 == 7: d = 4 * B; tt = t_(d); s.put(b0, filt(((np.cumsum(500 + 500 * (tt / d) ** 2) / SR) % 1) * 2 - 1, [400, 3000], 'band') * (tt / d) ** 2, .14, 0, .5)
    s.save('boss2', 2.4, 220, 4800, mono=True, br=80, drive=1.3)
for f in (title, hall, hall2, boss, boss2):
    if not ONLY or f.__name__ in ONLY: f()
