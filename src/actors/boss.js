import { V, sin, min, max, abs, sign, clamp, smooth, lerp, rnd, _a, sphereHit } from './math.js';
import { Springs, CLIPS, clipAt, biped, pose, mixP } from './motion.js';
import { Actor } from './rig.js';

/** 話す時の身ぶり。数秒ごとに変える */
export const TALK = [
  { R: [0.3, -0.28, 0.62], L: [0.22, -0.92, 0.1], cl: 0 },
  { R: [0.05, 0.02, 0.96], tw: 0.22, be: 0.16, cl: 0.3 },
  { R: [0.55, -0.3, 0.45], L: [0.55, -0.3, 0.45], be: 0.02, cl: 0 },
  { R: [-0.28, 0.12, 0.42], L: [-0.1, -0.5, 0.42], hr: 0.14, cl: 0.6 },
  { L: [0.34, -0.18, 0.66], R: [0.2, -0.95, 0.02], tw: -0.18, cl: 0 },
];
export class Boss extends Actor {
  constructor(w) {
    super(w, w.gltf.boss, 0xff3a20);
    this.s = 1.22;
    this.g.scale.setScalar(this.s);
    this.blob.scale.setScalar(1.6);
    this.parts = {};
    this.root.traverse(o => {
      if (o.isMesh) this.parts[o.name] = o;
    });
    this.cores = [0, 1, 2, 3].map(i => {
      const m = this.parts['core' + i],
        b = new V(),
        box = m.geometry.boundingBox.getCenter(b).clone(),
        k = ['upperarm_r', 'upperarm_l', 'spine_02', 'head'][i];
      return {
        hp: 9,
        max: 9,
        bone: k,
        off: box.sub(this.rig.b[k].p),
        mesh: m,
        shard: this.parts['shard' + i],
        r: [0.125, 0.125, 0.135, 0.105][i],
        p: new V(),
      };
    });
    this.sp = new Springs();
    this.tm = 0;
    this.x = 0;
    this.ph = 0;
    this.talk = 0;
    this.cast = 0;
    this.rush = 0;
    this.stag = 0;
    this.walk = 0;
    this.bow = 0;
    this.parts.eye.visible = false;
    this.act = null;
    this.at = 0;
    this.side = 1;
    this.gi = 0;
    this.gt = 0;
    this.v = 0;
    this.z0 = null;
    this.stiff = 1;
  }
  get left() {
    return this.cores.filter(c => c.hp > 0).length;
  }
  play(n) {
    this.act = n;
    this.at = 0;
    this.flip = this.side < 0;
  }
  worldP(k, off, out) {
    const n = this.rig.b[k];
    out.copy(off).applyQuaternion(n.R).add(n.P).add(this.root.position);
    return this.g.localToWorld(out);
  }
  hit(o, d, touch) {
    let best = null;
    for (const [i, c] of this.cores.entries())
      if (c.hp > 0) {
        const t = sphereHit(o, d, c.p, c.r * this.s * (touch ? 1.3 : 1.05));
        if (t && (!best || t < best.t)) best = { t, core: i };
      }
    if (best) return best;
    const c = new V();
    for (const [k, r] of [
      ['head', 0.16],
      ['spine_03', 0.3],
      ['spine_02', 0.28],
      ['pelvis', 0.26],
      ['calf_l', 0.16],
      ['calf_r', 0.16],
      ['lowerarm_l', 0.13],
      ['lowerarm_r', 0.13],
    ]) {
      const t = sphereHit(o, d, this.worldP(k, c.set(0, 0, 0), c), r);
      if (t && (!best || t < best.t)) best = { t, core: -1 };
    }
    return best;
  }
  update(dt) {
    const r = this.rig,
      t = (this.t += dt),
      c = this.cast,
      tk = this.talk,
      z = this.g.position.z;
    this.stag = max(0, this.stag - dt * 1.4);
    const sg = this.stag,
      rs = this.rush,
      run = rs > 0.4;
    let v = this.z0 === null || !(dt > 0) ? 0 : (z - this.z0) / dt / this.s;
    if (abs(v) > 9) v = 0;
    this.z0 = z;
    const side = this.g.position.x === this.x ? 0 : abs(this.x - this.g.position.x) / (dt || 1) / this.s;
    this.v = lerp(this.v, v + sign(v || 1) * min(0.6, side), min(1, dt * 9));
    const g = run
      ? { S: 1.9, duty: 0.4, lift: 0.2, off: 0.5, w: 0.1, arm: 0.5, run: 1 }
      : { S: 1.18, duty: 0.62, lift: 0.1, off: 0.5, w: 0.13, arm: 0.22 };
    g.A = smooth(0.03, 0.5, abs(this.v));
    g.stag = 0.07;
    this.ph += (this.v * dt) / g.S;
    if ((this.gt -= dt) < 0) {
      this.gt = rnd(1.7, 3.0);
      this.gi = (this.gi + 1 + ((Math.random() * (TALK.length - 1)) | 0)) % TALK.length;
    }
    let p = pose({
      be: 0.04 + 0.02 * sin(t * 1.6),
      tw: 0.05 * sin(t * 0.5),
      cr: 0.03,
      L: [0.24, -0.92, 0.1],
      R: [0.24, -0.92, 0.1],
      hp: 0.06,
      hy: sin(t * 0.5) * 0.08,
      hr: sin(t * 0.7) * 0.05,
      cl: 0.35,
    });
    if (tk > 0.3) {
      const q = pose({ ...p, ...TALK[this.gi] });
      q.R = [...q.R];
      q.L = [...q.L];
      q.R[1] += 0.06 * sin(t * 3.4);
      q.L[1] += 0.05 * sin(t * 2.9);
      q.hp += 0.07 * sin(t * 2.7);
      q.hy += 0.08 * sin(t * 1.1);
      p = q;
    }
    if (c > 0) {
      const q = pose({
        be: -0.06,
        tw: -0.3 * this.side,
        cr: 0.06,
        R: [0.42, 0.52, 0.55],
        L: [0.36, -0.45, 0.4],
        hp: 0.02,
        cl: 0,
      });
      if (this.side < 0) [q.L, q.R] = [q.R, q.L];
      p = mixP(p, q, clamp(c));
    }
    if (this.bow > 0)
      p = mixP(
        p,
        pose({ be: 0.85, cr: 0.24, hp: 0.15, L: [0.45, -0.7, -0.35], R: [0.45, -0.7, -0.35], cl: 1 }),
        clamp(this.bow),
      );
    if (rs > 0)
      p = mixP(
        p,
        pose({ be: 0.55, cr: 0.1, hp: -0.12, L: [0.5, -0.35, -0.55], R: [0.7, 0.25, -0.35], tw: -0.35, cl: 0 }),
        clamp(rs),
      );
    if (this.act) {
      const C = CLIPS[this.act];
      this.at += dt;
      p = clipAt(C, this.at, this.flip, p);
      if (this.at > C.end) this.act = null;
    }
    this.stiff = this.act ? 1.6 : 1;
    if (sg > 0) {
      p.be -= sg * 0.35;
      p.tw += sg * 0.3 * sin(t * 26);
      p.hr += sg * 0.35 * sin(t * 21);
      p.hp -= sg * 0.3;
      p.L[1] += sg * 0.5;
      p.R[1] += sg * 0.5;
    }
    biped(this, p, g, dt);
    this.root.position.y = -this.lo;
    this.g.position.x = this.x;
    r.apply();
    this.g.updateMatrixWorld(true);
    r.solve();
    for (const [i, q] of this.cores.entries()) {
      this.worldP(q.bone, _a.copy(q.off), q.p);
      const e = q.mesh.material;
      q.f = max(0, (q.f || 0) - dt * 7);
      e.emissiveIntensity = 2.2 + sin(t * 4 + i) * 0.9 + q.f * 9;
    }
    this.parts.eyes_glow.material.emissiveIntensity = 5 + sin(t * 9) * 0.8 + tk * 3;
    this.post(dt);
  }
  breakCore(i) {
    const c = this.cores[i];
    c.mesh.visible = c.shard.visible = false;
    this.stag = 1;
    const s = this.sp;
    [
      ['tw', 9],
      ['tw', -9],
      ['be', 8],
      ['hp', -12],
    ].forEach(([k, v], n) => n === i && s.kick(k, v));
  }
  unmask() {
    this.parts.mask.visible = this.parts.eyes_glow.visible = false;
    this.parts.eye.visible = true;
  }
}
