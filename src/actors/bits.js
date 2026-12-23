import * as THREE from 'three';
import { V, min, rnd, _a } from './math.js';

/** 細かい破片・火花・煙 */
export class Bits {
  constructor(w, n = 420) {
    this.n = n;
    this.i = 0;
    this.m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), n);
    this.m.frustumCulled = false;
    this.d = Array.from({ length: n }, () => ({ l: 0, p: new V(), v: new V(), s: 0, g: 0 }));
    this.o = new THREE.Object3D();
    const c = new THREE.Color(0, 0, 0);
    for (let i = 0; i < n; i++) {
      this.o.scale.setScalar(0);
      this.o.updateMatrix();
      this.m.setMatrixAt(i, this.o.matrix);
      this.m.setColorAt(i, c);
    }
    w.scene.add(this.m);
  }
  add(p, k, col, o = {}) {
    const c = new THREE.Color();
    for (let i = 0; i < k; i++) {
      const j = (this.i = (this.i + 1) % this.n),
        d = this.d[j];
      d.l = d.L = rnd(0.3, 1) * (o.life ?? 0.8);
      d.p.copy(p).add(_a.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(o.r ?? 0.04));
      d.v.set(rnd(-1, 1), rnd(-0.3, 1.2), rnd(-1, 1)).multiplyScalar(o.v ?? 2);
      if (o.dir) d.v.addScaledVector(o.dir, o.v ?? 2);
      d.s = rnd(0.4, 1) * (o.s ?? 0.025);
      d.g = o.g ?? 6;
      c.set(col[(Math.random() * col.length) | 0]);
      if (o.hot) c.multiplyScalar(o.hot);
      this.m.setColorAt(j, c);
    }
    this.m.instanceColor.needsUpdate = true;
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      const d = this.d[i];
      if (d.l <= 0 && !d.z) continue;
      d.l -= dt;
      d.v.y -= d.g * dt;
      d.p.addScaledVector(d.v, dt);
      if (d.p.y < 0.01 && d.g > 0) {
        d.p.y = 0.01;
        d.v.y *= -0.35;
        d.v.x *= 0.6;
        d.v.z *= 0.6;
      }
      const k = d.l > 0 ? d.s * min(1, (d.l / d.L) * 2) : 0;
      d.z = d.l > 0;
      this.o.position.copy(d.p);
      this.o.scale.setScalar(k);
      this.o.rotation.set(d.l * 7, d.l * 5, 0);
      this.o.updateMatrix();
      this.m.setMatrixAt(i, this.o.matrix);
    }
    this.m.instanceMatrix.needsUpdate = true;
  }
}
