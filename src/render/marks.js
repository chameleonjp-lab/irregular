// 壁や床に残った跡。下の色を暗くするだけなので、照明が消えれば一緒に見えなくなる
import * as THREE from 'three';

const PI = Math.PI,
  R = (a, b) => a + Math.random() * (b - a),
  N = 4; // 1枚の絵を 4×4 に分けて使う
/** 縦線4本に斜め1本で5つ。誰かが、くり返しの数を数えた跡 */
function tally(x, w, h) {
  x.lineCap = 'round';
  for (let r = 0; r < 4; r++)
    for (let g = 0; g < 4; g++) {
      if (r === 3 && g === 3) continue;
      const ox = 14 + g * (w / 4 - 3),
        oy = 16 + r * (h / 4 - 3);
      x.strokeStyle = `rgba(${R(52, 80) | 0},14,10,${R(0.75, 0.95)})`;
      for (let i = 0; i < 5; i++) {
        x.lineWidth = R(2.4, 4.2);
        x.beginPath();
        if (i < 4) {
          x.moveTo(ox + i * 9 + R(-1, 1), oy + R(-3, 2));
          x.quadraticCurveTo(ox + i * 9 + R(-2, 2), oy + 18, ox + i * 9 + R(-2, 2), oy + 36 + R(-3, 5));
        } else {
          x.moveTo(ox - 5, oy + 30 + R(-3, 3));
          x.lineTo(ox + 34, oy + 6 + R(-3, 3));
        }
        x.stroke();
      }
    }
}
function hand(x, cx, cy, s, a, col) {
  x.save();
  x.translate(cx, cy);
  x.rotate(a);
  x.scale(s, s);
  x.fillStyle = x.strokeStyle = col;
  x.beginPath();
  x.ellipse(0, 12, 17, 20, 0, 0, 7);
  x.fill();
  x.lineCap = 'round';
  for (const [i, l] of [36, 44, 42, 32].entries()) {
    x.lineWidth = 8;
    x.beginPath();
    x.moveTo(-13 + i * 8.6, -4);
    x.lineTo(-19 + i * 12.6, -l);
    x.stroke();
  }
  x.beginPath();
  x.moveTo(13, 10);
  x.lineTo(33, -8);
  x.stroke();
  x.restore();
}
const drip = (x, X, Y, l, w, c) => {
  const g = x.createLinearGradient(0, Y, 0, Y + l);
  g.addColorStop(0, c);
  g.addColorStop(1, 'rgba(40,5,4,.15)');
  x.strokeStyle = g;
  x.lineWidth = w;
  x.lineCap = 'round';
  x.beginPath();
  x.moveTo(X, Y);
  x.lineTo(X + R(-2, 2), Y + l);
  x.stroke();
};
const RED = a => `rgba(${R(86, 122) | 0},16,12,${a})`;
const DRAW = [
  tally,
  (x, w, h) => {
    // 手の跡が、下へずり落ちる
    for (const [cx, cy, s, a] of [
      [70, 66, 1, -0.2],
      [172, 88, 1.05, 0.28],
    ]) {
      hand(x, cx, cy, s, a, RED(0.86));
      for (let i = -2; i < 3; i++) drip(x, cx + i * 9, cy + 14, R(60, 130), R(3, 8), RED(0.7));
    }
  },
  (x, w, h) => {
    // 飛び散った跡
    for (let i = 0; i < 90; i++) {
      const a = R(0, 2 * PI),
        d = R(0, 1) ** 1.6 * 112;
      x.fillStyle = RED(R(0.5, 0.95));
      x.beginPath();
      x.ellipse(
        w / 2 + Math.cos(a) * d,
        h * 0.4 + Math.sin(a) * d * 0.8,
        R(1, 13) * (1 - d / 150),
        R(1, 9) * (1 - d / 150),
        a,
        0,
        7,
      );
      x.fill();
    }
    for (let i = 0; i < 8; i++) drip(x, w / 2 + R(-50, 50), h * 0.42, R(40, 135), R(2, 6), RED(0.8));
  },
  (x, w, h) => {
    // 爪で引っかいた跡
    for (let k = 0; k < 3; k++) {
      const ox = R(20, 90),
        oy = R(14, 90);
      for (let i = 0; i < 4; i++) {
        x.strokeStyle = `rgba(16,12,10,${R(0.7, 0.95)})`;
        x.lineWidth = R(2, 5);
        x.beginPath();
        x.moveTo(ox + i * 14, oy + R(-6, 6));
        x.quadraticCurveTo(ox + i * 15 + 34, oy + 60, ox + i * 14 + 66, oy + 128 + R(-12, 12));
        x.stroke();
      }
    }
  },
  (x, w, h) => {
    // 床を引きずった跡
    for (let i = 0; i < 34; i++) {
      x.strokeStyle = RED(R(0.07, 0.24));
      x.lineWidth = R(3, 20);
      x.beginPath();
      const X = w / 2 + R(-46, 46);
      x.moveTo(X, -8);
      x.bezierCurveTo(X + R(-16, 16), h * 0.3, X + R(-16, 16), h * 0.7, X + R(-8, 8), h + 8);
      x.stroke();
    }
  },
  (x, w, h) => {
    // 床のたまり
    for (let i = 0; i < 26; i++) {
      x.fillStyle = RED(R(0.1, 0.24));
      x.beginPath();
      x.ellipse(w / 2 + R(-52, 52), h / 2 + R(-44, 44), R(12, 48), R(10, 38), R(0, 3), 0, 7);
      x.fill();
    }
  },
];
function sheet() {
  const c = document.createElement('canvas'),
    q = 256;
  c.width = c.height = q * N;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  DRAW.forEach((f, i) => {
    x.save();
    x.beginPath();
    x.rect((i % N) * q, ((i / N) | 0) * q, q, q);
    x.clip();
    x.translate((i % N) * q, ((i / N) | 0) * q);
    f(x, q, q);
    x.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** 区画ごとの置き方。[絵, 場所 l左 r右 f床, 奥行き, 高さか横位置, 大きさ, 縦の比, 回転] */
const PLACE = [
  [
    ['1', 'r', 3.6, 1.35, 0.85, 1, 0],
    ['4', 'f', 2.6, 0.25, 1.0, 2.9, 0.05],
  ],
  [
    ['0', 'l', 4.0, 1.5, 1.05, 1, 0],
    ['0', 'l', 2.7, 1.62, 0.8, 1, 0.06],
    ['5', 'f', 5.6, -0.4, 1.0, 1, 0.6],
  ],
  [
    ['2', 'l', 3.4, 1.35, 1.3, 1, 0],
    ['3', 'r', 6.9, 1.2, 1.0, 1, 0],
  ],
  [
    ['3', 'l', 6.9, 1.35, 0.9, 1, 0.2],
    ['0', 'r', 4.3, 1.55, 1.1, 1, -0.03],
    ['4', 'f', 5.2, -0.3, 0.9, 2.4, -0.12],
    ['1', 'l', 3.3, 1.1, 0.8, 1, 0.3],
  ],
];
function layout(list, W) {
  const p = [],
    u = [],
    ix = [];
  for (const [n, side, z, y, s, k, a] of list) {
    const i = +n,
      b = p.length / 3;
    for (const [X, Y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const c = ((X * Math.cos(a) - Y * Math.sin(a)) * s) / 2,
        d = ((X * Math.sin(a) + Y * Math.cos(a)) * s * k) / 2,
        e = W / 2 - 0.006;
      if (side === 'f') p.push(y + c, 0.006, -z - d);
      else if (side === 'l') p.push(-e, y + d, -z - c);
      else p.push(e, y + d, -z + c);
      const m = 0.004;
      u.push(((i % N) + (X + 1) / 2) / N + (X < 0 ? m : -m), 1 - (((i / N) | 0) + (1 - Y) / 2) / N + (Y < 0 ? m : -m));
    }
    ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(ix);
  return g;
}
/** 区画 k に付ける跡。目を覚ます所と題名の場面（k<1）には付けない */
export class Marks {
  constructor(W) {
    this.g = PLACE.map(l => layout(l, W));
    this.none = new THREE.BufferGeometry();
    this.m = new THREE.MeshBasicMaterial({
      map: sheet(),
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.SrcColorFactor,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  }
  mesh() {
    const o = new THREE.Mesh(this.none, this.m);
    o.matrixAutoUpdate = false;
    o.renderOrder = 1;
    o.frustumCulled = false;
    return o;
  }
  set(o, k) {
    o.visible = k > 0;
    if (k > 0) o.geometry = this.g[k % this.g.length];
  }
}
/** 数を刻んだ壁が、進んだ距離 s の近くにあるか */
export const nearTally = (s, L) => {
  const k = Math.floor((s + 3) / L);
  return k > 0 && (k % 4 === 1 || k % 4 === 3) && Math.abs(((s + 3) % L) - 3.6) < 0.8;
};
