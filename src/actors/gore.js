// 怪物の体の壊れ方。骨に、裂けた肉・骨・余分な腕などを付ける。どの部品を付けるかは LOOK で決める
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/utils/BufferGeometryUtils.js';
import { V, Q, sin, cos, PI, max, abs } from './math.js';
import { patch } from '../render/world.js';

/** 個体ごとの見た目。tone 肌の色 / rot 傷みの広さ / tall 背の高さ / parts 付ける部品 / odd 動きのくせ */
export const LOOK = {
  far: { tone: 0xffffff, rot: 0.75, parts: ['tongue', 'lumps', 'spur'], odd: 'snap' },
  burst: { tone: 0xc98a78, rot: 1, parts: ['arms', 'spur'], odd: 'flail' },
  corpse: { tone: 0xa9b394, rot: 0.9, parts: ['ribs', 'guts'], odd: 'snap' },
  drop: { tone: 0xffffff, rot: 0.8, parts: ['spine', 'eyes'], odd: 'snap' },
  back: { tone: 0xd8d8c4, rot: 0.7, parts: ['spine', 'backeyes', 'tongue'], odd: 'shake' },
  rise: { tone: 0xd6a58c, rot: 0.9, parts: ['lumps', 'arms'], odd: 'snap' },
  wall: { tone: 0xa7bda2, rot: 1, parts: ['tongue', 'lumps', 'spine'], odd: 'shake' },
  hang: { tone: 0xcbb2b4, rot: 1, parts: ['guts', 'ribs', 'tongue'], odd: 'shake' },
  through: { tone: 0x4a4648, rot: 1, parts: ['eyes', 'lumps', 'spur', 'spine'], odd: 'flail' },
  dark: { tone: 0xb8bcc4, rot: 0.8, tall: 1.13, parts: ['maw', 'eyes'], odd: 'shake' },
  over: { tone: 0xb98e86, rot: 1, parts: ['guts', 'spine', 'eyes'], odd: 'snap', belly: true },
};
/** 1000回目から加わる、さらにひどい壊れ方 */
export const WORSE = {
  far: ['eyes', 'ribs'],
  burst: ['maw', 'eyes'],
  corpse: ['arms', 'eyes'],
  drop: ['guts', 'tongue'],
  back: ['arms', 'lumps'],
  rise: ['ribs', 'eyes', 'tongue'],
  wall: ['eyes', 'guts'],
  hang: ['arms', 'spur'],
  through: ['maw', 'arms'],
  dark: ['arms', 'spine', 'tongue'],
  over: ['tongue', 'lumps', 'arms'],
};
/** 見た目を決める。worse の時は、部品と傷みを増やし、血を流し続ける */
export const lookOf = (n, worse) =>
  worse
    ? {
        ...LOOK[n],
        rot: LOOK[n].rot + 0.3,
        tall: (LOOK[n].tall || 1) * 1.05,
        wet: 1,
        parts: [...LOOK[n].parts, ...WORSE[n]],
      }
    : LOOK[n];
const MAT = {
  flesh: { color: 0x3d0d0a, roughness: 0.24 },
  dark: { color: 0x0c0304, roughness: 0.2 },
  bone: { color: 0x9a8a62, roughness: 0.5 },
  gut: { color: 0x5a2522, roughness: 0.16 },
  eye: { color: 0xb9ae86, roughness: 0.08 },
  pupil: { color: 0x050202, roughness: 0.1 },
  skin: { color: 0x77776a, roughness: 0.45 },
};
// ---- 形の部品（どれも、基本姿勢の体の座標で作る）
const at = (g, p, dir, s = 1) => {
  // y 軸を dir へ向けて p に置く
  g.scale(s, s, s);
  if (dir) g.applyQuaternion(new Q().setFromUnitVectors(new V(0, 1, 0), dir.clone().normalize()));
  return g.translate(p.x, p.y, p.z);
};
const cone = (p, dir, l, r) => at(new THREE.ConeGeometry(r, l, 6, 2).translate(0, l * 0.42, 0), p, dir);
const ball = (p, r, k = [1, 1, 1], n = 10) =>
  new THREE.SphereGeometry(r, n, n * 0.7).scale(...k).translate(p.x, p.y, p.z);
const tube = (pts, r, n = 14, m = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, m);
/** でこぼこにする */
const rough = (g, a, f = 40) => {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      n = sin(x * f + 1.3) * sin(y * f * 1.1 + 0.7) * sin(z * f * 0.9 + 2.1);
    p.setXYZ(i, x + n * a, y + n * a * 0.8, z + n * a);
  }
  g.computeVertexNormals();
  return g;
};
/** 体の表面の位置。骨の点から dir の向きに、いちばん外側の頂点を探す */
function skinAt(mob, o, dir, r = 0.055) {
  let best = 0;
  const d = dir.clone().normalize(),
    v = new V();
  mob.root.traverse(m => {
    if (!m.isSkinnedMesh || m.material.name === 'teeth') return;
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).sub(o);
      const t = v.dot(d);
      if (t > best && t < 0.42 && v.lengthSq() - t * t < r * r) best = t;
    }
  });
  return o.clone().addScaledVector(d, best || 0.1);
}
const cache = new Map(); // 同じ見た目の形は、1度だけ作る

class Kit {
  constructor(mob) {
    this.mob = mob;
    this.l = {};
  }
  b(k) {
    return this.mob.rig.b[k].p.clone();
  }
  add(bone, mat, ...g) {
    (this.l[bone + ' ' + mat] ||= []).push(...g);
  }
  skin(o, x, y, z, r) {
    return skinAt(this.mob, o, new V(x, y, z), r);
  }
}
const PARTS = {
  /** 胸が裂けて、あばらが外へ開いている */
  ribs(k) {
    const c = k.b('spine_03').lerp(k.b('spine_02'), 0.35),
      f = k.skin(c, 0, 0, 1);
    k.add('spine_03', 'dark', rough(ball(f.clone().add(new V(0, 0, -0.035)), 0.105, [0.85, 1.35, 0.5], 14), 0.012));
    k.add(
      'spine_03',
      'flesh',
      rough(ball(f.clone().add(new V(0.012, -0.03, -0.012)), 0.05, [0.9, 1.3, 0.75], 12), 0.01, 70),
    );
    for (let i = 0; i < 5; i++)
      for (const m of [-1, 1]) {
        const y = f.y + 0.105 - i * 0.05,
          o = 0.045 + 0.012 * ((i * 7 + m) % 3);
        k.add(
          'spine_03',
          'bone',
          tube(
            [
              new V(m * 0.108, y + 0.012, f.z - 0.05),
              new V(m * 0.112, y, f.z + 0.012),
              new V(m * 0.078, y - 0.012, f.z + o),
              new V(m * 0.034, y - 0.026, f.z + o + 0.022),
            ],
            0.0085,
            10,
            5,
          ),
        );
      }
  },
  /** 腹に開いた、もう1つの口 */
  maw(k) {
    const c = k.b('spine_01').lerp(k.b('spine_02'), 0.4),
      f = k.skin(c, 0, 0, 1);
    k.add('spine_01', 'dark', rough(ball(f.clone().add(new V(0, 0, -0.03)), 0.12, [0.62, 1.5, 0.42], 14), 0.008));
    k.add(
      'spine_01',
      'flesh',
      rough(
        new THREE.TorusGeometry(0.1, 0.021, 8, 26).scale(0.68, 1.65, 1).translate(f.x, f.y, f.z + 0.004),
        0.009,
        60,
      ),
    );
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * 2 * PI,
        p = new V(f.x + cos(a) * 0.062, f.y + sin(a) * 0.152, f.z + 0.008);
      k.add('spine_01', 'bone', cone(p, new V(-cos(a), -sin(a) * 0.6, 0.75), 0.05 + 0.02 * ((i * 5) % 3), 0.0095));
    }
  },
  /** 背骨が皮を破って並ぶ */
  spine(k) {
    const l = ['spine_01', 'spine_02', 'spine_03', 'neck_01'];
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const o = k.b(l[i]).lerp(k.b(l[i + 1]), j / 3),
          p = k.skin(o, 0, 0, -1, 0.06),
          h = 0.075 + 0.045 * sin(((i * 3 + j) / 8) * PI);
        k.add(
          l[i],
          'bone',
          rough(
            cone(p.clone().add(new V(0, 0, 0.012)), new V(((i + j) % 2) * 0.24 - 0.12, 0.5, -1), h, 0.017),
            0.003,
            90,
          ),
        );
        k.add(l[i], 'flesh', rough(ball(p, 0.028, [1, 0.9, 0.55]), 0.007, 80));
      }
  },
  /** 顔と首と肩に増えた目 */
  eyes(k) {
    const h = k.b('head'),
      n = k.b('neck_01');
    for (const [bone, o, x, y, z, r] of [
      ['head', h, 0.75, 0.55, 0.65, 0.02],
      ['head', h, 0.95, 0.35, 0.3, 0.026],
      ['head', h, 0.55, 0.95, 0.5, 0.015],
      ['head', h, 0.9, 0.85, 0.15, 0.019],
      ['head', h, -0.6, 1.0, 0.45, 0.014],
      ['neck_01', n, 0.9, 0.2, 0.5, 0.017],
      ['spine_03', n, 1, -0.75, 0.75, 0.024],
      ['spine_03', n, 0.8, -1, 1, 0.017],
      ['spine_03', n, -0.7, -0.9, 0.9, 0.021],
    ])
      eye(
        k,
        bone,
        k.skin(o.clone().add(new V(0, bone === 'head' ? 0.06 : 0, 0)), x, y, z),
        r,
        new V(x * 0.4, y * 0.1, 1),
      );
  },
  /** 背中いっぱいの目。こちらに背を向けて立つ怪物に付ける */
  backeyes(k) {
    for (let i = 0; i < 9; i++) {
      const o = k.b('spine_01').lerp(k.b('neck_01'), 0.12 + ((i * 0.37) % 0.8)),
        x = (((i * 5) % 9) / 8) * 1.5 - 0.75,
        bone = o.y > k.b('spine_03').y ? 'spine_03' : o.y > k.b('spine_02').y ? 'spine_02' : 'spine_01';
      eye(
        k,
        bone,
        k.skin(o.add(new V(x * 0.12, 0, 0)), x * 0.3, 0, -1),
        0.017 + 0.011 * (i % 3),
        new V(x * 0.3, 0.1, -1),
      );
    }
  },
  /** 首や肩のこぶ */
  lumps(k) {
    const nk = k.b('neck_01');
    for (const [bone, o, x, y, z, r] of [
      ['neck_01', nk, 1, 0.3, 0.3, 0.05],
      ['neck_01', nk, 0.7, 0.7, -0.4, 0.038],
      ['spine_03', nk, 1, -0.35, 0.2, 0.068],
      ['spine_03', nk, 0.9, -0.8, 0.8, 0.045],
      ['head', k.b('head').add(new V(0, 0.05, 0)), 1, 0.5, -0.2, 0.05],
      ['head', k.b('head').add(new V(0, 0.05, 0)), 0.8, 1, -0.5, 0.04],
      ['spine_03', nk, -1, -0.5, -0.3, 0.05],
    ]) {
      const n = new V(x, y, z).normalize(),
        p = k.skin(o, x, y, z).addScaledVector(n, -r * 0.62);
      k.add(bone, 'skin', rough(ball(p, r, [1, 1.15, 1], 16), r * 0.3, 1.9 / r));
      for (let i = 0; i < 3; i++) {
        const q = p.clone().addScaledVector(n, r * 0.86);
        q.x += sin(i * 2.3 + x) * r * 0.42;
        q.y += cos(i * 2.9 + y) * r * 0.5;
        k.add(bone, 'flesh', rough(ball(q, r * (0.3 - i * 0.05), [1, 1, 1], 8), r * 0.07, 90));
      }
    }
  },
  /** 折れた腕の骨が、皮を突き破っている */
  spur(k) {
    const e = k.b('lowerarm_r'),
      h = k.b('hand_r'),
      d = h.clone().sub(e).normalize(),
      p = e.clone().lerp(h, 0.42);
    k.add(
      'lowerarm_r',
      'bone',
      cone(p, new V(d.x * -0.5, d.y * -0.5 + 0.8, -0.7), 0.19, 0.017),
      cone(p.clone().addScaledVector(d, 0.04), new V(d.x, 0.7, -0.5), 0.1, 0.012),
    );
    k.add('lowerarm_r', 'flesh', rough(ball(p, 0.045, [1.2, 1, 1]), 0.012, 80));
    const q = k.b('upperarm_l').lerp(k.b('lowerarm_l'), 0.12);
    k.add('upperarm_l', 'bone', cone(q, new V(0.35, 1, -0.2), 0.15, 0.018));
    k.add('upperarm_l', 'flesh', rough(ball(q.add(new V(0, 0.03, 0)), 0.06), 0.014, 70));
  },
};
function eye(k, bone, p, r, look) {
  const d = look.normalize();
  k.add(bone, 'flesh', rough(ball(p.clone().addScaledVector(d, -r * 0.35), r * 1.35, [1, 1, 0.8]), r * 0.2, 120));
  k.add(bone, 'eye', ball(p, r));
  k.add(bone, 'pupil', ball(p.clone().addScaledVector(d, r * 0.62), r * 0.52));
}
const mats = (mob, tone, wet) => {
  const o = {};
  return n =>
    (o[n] ||= (() => {
      const m = patch(new THREE.MeshStandardMaterial({ ...MAT[n], envMapIntensity: n === 'bone' ? 0.4 : 1.2 }), {
        edge: 0xff3b2a,
        gore: n === 'skin' ? 1 : 0,
        rot: 0.9,
        wet,
      });
      if (n === 'skin') m.color.multiply(new THREE.Color(tone));
      m.name = 'gore_' + n;
      return m;
    })());
};
const simple = g => {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  return g;
};
/** 骨に付いて動く入れ物。中では、基本姿勢の体の座標がそのまま使える */
function holder(mob, bone) {
  const h = new THREE.Group();
  h.matrixAutoUpdate = false;
  h.matrix.copy(mob.rig.b[bone].m).invert();
  mob.rig.b[bone].o.add(h);
  return h;
}
const mesh = (g, m) => {
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  return o;
};
/** 怪物に部品を付ける。戻り値は、毎回の更新で動かす関数 */
export function dress(mob, look) {
  const M = mats(mob, look.tone, look.wet || 0),
    key = mob.kind + look.parts.join();
  let shapes = cache.get(key);
  if (!shapes) {
    const k = new Kit(mob);
    for (const p of look.parts) PARTS[p]?.(k);
    shapes = Object.entries(k.l).map(([n, g]) => [...n.split(' '), mergeGeometries(g.map(simple))]);
    cache.set(key, shapes);
  }
  for (const [bone, mat, g] of shapes) holder(mob, bone).add(mesh(g, M(mat)));
  const live = [];
  if (look.parts.includes('guts')) live.push(guts(mob, M));
  if (look.parts.includes('tongue')) live.push(tongue(mob, M));
  if (look.parts.includes('arms')) live.push(arms(mob, M));
  return (t, wild) => live.forEach(f => f(t, wild));
}
const qw = new Q(),
  qe = new THREE.Euler(),
  qs = new Q();
/** 体がどう傾いても、下へ垂れて揺れる */
function dangle(h, pv, t, i, a) {
  h.getWorldQuaternion(qw).invert();
  pv.quaternion
    .copy(qw)
    .multiply(qs.setFromEuler(qe.set(sin(t * 2.3 + i) * a - a * 0.6, 0, sin(t * 1.9 + i * 2.1) * a)));
}
/** 腹から垂れた腸 */
function guts(mob, M) {
  const b = mob.rig.b,
    c = b.spine_01.p.clone().lerp(b.pelvis.p, 0.15),
    h = holder(mob, 'spine_01'),
    f = skinAt(mob, c, new V(0, 0, 1)),
    pv = [];
  h.add(mesh(rough(ball(f.clone().add(new V(0, 0, -0.03)), 0.085, [1.1, 0.75, 0.6], 12), 0.014, 60), M('flesh')));
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group(),
      l = [0.42, 0.62, 0.3, 0.5][i],
      s = i % 2 ? 1 : -1,
      pts = [0, 0.18, 0.36, 0.55, 0.75, 1].map(
        (k, j) => new V(sin(j * 2.1 + i) * 0.032 * s, -l * k, cos(j * 1.7 + i) * 0.028),
      );
    g.position.copy(f).add(new V((i - 1.5) * 0.034, -0.02, 0.004));
    g.add(mesh(rough(tube(pts, 0.017 + 0.004 * (i % 2), 22, 7), 0.006, 90), M('gut')));
    h.add(g);
    pv.push(g);
  }
  return (t, w) => pv.forEach((g, i) => dangle(h, g, t, i, 0.12 + w * 0.3));
}
/** 口から垂れる長い舌 */
function tongue(mob, M) {
  const h = holder(mob, 'head'),
    g = new THREE.Group(),
    p = mob.rig.b.head.p;
  const pts = [0, 0.1, 0.24, 0.42, 0.62].map(
      (y, i) => new V(sin(i * 1.4) * 0.012, -y * 0.72, [0, 0.022, 0.03, 0.022, 0.03][i]),
    ),
    s = tube(pts, 0.016, 16, 7).scale(1.45, 1, 0.7);
  g.position.set(p.x, p.y - 0.035, p.z + 0.088);
  g.add(mesh(rough(s, 0.004, 70), M('gut')));
  h.add(g);
  return (t, w) => dangle(h, g, t * 1.4, 3, 0.16 + w * 0.5);
}
/** 背中から生えた、余分な腕 */
function arms(mob, M) {
  const n = mob.rig.b.neck_01.p,
    h = holder(mob, 'spine_03'),
    L = [];
  for (const m of [-1, 1]) {
    const j = [0, 1, 2].map(() => new THREE.Group()),
      len = [0.4, 0.46],
      limb = (l, a, b) => rough(new THREE.CylinderGeometry(b, a, l, 8, 6).translate(0, l / 2, 0), 0.006, 60);
    j[0].position.set(m * 0.09, n.y - 0.13, n.z - 0.05);
    j[0].add(mesh(limb(len[0], 0.034, 0.022), M('skin')), mesh(rough(ball(new V(), 0.062), 0.014, 60), M('flesh')));
    j[1].position.y = len[0];
    j[1].add(mesh(limb(len[1], 0.024, 0.015), M('skin')), mesh(ball(new V(), 0.03), M('bone')));
    j[2].position.y = len[1];
    j[2].add(
      mesh(
        mergeGeometries(
          [
            ball(new V(0, 0.04, 0), 0.034, [1, 1.3, 0.5], 8),
            ...[-1.5, -0.5, 0.5, 1.5].map(i => cone(new V(i * 0.016, 0.07, 0), new V(i * 0.14, 1, 0.35), 0.17, 0.0095)),
          ].map(simple),
        ),
        M('skin'),
      ),
    );
    j[0].add(j[1]);
    j[1].add(j[2]);
    h.add(j[0]);
    L.push([m, j]);
  }
  return (t, w) => {
    for (const [m, j] of L) {
      const a = sin(t * 1.6 + m) * 0.22,
        q = abs(sin(t * 0.9 + m * 2)) > 0.86 ? sin(t * 38) * 0.16 : 0; // 時々、けいれんする
      j[0].rotation.set(0.5 + a + w * 0.5 + q, 0, -m * (0.85 + 0.25 * sin(t * 1.1 + m)));
      j[1].rotation.set(1.05 + 0.35 * sin(t * 2.1 + m * 2) - w * 0.6 + q, 0, m * 0.5);
      j[2].rotation.set(0.6 + 0.6 * sin(t * 2.9 + m), 0.4 * m, 0);
    }
  };
}
