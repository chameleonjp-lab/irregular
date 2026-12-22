// 体の動き: ばね・足の運び・攻撃の型。怪物とボスで共通に使う
import * as THREE from 'three';
const V = THREE.Vector3, { sin, cos, PI, min, max, sqrt, sign } = Math, T2 = PI * 2;
const cl = (x, a = 0, b = 1) => min(b, max(a, x)), sm = (a, b, x) => { const k = cl((x - a) / (b - a)); return k * k * (3 - 2 * k); }, mod = x => ((x % 1) + 1) % 1;

/** 目標へ遅れて付いていき、行き過ぎて戻る。体の重さを出す。f=速さ(1秒の往復), z=揺れの収まりやすさ */
export class Springs {
  constructor() { this.v = {}; }
  to(k, x, f, z, dt) { const s = this.v[k] ||= { x, v: 0 }; if (!(dt > 0)) return s.x; const w = T2 * f, d = 1 + 2 * dt * z * w + dt * dt * w * w; s.v = (s.v + dt * w * w * (x - s.x)) / d; s.x += dt * s.v; return s.x; }
  kick(k, v) { if (this.v[k]) this.v[k].v += v; }
}

// 姿勢の値。be 前かがみ / tw ひねり(＋で右肩が前) / si 横かたむき / hp hy hr 顔の向き / cr しゃがみ / px pz 腰のずれ / L R 手の位置(肩から、腕の長さを1として 外・上・前) / cl 指の曲げ
const BASE = { be: .12, tw: 0, si: 0, hp: 0, hy: 0, hr: 0, cr: .03, px: 0, pz: 0, L: [.22, -.92, .12], R: [.22, -.92, .12], cl: .5 };
export const pose = (o = {}) => ({ ...BASE, ...o });
const mixP = (a, b, k) => { const o = {}; for (const q in BASE) o[q] = Array.isArray(BASE[q]) ? a[q].map((v, i) => v + (b[q][i] - v) * k) : a[q] + (b[q] - a[q]) * k; return o; };
export { mixP };

// 攻撃の型: [秒, 姿勢]。hit が当たる瞬間。右手で書き、flip で左右を入れ替える
const G0 = { be: .2, L: [.35, -.55, .45], R: [.35, -.55, .45], cr: .07, cl: .35 };
export const CLIPS = {
  slash: { hit: .44, end: .98, near: 1.12, mark: 'claw', k: [[.31, { R: [.8, .72, -.38], L: [.3, -.25, .55], tw: -.62, be: -.10, si: .10, hp: -.15, cl: .1 }], [.46, { R: [-.35, -.18, .95], L: [.55, -.6, -.2], tw: .70, be: .42, pz: .24, si: -.12, cr: .10, cl: .2 }], [.62, { R: [-.55, -.72, .55], L: [.6, -.6, -.3], tw: .62, be: .50, pz: .22, cr: .14 }]] },
  combo: { hit: .44, hit2: .86, end: 1.30, near: 1.15, mark: 'claw', k: [[.32, { R: [.8, .5, -.4], tw: -.55, be: .0, cl: .1 }], [.47, { R: [-.4, -.1, .95], L: [.75, .55, -.4], tw: .62, be: .30, pz: .18, cl: .1 }], [.74, { R: [-.3, -.6, .3], L: [.8, .62, -.42], tw: .72, be: .22, pz: .15, cl: .1 }], [.90, { L: [-.4, -.2, .95], R: [.6, -.5, -.3], tw: -.68, be: .46, pz: .3, cr: .1 }], [1.08, { L: [-.5, -.75, .45], R: [.6, -.5, -.3], tw: -.58, be: .5, pz: .25, cr: .12 }]] },
  slam: { hit: .60, end: 1.35, near: 1.15, mark: 'blow', k: [[.44, { R: [.28, .98, -.18], L: [.28, .98, -.18], be: -.32, hp: -.30, cr: 0, pz: -.10, cl: 1 }], [.52, { R: [.25, 1, -.12], L: [.25, 1, -.12], be: -.36, hp: -.32, cr: 0, pz: -.10, cl: 1 }], [.63, { R: [.12, -.25, .95], L: [.12, -.25, .95], be: .70, hp: -.1, cr: .16, pz: .28, cl: 1 }], [.92, { R: [.15, -.55, .8], L: [.15, -.55, .8], be: .78, hp: 0, cr: .18, pz: .25, cl: 1 }]] },
  grab: { hit: 1.30, end: 1.75, near: .98, hold: [.50, 1.30], mark: 'bite', k: [[.28, { R: [.78, .25, .1], L: [.78, .25, .1], be: -.12, hp: -.25, hr: .3, cl: 0 }], [.48, { R: [.24, .16, .98], L: [.24, .16, .98], be: .30, hp: -.12, hr: -.2, pz: .30, cr: .06, cl: .1 }], [.66, { R: [.10, .06, .80], L: [.10, .06, .80], be: .40, hp: -.25, hr: .45, pz: .30, cr: .07, cl: 1 }], [.86, { R: [.12, .02, .84], L: [.08, .12, .78], be: .32, hp: -.05, hr: -.5, si: .12, pz: .26, cr: .07, cl: 1 }], [1.06, { R: [.08, .12, .78], L: [.12, .02, .84], be: .22, hp: .32, hr: .3, si: -.10, pz: .16, cr: .05, cl: 1 }], [1.30, { R: [.10, .05, .72], L: [.10, .05, .72], be: .62, hp: -.40, hr: .1, pz: .44, cr: .10, cl: 1 }], [1.44, { R: [.10, .05, .74], L: [.10, .05, .74], be: .56, hp: -.30, hr: .5, pz: .40, cr: .10, cl: 1 }]] },
  bite: { hit: .46, end: 1.10, near: 1.02, mark: 'bite', k: [[.30, { R: [.75, -.35, -.35], L: [.75, -.35, -.35], be: -.28, hp: .38, pz: -.12, cr: .04, cl: 0 }], [.47, { R: [.6, -.3, -.5], L: [.6, -.3, -.5], be: .72, hp: -.42, pz: .42, cr: .10, cl: 0 }], [.70, { R: [.6, -.4, -.3], L: [.6, -.4, -.3], be: .66, hp: -.3, hr: .55, pz: .38, cr: .12 }]] },
  tackle: { hit: .44, end: 1.20, near: 1.30, mark: 'blow', k: [[.18, { R: [.55, -.4, -.65], L: [.55, -.4, -.65], be: .55, hp: -.2, cr: .24, pz: -.05 }], [.44, { R: [.32, .12, 1], L: [.32, .12, 1], be: .52, hp: -.45, cr: .02, pz: .48, cl: 0 }], [.64, { R: [.35, -.5, .75], L: [.6, -.2, .6], be: .80, tw: .35, hp: .1, cr: .26, pz: .40, si: .2 }]] },
  // ボス用
  bslash: { hit: .5, end: 1.15, k: [[.40, { R: [.85, .75, -.3], L: [.4, -.4, .4], tw: -.7, be: -.12, hp: -.1, cl: 0 }], [.55, { R: [-.4, -.1, .95], L: [.6, -.6, -.3], tw: .75, be: .36, pz: .2, cr: .1, cl: .1 }], [.75, { R: [-.6, -.6, .6], L: [.6, -.6, -.3], tw: .7, be: .42, pz: .2, cr: .12, cl: .1 }]] },
  fan: { hit: .62, end: 1.25, k: [[.42, { R: [-.55, .25, .5], L: [.25, -.5, .35], tw: .55, be: .12, cl: .8 }], [.62, { R: [.85, .22, .55], L: [.3, -.6, .1], tw: -.55, be: .05, pz: .12, cl: 0 }], [.85, { R: [.98, .1, .1], L: [.3, -.7, .1], tw: -.62, be: .02, cl: 0 }]] },
};
/** 攻撃の型の、時刻 t の姿勢と、混ぜる強さ */
export function clipAt(c, t, flip, from) {
  let a = [0, from], b = null; for (const k of c.k) { const q = [k[0], pose({ ...G0, ...k[1] })]; if (flip) { const x = q[1]; [x.L, x.R] = [x.R, x.L]; x.tw *= -1; x.si *= -1; x.hr *= -1; } if (t >= k[0]) a = q; else { b = q; break; } }
  b ||= [c.end, from]; const k = cl((t - a[0]) / (b[0] - a[0])); return mixP(a[1], b[1], k * k * (3 - 2 * k));
}

/** 2本足の体。a: Actor(rig, sp, ph)、P: 目標の姿勢、w: 歩き方 */
const _t = new V(), _p = new V(), _h = new V(), F = ['index', 'middle', 'ring', 'pinky'];
export function biped(a, P, w, dt) {
  const r = a.rig, S = r.b, sp = a.sp, ph = mod(a.ph), f = a.stiff ?? 1, A = w.A, D = w.duty, tr = w.S * D, legL = a.legL ||= r.len('thigh_l', 'calf_l') + r.len('calf_l', 'foot_l'), armL = a.armL ||= r.len('upperarm_l', 'lowerarm_l') + r.len('lowerarm_l', 'hand_l'), hip = a.hip ||= S.thigh_l.p.y - S.foot_l.p.y;
  const Z = (k, x, fr, z) => sp.to(k, x, fr * f, z, dt), be = Z('be', P.be, 3.2, .55), tw = Z('tw', P.tw, 3.6, .55), si = Z('si', P.si, 2.4, .45), hp = Z('hp', P.hp, 4.2, .5), hy = Z('hy', P.hy, 4.5, .55), hr = Z('hr', P.hr, 3, .4), px = Z('px', P.px, 3, .6), pz = Z('pz', P.pz, 4, .7), c0 = Z('cr', P.cr, 3.4, .5), c = cos(T2 * ph), bad = w.bad || 0;
  const need = hip - sqrt(max(.01, (legL * .985) ** 2 - (tr * A * .5) ** 2)), dip = bad ? .05 * A * max(0, cos(T2 * (ph - D * .5 - (bad < 0 ? .5 : 0)))) : 0, bob = .024 * A * (w.run ? -1.8 : 1) * cos(T2 * 2 * (ph - D * .5));
  r.reset(); r.off.set(px + .036 * A * cos(T2 * (ph - D / 2)), -max(need, c0) - dip + bob, pz * .55); if (a.lay) r.off.y -= a.lay * (hip - .16);
  r.turn('pelvis', be * .30, -.13 * A * c + tw * .25, si * .3 + .05 * A * sin(T2 * ph)); r.turn('spine_01', be * .30, .10 * A * c + tw * .25, si * .35 - .04 * A * sin(T2 * ph)); r.turn('spine_03', be * .40 + sin(a.t * 1.7) * .02, .16 * A * c + tw * .5, si * .35); r.chain(S.spine_03);
  // 足: 着いている間は床に対して動かさない
  for (const [s, m] of [['l', 1], ['r', -1]]) {
    const u0 = mod(ph + (m > 0 ? 0 : w.off ?? .5)), B = S['foot_' + s], drag = bad === m; let z, y, pt;
    if (u0 < D) { const u = u0 / D, h = sm(.62, 1, u); z = (.5 - u) * tr; y = h * .075; pt = h * .7; } else { const u = (u0 - D) / (1 - D), e = u * u * (3 - 2 * u); z = (e - .5) * tr; y = .075 * (1 - u) + w.lift * sin(PI * u) * (drag ? .12 : 1); pt = .7 * (1 - sm(0, .6, u)) - .3 * sm(.6, 1, u); if (drag) { y = min(y, .03); pt = .5 * (1 - u); } }
    y *= A; pt *= A; z = z * A + (w.stag || 0) * m * (1 - A); const st = m * (w.w ?? .11), to = (drag ? .7 : .12) * m; if (a.lay) z += a.lay * (m > 0 ? .34 : -.30);
    r.ik('thigh_' + s, 'calf_' + s, 'foot_' + s, _t.set(st + (drag ? m * .06 : 0), B.p.y + y, z), _p.set(m * (.22 + (drag ? .25 : 0)), 0, 1)); const q = S['ball_' + s].p, fy = q.y - B.p.y, fz = q.z - B.p.z, yy = fy * cos(pt) - fz * sin(pt), zz = fy * sin(pt) + fz * cos(pt); r.aim('foot_' + s, 'ball_' + s, zz * sin(to), yy, zz * cos(to));
  }
  // 腕: 手先の位置から肘を決める
  const sw = (w.arm ?? .25) * A * c; q2.setFromEuler(e1.set(be * .28, tw + .13 * A * c, si * .8, 'YXZ'));   // 前かがみでも、手は前へ伸ばす
  for (const [s, m] of [['l', 1], ['r', -1]]) {
    const q = m > 0 ? P.L : P.R, x = Z(s + 'x', q[0], 4.6, .5), y = Z(s + 'y', q[1], 4.6, .5), z = Z(s + 'z', q[2] - m * sw, 4.6, .5), up = sm(-.1, .9, y); r.turn('clavicle_' + s, 0, -m * z * .16, m * (up * .35 - .02)); r.chain(S['upperarm_' + s]);
    _h.set(m * x, y, z); const n = _h.length(); if (n > .97) _h.multiplyScalar(.97 / n); _h.applyQuaternion(q2).multiplyScalar(armL).add(S['upperarm_' + s].P); r.ik('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, _h, _p.set(m * (.42 + .9 * up), -.75 + 1.0 * up, -.7 + .65 * up).applyQuaternion(q2));
    const cr = Z(s + 'c', P.cl, 5, .7), hv = sp.v[s + 'y']?.v || 0; r.turn('hand_' + s, .25 - cl(hv * .10, -.5, .5) + cr * .2, 0, 0); for (const k of F) { r.turn(`${k}_01_${s}`, 0, 0, -m * (.12 + cr * .5)); r.turn(`${k}_02_${s}`, 0, 0, -m * (.35 + cr * .7)); r.turn(`${k}_03_${s}`, 0, 0, -m * (.25 + cr * .4)); }
  }
  // 顔: 体が揺れても、相手を見続ける
  r.turn('neck_01', -be * .35, -tw * .3, hr * .3); r.chain(S.neck_01); S.head.Q.copy(S.neck_01.R).invert().multiply(q1.setFromEuler(e1.set(hp + (a.limp || 0) * .9, hy, hr + si * .3, 'YXZ')));
  if (a.limp) { S.head.Q.slerp(q2.identity(), a.limp * .7); }
}
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler();
/** 四つ足や手の運び。1周期の中の位置から、前後のずれと持ち上げ量を返す */
export function step(u0, D, tr, lift) { u0 = mod(u0); if (u0 < D) return [(.5 - u0 / D) * tr, 0]; const u = (u0 - D) / (1 - D), e = u * u * (3 - 2 * u); return [(e - .5) * tr, lift * sin(PI * u)]; }
