// 音: すべて WebAudio で鳴らす。鳴らせない環境でもゲームは止めない。
// 電話、ほかのアプリ、イヤホンの抜き差しなどで音が止まっても、check() が見つけて戻す
import { asset } from '../config.js';
import { pull } from './net.js';

const NAMES =
  'wake sys1 shot reload clank pick step0 step1 step2 growl0 growl1 growl2 scream hit head hurt glitch force mission clear spawn burst orb core roar erase warp off over heart gasp hum b1 b2 b3 c1 c2 c3 c4 c5 c5a c6 c7 c8 c9 c10 c4a d1 d2 d3 d4 d5 f2 f3 f4 g2 sys2 heartoff hearton save swipe0 swipe1 fall skit0 skit1 creak sting whisper bang drag buzz crack wet breathe thump'.split(
    ' ',
  );
// 曲。くり返す長さ（秒）。tools/music.py の長さと合わせる
const LOOP = { title: 32, hall: 40, hall2: 40, boss: 25.6, boss2: 25.6 };
const ALL = [...Object.keys(LOOP), ...NAMES],
  LATE = /^(boss2?|over|erase|sys2|core|orb|[b-g]\d+a?)$/, // ボスより先で使う音。始められるようになった後で読む
  FIRST = ALL.filter(n => !LATE.test(n) && n !== 'title');
const SHOW = 1200, // 止まったまま、これだけ過ぎたら知らせる（ミリ秒）
  REBUILD = 1500; // 再開を頼んでも、これだけ戻らなければ、次に触れた時に音の出口を作り直す
/** 声のところどころを壊す。同じ音をくり返す / 音を粗くする / 間のびさせる / 途切れさせる。長さは変えない */
function tear(c, b) {
  const sr = b.sampleRate,
    R = (a, z) => a + Math.random() * (z - a),
    out = c.createBuffer(b.numberOfChannels, b.length, sr),
    list = [];
  let last = '';
  for (let t = R(0.35, 0.8); t < b.duration - 0.9;) {
    const how = ['loop', 'crush', 'drag', 'cut'].filter(k => k !== last)[(Math.random() * 3) | 0],
      len = how === 'cut' ? R(0.1, 0.2) : R(0.16, 0.38);
    last = how;
    list.push([t, t + len, how, R(0, 1)]);
    t += len + R(0.5, 1.15);
  }
  for (let ch = 0; ch < b.numberOfChannels; ch++) {
    const x = b.getChannelData(ch),
      y = out.getChannelData(ch);
    y.set(x);
    for (const [a, z, how, r] of list) {
      const i0 = (a * sr) | 0,
        n = ((z - a) * sr) | 0,
        grain = ((0.035 + 0.05 * r) * sr) | 0,
        hold = 10 + ((r * 16) | 0),
        edge = 0.004 * sr;
      for (let i = 0; i < n && i0 + i < x.length; i++) {
        const v =
            how === 'loop'
              ? x[i0 + (i % grain)]
              : how === 'crush'
                ? Math.round(x[i0 + i - (i % hold)] * 7) / 7 + (Math.random() - 0.5) * 0.07
                : how === 'drag'
                  ? x[i0 + ((i * 0.52) | 0)]
                  : i % 900 < 5
                    ? 0.16
                    : 0,
          k = Math.min(1, i / edge, (n - i) / edge);
        y[i0 + i] = x[i0 + i] * (1 - k) + v * k;
      }
    }
  }
  return [out, list];
}
export class Audio {
  constructor() {
    this.buf = {};
    this.live = new Set();
    this.loops = {}; // いま鳴っている、くり返しの音
    this.wish = {}; // 鳴っているはずの、くり返しの音。止まった後は、これを見て鳴らし直す
    this.vol = 1;
    this.raw = {};
    this.busy = {};
    const O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    this.off = O && new O(1, 1, 44100);
    this.held = false; // 一時停止や裏に回った時に、わざと止めている
    this.lost = 0; // 音が止まっているのを見つけた時刻
    this.tries = 0;
    this.onlost = null;
  }
  /** 題名の曲 → 始まりで使う音 → ボスより先の音、の順に読む。鳴らせる形まで直しておくので、触れたらすぐ鳴る */
  prefetch() {
    this.title = this.get('title');
    this.early = this.title.then(() => Promise.all(FIRST.map(n => this.get(n, 'high'))));
    this.rest = this.early.then(() => Promise.all(ALL.map(n => this.get(n, 'low'))));
  }
  /** 1つの音を用意する。同じ音を2度読みに行かない */
  get(n, priority) {
    if (this.buf[n]) return Promise.resolve();
    return (this.busy[n] ||= this.fetch(n, priority).finally(() => delete this.busy[n]));
  }
  async fetch(n, priority) {
    try {
      this.raw[n] = (await this.raw[n]) || (await pull(asset(`assets/sounds/${n}.mp3`), priority));
      const by = this.c && this.c.state !== 'closed' ? this.c : this.off;
      if (!this.raw[n] || !by) return;
      this.buf[n] = await by.decodeAudioData(this.raw[n].slice(0));
      delete this.raw[n];
    } catch {}
  }
  build() {
    const c = (this.c = new (window.AudioContext || window.webkitAudioContext)());
    this.out = c.createGain();
    this.out.gain.value = this.vol;
    const k = c.createDynamicsCompressor();
    k.threshold.value = -10;
    k.ratio.value = 5;
    this.out.connect(k).connect(c.destination);
    c.onstatechange = () => this.c === c && this.check();
    this.at = null;
  }
  /** 音の出口を開く。利用者の操作の中で呼ぶ */
  open() {
    try {
      if (!this.c) this.build();
      if (this.c.state === 'closed') this.rebuild();
      else if (this.c.state !== 'running') this.c.resume().catch(() => {});
    } catch {}
  }
  unlock() {
    this.open();
    this.rest?.then(() => ALL.forEach(n => this.get(n))); // 読み込みに失敗した音だけ、もう一度
  }
  /** 音の出口を作り直し、鳴っているはずの曲を鳴らし直す */
  rebuild() {
    const old = this.c;
    try {
      if (old) {
        old.onstatechange = null;
        if (old.state !== 'closed') old.close().catch(() => {});
      }
      this.live.clear();
      this.loops = {};
      this.build();
      this.c.resume().catch(() => {});
      this.restore();
    } catch {}
  }
  restore() {
    for (const [n, q] of Object.entries(this.wish)) if (!this.loops[n]) this.start(n, q.v, 0.5, q.end);
  }
  /** 0.4秒ごとの見張り。止まっている、または動いているのに時計が進まない時に、再開を頼む */
  check() {
    const c = this.c;
    if (!c || this.held || document.hidden) {
      this.at = null;
      this.mark(false);
      return;
    }
    const now = performance.now();
    if (this.at !== null && now - this.seen < 250) return; // 時計が進んだかを比べられるだけ、間を空ける
    const t = c.currentTime,
      stuck = this.at !== null && t <= this.at,
      ok = c.state === 'running' && !stuck;
    this.at = t;
    this.seen = now;
    if (ok) {
      this.mark(false);
      for (const h of this.live) if (t > h.end) this.live.delete(h); // 終わりの知らせが届かなかった音を片付ける
      this.restore();
      return;
    }
    this.mark(true, now);
    if (c.state === 'closed') return this.rebuild();
    if (c.state === 'running') {
      if (now - this.lost > 700)
        c.suspend()
          .then(() => this.c === c && !this.held && c.resume())
          .catch(() => {});
    } else c.resume().catch(() => {});
  }
  mark(bad, now = 0) {
    if (!bad) this.lost = this.tries = 0;
    else this.lost ||= now;
    this.onlost?.(bad && this.vol > 0 && now - this.lost > SHOW);
  }
  /** 画面に触れた時。端末によっては、触れた時にしか音を戻せない */
  touch() {
    if (!this.c || this.held || !this.lost) return;
    if (this.tries++ && performance.now() - this.lost > REBUILD) {
      this.lost = performance.now();
      this.tries = 0;
      this.rebuild();
    } else if (this.c.state !== 'running') this.c.resume().catch(() => {});
  }
  watch() {
    setInterval(() => this.check(), 400);
    for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown'])
      addEventListener(e, () => this.touch(), { capture: true, passive: true });
    for (const e of ['focus', 'pageshow']) addEventListener(e, () => this.check());
  }
  /** その曲が、いま本当に鳴っているか（出口が動いていて、曲の時計も進んでいる） */
  heard(n) {
    const h = this.loops[n];
    return !!h && h.c === this.c && this.c.state === 'running' && this.pos(h) > 0.15;
  }
  setVol(v) {
    this.vol = v;
    if (this.c) this.out.gain.setTargetAtTime(v, this.c.currentTime, 0.03);
  }
  pause(p) {
    this.held = p;
    this.at = null;
    if (!this.c) return;
    if (this.c.state === 'closed') return p ? undefined : this.rebuild();
    (p ? this.c.suspend() : this.c.resume()).catch(() => {});
  }
  play(n, v = 1, o = {}) {
    let b = this.buf[n],
      torn = null;
    const c = this.c;
    if (!b || !c || c.state === 'closed' || (this.live.size > 22 && !o.key)) return null;
    if (o.torn) [b, torn] = tear(c, b);
    const s = c.createBufferSource(),
      g = c.createGain();
    s.buffer = b;
    s.playbackRate.value = o.rate ?? 1;
    g.gain.value = v;
    let e = s.connect(g);
    if (o.pan) {
      const p = c.createStereoPanner?.();
      if (p) {
        p.pan.value = Math.max(-1, Math.min(1, o.pan));
        e = e.connect(p);
      }
    }
    e.connect(this.out);
    if (o.loop) {
      s.loop = true;
      s.loopStart = 0.5;
      s.loopEnd = o.end ?? b.duration - 0.5;
      s.start(0, 0.5);
    } else s.start(0, o.at || 0);
    const h = {
      s,
      g,
      dur: b.duration,
      torn, // 乱れている所 [始まり, 終わり]（秒）
      at: c.currentTime - (o.at || 0), // 音の頭にあたる時刻
      c,
      end: o.loop ? Infinity : c.currentTime + b.duration / (o.rate ?? 1) + 1,
      stop: (f = 0.05) => {
        try {
          g.gain.setTargetAtTime(0, c.currentTime, f / 3);
          s.stop(c.currentTime + f * 1.5);
          h.end = c.currentTime + f * 1.5 + 1;
        } catch {}
      },
    };
    this.live.add(h);
    s.onended = () => {
      this.live.delete(h);
      if (this.loops[n] === h) delete this.loops[n]; // 頼んでいないのに終わった曲は、見張りが鳴らし直す
      s.disconnect();
    };
    return h;
  }
  /** 音の、いま鳴っている所（秒）。音の出口を作り直した後の古い音なら -1 */
  pos(h) {
    return h.c === this.c ? h.c.currentTime - h.at : -1;
  }
  start(n, v, f, end) {
    const h = this.play(n, 0.0001, { loop: true, end, key: 1 });
    if (!h) return;
    h.g.gain.setTargetAtTime(v, this.c.currentTime, f / 3);
    this.loops[n] = h;
  }
  loop(n, v = 1, f = 0.6, end) {
    this.wish[n] = { v, end };
    if (this.loops[n]) this.loops[n].g.gain.setTargetAtTime(v, this.c.currentTime, f / 3);
    else this.start(n, v, f, end);
  }
  unloop(n, f = 0.8) {
    delete this.wish[n];
    this.loops[n]?.stop(f);
    delete this.loops[n];
  }
  /** 曲を切り替える。前の曲は f 秒で消える。n が空なら止めるだけ */
  music(n, v = 0.5, f = 1.5) {
    const over = { boss: 'boss2', hall: 'hall2' }[n]; // 後から重ねる曲
    for (const k in LOOP) if (k !== n && k !== over) this.unloop(k, f);
    if (!n) return;
    if (over && !this.wish[over]) this.loop(over, 0.0001, 0.1, 0.5 + LOOP[over]); // 同時に始めて、拍をそろえておく
    this.loop(n, v, f, 0.5 + LOOP[n]);
  }
  /** もう鳴っている曲の大きさを変える */
  lift(n, v, f = 1.5) {
    if (this.wish[n]) this.wish[n].v = v;
    this.loops[n]?.g.gain.setTargetAtTime(v, this.c.currentTime, f / 3);
  }
  /** 曲のほかの、鳴っている音を止める（場面を飛ばした時） */
  cut(f = 0.1) {
    for (const h of [...this.live]) if (h.end !== Infinity) h.stop(f);
  }
  silence(f = 0.1, keep) {
    for (const n in this.wish) if (n !== keep) this.unloop(n, f);
    for (const h of [...this.live]) if (!keep || h !== this.loops[keep]) h.stop(f);
  }
}
