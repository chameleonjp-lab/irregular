import * as THREE from 'three';

export const V = THREE.Vector3,
  Q = THREE.Quaternion,
  { sin, cos, PI, min, max, abs, exp, sign } = Math;
export const clamp = (x, a = 0, b = 1) => min(b, max(a, x)),
  smooth = (a, b, x) => {
    const k = clamp((x - a) / (b - a));
    return k * k * (3 - 2 * k);
  },
  lerp = (a, b, k) => a + (b - a) * k,
  rnd = (a, b) => a + Math.random() * (b - a);
export const _a = new V(),
  _b = new V(),
  _c = new V(),
  _q = new Q(),
  _q2 = new Q(),
  _e = new THREE.Euler();
export const sphereHit = (o, d, c, r) => {
  _a.copy(c).sub(o);
  const t = _a.dot(d);
  if (t < 0) return 0;
  const q = _a.lengthSq() - t * t;
  return q > r * r ? 0 : t - Math.sqrt(r * r - q) || 0.001;
};
