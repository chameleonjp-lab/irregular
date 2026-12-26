import * as THREE from 'three';
import { firstAttackDelay } from '../config.js';
import { V, sin, cos, PI, min, max, abs, exp, sign, clamp, smooth, lerp, rnd, _a, _q, _e, sphereHit } from './math.js';
import { dress, LOOK, lookOf } from './gore.js';
import { Springs, CLIPS, clipAt, biped, step, pose } from './motion.js';
import { FL, Actor } from './rig.js';
import { setU, H, W } from '../render/world.js';

const _c = new THREE.Quaternion();

/** 現れ方。同じ現れ方は、1周の間に2度使わない（並びは src/story/ten.js の PLAN）
 *  kind 体と攻撃の種類 / at 近づくと動き出す距離 / near 999回目に動き出す距離。姿がよく見える近さ
 *  see 動き出す前から見えている / fast 現れる動きと、近づく動きの速さの倍率 */
export const IN = {
  far: { kind: 'walk', at: 15, near: 15, see: 1 }, // 奥の暗がりから歩いてくる
  burst: { kind: 'run', at: 4.6, near: 3.1 }, // 横の扉から飛び出して、向かいの壁にぶつかる
  corpse: { kind: 'walk', at: 4.3, near: 2.9, see: 1 }, // 床の死体が、棒のように起き上がる
  drop: { kind: 'drop', at: 5.2, near: 3.1 }, // 天井から落ちてくる
  back: { kind: 'walk', at: 7.5, near: 3.7, see: 1 }, // 背を向けて立ち、首だけが真後ろへ回り、後ろ歩きで来る
  rise: { kind: 'rise', at: 5.4, near: 2.9 }, // 床を破って生える
  wall: { kind: 'drop', at: 14, near: 7 }, // 壁に張りついて走ってきて、飛び移る
  hang: { kind: 'walk', at: 5.6, near: 3.1, see: 1 }, // 天井から逆さにぶら下がっている
  through: { kind: 'run', at: 6.2, near: 3.5 }, // 壁が黒くにじみ、そこからゆっくり抜け出る
  dark: { kind: 'walk', at: 12, near: 5.5 }, // 明かりが消えるたびに、近くに立っている
  over: { kind: 'drop', at: 7, near: 4.5, fast: 1.5 }, // 後ろから天井を這って頭の上を越え、前に落ちる
  figure: { kind: 'walk', at: 0, see: 1 }, // 奥に立っているだけ。戦わない
};
/** 怪物。kind: walk 歩く / run 走る / drop 四つんばい / rise 床から。同じ種類でも、歩き方のくせを変える */
export const GAIT = {
  limp: { S: 0.78, duty: 0.64, lift: 0.07, off: 0.43, w: 0.12, arm: 0.16, v: 1.05, bad: 1 },
  shamble: { S: 0.66, duty: 0.66, lift: 0.05, off: 0.5, w: 0.15, arm: 0.1, v: 1.25 },
  stalk: { S: 1.0, duty: 0.6, lift: 0.1, off: 0.5, w: 0.13, arm: 0.22, v: 1.55 },
  sprint: { S: 1.9, duty: 0.38, lift: 0.24, off: 0.5, w: 0.08, arm: 0.75, v: 3.5, run: 1 },
  reach: { S: 1.7, duty: 0.4, lift: 0.2, off: 0.47, w: 0.1, arm: 0.22, v: 3.2, run: 1 },
};
export const STY = {
  limp: t => ({
    be: 0.22 + 0.05 * sin(t * 0.9),
    si: 0.16,
    tw: -0.12,
    cr: 0.05,
    L: [0.2, -0.95, 0.05],
    R: [0.28, -0.62, 0.52],
    hr: 0.28,
    cl: 0.7,
  }),
  shamble: t => ({
    be: 0.3,
    si: 0.07 * sin(t * 1.3),
    cr: 0.06,
    L: [0.18, -0.18, 0.82 + 0.05 * sin(t * 2.1)],
    R: [0.22, -0.34, 0.74 + 0.05 * sin(t * 1.7)],
    hr: -0.22,
    hp: 0.08,
    cl: 0.3,
  }),
  stalk: t => ({
    be: 0.62,
    cr: 0.17,
    tw: 0.08 * sin(t * 0.8),
    L: [0.34, -0.86, 0.34],
    R: [0.34, -0.86, 0.34],
    hp: -0.1,
    hr: 0.12 * sin(t * 0.7),
    cl: 0.75,
  }),
  sprint: t => ({ be: 0.48, cr: 0.06, L: [0.34, -0.52, 0.3], R: [0.34, -0.52, 0.3], hp: -0.12, cl: 0.4 }),
  reach: t => ({
    be: 0.4,
    cr: 0.07,
    L: [0.24, 0.04, 0.92],
    R: [0.3, -0.12, 0.86],
    hp: -0.2,
    hr: 0.15 * sin(t * 6),
    cl: 0.05,
  }),
};
// 攻撃は、種類ごとに3つ。reach の距離から踏み込む
export const ATK = {
    walk: ['combo', 'slam', 'grab'],
    run: ['tackle', 'slash', 'bite'],
    drop: ['pounce', 'swat', 'cling'],
    rise: ['strike', 'pound', 'sweep'],
  },
  REACH = { walk: 2.5, run: 2.9, drop: 2.8, rise: 2.05 };
export const CRE = {
  pounce: { hit: 0.66, end: 1.35, near: 0.95, mark: 'claw' },
  swat: { hit: 0.36, hit2: 0.74, end: 1.12, near: 1.42, mark: 'claw' },
  cling: { hit: 1.32, end: 1.85, near: 0.8, hold: [0.64, 1.32], mark: 'bite' },
  strike: { hit: 0.56, end: 1.2, mark: 'bite' },
  pound: { hit: 0.62, end: 1.3, mark: 'blow' },
  sweep: { hit: 0.52, end: 1.15, mark: 'claw' },
};
/** 当たる直前に、カメラの目の前まで顔を寄せる。d は当たる瞬間の顔までの距離、その後 face() まで詰める */
const LUNGE = 0.2, // 当たる何秒前に飛びかかるか
  FAR = { claw: 0.5, blow: 0.42, bite: 0.13 },
  STAY = 0.3; // 当たった後、顔を画面に押しつけている秒数
const face = w => (w.vw < w.vh ? 0.115 : 0.08);
export const pick = l => l[(Math.random() * l.length) | 0],
  key = (t, ...k) => {
    for (let i = k.length - 1; i >= 0; i--)
      if (t >= k[i][0]) {
        const b = k[i + 1];
        return b ? lerp(k[i][1], b[1], smooth(k[i][0], b[0], t)) : k[i][1];
      }
    return k[0][1];
  };
/** 現れ方ごとの動き。戻り値は、足を動かす速さ */
const land = (m, G) => {
  m.st = 'land';
  m.tm = 0;
  G?.thud();
  m.sp.kick('hy', -3);
};
const ENTER = {
  corpse(m, pl, G) {
    // 首だけが動く → ひざも手も使わず、棒のように起き上がる
    const k = m.tm;
    if (k > 0.42 && !m.beat) {
      m.beat = 1;
      G?.snd.play('crack', 1);
      G?.snd.play('sting', 0.6);
    }
    m.lie = 1 - smooth(0.42, 0.86, k) + 0.09 * sin(clamp((k - 0.86) / 0.3) * PI) * -1;
    if (k > 1.25) {
      m.lie = 0;
      m.fit = 1;
      m.st = 'go';
    }
  },
  back(m, pl, G) {
    // 首が3回に分けて、真後ろまで回る
    const k = m.tm,
      a = [0.35, 0.72, 1.02];
    if (m.beat < 3 && k > a[m.beat]) {
      m.beat++;
      G?.snd.play('crack', 1, { rate: 1.05 - m.beat * 0.08 });
      if (m.beat === 3) G?.snd.play('sting', 0.6, { rate: 1.1 });
    }
    m.neck = PI * [0, 0.34, 0.66, 1][m.beat];
    if (k > 1.5) {
      m.st = 'go';
      m.mood = 'dash';
      m.mt = 1.4;
      G?.snd.play('scream', 0.6, { rate: 0.8 });
    }
  },
  hang(m, pl, G) {
    const k = m.tm,
      P = m.g.position,
      f = clamp((k - 0.62) / 0.42);
    if (!m.beat) {
      m.beat = 1;
      G?.snd.play('scream', 0.75, { rate: 1.15 });
    }
    m.flipZ = 1 - smooth(0, 1, f);
    P.y = lerp(H - 1.86, 0, f * f);
    if (f >= 1) {
      m.flipZ = 0;
      land(m, G);
      m.sp.kick('cr', 3);
    }
  },
  through(m, pl, G) {
    const k = m.tm,
      P = m.g.position;
    m.hole.scale.setScalar(max(0.001, smooth(0, 0.9, k) * (1 - smooth(2.2, 3.0, k))));
    P.x = m.sx * (lerp(2.05, 1.12, smooth(0.25, 1.55, k)) + 0.02 * sin(k * 21) - smooth(1.7, 2.1, k) * 0.72);
    m.yaw = ((-m.sx * PI) / 2) * (1 - smooth(1.75, 2.25, k));
    if (k > 1.65 && !m.beat) {
      m.beat = 1;
      G?.snd.play('wet', 1, { rate: 1.3 });
      G?.snd.play('scream', 0.6, { rate: 0.9 });
    }
    if (k > 2.25) {
      m.st = 'go';
      m.fit = 1;
    }
    return k > 1.65 ? 1.2 : 0.35;
  },
  dark(m, pl, G, dt, D) {
    // 真っ暗になるたびに、近くへ移っている
    const k = m.tm,
      B = [
        [0, 0.6, m.veil ? 5.2 : 10.2],
        [1.35, 0.5, m.veil ? 3.7 : 6.4],
        [2.5, 0.75, m.veil ? 2.3 : 3.1],
      ],
      i = B.findLastIndex(b => k >= b[0]);
    if (k < B[i][0] + B[i][1]) {
      G?.black?.();
      if (m.beat <= i) {
        m.beat = i + 1;
        G?.snd.play('off', 0.5, { rate: 0.75 + i * 0.1 });
      }
      if (k > B[i][0] + 0.16) m.g.position.z = -(pl.s + B[i][2]);
    }
    m.g.visible = k > 0.3;
    if (i === 2 && k > 3.25 && !m.sting) {
      m.sting = 1;
      m.beat = 4;
      G?.snd.play('sting', 1);
      G?.snd.play('scream', 0.7, { rate: 0.9 });
      m.fit = 1;
    }
    if (k > 3.7) {
      m.st = 'go';
      m.cool = 0.3;
    }
  },
  wall(m, pl, G, dt, D) {
    const P = m.g.position;
    if (!m.leap) {
      m.roll = (m.sx * PI) / 2;
      m.burst = (m.burst ?? 0.5) - dt;
      if (m.burst < 0) {
        m.run = !m.run;
        m.burst = m.run ? rnd(0.5, 0.9) : rnd(0.12, 0.3);
        if (m.run) G?.snd.play('skit' + ((Math.random() * 2) | 0), 0.8, { pan: m.sx * 0.7 });
      }
      const v = m.stun > 0 ? 0 : m.run ? 6.2 : 0;
      P.z += v * dt;
      P.y = 1.3 + 0.35 * sin(P.z * 0.8);
      if (D < 3.9) {
        m.leap = m.tm;
        m.y1 = P.y;
        G?.snd.play('scream', 0.7, { rate: 1.2 });
      }
      return v * 0.8;
    }
    const f = clamp((m.tm - m.leap) / 0.5);
    P.x = lerp(m.sx * (W / 2), 0, smooth(0, 1, f));
    P.y = lerp(m.y1, 0, f * f) + sin(f * PI) * 0.18;
    m.roll = ((m.sx * PI) / 2) * (1 - smooth(0.1, 0.9, f));
    if (f >= 1) {
      m.roll = 0;
      land(m, G);
    }
  },
  over(m, pl, G, dt) {
    const k = m.tm,
      P = m.g.position,
      f = clamp((k - 2.5) / 0.42),
      e = smooth(0.1, 1.9, k);
    P.z = -(pl.s + lerp(-1.6, m.veil ? 2.7 : 3.5, e));
    P.x = 0.12 * sin(k * 5);
    m.roll = PI * (1 - smooth(0, 0.8, f));
    m.yaw = PI * (1 - smooth(0, 0.8, f));
    P.y = lerp(H, 0, f * f);
    if (k > 0.5 && m.beat < 1) {
      m.beat = 1;
      G?.snd.play('skit1', 1, { rate: 0.85 });
    }
    if (k > 1.95 && m.beat < 2) {
      m.beat = 2;
      G?.snd.play('crack', 1);
    }
    // 天井に張りついたまま、首だけがこちらへ回る
    m.neck = PI * smooth(1.95, 2.2, k) * (1 - smooth(0, 0.8, f));
    if (f >= 1) {
      m.neck = m.roll = m.yaw = 0;
      G?.snd.play('scream', 0.7, { rate: 0.8 });
      land(m, G);
    }
    return k < 1.9 ? 3.2 : 0;
  },
};
export class Mob extends Actor {
  constructor(w, kind, x, z, o = {}) {
    const how = o.in || { walk: 'far', run: 'burst' }[kind] || kind,
      look = lookOf(o.look || how, o.worse);
    super(w, w.gltf[{ walk: 'worker', run: 'worker', drop: 'crawler', rise: 'riser' }[kind]], 0xff3b2a, {
      gore: 1 + Object.keys(LOOK).indexOf(o.look || how),
      rot: look.rot,
      tone: look.tone,
      wet: look.wet,
    });
    this.hard = o.worse ? 1 : 0; // 1000回目から。攻撃の間が短く、近づくのも速い
    this.easy = o.easy ? 1 : 0; // 999回目の1体目。撃ち方を覚える間、襲うまでの間を長くする
    this.in = how;
    this.see = !!IN[how].see;
    this.at = o.near ? IN[how].near : IN[how].at;
    this.veil = o.near ? this.at + 1.3 : 0; // 999回目は、近づくまで暗がりに隠れていて、撃てない
    this.look = look;
    this.live = dress(this, look);
    this.g.scale.setScalar(look.tall || 1);
    this.odd = look.odd;
    this.roll = 0;
    this.neck = 0; // 首が後ろへ回っている角度
    this.snapT = 0;
    this.snap = [0, 0, 0];
    this.fit = 0; // けいれんの強さ
    this.kind = kind;
    this.x = x;
    this.z = z;
    this.st = 'wait';
    this.tm = 0;
    this.sx = o.side || 0;
    this.cool = rnd(0.05, 0.35) * (1 - this.hard * 0.7);
    this.ph = rnd(0, 1);
    this.stun = 0;
    this.yaw = this.sx ? (-this.sx * PI) / 2 : 0;
    this.head = new V();
    this.twitch = 0;
    this.pain = 0;
    this.tilt = rnd(-0.25, 0.25);
    this.sty = o.sty || (kind === 'run' ? pick(['sprint', 'reach']) : pick(['limp', 'shamble', 'stalk']));
    this.sp = new Springs();
    this.v = 0;
    this.mood = 'go';
    this.mt = rnd(1.2, 3);
    this.flip = Math.random() < 0.5;
    this.last = '';
    this.maul = null; // この攻撃で、画面いっぱいに迫るか
    this.lunge = 0;
    this.push = new V(); // 迫るために、体をずらしている量
    this.limpT = 0;
    this.aimX = x;
    this.blows = 0; // 襲った回数
    this.fast = IN[how]?.fast || 1;
    this.how = pick(['back', 'crumple', 'front']);
    this.hp = 3;
    this.rage = 0;
    this.bag = [];
    this.still = o.still;
    if (how === 'through') this.g.position.set(this.sx * 2.3, 0, z);
    else if (how === 'wall') this.g.position.set(this.sx * (W / 2 - 0.02), 1.3, z);
    else if (how === 'over') this.g.position.set(x, H, z);
    else if (kind === 'run') this.g.position.set(this.sx * 1.95, 0, z);
    else if (kind === 'drop') this.g.position.set(x, H + 0.4, z);
    else this.g.position.set(x, 0, z);
    if (kind === 'rise') {
      this.hole = new THREE.Group();
      const c = new THREE.Mesh(
        new THREE.CircleGeometry(0.62, 24).rotateX(-PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x010101 }),
      );
      c.position.y = 0.008;
      this.hole.add(c);
      const dm = new THREE.MeshStandardMaterial({ color: 0x4a504c, roughness: 0.8 });
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * 2 * PI + rnd(-0.1, 0.1),
          s = rnd(0.06, 0.2),
          b = new THREE.Mesh(new THREE.TetrahedronGeometry(s), dm);
        b.scale.y = 0.5;
        b.position.set(cos(a) * rnd(0.52, 0.74), 0.02, sin(a) * rnd(0.52, 0.74));
        b.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6));
        this.hole.add(b);
      }
      this.hole.position.set(x, 0, z);
      this.hole.visible = false;
      w.scene.add(this.hole);
      this.g.position.y = -1.9;
    }
    if (how === 'through') {
      // 壁のにじみ
      this.hole = new THREE.Group();
      const c = new THREE.Mesh(
        new THREE.CircleGeometry(0.62, 28),
        new THREE.MeshBasicMaterial({ color: 0x020101, polygonOffset: true, polygonOffsetFactor: -3 }),
      );
      const p = c.geometry.attributes.position;
      for (let i = 1; i < p.count; i++) p.setXY(i, p.getX(i) * rnd(0.72, 1.12), p.getY(i) * rnd(1.35, 1.95));
      this.hole.add(c);
      this.hole.position.set(this.sx * (W / 2 - 0.012), 1.05, z);
      this.hole.rotation.y = (-this.sx * PI) / 2;
      this.hole.visible = false;
      w.scene.add(this.hole);
    }
    if (how === 'back') {
      this.yaw = PI;
      this.rev = 1;
    }
    if (how === 'over') this.yaw = PI;
    if (how === 'corpse') this.lie = 1;
    if (how === 'hang') {
      this.flipZ = 1;
      this.g.position.y = H - 1.86;
    }
    this.g.visible = this.see;
    this.blob.scale.setScalar(kind === 'drop' ? 1.7 : 1.1);
    this.update(0, { s: -999, t: 0 }, null);
  }
  trigger(snd) {
    if (this.st !== 'wait') return;
    this.st = 'enter';
    this.tm = 0;
    this.g.visible = true;
    if (this.hole) this.hole.visible = true;
    this.beat = 0;
    const p = this.sx * 0.5,
      v = this.in;
    if (v === 'drop') snd?.play('creak', 0.9);
    if (v === 'burst' || v === 'rise') snd?.play('burst', 0.9, { pan: p });
    if (v === 'burst' || v === 'rise' || v === 'drop') snd?.play('scream', 0.55, { rate: rnd(0.85, 1.2), pan: p });
    if (v === 'far') snd?.play('growl0', 0.7);
    if (v === 'through') snd?.play('wet', 0.9, { pan: p });
    if (v === 'corpse') snd?.play('breathe', 0.7);
    if (v === 'over') snd?.play('skit0', 0.6, { rate: 0.8 });
    if (v === 'wall') snd?.play('skit1', 0.5, { pan: p });
  }
  /** 撃てる相手か。動き出す前でも、見えていて近ければ撃てる */
  target(s) {
    if (this.dead || this.in === 'figure') return false;
    return this.st !== 'wait' || (this.see && -this.z - s < (this.veil || this.at + 5));
  }
  get alive() {
    return !this.dead;
  }
  get active() {
    return this.st !== 'wait' && !this.dead;
  }
  hit(o, d, touch) {
    // 弾の線との当たり: 頭、胸、そのほかの体の順に見る
    if (this.dead || (this.st === 'wait' && !(this.see && this.g.visible))) return null;
    const hr = touch ? 0.185 : 0.155,
      th = sphereHit(o, d, this.head, hr);
    let tb = 0,
      part = '';
    const c = new V();
    for (const [k, y, r] of [
      ['spine_02', 0, 0.19],
      ['pelvis', 0, 0.19],
      ['calf_l', 0, 0.13],
      ['calf_r', 0, 0.13],
      ['thigh_l', -0.2, 0.15],
      ['thigh_r', -0.2, 0.15],
      ['lowerarm_l', 0, 0.1],
      ['lowerarm_r', 0, 0.1],
    ]) {
      if (this.kind === 'rise' && /calf|thigh/.test(k)) continue;
      const t = sphereHit(o, d, this.worldP(k, c.set(0, y, 0), c), r);
      if (t && (!tb || t < tb)) {
        tb = t;
        part = k;
      }
    }
    if (th && (!tb || th < tb + 0.14)) return { t: th, head: true };
    // 胸の前に構えた腕では、胸への弾を止めない
    const c1 = sphereHit(o, d, this.worldP('spine_03', c.set(0, 0.02, 0), c), touch ? 0.23 : 0.21),
      c2 = sphereHit(o, d, this.worldP('neck_01', c.set(0, 0.05, 0), c), 0.1),
      tc = c1 && c2 ? Math.min(c1, c2) : c1 || c2;
    if (tc && (!tb || tc < tb + 0.45)) return { t: tc, head: false, chest: true, part: 'spine_03' };
    return tb ? { t: tb, head: false, part } : null;
  }
  /** 胸に当たった。2発目ごとに、頭1発と同じ扱いにする */
  chest() {
    this.half = !this.half;
    return !this.half;
  }
  /** 当たった場所で、よろけ方を変える。head は、頭1発ぶんの傷になったか（胸の2発目も含む） */
  hurt(head, part = '') {
    const s = this.sp,
      m = /_l$/.test(part) ? 1 : -1;
    this.flash = 1;
    if (this.st === 'wait') this.trigger(this.snd); // 動き出す前に撃たれた
    if (head && --this.hp > 0) {
      this.stun = 0.36;
      this.pain = 1.4;
      this.broke = true;
      this.rage = 3 - this.hp;
      const d = Math.random() < 0.5 ? 1 : -1;
      s.kick('hp', part ? 6 : -13);
      s.kick('hr', d * (part ? 4 : 9));
      s.kick('be', part ? -9 : -5.5);
      s.kick('tw', d * 5);
      s.kick('nz', -7);
      s.kick('nx', d * 6);
      s.kick('nu', 5);
      s.kick('pz', -2.2);
      this.back = 0.34;
      this.rc = part ? 0 : 1;
      this.rd = d;
      return;
    }
    if (head) {
      this.dead = 0.0001;
      this.st = 'dead';
      this.y0 = this.g.position.y - this.push.y;
      s.kick('hp', part ? -6 : -16);
      s.kick('be', part ? -9 : -5);
      s.kick('cr', 1.2);
      for (const k of ['l', 'r']) {
        s.kick(k + 'y', rnd(3, 8));
        s.kick(k + 'z', rnd(1, 5));
      }
      return;
    }
    this.stun = max(this.stun, 0.14);
    this.pain = 1;
    if (/arm/.test(part)) {
      s.kick('tw', m * -7);
      s.kick((m > 0 ? 'l' : 'r') + 'z', -11);
      s.kick((m > 0 ? 'l' : 'r') + 'x', 4);
    } else if (/calf|thigh/.test(part)) {
      s.kick('cr', 2.2);
      s.kick('si', m * 4);
      this.limpT = 1.4;
      s.kick('be', 3);
    } else {
      s.kick('be', -6.5);
      s.kick('tw', rnd(-4, 4));
      s.kick('hp', 7);
      s.kick('pz', -1.6);
    }
    s.kick('hr', rnd(-7, 7));
  }
  canAttack(pl) {
    if (this.cool > 0 || this.stun > 0 || (pl.t && pl.t <= (pl.atkAt || 0)) || pl.inv > 0.5) return false;
    if (this.blows) return true;
    // 登場・接近・操作説明が終わり、本来なら襲える時点から数える。敵の速度倍率はかけない。
    this.firstAttackAt ??= pl.t + firstAttackDelay(pl.mode);
    return pl.t + 1e-9 >= this.firstAttackAt;
  }
  update(dt, pl, G) {
    const r = this.rig,
      S = r.b,
      P = this.g.position;
    P.sub(this.push);
    this.push.set(0, 0, 0);
    const real = dt;
    if (this.st === 'enter' || this.st === 'land' || this.st === 'go') dt *= this.fast;
    this.t += dt;
    this.tm += dt;
    this.snd = G?.snd || this.snd;
    const t = this.t,
      D = abs(P.z + pl.s),
      kind = this.kind;
    this.ps = pl.s;
    this.cool -= real;
    if (this.halt) this.cool = max(this.cool, 0.5); // 解説の間は、少し離れた所でにらんで待つ
    this.stun -= real;
    if (this.veil && this.st === 'go' && !this.eyed) {
      this.eyed = 1;
      this.cool = max(this.cool, this.easy ? 3.2 : this.hard ? 0.12 : 0.32); // 目の前で、ひと呼吸にらんでから襲う
    }
    if (this.veil && this.see && this.st === 'wait') this.g.visible = D < this.veil;
    this.limpT -= dt;
    this.pain = max(0, this.pain - dt * 3.2);
    this.rc = max(0, (this.rc || 0) - dt * 2.6);
    const rc = this.rc > 0 ? smooth(0, 0.75, this.rc) : 0,
      rd = this.rd || 1;
    if (Math.random() < dt * 1.6) this.twitch = rnd(0.4, 1);
    this.twitch = max(0, this.twitch - dt * 5);
    const bi = kind === 'walk' || kind === 'run',
      g = bi ? { ...GAIT[this.sty] } : null;
    let want = 0,
      sway = 0,
      stop = 0.9,
      C = null,
      at = 0;
    if (this.st === 'enter') {
      if (ENTER[this.in]) want = ENTER[this.in](this, pl, G, dt, D) ?? 0;
      else if (kind === 'run') {
        // 飛び出す → 向かいの壁にぶつかる → 押し返して走り出す
        const a = 0.4,
          k = clamp(this.tm / a);
        P.x = lerp(this.sx * 1.95, -this.sx * 0.66, k * (1.6 - 0.6 * k));
        this.yaw = ((-this.sx * PI) / 2) * (1 - smooth(0.3, 0.74, this.tm));
        if (k >= 1 && !this.wall) {
          this.wall = 1;
          G?.thud();
          this.sp.kick('si', this.sx * -7);
          this.sp.kick('be', 5);
          this.sp.kick('cr', 1.6);
        }
        if (k < 1) want = 4.2;
        else {
          want = 0.4;
          P.x = lerp(P.x, 0, dt * 1.5);
        }
        if (this.tm > 0.8) this.st = 'go';
      } else if (kind === 'drop') {
        // 天井から上半身を垂らし、体を返して落ちる
        const f = this.tm - 0.42;
        P.y = f < 0 ? H + 0.4 - 0.3 * smooth(0, 0.35, this.tm) : max(0, H + 0.1 - 7.5 * f * f);
        if (P.y <= 0) {
          this.st = 'land';
          this.tm = 0;
          G?.thud();
          this.sp.kick('hy', -3);
        }
      } else if (kind === 'rise') {
        // 両手で床のふちをつかみ、2回に分けて体を引き上げる
        P.y = key(this.tm, [0, -1.9], [0.24, -0.98], [0.52, -1.0], [0.76, -0.42], [0.92, -0.5], [1.22, 0]);
        for (const [i, q] of [0.22, 0.76].entries())
          if (this.tm > q && (this.beat || 0) <= i) {
            this.beat = i + 1;
            i ? G?.snd.play('growl2', 0.7, { rate: 1.2 }) : G?.thud();
          }
        if (this.tm > 1.25) this.st = 'go';
      } else this.st = 'go';
    } else if (this.st === 'land') {
      if (this.tm > 0.62) this.st = 'go';
    } else if (this.st === 'go' && !this.still) {
      const reach = this.halt ? 2.7 : REACH[kind];
      this.mt -= dt;
      if (D > reach) {
        if (bi) {
          want = g.v;
          if (this.mt < 0) {
            if (this.mood === 'go' && D > 3.4 && kind === 'walk') {
              this.mood = pick(['stop', 'dash', 'jerk']);
              this.mt = { stop: rnd(0.5, 0.9), dash: rnd(0.7, 1.2), jerk: rnd(0.6, 0.9) }[this.mood];
              if (this.mood === 'dash') G?.snd.play('growl' + ((Math.random() * 3) | 0), 0.5, { rate: 1.1 });
            } else {
              this.mood = 'go';
              this.mt = rnd(1.4, 3.2);
            }
          }
          if (this.mood === 'stop') want = 0;
          if (this.mood === 'jerk') {
            want = 0;
            this.twitch = 1;
          }
          if (this.mood === 'dash') want = g.v * 1.9;
          if (D > 12 && kind === 'walk') want = max(want, 1.3);
          if (this.limpT > 0) want *= 0.55;
          P.x = this.blows ? lerp(P.x, 0, min(1, dt * 5)) : lerp(P.x, sin(t * 0.7 + this.tilt * 9) * 0.3, dt * 1.2);
        } else if (kind === 'drop') {
          // 止まる → 一気に走る、をくり返す
          if (this.mt < 0) {
            this.mood = this.mood === 'go' ? 'stop' : 'go';
            this.mt = this.mood === 'go' ? rnd(0.45, 1.0) : rnd(0.12, 0.34);
            if (this.mood === 'go') {
              this.aimX = this.blows ? 0 : rnd(-0.55, 0.55);
              G?.snd.play('skit' + ((Math.random() * 2) | 0), 0.8, { pan: P.x });
            } else this.twitch = 1;
          }
          want = this.mood === 'go' ? 3.9 : 0;
          const x0 = P.x;
          P.x = lerp(P.x, this.aimX, dt * (this.mood === 'go' ? 3 : 0.3));
          this.yaw = lerp(this.yaw, clamp(((P.x - x0) / (dt + 1e-6)) * 0.35, -0.5, 0.5), dt * 8);
        }
      } else if (this.blows && kind !== 'rise' && abs(P.x) > 0.1) {
        // 1撃目は横からでも襲う。その後は、正面へ回り込んでから襲う
        if (this.stun <= 0) {
          P.x -= sign(P.x) * min(abs(P.x), dt * 2.4);
          want = 1.4;
        }
      } else if (this.canAttack(pl)) {
        if (pl.t) pl.atkAt = pl.t + (this.hard ? 0.28 : 0.55);
        if (!this.bag.length) this.bag = [...ATK[kind]].sort(() => Math.random() - 0.5);
        this.act = this.bag.pop();
        this.blows++;
        this.broke = false;
        this.st = 'atk';
        this.tm = 0;
        this.done = this.done2 = this.sw = this.got = 0;
        this.maul = null;
        this.flip = !this.flip;
        this.p0 = P.z;
        G?.snd.play('growl' + ((Math.random() * 3) | 0), 0.9, { rate: rnd(1.05, 1.35) });
        if (Math.random() < 0.6) G?.snd.play('scream', 0.5, { rate: rnd(1.1, 1.4), pan: P.x });
      } else if (this.firstAttackAt > pl.t && this.stun <= 0) {
        // 初撃まで左右に体重を移しながらにじり寄る。床の怪物は穴から動かず上体を振る。
        sway = sin((this.firstAttackAt - pl.t) * PI) * (this.flip ? 1 : -1);
        if (kind !== 'rise') {
          stop = 1.8;
          P.x = lerp(P.x, 0.22 * sway, 1 - exp(-real * 3));
          want = 0.22 / this.fast;
        }
      }
    }
    if (this.stun > 0) want = 0;
    else want *= (1 + this.rage * 0.18) * (1 + this.hard * 0.25);
    if (this.back > 0) {
      const q = min(this.back, dt * 1.9);
      this.back -= q;
      if (kind !== 'rise') P.z -= q;
    }
    if (this.st === 'atk') {
      C = CLIPS[this.act] || CRE[this.act];
      this.tm += dt * (this.hard ? 0.28 : this.easy ? -0.12 : 0.1); // 1000回目からは、攻撃そのものも速い
      at = this.tm;
      if (this.broke) {
        this.st = 'go';
        this.cool = this.easy ? rnd(1.3, 1.7) : rnd(0.25, 0.5) * (1 - this.hard * 0.5);
        this.broke = false;
        C = null;
        if (kind === 'drop' && P.y > 0) {
          this.st = 'land';
          this.tm = 0.1;
          P.y = 0;
        }
      } // 頭に当たると、攻撃が止まる
      else {
        if (C.near) {
          const h = C.hold ? C.hold[0] : C.hit,
            k = smooth(h - 0.3, h, at) * (1 - smooth(C.hit + 0.16, C.end, at));
          P.z = -(pl.s + lerp(max(-this.p0 - pl.s, 1.45), C.near, k));
        }
        if (!this.sw && at > (C.hold ? C.hold[0] : C.hit) - 0.14) {
          this.sw = 1;
          G?.snd.play('swipe' + (/slam|pound|tackle|pounce/.test(this.act) ? 1 : 0), 0.9);
        }
        if (C.hold && at > C.hold[0] && at < C.hold[1]) {
          if (!this.got) {
            this.got = 1;
            G?.caught?.(this);
          }
          G?.held?.(this, dt);
        }
        if (!this.done && at > C.hit) {
          this.done = 1;
          if (D < 3.1) G?.damage(1, P.x, C.mark, this.flip);
          if (/slam|pound/.test(this.act)) G?.thud();
        }
        if (C.hit2) {
          if (this.sw === 1 && at > C.hit2 - 0.14) {
            this.sw = 2;
            G?.snd.play('swipe0', 0.9, { rate: 1.12 });
          }
          if (!this.done2 && at > C.hit2) {
            this.done2 = 1;
            if (D < 3.1) G?.damage(1, P.x, C.mark, !this.flip);
          }
        }
        if (this.done && kind !== 'rise') P.x = lerp(P.x, 0, min(1, dt * 7)); // 1撃目が当たったら、真ん中へ
        this.rush(C, at, pl, D);
        if (at > C.end) {
          this.st = 'go';
          this.cool = this.easy ? rnd(1.6, 2.1) : (rnd(0.12, 0.45) / (1 + this.rage * 0.4)) * (1 - this.hard * 0.75);
          P.z = min(P.z, -(pl.s + 1.4));
        }
      }
    }
    if (this.st !== 'atk' || !this.maul) this.lunge = max(0, this.lunge - dt * 7);
    this.v = lerp(this.v, want, min(1, dt * (want > this.v ? 5 : 7)));
    if (this.st === 'go') P.z += min(this.v * dt, max(0, D - stop));
    if (this.rev && this.st !== 'wait' && (D < 3.3 || this.dead || this.st === 'atk')) {
      // 目の前まで来たら、首はこちらを見たまま、体だけがぐるりと向き直る
      this.yaw = max(0, this.yaw - dt * 13);
      this.neck = this.yaw;
      if (!this.yaw) this.rev = 0;
      if (this.st === 'go') this.cool = max(this.cool, 0.2);
    }
    this.quirk(dt, t, G);
    const j = a => (Math.random() - 0.5) * a * (this.twitch + this.pain * 0.6),
      dead = this.dead ? this.dead + dt : 0;
    if (bi) {
      this.ph += ((this.v * dt) / g.S) * (this.rev ? -1 : 1);
      g.A = smooth(0.02, 0.45, this.v);
      g.S *= lerp(0.8, 1, g.A);
      if (this.limpT > 0) g.bad = 1;
      g.stag = 0.1;
      let p = pose(STY[this.sty](t));
      p.hy = clamp(-P.x * 0.3, -0.3, 0.3) + j(1.1);
      p.hp += j(0.8);
      p.hr += j(1);
      if (this.mood === 'stop' && this.v < 0.3) {
        p.hr += 0.5;
        p.hp += 0.15 * sin(t * 9);
        p.tw += 0.2 * sin(t * 1.4);
      }
      if (this.mood === 'jerk' && this.v < 0.4) {
        p.si += 0.35 * sin(t * 23);
        p.tw += 0.4 * sin(t * 17);
        p.L[1] += 0.4 * sin(t * 19);
        p.R[1] += 0.4 * sin(t * 21);
        p.hr += 0.5 * sin(t * 27);
      }
      this.wild(p, t);
      if (this.st === 'enter' && this.in === 'burst' && this.tm < 0.42)
        p = pose({ be: 0.55, L: [0.5, 0.05, 0.8], R: [0.5, 0.15, 0.8], hy: 0, cr: 0.1, cl: 0 });
      if (C && at) p = clipAt(C, at, this.flip, p);
      this.stiff = C ? 1.7 : 1;
      this.limp = 0;
      this.lay = 0;
      if (rc && !dead) {
        p.hp -= 1.15 * rc;
        p.be -= 0.62 * rc;
        p.hr += rd * 0.55 * rc;
        p.tw += rd * 0.55 * rc;
        p.pz -= 0.16 * rc;
        p.L[1] += 0.5 * rc;
        p.R[1] += 0.4 * rc;
        p.L[0] += 0.3 * rc;
        p.R[0] += 0.3 * rc;
      }
      if (dead) {
        // 倒れ方: 後ろへ / ひざから崩れる / 前へ
        const k = dead,
          a = this.how;
        this.limp = smooth(0.05, 0.4, k);
        this.stiff = 0.8;
        g.A *= 1 - this.limp;
        p = pose({
          be: a === 'back' ? -0.15 : a === 'front' ? 0.55 : 0.75,
          cr: a === 'back' ? 0.05 : lerp(0.05, 0.52, smooth(0.0, 0.42, k)),
          si: a === 'crumple' ? 0.35 : 0,
          L: [0.35, a === 'back' ? 0.3 : -0.5, a === 'front' ? 0.5 : 0.1],
          R: [0.45, a === 'back' ? 0.1 : -0.7, 0.1],
          hp: a === 'back' ? -0.7 : 0.8,
          cl: 0.5,
        });
        const f = a === 'back' ? clamp((k - 0.06) / 0.62) ** 2.3 : clamp((k - 0.3) / 0.48) ** 2.2,
          end = a === 'back' ? -1.42 : a === 'front' ? 0.95 : 0.55,
          b = k > (a === 'back' ? 0.68 : 0.78) ? sin((k - 0.68) * 22) * 0.05 * exp(-(k - 0.68) * 9) : 0;
        this.root.rotation.set(end * f - b * sign(end), 0, a === 'crumple' ? f * 0.75 : 0);
        if (f >= 1 && !this.thump) {
          this.thump = 1;
          G?.snd.play('fall', 0.9, { pan: P.x });
        }
      }
      biped(this, p, g, dt);
      this.root.position.set(0, -this.lo, 0);
      if (!dead) this.root.rotation.set(-1.44 * (this.lie || 0), 0, PI * (this.flipZ || 0));
      if (this.lie && !dead) {
        _a.set(0, this.lo, 0).applyEuler(this.root.rotation);
        this.root.position.copy(_a).multiplyScalar(-1);
        this.root.position.y += 0.13 * this.lie;
      }
      if (this.flipZ && !dead) {
        // 体の真ん中を軸に、逆さから起き直る
        _a.set(0, this.lo + 0.92, 0).applyEuler(this.root.rotation);
        this.root.position.set(-_a.x, 0.92 - _a.y, -_a.z);
      }
      if (dead) {
        _a.set(0, this.lo, 0).applyEuler(this.root.rotation);
        this.root.position.copy(_a).multiplyScalar(-1);
        this.root.position.y += (this.how === 'back' ? 0.13 : 0.05) * smooth(0.3, 0.7, dead);
      } // 足元を軸に倒す
    } else if (kind === 'drop') this.crawl(dt, C ? this.act : '', at, j, dead, D, G);
    else this.riser(dt, C ? this.act : '', at, j, dead, G, sway);
    this.g.rotation.set(0, this.yaw + (bi && !this.rev ? clamp(P.x * -0.25, -0.3, 0.3) : 0), this.roll);
    if (this.lunge) this.stare(pl, C, at);
    r.apply();
    this.g.updateMatrixWorld(true);
    r.solve();
    this.headAt(this.head);
    if (this.lunge) this.press(pl, C, at);
    this.live(t, this.fit + this.pain + (this.st === 'atk' ? 0.6 : 0));
    if (this.g.visible && !this.dead && (this.drip = (this.drip ?? 0) - dt) < 0) {
      this.drip = rnd(0.12, 0.5);
      G?.bleed?.(this.worldP(pick(['head', 'spine_01', 'hand_l', 'hand_r']), _a.set(0, -0.05, 0.05), new V()), 1);
    }
    if (this.dead) {
      this.dead += dt;
      const k = this.dead;
      setU(this.root, 'uDis', clamp((k - 0.62) / 0.95) * 1.05);
      if (this.hole) this.hole.children.forEach(c => c.scale.setScalar(max(0.001, 1 - max(0, k - 0.7) / 0.8)));
      if (k > 1.62) this.remove();
    }
    this.post(dt);
    this.blob.material.opacity =
      (1 - this.lunge) *
      (kind === 'rise' || this.lie > 0.5 ? 0 : 1) *
      (this.dead ? max(0, 1 - max(0, this.dead - 0.7) * 1.4) : 1) *
      (P.y > 0.1 ? 0.4 : 1);
    if (this.st === 'wait' && !this.see) this.blob.material.opacity = 0;
  }
  /** 当たる直前からの急接近。ほかの怪物に襲われたばかりの時は、画面までは迫らない */
  rush(C, at, pl, D) {
    const a = C.hit - LUNGE,
      b = (C.hit2 ?? C.hit) + STAY;
    if (this.maul === null && at > a)
      this.maul =
        !!pl.t &&
        D < 3.4 &&
        !pl.safe &&
        pl.hp > 0 &&
        !((pl.inv || 0) > LUNGE) &&
        !(pl.maul > pl.t) &&
        abs(pl.yaw) < 1.1;
    if (!this.maul) return;
    const out = pl.hp > 0 ? smooth(b, min(C.end, b + 0.3), at) : 0; // 倒された時は、そのまま離れない
    this.lunge = smooth(a, C.hit, at) * (1 - out);
    if (at > a + 0.05 && out < 0.5) pl.maul = pl.t + 0.09; // この間は、手と照準を隠す
  }
  /** 迫る時は、首をカメラへまっすぐ向けて、振り回す */
  stare(pl, C, at) {
    const S = this.rig.b,
      k = this.lunge,
      t = this.t,
      m = pl.calm ? 0.3 : 1,
      hit = C ? at - C.hit : 1,
      wild = (C?.mark === 'bite' ? 1 : 0.55) * m;
    this.g.rotation.y += (pl.yaw || 0) * k;
    this.rig.chain(S.neck_01);
    _c.copy(this.g.quaternion).multiply(this.root.quaternion).multiply(S.neck_01.R).invert();
    _q.setFromEuler(_e.set(pl.pitch || 0, pl.yaw || 0, 0, 'YXZ'));
    _c.multiply(_q);
    _q.setFromEuler(
      _e.set(
        (C?.mark === 'bite' ? -0.34 : lerp(-0.42, 0.05, smooth(-0.08, 0.05, hit))) + 0.12 * wild * sin(t * 23),
        0.22 * wild * sin(t * 17),
        (this.flip ? 0.3 : -0.3) + 0.34 * wild * sin(t * 27) * smooth(0, 0.08, hit),
        'YXZ',
      ),
    );
    S.head.Q.slerp(_c.multiply(_q), k);
  }
  /** 口がカメラの目の前に来るように、体ごとずらす */
  press(pl, C, at) {
    const cam = this.w.cam.position,
      near = (face(this.w) + (this.kind === 'rise' ? 0.035 : 0)) * (pl.calm ? 2.4 : 1), // 床の怪物は、鼻先が長い
      hit = C ? at - C.hit : 1,
      last = C ? at - (C.hit2 ?? C.hit) : 1,
      d = lerp(max(near, FAR[C?.mark] ?? 0.3), near, C?.hit2 ? smooth(0, 0.14, last) : smooth(0.01, 0.15, hit)),
      n = this.rig.b.head;
    _a.set(0, C?.mark === 'bite' ? 0.02 : 0.045, 0.1)
      .applyQuaternion(n.R)
      .add(n.P);
    this.root.localToWorld(_a);
    _q.setFromEuler(_e.set(pl.pitch || 0, pl.yaw || 0, 0, 'YXZ'));
    this.push.set(0, 0, -d).applyQuaternion(_q).add(cam).sub(_a).multiplyScalar(this.lunge);
    this.g.position.add(this.push);
    this.g.updateMatrixWorld(true);
    if (C?.mark === 'claw') this.rake(C, at, _q);
    this.headAt(this.head);
  }
  /** 切りつけ。開いた手が、カメラのすぐ前を斜めに横切る。view はカメラの向き */
  rake(C, at, view) {
    const second = !!C.hit2 && at > (C.hit + C.hit2) / 2,
      x = at - (second ? C.hit2 : C.hit),
      k = smooth(-0.17, -0.09, x) * (1 - smooth(0.1, 0.24, x));
    if (!k) return;
    const r = this.rig,
      s = this.flip !== second ? 'l' : 'r',
      m = s === 'l' ? 1 : -1,
      u = clamp((x + 0.13) / 0.24),
      tall = this.w.vw < this.w.vh,
      to = (v, w) => this.root.worldToLocal(w ? v.applyQuaternion(view).add(this.w.cam.position) : v),
      hand = to(new V(m * lerp(tall ? 0.2 : 0.34, tall ? -0.16 : -0.3, u), lerp(0.16, -0.2, u * u), -0.2), true);
    r.chain(r.b['hand_' + s]);
    hand.lerpVectors(r.b['hand_' + s].P.clone(), hand, k);
    r.ik('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, hand, new V(m, 0.2, -0.4));
    // 指を広げて、こちらへ向ける
    r.aim('hand_' + s, 'middle_01_' + s, -m * lerp(0.1, 0.7, u), lerp(0.9, 0.1, u), 0.55);
    for (const [i, f] of FL.entries()) {
      r.b[`${f}_01_${s}`].Q.identity();
      r.turn(`${f}_01_${s}`, 0, (i - 1.5) * 0.16, -m * 0.12);
      r.b[`${f}_02_${s}`].Q.identity();
      r.turn(`${f}_02_${s}`, 0, 0, -m * 0.4);
    }
    r.apply();
    this.g.updateMatrixWorld(true);
    r.solve();
  }
  /** 動きのくせ。snap 首が折れるように跳ねる / shake 顔だけが激しくふるえる / flail 腕がでたらめに暴れる */
  quirk(dt, t, G) {
    if ((this.snapT -= dt) < 0 && !this.dead) {
      this.snapT = (this.odd === 'snap' ? rnd(0.35, 1.3) : rnd(0.9, 2.2)) * (1 - this.hard * 0.45);
      const on = Math.random() < 0.62;
      this.snap = on ? [rnd(-0.5, 0.6), rnd(-0.7, 0.7), rnd(-1.5, 1.5)] : [0, 0, 0];
      if (on && this.g.visible && this.st !== 'wait' && Math.random() < 0.5)
        G?.snd.play('crack', 0.45, { rate: rnd(0.85, 1.25) });
      if (this.odd !== 'snap' && Math.random() < 0.7) this.fit = 1;
      if (this.hard && this.st !== 'wait' && this.g.visible) {
        // 処理が追いつかないように、体がずれて裂け、間のコマを飛ばして近づく
        this.err = 1;
        if (Math.random() < 0.6) G?.snd.play('glitch', 0.3, { rate: rnd(0.7, 1.4) });
        const D = -this.g.position.z - (this.ps ?? 0);
        if (this.st === 'go' && this.kind !== 'rise' && D > 3.1) this.g.position.z += min(0.55, D - 2.8);
      }
    }
    if (this.hard) {
      this.err = max(0.3, (this.err ?? 0.3) - dt * 2.2);
      setU(this.root, 'uErr', this.dead ? 1 : this.err + this.pain * 0.4);
    }
    this.fit = max(0, this.fit - dt * (this.odd === 'flail' ? 0.9 : 1.7));
  }
  wild(p, t) {
    const s = this.snap,
      f = this.fit,
      still = this.st === 'wait';
    p.hy += this.neck;
    if (this.in === 'figure') {
      p.hr = 0.75;
      p.hp = 0.1;
      p.L = [0.16, -0.97, 0.05];
      p.R = [0.16, -0.97, 0.05];
      p.be = 0.02;
      p.si = 0;
      return;
    }
    if (!still || this.in === 'far') {
      p.hr += s[2] * 0.8;
      p.hp += s[0] * 0.6;
      p.tw += s[1] * 0.5;
      p.si += s[2] * 0.12;
    }
    if (this.odd === 'shake' && f > 0.2) {
      p.hr += sin(t * 61) * 0.55 * f;
      p.hy += sin(t * 47) * 0.4 * f;
    }
    if (this.odd === 'flail' && f > 0) {
      for (const [a, k] of [
        [p.L, 0],
        [p.R, 2.4],
      ]) {
        a[0] += (0.5 + 0.4 * sin(t * 15 + k)) * f;
        a[1] += (0.7 + 0.9 * sin(t * 19 + k)) * f;
        a[2] += 0.8 * sin(t * 13 + k) * f;
      }
      p.be -= 0.35 * f;
      p.si += 0.3 * sin(t * 17) * f;
    }
    if (this.in === 'back') {
      if (still || this.neck) {
        p.be = 0.3;
        p.L = [0.1, -0.95, 0.1];
        p.R = [0.12, -0.95, 0.06];
        p.si = 0.05 * sin(t * 1.1);
      }
      if (still) {
        p.hp = 0.7;
        p.hr = 0.2 + 0.05 * sin(t * 40) * (sin(t * 0.8) > 0.3 ? 1 : 0);
        p.hy = 0;
      }
    }
    if (this.lie > 0.02) {
      p.be = -0.1;
      p.hp = lerp(-0.1, -1.15 + 0.2 * sin(this.tm * 30), smooth(0, 0.3, this.st === 'enter' ? this.tm : 0));
      p.hy = 0;
      p.L = [0.72, -0.62, -0.05];
      p.R = [0.35, 0.2, 0.05];
      p.tw = p.si = 0;
    }
    if (this.flipZ > 0.4) {
      const e = this.st === 'enter' ? smooth(0, 0.35, this.tm) : 0;
      p.be = 0.05 + 0.2 * e;
      p.L = [0.18 + 0.6 * e, 0.92 - 0.5 * e, 0.1 + 0.6 * e];
      p.R = [0.22 + 0.55 * e, 0.88 - 0.4 * e, 0.05 + 0.65 * e];
      p.hp = 0.35 - 0.7 * e;
      p.hr = still ? 0.25 : sin(t * 53) * 0.5;
      p.si = 0.1 * sin(t * 0.9);
      p.cl = 0.2;
    }
    if (this.in === 'through' && this.st === 'enter') {
      const e = smooth(0.2, 1.4, this.tm);
      p.be = 0.35;
      p.L = [0.3 + 0.2 * sin(t * 5), 0.15 + 0.3 * sin(t * 3.1), 0.95];
      p.R = [0.3, 0.05 + 0.4 * sin(t * 2.7 + 1), 0.95];
      p.hy = this.sx * 1.35 * e;
      p.hr = 0.4 * sin(t * 6.3);
      p.cl = 0.05 + 0.4 * abs(sin(t * 4));
    }
    if (this.in === 'dark' && this.st === 'enter') {
      const near = this.beat > 2;
      p.be = near ? 0.35 : 0.05;
      p.hr = near ? sin(t * 60) * 0.4 : [0, 0.9, -1.2][this.beat] || 0;
      p.hp = 0.05;
      p.L = near ? [0.3, 0.1, 0.95] : [0.16, -0.97, 0.05];
      p.R = near ? [0.35, 0.3, 0.9] : [0.16, -0.97, 0.05];
      p.cl = near ? 0 : 0.6;
    }
  }
  /** 四つんばい */
  crawl(dt, act, at, j, dead, D, G) {
    const r = this.rig,
      S = r.b,
      P = this.g.position,
      t = this.t,
      sp = this.sp,
      Z = (k, x, f, z) => sp.to(k, x, f, z, dt),
      hang = this.in === 'drop' && (this.st === 'enter' || this.st === 'wait'),
      bl = this.look.belly ? -1 : 1, // あお向けのまま、手足を裏返して這う
      fall = hang && this.tm > 0.42,
      ld = this.st === 'land' ? 1 - smooth(0.05, 0.55, this.tm) : 0,
      T = new V(),
      po = new V(),
      A = smooth(0.05, 0.8, this.v),
      ps = act === 'pounce' ? at : 0,
      cg = act === 'cling' ? at : 0,
      sw =
        act === 'swat'
          ? key(at, [0, 0], [0.22, 1], [0.36, -1], [0.46, -1], [0.6, 0.9], [0.74, -1], [0.86, -0.8], [1.12, 0])
          : 0,
      s2 = act === 'swat' && at > 0.5;
    let fly = 0,
      squat = 0;
    this.ph += (this.v * dt) / 0.74;
    const ph = this.ph;
    if (ps || cg) {
      // ためて跳ぶ。cling は、顔の前にしがみつく
      const u = ps || cg,
        top = cg ? 0.17 : 0.33;
      squat = key(u, [0, 0], [0.28, 1], [0.36, 1], [0.46, 0], [3, 0]);
      fly = smooth(0.36, 0.54, u) * (1 - (cg ? smooth(1.4, 1.62, u) : smooth(0.84, 1.04, u)));
      if (!dead)
        P.y = cg
          ? top * smooth(0.36, 0.6, u) * (1 - smooth(1.42, 1.64, u) ** 2) +
            (u > 0.62 && u < 1.4 ? 0.025 * sin(t * 31) : 0)
          : top * 4 * clamp((u - 0.36) / 0.66) * (1 - clamp((u - 0.36) / 0.66));
      if (u > (cg ? 1.62 : 1.0) && !this.lnd) {
        this.lnd = 1;
        G?.thud();
        this.sp.kick('hy', -2);
      }
      if (u < 0.34) this.lnd = 0;
    }
    const cw = cg ? smooth(0.58, 0.72, cg) * (1 - smooth(1.36, 1.5, cg)) : 0,
      gn = cw * sin(t * 13);
    if (dead && P.y > 0) {
      this.vy = (this.vy || 0) - 9.8 * dt;
      P.y = max(0, P.y + this.vy * dt);
    }
    const lay = dead ? smooth(0.05, 0.38, dead) : 0,
      hy = Z(
        'hy',
        hang ? 0 : -0.36 - ld * 0.26 - squat * 0.2 - lay * 0.34 + fly * 0.06 + 0.02 * sin(ph * 4 * PI) * A,
        3.4,
        0.42,
      ),
      be = Z(
        'be',
        (hang ? (fall ? PI * 0.55 : PI * 0.92) : 1.3) - fly * 0.5 - max(0, sw) * 0.25 + lay * 0.12,
        3.6,
        0.5,
      ),
      rl = Z('rl', sin(ph * 2 * PI) * 0.12 * A + lay * 0.5 * sign(this.tilt), 3, 0.5),
      yw = Z('yw', cos(ph * 2 * PI) * 0.16 * A + sw * 0.3 * (this.flip ? -1 : 1), 3.5, 0.5);
    r.reset();
    r.off.set(sin(ph * 2 * PI) * 0.03 * A, hy, -0.15 - squat * 0.16 + ld * -0.05);
    r.turn('pelvis', be, yw, rl);
    if (bl < 0) r.turn('pelvis', 0, PI, 0);
    r.turn('spine_01', bl * (-0.12 + squat * 0.15), -yw * 0.9, -rl * 0.7);
    r.turn('spine_03', bl * (-0.18 - max(0, -sw) * 0.3 - fly * 0.35 + squat * 0.12), -yw * 0.7, 0);
    for (const [s, m, k] of [
      ['l', bl, 0],
      ['r', -bl, 0.5],
    ]) {
      const me = sw && m > 0 === (s2 ? !this.flip : this.flip) ? sw : 0,
        [lz, ly] = step(ph + k, 0.56, 0.74 * 0.56 * A, 0.13 * A),
        [az, ay] = step(ph + k + 0.5, 0.56, 0.74 * 0.56 * A, 0.17 * A),
        Q = (n, v, f = 7, z = 0.7) => sp.to(s + n, v, f, z, dt);
      if (hang) {
        r.aim('thigh_' + s, 'calf_' + s, m * 0.5, fall ? 0.3 : 0.9, -0.8);
        r.aim('calf_' + s, 'foot_' + s, m * 0.3, 0.9, 0.2);
        const e = Q('e', fall ? 1 : 0);
        r.aim('upperarm_' + s, 'lowerarm_' + s, m * (0.35 + 0.55 * e), lerp(-1, 0.1, e), 0.3 + 0.3 * e);
        r.aim('lowerarm_' + s, 'hand_' + s, m * 0.3 * e, lerp(-1, -0.3, e) + 0.2 * sin(t * 6 + m), 0.2 + 0.7 * e);
        continue;
      }
      r.ik(
        'thigh_' + s,
        'calf_' + s,
        'foot_' + s,
        T.set(
          m * (0.38 + lay * 0.34 - fly * 0.1),
          this.lo + 0.09 + ly + fly * -0.05,
          Q('tz', -0.12 - fly * 0.55 - lay * 0.3 + lz, 12, 0.9),
        ),
        po.set(m * 1, 0.55 - lay * 0.5, 0.5),
      );
      const x = m * Q('ax', 0.46 + lay * 0.4 + fly * 0.05 - cw * 0.2 + (me > 0 ? me * 0.35 : me * 0.55)),
        y = this.lo + 0.1 + ay + Q('ay', max(0, me) * 1.15 + max(0, -me) * 0.75 + fly * 0.85, 6, 0.6),
        z =
          Q(
            'az',
            1.0 - squat * 0.28 + fly * 0.42 - cw * 0.1 + lay * 0.1 + max(0, me) * -0.25 + max(0, -me) * 0.55,
            6,
            0.6,
          ) + az;
      r.ik('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, T.set(x, y, z), po.set(m * 1, 0.9 - lay, -0.3));
      const op = max(fly, abs(me));
      r.aim('hand_' + s, 'middle_01_' + s, m * 0.25 * (1 - op), lerp(-0.25, 0.35, op), 1);
      for (const f of FL) r.turn(`${f}_02_${s}`, 0, 0, -m * 0.3 * (1 - op));
    }
    const nu = Z(
      'nu',
      0.75 + (this.rc > 0 ? 1.1 * this.rc : 0) - squat * 0.35 - fly * 0.55 - lay * 0.9 + ld * -0.3,
      3.6,
      0.45,
    );
    r.aim('neck_01', 'head', sin(t * 2) * 0.1 + rl * 0.5, nu, 0.75 + fly * 0.3);
    r.chain(S.head);
    if (!hang)
      S.head.Q.copy(S.neck_01.R)
        .invert()
        .multiply(
          _q.setFromEuler(
            _e.set(
              Z(
                'hp',
                -0.05 -
                  0.9 * max(0, this.rc) -
                  fly * 0.5 +
                  gn * 0.35 -
                  (cg > 1.24 && cg < 1.44 ? 0.5 : 0) +
                  squat * 0.1 +
                  lay * 0.7,
                4,
                0.45,
              ) + j(0.6),
              j(0.9) + this.snap[1] * 0.6 + this.neck,
              Z(
                'hr',
                this.tilt * 2 +
                  (bl < 0 ? PI * 0.86 : 0) +
                  (this.mood === 'stop' ? 0.7 * sign(this.tilt) : 0) +
                  sin(t * 1.7) * 0.2 +
                  this.snap[2],
                5,
                0.4,
              ) + j(1),
              'YXZ',
            ),
          ),
        );
    this.root.position.y = -this.lo - (hang ? 0.6 : 0);
    if (hang) this.root.rotation.y = fall ? smooth(0.42, 0.8, this.tm) * PI * 2 : 0;
    else this.root.rotation.y = 0;
  }
  /** 床から上半身だけ出ているもの */
  riser(dt, act, at, j, dead, G, sway) {
    const r = this.rig,
      S = r.b,
      P = this.g.position,
      t = this.t,
      sp = this.sp,
      Z = (k, x, f, z) => sp.to(k, x, f, z, dt),
      f = this.flip ? 1 : -1,
      em = this.st === 'enter' ? this.tm : this.st === 'wait' ? 0 : 9,
      y = this.lo;
    let P2 = 0,
      SW = 0,
      N = 0;
    if (act === 'strike') N = key(at, [0, 0], [0.36, 1], [0.44, 1], [0.56, -1], [0.74, -0.9], [1.2, 0]);
    if (act === 'pound') P2 = key(at, [0, 0], [0.42, 1], [0.5, 1], [0.62, -1], [0.84, -1], [1.3, 0]);
    if (act === 'sweep') SW = key(at, [0, 0], [0.34, 1], [0.56, -1], [0.74, -1], [1.15, 0]);
    const lay = dead ? smooth(0.12, 0.55, dead) : 0;
    if (dead) {
      P.y = -0.55 * smooth(0.6, 1.5, dead) + (this.y0 || 0) * (1 - smooth(0, 0.4, dead));
      if (dead > 0.5 && !this.thump) {
        this.thump = 1;
        G?.snd.play('fall', 0.9);
      }
    }
    const be = Z(
        'be',
        0.12 +
          sin(t * 1.1) * 0.08 -
          max(0, N) * 0.35 +
          max(0, -N) * 0.18 -
          max(0, P2) * 0.3 +
          max(0, -P2) * 0.45 +
          lay * 0.9 +
          (em < 1 ? 0.3 : 0),
        2.8,
        0.45,
      ),
      tw = Z('tw', sin(t * 0.8) * 0.15 + SW * -0.7 * f, 3, 0.5),
      si = Z('si', sin(t * 0.9) * 0.14 + sway * 0.19 + (em < 1.2 ? sin(em * 9) * 0.15 : 0), 2.4, 0.5);
    r.reset();
    const ln = Z('ln', max(0, -N) + 0.62 * max(0, -P2) + 0.55 * Math.abs(SW), 5, 0.5),
      rk = max(0, this.rc || 0);
    r.off.set(0, ln * 0.62, ln * 0.95);
    r.turn('spine_01', be * 0.5, tw * 0.4, si);
    r.turn('spine_03', be * 0.5, tw * 0.6, sin(t * 1.3) * 0.1);
    r.chain(S.spine_03);
    for (const [s, m] of [
      ['l', 1],
      ['r', -1],
    ]) {
      const me = m === f ? SW : 0,
        up = max(0, P2),
        grip = [
          m * 0.62,
          y + 0.11 - (this.st === 'enter' ? P.y : 0),
          0.42 + sin(t * 1.4 + m) * 0.05 + 0.1 * max(0, sin(t * 0.9 + m * 1.6)),
        ],
        gy = 0.06 * max(0, sin(t * 1.4 + m * 1.5)) ** 4,
        reach = em < 0.22 ? 1 - em / 0.22 : 0;
      const x = sp.to(
          s + 'x',
          grip[0] - m * up * 0.3 - m * max(0, -P2) * 0.35 + m * (me > 0 ? me * 0.45 : me * 1.05),
          5,
          0.6,
          dt,
        ),
        yy = sp.to(s + 'y', grip[1] + gy + up * 1.35 + abs(me) * 0.55 - reach * 0.3 + lay * -0.02, 6, 0.6, dt),
        z = sp.to(s + 'z', grip[2] - up * 0.3 + max(0, -P2) * 0.55 + max(0, -me) * 0.65 + lay * 0.35, 5, 0.6, dt);
      r.ik('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, new V(x, yy, z), new V(m, 0.8, -0.2));
      if (!me && !P2) r.aim('hand_' + s, 'middle_01_' + s, m * 0.1, -0.15, 1);
    }
    const hide = em < 0.8 ? 1 - smooth(0.5, 0.8, em) : 0,
      lx = Z('nx', sin(t * 1.25) * 0.55 * (1 - abs(N)) * (1 - hide) + sin(t * 3.1) * 0.08, 2.6, 0.35),
      lz = Z(
        'nz',
        0.35 - rk * 1.7 + sin(t * 1.9) * 0.15 - max(0, N) * 1.25 + max(0, -N) * 1.1 + hide * 1.4 + lay * 2.2,
        3.4,
        0.42,
      ),
      ly = Z('ny', 1 - max(0, -N) * 0.42 - hide * 1.3 - lay * 1.35, 3.4, 0.5);
    r.aim('neck_01', 'head', lx, ly, lz);
    r.chain(S.head);
    S.head.Q.copy(S.neck_01.R)
      .invert()
      .multiply(
        _q.setFromEuler(
          _e.set(
            Z('hp', 0.1 - max(0, -N) * 0.45 + max(0, N) * 0.3 + lay * 0.9 - hide * 0.5, 4.4, 0.4) + j(0.6),
            j(0.8),
            Z('hr', lx * -0.6 + this.tilt + max(0, -N) * 0.6 * f + this.snap[2] * 1.4, 5, 0.35) + j(0.8),
            'YXZ',
          ),
        ),
      );
    this.root.position.y = -this.lo - 0.08;
  }
  headAt(o) {
    const n = this.rig.b.head;
    o.set(0, 0.085, 0.045).applyQuaternion(n.R).add(n.P);
    this.root.localToWorld(o);
    return o;
  }
  worldP(k, off, out) {
    const n = this.rig.b[k];
    out.copy(off).applyQuaternion(n.R).add(n.P);
    return this.root.localToWorld(out);
  }
  remove() {
    super.remove();
    if (this.hole) {
      this.w.scene.remove(this.hole);
      const materials = new Set();
      for (const part of this.hole.children) {
        part.geometry.dispose();
        materials.add(part.material);
      }
      for (const material of materials) material.dispose();
    }
  }
}
