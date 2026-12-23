// ボスのまわりの演出: 舞い上がる火の粉、足もとの黒い霧、爪の軌跡
import * as THREE from 'three';
import { V, sin, cos, PI, min, max, clamp, rnd } from './math.js';
import { blobTex } from './rig.js';

const N = 34, // 火の粉
  M = 16, // 霧
  L = 14; // 軌跡の長さ（コマ数）
const o = new THREE.Object3D(),
  col = new THREE.Color(),
  tip = new V(),
  root = new V();
export class Aura {
  constructor(w, body) {
    this.w = w;
    const add = m => ((m.frustumCulled = false), w.scene.add(m), (w.noRefl ||= []).push(m), m);
    this.fire = add(
      new THREE.InstancedMesh(
        new THREE.OctahedronGeometry(1, 0),
        new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
        N,
      ),
    );
    this.sparks = [...Array(N)].map(() => ({ p: new V(), v: new V(), l: 0, L: 1, s: 0, a: rnd(0, 9) }));
    this.fog = add(
      new THREE.InstancedMesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.42, depthWrite: false }),
        M,
      ),
    );
    this.fog.renderOrder = 2;
    this.puffs = [...Array(M)].map((_, i) => ({ a: (i / M) * PI * 2, k: rnd(0, 1), s: rnd(0.5, 1), d: rnd(5, 8) }));
    this.trail = [1, 0].map(right => {
      const g = new THREE.BufferGeometry(),
        ix = [];
      for (let i = 0; i < L - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setIndex(ix);
      for (const k of ['position', 'color'])
        g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(L * 6), 3).setUsage(THREE.DynamicDrawUsage));
      const m = add(
        new THREE.Mesh(
          g,
          new THREE.MeshBasicMaterial({
            vertexColors: true,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        ),
      );
      return { m, h: [], s: right ? 'r' : 'l' };
    });
    this.body = body;
  }
  step(dt) {
    const B = this.body,
      heat = clamp(0.35 + (4 - B.left) * 0.14 + B.cast * 0.4 + B.up * 0.6 + B.rush * 0.5 + B.stag * 0.6, 0, 1.6),
      seen = B.shown && B.g.visible; // 体が見えない間は、火の粉も霧も出さない
    this.sparks.forEach((q, i) => {
      if (!B.g.visible) q.l = 0;
      if ((q.l -= dt) <= 0 && seen && Math.random() < heat * 0.16) {
        const c = B.cores[(Math.random() * 4) | 0];
        q.p.copy(c.hp > 0 ? c.p : B.g.position);
        if (c.hp <= 0) q.p.y = rnd(0.1, 1.5);
        q.p.x += rnd(-0.16, 0.16);
        q.p.z += rnd(-0.05, 0.16);
        q.v.set(rnd(-0.16, 0.16), rnd(0.25, 0.7), rnd(-0.05, 0.2));
        q.l = q.L = rnd(0.9, 2.1);
        q.s = rnd(0.003, 0.0085);
      }
      const k = q.l > 0 ? clamp(q.l / q.L) : 0;
      q.p.addScaledVector(q.v, dt);
      q.p.x += sin(q.a + q.l * 5) * 0.12 * dt;
      o.position.copy(q.p);
      o.rotation.set(q.l * 4, q.a, 0);
      o.scale.setScalar(q.s * min(1, k * 3, (1 - k) * 8 + 0.2) * (k > 0));
      o.scale.y *= 1.7;
      o.updateMatrix();
      this.fire.setMatrixAt(i, o.matrix);
      this.fire.setColorAt(i, col.setRGB(5, 0.5 + k * 1.7, 0.08 + k * 0.25));
    });
    this.puffs.forEach((q, i) => {
      if ((q.k += dt / q.d) > 1) q.k -= 1;
      const f = sin(q.k * PI),
        r = 0.34 + q.k * 0.45;
      o.position.set(
        B.g.position.x + sin(q.a + B.t * 0.12) * r,
        0.1 + q.k * 0.42 * q.s,
        B.g.position.z + cos(q.a + B.t * 0.12) * r * 0.7,
      );
      o.rotation.set(0, 0, q.a + q.k * 1.4);
      o.scale.setScalar(seen ? (0.55 + q.k * 0.75) * f * q.s : 0);
      o.scale.y *= 0.62;
      o.updateMatrix();
      this.fog.setMatrixAt(i, o.matrix);
    });
    this.fire.instanceMatrix.needsUpdate = this.fog.instanceMatrix.needsUpdate = true;
    this.fire.instanceColor.needsUpdate = true;
    // 爪の軌跡: 手が速く動いた時だけ光る
    for (const q of this.trail) {
      B.worldP('middle_03_' + q.s, tip.set(0, 0, 0), tip);
      B.worldP('hand_' + q.s, root.set(0, 0, 0), root);
      const last = q.h[0],
        v = last && dt > 0 ? last.t.distanceTo(tip) / dt : 0,
        hot = seen && B.act && v > 5 ? clamp((v - 6) / 12) : 0;
      if (v > 40) q.h.length = 0;
      q.h.unshift({ t: tip.clone().lerp(root, -0.5), r: tip.clone().lerp(root, -0.3), hot });
      if (q.h.length > L) q.h.pop();
      const p = q.m.geometry.attributes.position,
        c = q.m.geometry.attributes.color;
      for (let i = 0; i < L; i++) {
        const e = q.h[min(i, q.h.length - 1)],
          k = e.hot * max(0, 1 - i / (L - 1)) ** 1.6;
        p.setXYZ(i * 2, e.t.x, e.t.y, e.t.z);
        p.setXYZ(i * 2 + 1, e.r.x, e.r.y, e.r.z);
        c.setXYZ(i * 2, 0.75 * k, 0.09 * k, 0.03 * k);
        c.setXYZ(i * 2 + 1, 0.03 * k, 0, 0);
      }
      p.needsUpdate = c.needsUpdate = true;
    }
  }
  remove() {
    const all = [this.fire, this.fog, ...this.trail.map(q => q.m)];
    this.w.scene.remove(...all);
    this.w.noRefl = this.w.noRefl.filter(x => !all.includes(x));
    for (const m of all) {
      m.geometry.dispose();
      m.material.dispose();
      m.dispose?.();
    }
  }
}
