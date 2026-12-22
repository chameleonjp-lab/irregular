// 体の動き: ばね・足の運び・攻撃の型。怪物とボスで共通に使う
import * as THREE from 'three';
const V = THREE.Vector3,
  { sin, cos, PI, min, max, sqrt, sign } = Math,
  T2 = PI * 2;
const cl = (x, a = 0, b = 1) => min(b, max(a, x)),
  sm = (a, b, x) => {
    const k = cl((x - a) / (b - a));
    return k * k * (3 - 2 * k);
  },
  mod = x => ((x % 1) + 1) % 1;

/** 目標へ遅れて付いていき、行き過ぎて戻る。体の重さを出す。f=速さ(1秒の往復), z=揺れの収まりやすさ */
export class Springs {
  constructor() {
    this.v = {};
  }
  to(k, x, f, z, dt) {
    const s = (this.v[k] ||= { x, v: 0 });
    if (!(dt > 0)) return s.x;
    const w = T2 * f,
      d = 1 + 2 * dt * z * w + dt * dt * w * w;
    s.v = (s.v + dt * w * w * (x - s.x)) / d;
    s.x += dt * s.v;
    return s.x;
  }
  kick(k, v) {
    if (this.v[k]) this.v[k].v += v;
  }
}

// 姿勢の値。be 前かがみ / tw ひねり(＋で右肩が前) / si 横かたむき / hp hy hr 顔の向き / cr しゃがみ / px pz 腰のずれ / L R 手の位置(肩から、腕の長さを1として 外・上・前) / cl 指の曲げ
const BASE = {
  be: 0.12,
  tw: 0,
  si: 0,
  hp: 0,
  hy: 0,
  hr: 0,
  cr: 0.03,
  px: 0,
  pz: 0,
  L: [0.22, -0.92, 0.12],
  R: [0.22, -0.92, 0.12],
  cl: 0.5,
};
export const pose = (o = {}) => ({ ...BASE, ...o });
const mixP = (a, b, k) => {
  const o = {};
  for (const q in BASE)
    o[q] = Array.isArray(BASE[q]) ? a[q].map((v, i) => v + (b[q][i] - v) * k) : a[q] + (b[q] - a[q]) * k;
  return o;
};
export { mixP };

// 攻撃の型: [秒, 姿勢]。hit が当たる瞬間。右手で書き、flip で左右を入れ替える
const G0 = { be: 0.2, L: [0.35, -0.55, 0.45], R: [0.35, -0.55, 0.45], cr: 0.07, cl: 0.35 };
export const CLIPS = {
  slash: {
    hit: 0.44,
    end: 0.98,
    near: 1.12,
    mark: 'claw',
    k: [
      [0.31, { R: [0.8, 0.72, -0.38], L: [0.3, -0.25, 0.55], tw: -0.62, be: -0.1, si: 0.1, hp: -0.15, cl: 0.1 }],
      [
        0.46,
        { R: [-0.35, -0.18, 0.95], L: [0.55, -0.6, -0.2], tw: 0.7, be: 0.42, pz: 0.24, si: -0.12, cr: 0.1, cl: 0.2 },
      ],
      [0.62, { R: [-0.55, -0.72, 0.55], L: [0.6, -0.6, -0.3], tw: 0.62, be: 0.5, pz: 0.22, cr: 0.14 }],
    ],
  },
  combo: {
    hit: 0.44,
    hit2: 0.86,
    end: 1.3,
    near: 1.15,
    mark: 'claw',
    k: [
      [0.32, { R: [0.8, 0.5, -0.4], tw: -0.55, be: 0.0, cl: 0.1 }],
      [0.47, { R: [-0.4, -0.1, 0.95], L: [0.75, 0.55, -0.4], tw: 0.62, be: 0.3, pz: 0.18, cl: 0.1 }],
      [0.74, { R: [-0.3, -0.6, 0.3], L: [0.8, 0.62, -0.42], tw: 0.72, be: 0.22, pz: 0.15, cl: 0.1 }],
      [0.9, { L: [-0.4, -0.2, 0.95], R: [0.6, -0.5, -0.3], tw: -0.68, be: 0.46, pz: 0.3, cr: 0.1 }],
      [1.08, { L: [-0.5, -0.75, 0.45], R: [0.6, -0.5, -0.3], tw: -0.58, be: 0.5, pz: 0.25, cr: 0.12 }],
    ],
  },
  slam: {
    hit: 0.6,
    end: 1.35,
    near: 1.15,
    mark: 'blow',
    k: [
      [0.44, { R: [0.28, 0.98, -0.18], L: [0.28, 0.98, -0.18], be: -0.32, hp: -0.3, cr: 0, pz: -0.1, cl: 1 }],
      [0.52, { R: [0.25, 1, -0.12], L: [0.25, 1, -0.12], be: -0.36, hp: -0.32, cr: 0, pz: -0.1, cl: 1 }],
      [0.63, { R: [0.12, -0.25, 0.95], L: [0.12, -0.25, 0.95], be: 0.7, hp: -0.1, cr: 0.16, pz: 0.28, cl: 1 }],
      [0.92, { R: [0.15, -0.55, 0.8], L: [0.15, -0.55, 0.8], be: 0.78, hp: 0, cr: 0.18, pz: 0.25, cl: 1 }],
    ],
  },
  grab: {
    hit: 1.3,
    end: 1.75,
    near: 0.98,
    hold: [0.5, 1.3],
    mark: 'bite',
    k: [
      [0.28, { R: [0.78, 0.25, 0.1], L: [0.78, 0.25, 0.1], be: -0.12, hp: -0.25, hr: 0.3, cl: 0 }],
      [
        0.48,
        { R: [0.24, 0.16, 0.98], L: [0.24, 0.16, 0.98], be: 0.3, hp: -0.12, hr: -0.2, pz: 0.3, cr: 0.06, cl: 0.1 },
      ],
      [0.66, { R: [0.1, 0.06, 0.8], L: [0.1, 0.06, 0.8], be: 0.4, hp: -0.25, hr: 0.45, pz: 0.3, cr: 0.07, cl: 1 }],
      [
        0.86,
        {
          R: [0.12, 0.02, 0.84],
          L: [0.08, 0.12, 0.78],
          be: 0.32,
          hp: -0.05,
          hr: -0.5,
          si: 0.12,
          pz: 0.26,
          cr: 0.07,
          cl: 1,
        },
      ],
      [
        1.06,
        {
          R: [0.08, 0.12, 0.78],
          L: [0.12, 0.02, 0.84],
          be: 0.22,
          hp: 0.32,
          hr: 0.3,
          si: -0.1,
          pz: 0.16,
          cr: 0.05,
          cl: 1,
        },
      ],
      [1.3, { R: [0.1, 0.05, 0.72], L: [0.1, 0.05, 0.72], be: 0.62, hp: -0.4, hr: 0.1, pz: 0.44, cr: 0.1, cl: 1 }],
      [1.44, { R: [0.1, 0.05, 0.74], L: [0.1, 0.05, 0.74], be: 0.56, hp: -0.3, hr: 0.5, pz: 0.4, cr: 0.1, cl: 1 }],
    ],
  },
  bite: {
    hit: 0.46,
    end: 1.1,
    near: 1.02,
    mark: 'bite',
    k: [
      [0.3, { R: [0.75, -0.35, -0.35], L: [0.75, -0.35, -0.35], be: -0.28, hp: 0.38, pz: -0.12, cr: 0.04, cl: 0 }],
      [0.47, { R: [0.6, -0.3, -0.5], L: [0.6, -0.3, -0.5], be: 0.72, hp: -0.42, pz: 0.42, cr: 0.1, cl: 0 }],
      [0.7, { R: [0.6, -0.4, -0.3], L: [0.6, -0.4, -0.3], be: 0.66, hp: -0.3, hr: 0.55, pz: 0.38, cr: 0.12 }],
    ],
  },
  tackle: {
    hit: 0.44,
    end: 1.2,
    near: 1.3,
    mark: 'blow',
    k: [
      [0.18, { R: [0.55, -0.4, -0.65], L: [0.55, -0.4, -0.65], be: 0.55, hp: -0.2, cr: 0.24, pz: -0.05 }],
      [0.44, { R: [0.32, 0.12, 1], L: [0.32, 0.12, 1], be: 0.52, hp: -0.45, cr: 0.02, pz: 0.48, cl: 0 }],
      [0.64, { R: [0.35, -0.5, 0.75], L: [0.6, -0.2, 0.6], be: 0.8, tw: 0.35, hp: 0.1, cr: 0.26, pz: 0.4, si: 0.2 }],
    ],
  },
  // ボス用
  bslash: {
    hit: 0.5,
    end: 1.2,
    k: [
      [
        0.38,
        { R: [0.88, 0.82, -0.38], L: [0.45, -0.35, 0.5], tw: -0.85, si: 0.14, be: -0.16, hp: -0.05, hr: 0.2, cl: 0 },
      ],
      [
        0.53,
        {
          R: [-0.5, -0.15, 0.95],
          L: [0.7, -0.45, -0.4],
          tw: 0.95,
          si: -0.12,
          be: 0.46,
          pz: 0.3,
          cr: 0.14,
          hp: -0.25,
          cl: 0.1,
        },
      ],
      [0.78, { R: [-0.7, -0.65, 0.5], L: [0.7, -0.5, -0.4], tw: 0.85, be: 0.5, pz: 0.28, cr: 0.16, hp: -0.3 }],
    ],
  },
  bcombo: {
    hit: 0.42,
    hit2: 0.8,
    end: 1.45,
    k: [
      [0.28, { R: [0.85, 0.3, -0.45], L: [0.4, -0.2, 0.55], tw: -0.8, be: 0.05, cr: 0.12, cl: 0 }],
      [0.44, { R: [-0.55, 0.05, 0.95], L: [0.85, 0.45, -0.4], tw: 0.85, be: 0.32, pz: 0.22, cr: 0.14, cl: 0 }],
      [0.66, { R: [-0.4, -0.5, 0.3], L: [0.88, 0.85, -0.35], tw: 0.95, be: 0.1, pz: 0.18, cr: 0.06, cl: 0 }],
      [0.82, { L: [-0.45, -0.3, 0.95], R: [0.7, -0.4, -0.45], tw: -0.9, be: 0.55, pz: 0.38, cr: 0.2, hp: -0.3, cl: 0 }],
      [1.08, { L: [-0.55, -0.75, 0.5], R: [0.7, -0.45, -0.4], tw: -0.8, be: 0.58, pz: 0.34, cr: 0.2, hp: -0.35 }],
    ],
  },
  fan: {
    hit: 0.62,
    end: 1.3,
    k: [
      [0.4, { R: [-0.65, 0.3, 0.45], L: [0.35, -0.45, 0.4], tw: 0.75, si: -0.08, be: 0.16, cr: 0.1, hy: 0.3, cl: 0.7 }],
      [0.62, { R: [0.92, 0.28, 0.5], L: [0.4, -0.55, -0.1], tw: -0.75, si: 0.1, be: 0.04, pz: 0.14, cr: 0.05, cl: 0 }],
      [0.88, { R: [1, 0.12, 0], L: [0.4, -0.65, -0.1], tw: -0.85, be: 0.0, hp: -0.05, cl: 0 }],
    ],
  },
  toss: {
    hit: 0.24,
    end: 0.62,
    k: [
      [0.14, { R: [0.62, 0.72, -0.3], L: [0.35, -0.3, 0.55], tw: -0.5, be: -0.05, cl: 0.2 }],
      [0.27, { R: [0.05, 0.22, 0.98], L: [0.4, -0.55, 0.1], tw: 0.45, be: 0.2, pz: 0.1, cl: 0 }],
      [0.42, { R: [0.0, -0.1, 0.95], L: [0.4, -0.6, 0.1], tw: 0.45, be: 0.24, pz: 0.08, cl: 0 }],
    ],
  },
  hurl: {
    hit: 0.3,
    end: 1.1,
    k: [
      [0.16, { R: [0.35, 1, -0.35], L: [0.35, 1, -0.35], be: -0.35, hp: -0.1, cl: 0 }],
      [0.32, { R: [0.2, 0.1, 1], L: [0.2, 0.1, 1], be: 0.55, pz: 0.25, cr: 0.12, hp: -0.25, cl: 0 }],
      [0.7, { R: [0.25, -0.45, 0.85], L: [0.25, -0.45, 0.85], be: 0.6, pz: 0.2, cr: 0.14, hp: -0.25, cl: 0 }],
    ],
  },
  rage: {
    hit: 9,
    end: 1.7,
    k: [
      [0.3, { R: [0.2, -0.35, 0.6], L: [0.2, -0.35, 0.6], be: 0.62, hp: 0.3, cr: 0.2, cl: 1 }],
      [0.55, { R: [0.95, -0.2, -0.3], L: [0.95, -0.2, -0.3], be: -0.34, hp: -0.42, cr: 0.06, cl: 0 }],
      [1.25, { R: [0.98, -0.12, -0.34], L: [0.98, -0.12, -0.34], be: -0.38, hp: -0.48, cr: 0.08, cl: 0 }],
    ],
  },
};
/** 通る点 a,b,c を、b で止まらずに抜ける時の速さ。行き過ぎない範囲に抑える */
function slope(a, b, c, ha, hb) {
  const u = (b - a) / ha,
    v = (c - b) / hb;
  return u * v <= 0 ? 0 : (3 * (ha + hb)) / ((2 * hb + ha) / u + (hb + 2 * ha) / v);
}
/** 攻撃の型の、時刻 t の姿勢。型の途中の姿勢は止まらずに通り抜け、始まりと終わりだけ静かにつなぐ */
export function clipAt(c, t, flip, from) {
  const side = flip ? 'back' : 'keys';
  // 型の姿勢は毎回同じなので、1度だけ作って使い回す
  c[side] ||= c.k.map(([at, o]) => {
    const x = pose({ ...G0, ...o });
    if (flip) {
      [x.L, x.R] = [x.R, x.L];
      x.tw *= -1;
      x.si *= -1;
      x.hr *= -1;
    }
    return [at, x];
  });
  const K = [[0, from], ...c[side], [c.end, from]];
  let i = 0;
  while (i < K.length - 2 && t >= K[i + 1][0]) i++;
  const [t0, a] = K[i],
    [t1, b] = K[i + 1],
    h = t1 - t0,
    u = cl((t - t0) / h),
    p = K[i - 1],
    n = K[i + 2],
    u2 = u * u,
    u3 = u2 * u,
    at = (z, a, b, n) => {
      const m0 = p ? slope(z, a, b, t0 - p[0], h) : 0,
        m1 = n !== undefined ? slope(a, b, n, h, K[i + 2][0] - t1) : 0;
      return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * h * m0 + (3 * u2 - 2 * u3) * b + (u3 - u2) * h * m1;
    },
    o = {};
  for (const q in BASE)
    o[q] = Array.isArray(BASE[q])
      ? a[q].map((v, j) => at(p?.[1][q][j], v, b[q][j], n?.[1][q][j]))
      : at(p?.[1][q], a[q], b[q], n?.[1][q]);
  return o;
}

/** 2本足の体。a: Actor(rig, sp, ph)、P: 目標の姿勢、w: 歩き方 */
const _t = new V(),
  _p = new V(),
  _h = new V(),
  F = ['index', 'middle', 'ring', 'pinky'];
export function biped(a, P, w, dt) {
  const r = a.rig,
    S = r.b,
    sp = a.sp,
    ph = mod(a.ph),
    f = a.stiff ?? 1,
    A = w.A,
    D = w.duty,
    tr = w.S * D,
    legL = (a.legL ||= r.len('thigh_l', 'calf_l') + r.len('calf_l', 'foot_l')),
    armL = (a.armL ||= r.len('upperarm_l', 'lowerarm_l') + r.len('lowerarm_l', 'hand_l')),
    hip = (a.hip ||= S.thigh_l.p.y - S.foot_l.p.y);
  const Z = (k, x, fr, z) => sp.to(k, x, fr * f, z, dt),
    be = Z('be', P.be, 3.2, 0.55),
    tw = Z('tw', P.tw, 3.6, 0.55),
    si = Z('si', P.si, 2.4, 0.45),
    hp = Z('hp', P.hp, 4.2, 0.5),
    hy = Z('hy', P.hy, 4.5, 0.55),
    hr = Z('hr', P.hr, 3, 0.4),
    px = Z('px', P.px, 3, 0.6),
    pz = Z('pz', P.pz, 4, 0.7),
    c0 = Z('cr', P.cr, 3.4, 0.5),
    c = cos(T2 * ph),
    bad = w.bad || 0;
  const need = hip - sqrt(max(0.01, (legL * 0.985) ** 2 - (tr * A * 0.5) ** 2)),
    dip = bad ? 0.05 * A * max(0, cos(T2 * (ph - D * 0.5 - (bad < 0 ? 0.5 : 0)))) : 0,
    bob = 0.024 * A * (w.bob ?? (w.run ? -1.8 : 1)) * cos(T2 * 2 * (ph - D * 0.5));
  r.reset();
  r.off.set(px + 0.036 * A * cos(T2 * (ph - D / 2)), -max(need, c0) - dip + bob, pz * 0.55);
  if (a.lay) r.off.y -= a.lay * (hip - 0.16);
  r.turn('pelvis', be * 0.3, -0.13 * A * c + tw * 0.25, si * 0.3 + 0.05 * A * sin(T2 * ph));
  r.turn('spine_01', be * 0.3, 0.1 * A * c + tw * 0.25, si * 0.35 - 0.04 * A * sin(T2 * ph));
  r.turn('spine_03', be * 0.4 + sin(a.t * 1.7) * 0.02, 0.16 * A * c + tw * 0.5, si * 0.35);
  r.chain(S.spine_03);
  // 足: 着いている間は床に対して動かさない
  for (const [s, m] of [
    ['l', 1],
    ['r', -1],
  ]) {
    const u0 = mod(ph + (m > 0 ? 0 : (w.off ?? 0.5))),
      B = S['foot_' + s],
      drag = bad === m;
    let z, y, pt;
    if (u0 < D) {
      const u = u0 / D,
        h = sm(0.62, 1, u);
      z = (0.5 - u) * tr;
      y = h * 0.075;
      pt = h * 0.7;
    } else {
      const u = (u0 - D) / (1 - D),
        e = u * u * (3 - 2 * u);
      z = (e - 0.5) * tr;
      y = 0.075 * (1 - u) + w.lift * sin(PI * u) * (drag ? 0.12 : 1);
      pt = 0.7 * (1 - sm(0, 0.6, u)) - 0.3 * sm(0.6, 1, u);
      if (drag) {
        y = min(y, 0.03);
        pt = 0.5 * (1 - u);
      }
    }
    y *= A;
    pt *= A;
    z = z * A + (w.stag || 0) * m * (1 - A);
    const st = m * (w.w ?? 0.11),
      to = (drag ? 0.7 : 0.12) * m;
    if (a.lay) z += a.lay * (m > 0 ? 0.34 : -0.3);
    r.ik(
      'thigh_' + s,
      'calf_' + s,
      'foot_' + s,
      _t.set(st + (drag ? m * 0.06 : 0), B.p.y + y, z),
      _p.set(m * (0.22 + (drag ? 0.25 : 0)), 0, 1),
    );
    const q = S['ball_' + s].p,
      fy = q.y - B.p.y,
      fz = q.z - B.p.z,
      yy = fy * cos(pt) - fz * sin(pt),
      zz = fy * sin(pt) + fz * cos(pt);
    r.aim('foot_' + s, 'ball_' + s, zz * sin(to), yy, zz * cos(to));
  }
  // 腕: 手先の位置から肘を決める
  const sw = (w.arm ?? 0.25) * A * c;
  q2.setFromEuler(e1.set(be * 0.28, tw + 0.13 * A * c, si * 0.8, 'YXZ')); // 前かがみでも、手は前へ伸ばす
  for (const [s, m] of [
    ['l', 1],
    ['r', -1],
  ]) {
    const q = m > 0 ? P.L : P.R,
      x = Z(s + 'x', q[0], 4.6, 0.5),
      y = Z(s + 'y', q[1], 4.6, 0.5),
      z = Z(s + 'z', q[2] - m * sw, 4.6, 0.5),
      up = sm(-0.1, 0.9, y);
    r.turn('clavicle_' + s, 0, -m * z * 0.16, m * (up * 0.35 - 0.02));
    r.chain(S['upperarm_' + s]);
    _h.set(m * x, y, z);
    const n = _h.length();
    if (n > 0.97) _h.multiplyScalar(0.97 / n);
    _h.applyQuaternion(q2)
      .multiplyScalar(armL)
      .add(S['upperarm_' + s].P);
    r.ik(
      'upperarm_' + s,
      'lowerarm_' + s,
      'hand_' + s,
      _h,
      _p.set(m * (0.42 + 0.9 * up), -0.75 + 1.0 * up, -0.7 + 0.65 * up).applyQuaternion(q2),
    );
    const cr = Z(s + 'c', P.cl, 5, 0.7),
      hv = sp.v[s + 'y']?.v || 0;
    r.turn(
      'hand_' + s,
      0.25 - cl(hv * 0.1, -0.5, 0.5) + cr * 0.2,
      0,
      a.long ? m * cl((sp.v[s + 'x']?.v || 0) * 0.07, -0.45, 0.45) : 0,
    );
    for (const [i, k] of F.entries()) {
      if (a.long) {
        // 長い指: 人差し指から小指へ、少しずつ遅れて開き、閉じる
        const c = Z(s + 'c' + i, P.cl + 0.07 * sin(a.t * 1.3 + i * 0.8 + m), 5.2 - i * 0.9, 0.5);
        r.turn(`${k}_01_${s}`, 0, (i - 1.5) * 0.09 * (1 - c), -m * (0.1 + c * 0.5));
        r.turn(`${k}_02_${s}`, 0, 0, -m * (0.32 + c * 0.75));
        r.turn(`${k}_03_${s}`, 0, 0, -m * (0.24 + c * 0.45));
        continue;
      }
      r.turn(`${k}_01_${s}`, 0, 0, -m * (0.12 + cr * 0.5));
      r.turn(`${k}_02_${s}`, 0, 0, -m * (0.35 + cr * 0.7));
      r.turn(`${k}_03_${s}`, 0, 0, -m * (0.25 + cr * 0.4));
    }
  }
  // 顔: 体が揺れても、相手を見続ける
  r.turn('neck_01', -be * 0.35, -tw * 0.3, hr * 0.3);
  r.chain(S.neck_01);
  S.head.Q.copy(S.neck_01.R)
    .invert()
    .multiply(q1.setFromEuler(e1.set(hp + (a.limp || 0) * 0.9, hy, hr + si * 0.3, 'YXZ')));
  if (a.limp) {
    S.head.Q.slerp(q2.identity(), a.limp * 0.7);
  }
}
const q1 = new THREE.Quaternion(),
  q2 = new THREE.Quaternion(),
  e1 = new THREE.Euler();
/** 四つ足や手の運び。1周期の中の位置から、前後のずれと持ち上げ量を返す */
export function step(u0, D, tr, lift) {
  u0 = mod(u0);
  if (u0 < D) return [(0.5 - u0 / D) * tr, 0];
  const u = (u0 - D) / (1 - D),
    e = u * u * (3 - 2 * u);
  return [(e - 0.5) * tr, lift * sin(PI * u)];
}
