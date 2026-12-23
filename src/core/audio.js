// 音: すべて WebAudio で鳴らす。鳴らせない環境でもゲームは止めない
const NAMES =
  'shot reload clank pick step0 step1 step2 growl0 growl1 growl2 scream hit head hurt glitch force mission clear spawn burst orb core roar erase warp off over heart gasp hum wake b1 b2 b3 c1 c2 c3 c4 c5 c6 c7 c8 c9 c10 c4a d1 d2 d3 d4 d5 f2 f3 f4 e1 sys1 sys2 heartoff hearton save swipe0 swipe1 fall skit0 skit1 creak sting whisper bang drag buzz crack wet breathe thump'.split(
    ' ',
  );
// 曲。くり返す長さ（秒）。tools/music.py の長さと合わせる
const LOOP = { title: 32, hall: 40, hall2: 40, boss: 25.6, boss2: 25.6 };
export class Audio {
  constructor() {
    this.buf = {};
    this.live = new Set();
    this.loops = {};
    this.vol = 1;
    this.raw = {};
  }
  prefetch() {
    return Promise.all(
      [...NAMES, ...Object.keys(LOOP)].map(n =>
        fetch(`assets/sounds/${n}.mp3`)
          .then(r => (r.ok ? r.arrayBuffer() : null))
          .then(b => {
            if (b) this.raw[n] = b;
          })
          .catch(() => {}),
      ),
    );
  }
  async unlock() {
    // 利用者の操作の中で呼ぶ
    try {
      if (!this.c) {
        this.c = new (window.AudioContext || window.webkitAudioContext)();
        this.out = this.c.createGain();
        this.out.gain.value = this.vol;
        const k = this.c.createDynamicsCompressor();
        k.threshold.value = -10;
        k.ratio.value = 5;
        this.out.connect(k).connect(this.c.destination);
      }
      if (this.c.state !== 'running') this.c.resume().catch(() => {});
      await Promise.all(
        Object.entries(this.raw).map(async ([n, b]) => {
          delete this.raw[n];
          try {
            this.buf[n] = await this.c.decodeAudioData(b);
          } catch {}
        }),
      );
    } catch {}
  }
  setVol(v) {
    this.vol = v;
    if (this.c) this.out.gain.setTargetAtTime(v, this.c.currentTime, 0.03);
  }
  pause(p) {
    if (!this.c || this.c.state === 'closed') return;
    (p ? this.c.suspend() : this.c.resume()).catch(() => {});
  }
  play(n, v = 1, o = {}) {
    const b = this.buf[n];
    if (!b || !this.c || this.c.state === 'closed' || (this.live.size > 22 && !o.key)) return null;
    const s = this.c.createBufferSource(),
      g = this.c.createGain();
    s.buffer = b;
    s.playbackRate.value = o.rate ?? 1;
    g.gain.value = v;
    let e = s.connect(g);
    if (o.pan) {
      const p = this.c.createStereoPanner?.();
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
      stop: (f = 0.05) => {
        try {
          g.gain.setTargetAtTime(0, this.c.currentTime, f / 3);
          s.stop(this.c.currentTime + f * 1.5);
        } catch {}
      },
    };
    this.live.add(h);
    s.onended = () => {
      this.live.delete(h);
      s.disconnect();
    };
    return h;
  }
  loop(n, v = 1, f = 0.6, end) {
    if (this.loops[n]) {
      this.loops[n].g.gain.setTargetAtTime(v, this.c.currentTime, f / 3);
      return;
    }
    const h = this.play(n, 0.0001, { loop: true, end, key: 1 });
    if (h) {
      h.g.gain.setTargetAtTime(v, this.c.currentTime, f / 3);
      this.loops[n] = h;
    }
  }
  unloop(n, f = 0.8) {
    this.loops[n]?.stop(f);
    delete this.loops[n];
  }
  /** 曲を切り替える。前の曲は f 秒で消える。n が空なら止めるだけ */
  music(n, v = 0.5, f = 1.5) {
    const over = { boss: 'boss2', hall: 'hall2' }[n]; // 後から重ねる曲
    for (const k in LOOP) if (k !== n && k !== over && this.loops[k]) this.unloop(k, f);
    if (!n || !this.c) return;
    if (over && !this.loops[over]) this.loop(over, 0.0001, 0.1, 0.5 + LOOP[over]); // 同時に始めて、拍をそろえておく
    this.loop(n, v, f, 0.5 + LOOP[n]);
  }
  /** もう鳴っている曲の大きさを変える */
  lift(n, v, f = 1.5) {
    this.loops[n]?.g.gain.setTargetAtTime(v, this.c.currentTime, f / 3);
  }
  silence(f = 0.1) {
    for (const n in this.loops) this.unloop(n, f);
    for (const h of [...this.live]) h.stop(f);
  }
}
