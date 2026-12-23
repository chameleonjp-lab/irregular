import { worse } from '../core/save.js';
import * as THREE from 'three';
import { Aura } from './aura.js';
import { V, sin, cos, PI, min, max, abs, sign, clamp, smooth, lerp, rnd, _a, _b, sphereHit } from './math.js';
import { Springs, CLIPS, clipAt, biped, pose, mixP } from './motion.js';
import { Actor } from './rig.js';
import { patch, setU } from '../render/world.js';

/** 話す時の身ぶり。数秒ごとに変える */
export const TALK = [
  { R: [0.34, -0.22, 0.66], L: [0.3, -0.9, 0.05], cl: 0, tw: -0.12 },
  { R: [0.05, 0.05, 0.96], tw: 0.28, be: 0.2, hp: -0.1, cl: 0.25 },
  { R: [0.66, -0.2, 0.4], L: [0.66, -0.2, 0.4], be: -0.04, hp: -0.12, cl: 0 },
  { R: [-0.24, 0.16, 0.42], L: [-0.1, -0.5, 0.42], hr: 0.2, hp: 0.1, cl: 0.6 },
  { L: [0.38, -0.1, 0.7], R: [0.26, -0.93, -0.05], tw: 0.2, hr: -0.14, cl: 0 },
];
// 上着のすそ: 8列3段。列ごとの向き（外、前）
const HALF = (166 * PI) / 180,
  TAIL = [...Array(8)].map((_, i) => -HALF + (2 * HALF * (i + 0.5)) / 8).map(a => [sin(a), -cos(a)]);
const LOOK = { rim: new THREE.Color(0.15, 0.2, 0.23), own: 0.65 },
  DIM = { coat: 0.3, lining: 0.12, cloth: 0.26, shoe: 0.4, crystal: 0.35 }; // 布のふちは光らせすぎない（透けて見えるため）

export class Boss extends Actor {
  constructor(w) {
    const lamps = { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) };
    super(w, w.gltf.boss, 0xff3a20, {
      ...LOOK,
      lamps,
      ...(worse() && { gore: 21, rot: 0.55, tone: 0xd8c4c0, wet: 1 }),
    }); // 1000回目からは血にまみれる
    this.lamps = lamps.value;
    this.hard = worse();
    this.long = true; // 指を1本ずつ遅らせて動かす
    this.shown = true;
    this.s = 1.12;
    this.g.scale.setScalar(this.s);
    this.blob.scale.setScalar(1.9);
    this.parts = {};
    this.root.traverse(o => {
      this.parts[o.name] ||= o;
      if (!o.isMesh) return;
      const m = o.material;
      if (/^(coat|lining)/.test(m.name)) m.side = THREE.DoubleSide;
      for (const k in DIM) if (m.name.startsWith(k)) m.userData.u.uRim.value.multiplyScalar(DIM[k]);
      if (m.name === 'crystal') m.roughness = max(m.roughness, 0.42);
    });
    this.cores = [0, 1, 2, 3].map(i => {
      const m = this.parts['core' + i],
        b = new V(),
        box = m.geometry.boundingBox.getCenter(b).clone(),
        k = ['upperarm_r', 'upperarm_l', 'spine_02', 'head'][i];
      this.parts['scar' + i].visible = this.parts['stub' + i].visible = false;
      this.parts['scar' + i].material.color.multiplyScalar(0.28);
      this.parts['scar' + i].material.roughness = 0.85;
      return {
        hp: 9,
        max: 9,
        bone: k,
        off: box.sub(this.rig.b[k].p),
        mesh: m,
        shard: this.parts['shard' + i],
        r: [0.13, 0.13, 0.14, 0.11][i],
        p: new V(),
      };
    });
    this.sp = new Springs();
    this.tm = this.x = this.ph = this.talk = this.cast = this.rush = this.stag = this.walk = this.bow = 0;
    this.up = 0; // 両手を上げて浮く
    this.parts.eye.visible = false;
    this.act = null;
    this.at = this.gi = this.gt = this.v = this.vx = 0;
    this.side = this.stiff = 1;
    this.z0 = null;
    this.tilt = 0;
    this.nod = rnd(1, 3);
    this.makeHalo();
    this.gait = { S: 1.42, duty: 0.62, lift: 0.11, w: 0.12, arm: 0.2, bob: 1 };
    this.aura = new Aura(w, this);
  }
  /** 背中で回る、割れた輪。弱点が減ると、乱れて欠けていく */
  makeHalo() {
    const mat = patch(new THREE.MeshStandardMaterial({ color: 0x07070a, roughness: 0.46, metalness: 0.5 }), {
        edge: 0xff3a20,
        ...LOOK,
      }),
      hot = patch(new THREE.MeshStandardMaterial({ color: 0x120202, emissive: 0xff2a10, emissiveIntensity: 2.6 }), {
        edge: 0xff3a20,
      });
    this.halo = new THREE.Group();
    this.hr = [
      new THREE.InstancedMesh(new THREE.ConeGeometry(0.035, 0.34, 4), mat, 14),
      new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.012, 0.012), hot, 14),
    ];
    for (const m of this.hr) {
      m.frustumCulled = false;
      this.halo.add(m);
    }
    this.hd = [...Array(14)].map(() => [rnd(0.7, 1.35), rnd(-0.05, 0.05), rnd(-0.12, 0.12), rnd(0, 9)]);
    this.g.add(this.halo);
  }
  haloStep(dt) {
    const r = this.rig.b.spine_03,
      n = 14,
      left = this.left,
      o = Boss.dummy,
      wild = (4 - left) * 0.25 + this.stag * 0.8 + this.up * 0.3;
    this.ha = (this.ha || 0) + dt * (0.35 + this.cast * 2 + this.up * 3.4 + this.rush * 2 + (4 - left) * 0.15);
    this.halo.position
      .copy(r.P)
      .add(this.root.position)
      .add(_a.set(0, 0.36, -0.3).applyQuaternion(r.R));
    this.halo.quaternion.copy(r.R);
    for (let i = 0; i < n; i++) {
      const [len, dz, da, ph] = this.hd[i],
        a = this.ha + (i / n) * PI * 2 + da,
        R = 0.5 + 0.05 * sin(this.t * 1.7 + ph) + wild * 0.12 * sin(this.t * 7 + ph * 3),
        on = i < 5 + left * 2.25 ? 1 : 0.001;
      o.position.set(sin(a) * R, cos(a) * R, dz + wild * 0.1 * sin(this.t * 5 + ph));
      o.rotation.set(0, 0, -a + wild * 0.5 * sin(this.t * 3 + ph));
      o.scale.set(on, on * len, on * 0.6);
      o.updateMatrix();
      this.hr[0].setMatrixAt(i, o.matrix);
      o.position.set(sin(a + 0.2) * 0.4, cos(a + 0.2) * 0.4, dz);
      o.rotation.z = -a - 0.2;
      o.scale.setScalar(on);
      o.updateMatrix();
      this.hr[1].setMatrixAt(i, o.matrix);
    }
    for (const m of this.hr) m.instanceMatrix.needsUpdate = true;
  }
  get left() {
    return this.cores.filter(c => c.hp > 0).length;
  }
  play(n, flip = this.side < 0) {
    // 前の姿勢から、なめらかに次の型へ移る
    this.old = this.now;
    this.ot = 0;
    this.act = n;
    this.at = 0;
    this.flip = flip;
  }
  /** 手の位置（弾を出す所） */
  hand(right, out = new V()) {
    return this.worldP(right ? 'middle_01_r' : 'middle_01_l', _b.set(0, 0, 0), out);
  }
  /** 体を、崩した状態にする。0 で元どおり、1 で見えない */
  fade(k) {
    setU(this.g, 'uDis', k);
    this.blob.visible = this.shown = k < 0.5;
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
      ['pelvis', 0.3],
      ['calf_l', 0.2],
      ['calf_r', 0.2],
      ['lowerarm_l', 0.13],
      ['lowerarm_r', 0.13],
    ]) {
      const t = sphereHit(o, d, this.worldP(k, c.set(0, 0, 0), c), r);
      if (t && (!best || t < best.t)) best = { t, core: -1 };
    }
    return best;
  }
  /** いまの場面の、体の形 */
  stance() {
    const t = this.t,
      tk = this.talk,
      arm = abs(this.v) > 0.3 ? 0.06 : 0;
    // 立ち姿: 爪を軽く開き、胸で息をし、時々首がカクッと傾く
    let p = pose({
      be: 0.09 + 0.025 * sin(t * 1.5),
      tw: 0.07 * sin(t * 0.45),
      si: 0.035 * sin(t * 0.62),
      px: 0.02 * sin(t * 0.62),
      cr: 0.04 + 0.008 * sin(t * 1.5),
      L: [0.36, -0.86, 0.16 + 0.03 * sin(t * 1.5 + 0.4)],
      R: [0.36, -0.86, 0.16 + 0.03 * sin(t * 1.5)],
      hp: 0.0 + arm,
      hy: sin(t * 0.5) * 0.1,
      hr: this.tilt,
      cl: 0.18 + 0.1 * sin(t * 0.9),
    });
    if (tk > 0.3) {
      const q = pose({ ...p, ...TALK[this.gi] });
      q.R = [...q.R];
      q.L = [...q.L];
      q.R[1] += 0.06 * sin(t * 3.4);
      q.L[1] += 0.05 * sin(t * 2.9);
      q.hp += 0.07 * sin(t * 2.7);
      q.hy += 0.08 * sin(t * 1.1);
      q.hr += this.tilt;
      p = q;
    }
    if (this.cast > 0) {
      // 片手を上げて、力をためる
      const q = pose({
        be: -0.1,
        tw: -0.42 * this.side,
        si: 0.08 * this.side,
        cr: 0.08,
        R: [0.5, 0.62 + 0.03 * sin(t * 17), 0.4],
        L: [0.42, -0.35, 0.5],
        hp: -0.05,
        cl: 0.05,
      });
      if (this.side < 0) [q.L, q.R] = [q.R, q.L];
      p = mixP(p, q, clamp(this.cast));
    }
    if (this.up > 0)
      p = mixP(
        p,
        pose({
          be: -0.24,
          hp: -0.18,
          cr: 0,
          R: [0.42, 0.95, 0.12 + 0.03 * sin(t * 21)],
          L: [0.42, 0.95, 0.12 + 0.03 * sin(t * 19)],
          cl: 0,
        }),
        clamp(this.up),
      );
    if (this.bow > 0)
      p = mixP(
        p,
        pose({ be: 0.95, cr: 0.3, hp: -0.35, L: [0.5, -0.8, 0.35], R: [0.62, -0.35, -0.65], tw: -0.3, cl: 0.4 }),
        clamp(this.bow),
      );
    if (this.rush > 0)
      p = mixP(
        p,
        pose({ be: 0.72, cr: 0.14, hp: -0.42, L: [0.55, -0.3, -0.6], R: [0.75, 0.2, -0.45], tw: -0.35, cl: 0 }),
        clamp(this.rush),
      );
    return p;
  }
  update(dt) {
    const r = this.rig,
      t = (this.t += dt),
      z = this.g.position.z;
    this.stag = max(0, this.stag - dt * 1.4);
    const sg = this.stag,
      run = this.rush > 0.4;
    let v = this.z0 === null || !(dt > 0) ? 0 : (z - this.z0) / dt / this.s;
    if (abs(v) > 9) v = 0;
    this.z0 = z;
    let vx = dt > 0 ? (this.x - this.g.position.x) / dt / this.s : 0;
    if (abs(vx) > 6) vx = 0;
    this.vx = lerp(this.vx, vx, min(1, dt * 8));
    this.v = lerp(this.v, v + sign(v || 1) * min(0.6, abs(vx)), min(1, dt * 9));
    // 歩きと走りを、少しずつ切り替える
    const g = this.gait,
      to = run
        ? { S: 2.3, duty: 0.4, lift: 0.26, w: 0.09, arm: 0.35, bob: -1.8 }
        : { S: 1.42, duty: 0.62, lift: 0.11, w: 0.12, arm: 0.2, bob: 1 };
    for (const k in to) g[k] = lerp(g[k], to[k], 1 - Math.exp(-dt * 9));
    g.off = 0.5;
    g.A = smooth(0.03, 0.5, abs(this.v)) * (1 - this.up);
    g.stag = 0.1;
    this.ph += (this.v * dt) / g.S;
    if ((this.gt -= dt) < 0) {
      this.gt = rnd(1.7, 3.0);
      this.gi = (this.gi + 1 + ((Math.random() * (TALK.length - 1)) | 0)) % TALK.length;
    }
    if ((this.nod -= dt) < 0) {
      this.nod = this.tilt ? rnd(1.6, 4) : rnd(0.25, 0.8);
      this.tilt = this.tilt ? 0 : rnd(0.18, 0.42) * sign(rnd(-1, 1));
      this.sp.kick('hr', this.tilt * 14);
    }
    let p = this.stance();
    if (this.act) {
      const C = CLIPS[this.act];
      this.at += dt;
      p = clipAt(C, this.at, this.flip, p);
      if (this.act === 'rage' && this.at > 0.5 && this.at < 1.35) p.hr += 0.12 * sin(t * 34);
      if (this.at > C.end) this.act = null;
    }
    if (this.old) {
      this.ot += dt / 0.14;
      if (this.ot >= 1) this.old = null;
      else p = mixP(this.old, p, smooth(0, 1, this.ot));
    }
    this.now = mixP(p, p, 0);
    this.stiff = this.act ? 1.7 : 1;
    if (sg > 0) {
      p.be -= sg * 0.4;
      p.tw += sg * 0.3 * sin(t * 26);
      p.hr += sg * 0.35 * sin(t * 21);
      p.hp -= sg * 0.3;
      p.cr += sg * 0.1;
      p.L[1] += sg * 0.5;
      p.R[1] += sg * 0.5;
    }
    biped(this, p, g, dt);
    this.tails(dt, p);
    this.root.position.y = -this.lo + this.up * (0.17 + 0.03 * sin(t * 2.1));
    this.g.position.x = this.x;
    r.apply();
    this.g.updateMatrixWorld(true);
    r.solve();
    for (const [i, q] of this.cores.entries()) {
      this.worldP(q.bone, _a.copy(q.off), q.p);
      q.f = max(0, (q.f || 0) - dt * 7);
      q.mesh.material.emissiveIntensity = 3.4 + sin(t * 4 + i) * 1.2 + (1 - q.hp / q.max) * 2.5 + q.f * 12;
      // 壊れた跡: はじめは赤く燃え、すぐに冷えて黒い穴になる
      if (q.hp <= 0) q.cold = (q.cold || 0) + dt;
      this.parts['scar' + i].material.emissiveIntensity =
        0.05 + 0.03 * sin(t * 5 + i * 2) + 1.6 * Math.exp(-(q.cold || 0) * 1.8);
    }
    const e = 5 + sin(t * 9) * 0.8 + this.talk * 3 + this.up * 6;
    this.parts.eyes_glow_l.material.emissiveIntensity = this.parts.eyes_glow_r.material.emissiveIntensity = e;
    for (const [i, q] of this.cores.entries())
      this.lamps[i].set(
        q.p.x,
        q.p.y,
        q.p.z + 0.1,
        q.hp > 0 ? 0.42 + 0.08 * sin(t * 4 + i) + (q.f || 0) * 0.8 : 0.25 * Math.exp(-(q.cold || 0) * 1.8),
      );
    this.haloStep(dt);
    if (this.hard) {
      // 1000回目から: 体の表示が、ときどき裂けてずれる
      this.err = max(0.12, (this.err ?? 0) - dt * 2);
      if (Math.random() < dt * 0.9) this.err = 0.9;
      setU(this.root, 'uErr', this.err);
    }
    this.aura.step(dt);
    this.post(dt);
  }
  /** 上着のすそ。足に押され、動く向きと逆になびく。下の段ほど遅れる */
  tails(dt, p) {
    const S = this.rig.b,
      sp = this.sp,
      t = this.t,
      knee = ['l', 'r'].map(s => [S['calf_' + s].P.x - S['thigh_' + s].P.x, S['calf_' + s].P.z - S['thigh_' + s].P.z]);
    for (let i = 0; i < 8; i++) {
      const [dx, dz] = TAIL[i],
        K = knee[dx > 0 ? 0 : 1],
        push = max(0, K[0] * dx + (K[1] - 0.05) * dz) * 1.5,
        wind = -(this.v * dz + this.vx * dx) * 0.085,
        hang = -p.be * 0.3 * -dz * 0.9,
        a = clamp(push + wind - hang + this.up * 0.22 + 0.025 * sin(t * 1.3 + i * 1.9), -0.12, 0.95),
        b = clamp(wind * 1.1 - push * 0.55 + this.up * 0.1 + 0.05 * sin(t * 2.1 + i * 2.3), -0.5, 0.7);
      [
        [a, 3.2, 0.55],
        [b, 1.9, 0.38],
        [b * 1.2, 1.4, 0.3],
      ].forEach(([q, f, zeta], j) => {
        const k = sp.to(`t${i}${j}`, q, f, zeta, dt);
        this.rig.turn(`tail_${i}_${j}`, -dz * k, 0, dx * k);
      });
    }
  }
  /** 弱点に当たった時、その向きへ体がはじかれる */
  flinch(i) {
    const s = this.sp;
    [
      ['tw', 3.4],
      ['tw', -3.4],
      ['be', 3],
      ['hp', -5],
    ].forEach(([k, v], n) => n === i && s.kick(k, v));
  }
  breakCore(i) {
    const c = this.cores[i];
    c.hp = 0;
    c.mesh.visible = c.shard.visible = false;
    this.parts['scar' + i].visible = this.parts['stub' + i].visible = true;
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
    for (const k of ['mask', 'eyes_glow_l', 'eyes_glow_r', 'eyes_dark_l', 'eyes_dark_r']) this.parts[k].visible = false;
    this.parts.eye.visible = true;
  }
  /** 弱点 list を、前から壊れていた姿にする */
  wounded(list) {
    for (const i of list) {
      this.breakCore(i);
      this.cores[i].cold = 9;
    }
    this.stag = 0;
  }
  /** 4つとも壊された後の姿。思い出す場面で使う */
  beaten() {
    this.wounded([0, 1, 2, 3]);
    this.unmask();
  }
  remove() {
    super.remove();
    this.aura.remove();
    for (const m of this.hr) {
      m.geometry.dispose();
      m.material.dispose();
      m.dispose();
    }
  }
}
Boss.dummy = new THREE.Object3D();
