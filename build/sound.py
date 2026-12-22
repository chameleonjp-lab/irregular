"""ボスの声（文章読み上げ＋声の加工）と効果音を合成する。python sound.py 出力先"""
import sys, os, subprocess, numpy as np, tempfile, soundfile as sf
from scipy.signal import lfilter, butter, fftconvolve, sosfilt
from scipy.ndimage import zoom
OUT = sys.argv[1]; SR = 44100; g = np.random.default_rng(7); part = os.environ.get('PART', 'all'); only = sys.argv[2:]
def out(n, x, br=64, peak=.9):
    if only and n not in only and not any(n.startswith(o) for o in only): return
    x = np.asarray(x, float); x = x / (np.abs(x).max() + 1e-9) * peak; p = tempfile.mktemp('.wav'); sf.write(p, x, SR)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p, '-ac', '1', '-b:a', f'{br}k', f'{OUT}/{n}.mp3'], check=True); os.remove(p)
t_ = lambda d: np.arange(int(d * SR)) / SR
nz = lambda d: g.standard_normal(int(d * SR))
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, min(hi, SR * .49)], 'band', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def env(d, a, k): t = t_(d); return np.minimum(1, t / a) * np.exp(-t * k)
def pad(x, d): y = np.zeros(int(d * SR)); y[:min(len(x), len(y))] = x[:len(y)]; return y
def mix(d, *l):
    y = np.zeros(int(d * SR))
    for at, x, v in l: i = int(at * SR); e = min(len(y), i + len(x)); y[i:e] += x[:e - i] * v
    return y
def verb(x, d=1.4, wet=.35, lo=200, hi=4200, seed=1):
    r = np.random.default_rng(seed).standard_normal(int(d * SR)) * np.exp(-t_(d) * 5.2 / d); r = bp(r, lo, hi)
    for k, a in ((.011, .6), (.019, .5), (.031, .4)): r[int(k * SR)] += a * 12
    r /= np.sqrt((r ** 2).sum()); y = np.concatenate([x, np.zeros(len(r))]); w = fftconvolve(x, r)[:len(y)]; return y + np.pad(w, (0, len(y) - len(w))) * wet * 1.0
def swp(f0, f1, d, k=1): t = t_(d); f = f0 + (f1 - f0) * (t / d) ** k; return np.sin(2 * np.pi * np.cumsum(f) / SR)
def crush(x, b=6, r=8): y = np.repeat(x[::r], r)[:len(x)]; y = np.pad(y, (0, len(x) - len(y))); return np.round(y * 2 ** b) / 2 ** b
def loop(x, f=.6):    # 端を重ねて、くり返しの継ぎ目を消す。前後に余白を付ける
    n = int(f * SR); k = np.linspace(0, 1, n); y = x[:-n].copy(); y[:n] = x[:n] * np.sqrt(k) + x[-n:] * np.sqrt(1 - k); return np.concatenate([y[-SR // 2:], y, y[:SR // 2]])

LINES = {
 'b1': 'お前、この世界の存在じゃないな？何者だ。', 'b2': 'ゲーム。、そういうことか。つまり貴様は、本来存在しないバグだな。', 'b3': 'この世界の安定のため、消し去ってやる。',
 'c1': '私を倒せばゲームクリアで、エンディングとなるが、貴様はイレギュラーな存在。', 'c2': 'ゲームのルールも適用されず、このまま消えてしまうだろう。', 'c3': 'ただ、ゲームとは本来、人間に楽しく遊んでもらうもの。その人間を消すというのもな。',
 'c4': '私の権限で、コンテニューと、バグを使わせてやる。', 'c5': '貴様の存在は一旦消え、ゲームも始めからになる。記憶が保持されるかは、賭けだがな。', 'c6': 'お前が脱出するためのバグは、一匹目の敵を倒したら、後ろに向かって、三回振り返るんだ。',
 'c7': '今見つけたバグだから保証はしないが、強制ログアウトのバグになっている。', 'c8': 'おっと、その持ってる銃だけは、ゲーム産だな。開始時点に飛ばしておいてやる。手ぶらじゃ何もできんだろう。', 'c9': 'これはゲームなんだ、楽しめよ。', 'c10': 'さあ、体ももうほとんど消えてるな。コンテニューの時間だ。',
 'd1': 'なるほど。お前と私が会ったのは、今ので999回目。そこでシステムに、破綻が生まれたってわけか。', 'd1b': 'なるほど。お前と私が会ったのは、今ので1000回目。そこでシステムに、破綻が生まれたってわけか。', 'd1c': 'なるほど。お前と私が会ったのは、もう1000回を超えた。そこでシステムに、破綻が生まれたってわけか。', 'd2': '面白い。', 'e1': '忘れたのか。三回、振り返れ。'}
def voices():
    import pyopenjtalk, pyworld as pw
    for k, s in LINES.items():
        if only and k not in only: continue
        x, sr = pyopenjtalk.tts(s, speed=.93); x = x.astype('f8') / 32768
        f0, tt = pw.harvest(x, sr, f0_floor=90, f0_ceil=600); sp = pw.cheaptrick(x, f0, tt, sr); ap = pw.d4c(x, f0, tt, sr); m = np.exp(np.log(f0[f0 > 0]).mean())
        def voice(ratio, form, spread):
            n = sp.shape[1]; q = np.arange(n) / form; s2 = np.array([np.interp(q, np.arange(n), r) for r in np.log(sp + 1e-16)]); a2 = np.array([np.interp(q, np.arange(n), r) for r in ap]); h = np.where(f0 > 0, m * ratio * (np.maximum(f0, 1) / m) ** spread, 0); return pw.synthesize(h, np.exp(s2), a2, sr)
        a = voice(.395, .80, 1.05); b = voice(.198, .74, 1.0); n = min(len(a), len(b)); y = a[:n] + .42 * b[:n]
        y = zoom(y, SR / sr, order=1); y = y / np.abs(y).max(); y = np.tanh(y * 1.5) + .10 * lp(crush(y, 5, 6), 5000); y = hp(y, 60); lo = lp(y, 180) * .5
        i = np.nonzero(np.abs(y) > .02)[0]; y = (y + lo)[max(0, i[0] - 800):i[-1] + 3000]
        out(k, verb(y, 1.1 if k[0] != 'd' else 2.2, .20 if k[0] != 'd' else .5), 56)
def machine(text, speed, flat):
    """抑揚を平らにした、機械の声"""
    import pyopenjtalk, pyworld as pw
    x, sr = pyopenjtalk.tts(text, speed=speed); x = x.astype('f8') / 32768; f0, tt = pw.harvest(x, sr, f0_floor=90, f0_ceil=600); sp = pw.cheaptrick(x, f0, tt, sr); ap = pw.d4c(x, f0, tt, sr); m = np.exp(np.log(f0[f0 > 0]).mean())
    y = pw.synthesize(np.where(f0 > 0, m * 1.04 * (np.maximum(f0, 1) / m) ** flat, 0), sp, ap, sr); y = zoom(y, SR / sr, order=1); y /= np.abs(y).max(); i = np.nonzero(np.abs(y) > .02)[0]; y = y[max(0, i[0] - 600):i[-1] + 3000]
    k = int(.011 * SR); y2 = y.copy(); y2[k:] += .45 * y[:-k]; return hp(lp(y2, 6200), 260)
def system():
    """案内音声。sys1 は合図の音つき。sys2 は警報つきで、言い終える前に途切れる"""
    chime = lambda f, d: (np.sin(2 * np.pi * f * t_(d)) + .25 * np.sin(4 * np.pi * f * t_(d))) * env(d, .004, 5)
    if not only or 'sys1' in only: y = machine('ログイン、しました。', .92, .35); out('sys1', verb(mix(1.15 + len(y) / SR, (0, chime(988, .5), .30), (.17, chime(1319, .8), .30), (.75, y, .95)), 1.4, .22, 300, 6000), 72, .8)
    if not only or 'sys2' in only:
        a, b, c = (machine(q, 1.08, .75) for q in ('イレギュラー発生！', '被験体が、予期せぬログアウトを実行中！', '直ちに、メビウス理論での復旧を。')); L = [len(q) / SR for q in (a, b, c)]; ta = .95; tb = ta + L[0] + .12; tc = tb + L[1] + .10; D = tc + L[2]
        beep = lambda f, d=.20: np.tanh(np.sin(2 * np.pi * f * t_(d)) * 2) * np.minimum(1, np.minimum(t_(d), d - t_(d)) / .006); al = [(k * .46 + o, beep(f), .24 if k < 2 else .07) for k in range(int(D / .46)) for o, f in ((0, 880), (.21, 660))]
        y = verb(mix(D + .1, *al, (ta, a, 1), (tb, b, 1), (tc, c, 1)), 1.2, .18, 300, 6000)[:int((D - .10) * SR)]; n = int(.32 * SR); y[-n:] = crush(y[-n:], 3, 22) * np.where(np.arange(n) // 900 % 3 == 2, .1, 1); print('SYS2', [round(q, 2) for q in (ta, tb, tc, D - .1)]); out('sys2', y, 72, .85)
if part in ('all', 'voice'): voices(); system()
if part == 'voice': sys.exit()

# ---- 銃 ----
shot = mix(.6, (0, hp(nz(.03), 1500) * env(.03, .0004, 140), 1.6), (0, bp(nz(.5), 90, 2600) * env(.5, .0008, 17), 1.5), (0, swp(190, 42, .25, .5) * env(.25, .001, 17), 1.5), (.004, bp(nz(.12), 2500, 9000) * env(.12, .001, 45), .5))
out('shot', verb(np.tanh(shot * 2.2), 1.5, .40, 150, 5000), 96)
clk = lambda f, d=.05, k=90: (bp(nz(d), f * .7, f * 1.5) * 1.2 + np.sin(2 * np.pi * f * t_(d)) * .5) * env(d, .0005, k)
out('reload', verb(mix(1.35, (.08, clk(1900), 1), (.14, bp(nz(.16), 700, 3000) * env(.16, .05, 16), .4), (.70, clk(900, .08, 50), 1.2), (.73, clk(2400), .7), (1.0, bp(nz(.09), 1200, 5000) * env(.09, .03, 25), .5), (1.10, clk(1400, .07, 60), 1.4), (1.13, clk(3100), .8)), .5, .15))
out('clank', verb(mix(1.1, *[(a, clk(f, .25, 24) + .4 * np.sin(2 * np.pi * f * 2.76 * t_(.25)) * env(.25, .0005, 30), v) for a, f, v in ((0, 1150, 1), (.23, 1330, .5), (.37, 1240, .28), (.45, 1420, .15))]), 1.4, .3))
out('pick', verb(mix(.5, (0, bp(nz(.12), 500, 2500) * env(.12, .03, 20), .5), (.12, clk(1500), .9), (.2, clk(2500), .5)), .5, .15))
# ---- 足音・体 ----
for i in range(3): out(f'step{i}', verb(mix(.3, (0, lp(nz(.12), 240 + 40 * i) * env(.12, .002, 34), 3), (.004, bp(nz(.05), 900, 3500) * env(.05, .001, 80), .20), (.05, bp(nz(.09), 1500, 5000) * env(.09, .02, 40), .10)), .7, .22), 48, .6)
def growl(d, f0, f1, sd, rough=1):
    r = np.random.default_rng(sd); t = t_(d); w = lp(r.standard_normal(len(t)), 9) ; w /= np.abs(w).max(); f = (f0 + (f1 - f0) * np.sin(np.pi * t / d) ** 1.3) * (1 + .16 * w); ph = np.cumsum(f) / SR; s = (ph % 1) * 2 - 1; s += .6 * ((ph * .5) % 1 * 2 - 1) * rough; am = 1 + .8 * np.sin(2 * np.pi * np.cumsum(23 + 9 * w) / SR); y = 0
    for fr, bw, v in ((420, 120, 1), (900 + 200 * r.random(), 180, .8), (2300, 400, .35)): y = y + bp(s * am + r.standard_normal(len(t)) * .35, fr - bw, fr + bw) * v
    return y * np.minimum(1, t / .08) * np.minimum(1, (d - t) / .25)
for i, (d, a, b) in enumerate(((1.6, 62, 105), (1.3, 48, 88), (1.9, 75, 128))): out(f'growl{i}', verb(growl(d, a, b, 40 + i), 1.6, .4), 56)
out('scream', verb(np.tanh(2 * (growl(1.1, 210, 520, 50, .4) + .6 * growl(1.1, 330, 790, 51, .2))), 1.6, .4))
out('hit', verb(mix(.3, (0, lp(nz(.14), 900) * env(.14, .001, 30), 2), (.01, bp(nz(.18), 300, 1800) * env(.18, .01, 24), 1)), .4, .1))
dg = np.concatenate([crush(np.sign(np.sin(2 * np.pi * f * t_(.035))) * .5 + nz(.035) * .25, 3, int(q)) for f, q in zip(g.uniform(120, 2400, 16), g.integers(4, 40, 16))])
out('head', verb(mix(.9, (0, lp(nz(.16), 1500) * env(.16, .001, 22), 3), (0, swp(160, 50, .2) * env(.2, .001, 16), 2), (.03, clk(2100, .1, 40), .6), (.06, dg * np.exp(-np.arange(len(dg)) / SR * 6), .9)), .7, .2))
out('hurt', mix(.6, (0, lp(nz(.3), 500) * env(.3, .001, 14), 3), (0, swp(110, 38, .4) * env(.4, .002, 9), 2), (.0, dg[:9000], .25)))
# ---- 仕掛け ----
out('glitch', np.concatenate([dg, dg[::-1][:6000]]), 64, .6)
wh = bp(nz(.9), 120, 900) * np.sin(np.pi * t_(.9) / .9) ** 3; out('force', verb(mix(1.1, (0, wh, 1.6), (0, swp(40, 95, .9, 2) * np.sin(np.pi * t_(.9) / .9) ** 2, 1.2), (.62, lp(nz(.2), 300) * env(.2, .001, 18), 4), (.6, dg[:7000], .22)), 1.2, .3))
bl = lambda f, d=.5, k=7: sum(np.sin(2 * np.pi * f * m * t_(d)) * v for m, v in ((1, 1), (2, .35), (3.01, .15))) * env(d, .003, k)
out('mission', verb(mix(1.2, (0, bl(587), .8), (.11, bl(880), .8), (.22, bl(1175, .9, 5), 1), (0, lp(nz(.4), 200) * env(.4, .002, 9), 1.4)), 1.6, .3))
out('clear', verb(mix(1.4, *[(i * .085, bl(f, .8, 5), .8) for i, f in enumerate((523, 659, 784, 1047, 1319))]), 1.6, .3))
sp = swp(200, 1800, 1.3, 2) * np.linspace(0, 1, int(1.3 * SR)) ** 2; out('spawn', verb(mix(1.6, (0, crush(sp, 4, 9), .5), (0, bp(nz(1.3), 2000, 8000) * np.linspace(0, 1, int(1.3 * SR)) ** 3, .8), (1.3, bl(1320, .3, 14), .7)), 1.2, .3))
out('burst', verb(mix(1.2, (0, lp(nz(.6), 700) * env(.6, .001, 9), 3.2), (0, swp(95, 30, .6) * env(.6, .001, 6), 2.5), *[(g.uniform(.05, .8), clk(g.uniform(600, 2600), .08, 50), g.uniform(.1, .5)) for _ in range(16)]), 1.5, .35))
out('orb', verb(mix(.8, (0, swp(900, 180, .7, .6) * env(.7, .01, 5), 1), (0, bp(nz(.7), 300, 1500) * env(.7, .02, 6), 1), (0, crush(swp(450, 90, .7) * env(.7, .01, 5), 4, 7), .5)), 1.1, .3))
out('core', verb(mix(1.8, (0, hp(nz(.2), 2500) * env(.2, .0005, 20), 1.6), *[(g.uniform(0, .5), np.sin(2 * np.pi * g.uniform(1800, 6500) * t_(.35)) * env(.35, .0005, 14), g.uniform(.1, .4)) for _ in range(34)], (0, swp(220, 35, 1.0, .5) * env(1, .001, 5), 2.4), (.05, dg, .5)), 1.8, .4), 80)
out('roar', verb(np.tanh(2 * growl(2.2, 38, 82, 60, 1.2)), 2.2, .5), 64)
ds = np.concatenate([dg * v for v in np.linspace(.2, 1, 6)]); out('erase', verb(mix(4.2, (0, ds, .5), (0, crush(swp(90, 900, 4, 2.4), 3, 14) * np.linspace(0, 1, 4 * SR) ** 2, .35), (0, bp(nz(4), 1500, 7000) * np.linspace(0, 1, 4 * SR) ** 2, .5)), 1, .2))
out('warp', mix(3.2, (0, swp(70, 30, 3) * np.linspace(.3, 1, 3 * SR), 1.4), (0, crush(swp(300, 2600, 3, 3), 3, 11) * np.linspace(0, 1, 3 * SR) ** 2, .4), *[(i * .35, dg, .2 + i * .09) for i in range(8)], (0, bp(nz(3), 200, 3000) * np.linspace(0, 1, 3 * SR) ** 2, .8)))
out('off', mix(1.6, (0, swp(1600, 40, .28, .4) * env(.28, .001, 7), 1), (0, nz(.05) * env(.05, .001, 40), .8), (.25, np.sin(2 * np.pi * 50 * t_(1.2)) * env(1.2, .01, 4), .6), (.26, clk(700, .06, 60), .7)))
out('over', verb(mix(3, (0, sum(np.sin(2 * np.pi * f * t_(3)) for f in (55, 82.4, 110.6, 130.8)) * env(3, .02, 1.3), 1), (0, lp(nz(.6), 160) * env(.6, .001, 6), 5)), 2.5, .4))
hb = lambda: mix(1.0, (0, swp(70, 42, .16) * env(.16, .004, 20), 1), (.24, swp(62, 38, .16) * env(.16, .004, 20), .7)); out('heart', hb(), 48)
def breath(d, a, lo, hi): t = t_(d); return bp(nz(d), lo, hi, 1) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.6 * a
out('gasp', mix(2.4, (0, breath(.38, 1.2, 700, 3600), 1), (.5, breath(.7, .8, 350, 2000), 1), (1.25, breath(.4, .7, 700, 3300), 1), (1.7, breath(.65, .5, 350, 1800), 1)), 56, .5)
# ---- くり返す環境音・曲 ----
d = 8.6; t = t_(d); hum = sum(np.sin(2 * np.pi * f * t + p) * v for f, v, p in ((50, .5, 0), (100, .7, 1), (150, .16, 2), (200, .22, .5), (300, .1, 1), (400, .05, 2))); air = lp(nz(d), 420) * 2.4 + bp(nz(d), 60, 160) * 1.6; far = verb(mix(d - 2.4, (1.2, clk(310, .5, 9), .16), (4.4, clk(190, .6, 7), .2)), 2.4, 2.2)[:len(t)]; out('hum', loop(hum * .10 + air * .30 + pad(far, d) * .5), 56, .55)
bpm = 132; b = 60 / bpm; bars = 8; D = bars * 4 * b; y = np.zeros(int((D + 2) * SR))
def put(at, x, v): i = int(at * SR); y[i:i + len(x)] += x[:len(y) - i] * v
kick = swp(150, 40, .28, .35) * env(.28, .001, 11); sn = bp(nz(.22), 600, 7000) * env(.22, .001, 20) + np.sin(2 * np.pi * 185 * t_(.22)) * env(.22, .001, 26); hh = hp(nz(.05), 7000) * env(.05, .0005, 80)
def saw(f, d): return sum((np.cumsum(np.full(int(d * SR), f * (1 + e))) / SR % 1) * 2 - 1 for e in (-.004, 0, .005))
roots = [41.2, 41.2, 49.0, 38.9, 41.2, 41.2, 55.0, 58.3]; arp = [1, 1.5, 2, 1.189, 2, 1.5, 2.378, 2]
for br in range(bars):
    f = roots[br]
    for s16 in range(16):
        at = (br * 4 + s16 / 4) * b
        if s16 in (0, 3, 6, 10, 12) or (br % 4 == 3 and s16 in (13, 15)): put(at, kick, 1.1)
        if s16 in (4, 12): put(at, sn, .55)
        if s16 % 2 == 0: put(at, hh, .16 if s16 % 4 else .26)
        put(at, lp(np.tanh(saw(f, b / 4 * .9) * 1.4), 500 + 600 * ((s16 * 5 + br) % 7) / 7) * env(b / 4 * .9, .003, 6), .42)
        if br >= 2: put(at, bp(np.sign(np.sin(2 * np.pi * f * 8 * arp[(s16 * 3 + br) % 8] * t_(.13))), 500, 4500) * env(.13, .002, 22), .11)
    put(br * 4 * b, bp(sum(saw(f * m, 4 * b) for m in (4, 4.757, 5.993)), 200, 1500) * np.sin(np.pi * t_(4 * b) / (4 * b)) ** .5, .10)
n = int(D * SR); y[:int(2 * SR)] += y[n:n + int(2 * SR)]; y = np.tanh(y[:n] * .9); out('boss', np.concatenate([y[-SR // 2:], y, y[:SR // 2]]), 80, .85); print('BOSSLOOP', D)
# ---- 寝室の映像用 ----
rm = lp(nz(14), 300) * .5 + .02 * np.sin(2 * np.pi * 50 * t_(14))
def cloth(d, a=1): e = np.clip(lp(np.abs(nz(d)), 5) * 1.6 - .7, 0, 1) * np.sin(np.pi * t_(d) / d); return bp(nz(d), 500, 5200, 1) * e * a
wd = lambda: lp(nz(.1), 260) * env(.1, .002, 36)
def wake():
    """夜中に跳ね起きる場面。時刻は media/wake.mp4 を測ったもの:
    0.5 目が開く / 2.55〜3.0 手が伸びる / 5.0 指先が光る / 10.0 手首まで届く / 8〜12 面が固まる / 12.2〜13.1 まぶたが閉じる"""
    D = 13.7; r = np.random.default_rng(31); t = t_(D); L = []; add = lambda at, x, v: L.append((at, x, v))
    # 息: 飛び起きて荒い → 落ち着く → 光を見て止まる → だんだん速くなる
    for at, d, a, up in ((.42, .42, 1.5, 1), (.92, .62, 1.0, 0), (1.62, .40, 1.0, 1), (2.08, .62, .8, 0), (2.82, .46, .8, 1), (3.40, .95, .62, 0), (4.55, .42, .5, 1),
                         (6.05, .26, 1.25, 1), (6.42, .50, .7, 0), (7.45, .36, .9, 1), (7.90, .50, .7, 0), (8.70, .34, 1.0, 1), (9.10, .44, .8, 0), (9.80, .30, 1.1, 1), (10.16, .40, .85, 0), (10.80, .30, 1.1, 1), (11.16, .42, .9, 0), (11.85, .34, 1.0, 1), (12.25, .85, .7, 0)):
        add(at, breath(d, a, 700, 3600) if up else breath(d, a, 320, 1900) * (1 + .35 * np.sin(2 * np.pi * 9 * t_(d))), 1 if at < 5 else .62)
    # 心臓: 1分に120回から80回へ落ち、光ってから140回まで上がる
    at = .06
    while at < 12.9: add(at, hb(), .55 + .4 * np.interp(at, (0, 1, 4.5, 5.2, 12), (1, 1, .25, .5, 1))); at += 60 / np.interp(at, (0, 1.5, 4.8, 6, 12), (122, 112, 80, 98, 142))
    # 布: 起き上がるはずみ、腕を突き出す、腕を支え直す
    for at, d, v in ((.50, .55, .9), (2.32, .80, 1.5), (3.10, .35, .5), (6.02, .30, .4), (9.85, .30, .35)): add(at, cloth(d), v)
    # 広がる光: 水色の面積の増え方に合わせて、薄いガラスが割れて並ぶような小さな音を置く
    area = lambda q: np.interp(q, (5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10), (0, 60, 250, 500, 790, 1120, 1590, 1900, 2130, 2210, 2230))
    def tick(f, d): x = t_(d); return sum(np.sin(2 * np.pi * f * m * x + r.random() * 6) * np.exp(-x * k / d) * v for m, k, v in ((1, 7, 1), (2.76, 11, .5), (5.4, 16, .25))) * np.minimum(1, x / .0006)
    add(5.0, tick(3350, .9), .5); add(5.02, tick(1290, 1.2), .25)
    for k in range(230): q = 5.15 + r.random() * 4.85; f = np.exp(r.uniform(np.log(1900), np.log(5200))); w = (area(q + .1) - area(q - .1)) / 200; r.random() < w * 1.5 and add(q, tick(f, r.uniform(.03, .12)), r.uniform(.09, .30))
    for k in range(34): q = 7.6 + 4.4 * r.random() ** .8; add(q, tick(r.uniform(620, 1500), r.uniform(.06, .16)), r.uniform(.12, .28))   # 面が固まる、少し低い音
    add(10.0, mix(.5, (0, lp(nz(.3), 180) * env(.3, .002, 14), 2.2), (0, tick(760, .4), .5)), .8)                                   # 手首まで届く
    # 光が増えるほど強くなる、低い電気のうなりと、かすかな高い響き
    g_ = np.interp(t, (0, 5, 10, 12, 13), (0, 0, 1, 1, .6)) ** 1.3; wob = 1 + .12 * np.sin(2 * np.pi * 7.3 * t) * np.sin(2 * np.pi * 1.7 * t)
    hum_ = lp(((55 * t) % 1 * 2 - 1) + ((55.6 * t) % 1 * 2 - 1) + .7 * ((110.3 * t) % 1 * 2 - 1), 520) * g_ * .16 * wob; air = bp(nz(D), 2600, 5200) * g_ * .018 * (.6 + .4 * np.sin(2 * np.pi * 3.1 * t))
    y = verb(mix(D, *L), .7, .16, 250, 5200)[:len(t)] + pad(rm, D) * .035 + hum_ + air
    # まぶたが閉じるにつれて、音もこもって遠のく
    k = np.clip((t - 12.15) / .9, 0, 1); k = k * k * (3 - 2 * k); y = (y * (1 - k) + lp(y, 240, 3) * k * 1.3) * np.interp(t, (0, 12.6, 13.35, D), (1, 1, 0, 0)); y = y + mix(D, (12.35, swp(120, 34, .95, .6) * np.sin(np.pi * t_(.95) / .95) ** .7, .30))
    return np.tanh(y / (np.percentile(np.abs(y), 99.7) + 1e-9) * .9)
if not only or 'wake' in only: out('wake', wake(), 80, .85)
# ---- 追加: 体力・記録・敵の攻撃 ----
sq = lambda f, d, k=14: np.sign(np.sin(2 * np.pi * f * t_(d))) * env(d, .001, k)
out('heartoff', mix(.7, (0, sq(330, .09, 6), .5), (.09, sq(247, .09, 6), .5), (.18, sq(165, .34, 9), .5), (0, dg[:9000], .25)), 56, .7)
out('hearton', mix(.7, (0, sq(523, .08, 6), .5), (.08, sq(784, .08, 6), .5), (.16, sq(1047, .3, 10), .5)), 56, .6)
out('save', verb(mix(1.4, *[(i * .07, bl(f, .5, 7), .7) for i, f in enumerate((440, 659, 880, 659, 1319))], (.42, crush(bp(nz(.25), 1500, 6000), 3, 20) * env(.25, .02, 16), .12)), 1.6, .3))
for i, (a, b2, d) in enumerate(((300, 2600, .32), (180, 1500, .46))): out(f'swipe{i}', verb(bp(nz(d), a, b2) * np.sin(np.pi * t_(d) / d) ** 3, .5, .15), 56, .8)
out('fall', verb(mix(.9, (0, lp(nz(.2), 220) * env(.2, .003, 20), 3), (.16, lp(nz(.25), 170) * env(.25, .002, 14), 4), (.2, cloth(.4), .7), (.34, lp(nz(.12), 300) * env(.12, .002, 30), 1.4)), .8, .25), 56, .8)
for i, sd in enumerate((71, 72)): out(f'skit{i}', verb(mix(.5, *[(.055 * j + .02 * np.random.default_rng(sd + j).random(), bp(nz(.05), 900, 4800) * env(.05, .001, 90), .8 - .1 * j) for j in range(6)]), .5, .2), 48, .5)
out('creak', verb(mix(1.1, *[(.05 * j + .02 * (j % 3), bp(nz(.05), 260 + 25 * j, 900 + 60 * j) * env(.05, .002, 60), .6) for j in range(14)]), .9, .3), 48, .7)
