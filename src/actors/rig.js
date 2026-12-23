import * as THREE from 'three';
import { clone as skClone } from '../../vendor/utils/SkeletonUtils.js';
import { V, Q, PI, min, max, clamp, rnd, _a, _b, _c, _q, _q2, _e } from './math.js';
import { patch, setU } from '../render/world.js';

/** 骨を「体から見た向き」で動かすための計算 */
export class Rig {
  constructor(root) {
    this.root = root;
    this.b = {};
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert(),
      m = new THREE.Matrix4();
    root.traverse(o => {
      if (!o.isBone) return;
      m.multiplyMatrices(inv, o.matrixWorld);
      const p = new V(),
        q = new Q(),
        s = new V();
      m.decompose(p, q, s);
      this.b[o.name] = {
        o,
        m: m.clone(),
        p,
        q,
        l: o.quaternion.clone(),
        lp: o.position.clone(),
        R: new Q(),
        Q: new Q(),
        P: new V(),
        par: null,
      };
    });
    for (const k in this.b) {
      const p = this.b[k].o.parent;
      if (p?.isBone) this.b[k].par = this.b[p.name];
    }
    this.order = [];
    const seen = new Set(),
      add = n => {
        if (seen.has(n)) return;
        if (n.par) add(n.par);
        seen.add(n);
        this.order.push(n);
      };
    Object.values(this.b).forEach(add);
    this.len = (a, b) => this.b[a].p.distanceTo(this.b[b].p);
    this.off = new V();
  }
  reset() {
    for (const n of this.order) n.Q.identity();
    this.off.set(0, 0, 0);
    this.solve();
  }
  solve(from) {
    for (const n of this.order) {
      if (n.par) {
        n.R.copy(n.par.R).multiply(n.Q);
        n.P.copy(n.p).sub(n.par.p).applyQuaternion(n.par.R).add(n.par.P);
      } else {
        n.R.copy(n.Q);
        n.P.copy(n.p).add(this.off);
      }
    }
  }
  up(n) {
    if (n.par) {
      n.P.copy(n.p).sub(n.par.p).applyQuaternion(n.par.R).add(n.par.P);
      n.R.copy(n.par.R).multiply(n.Q);
    } else {
      n.P.copy(n.p).add(this.off);
      n.R.copy(n.Q);
    }
  }
  chain(n) {
    if (n.par) this.chain(n.par);
    this.up(n);
  }
  turn(k, x = 0, y = 0, z = 0) {
    const n = this.b[k];
    n.Q.multiply(_q.setFromEuler(_e.set(x, y, z, 'YXZ')));
  }
  aim(k, child, x, y, z) {
    // 骨の先が (x,y,z) を向くようにする
    const n = this.b[k];
    if (n.par) this.chain(n.par);
    const pr = n.par ? n.par.R : _q2.identity();
    _a.copy(this.b[child].p).sub(n.p).normalize().applyQuaternion(pr);
    _b.set(x, y, z).normalize();
    _q.setFromUnitVectors(_a, _b).multiply(pr);
    n.Q.copy(pr).invert().multiply(_q);
    this.up(n);
  }
  ik(a, b, c, t, pole) {
    // 2本の骨で手先・足先を t へ届かせる
    const A = this.b[a];
    this.chain(A);
    const l1 = this.len(a, b),
      l2 = this.len(b, c),
      d = _c.copy(t).sub(A.P),
      D = clamp(d.length(), 0.05, (l1 + l2) * 0.998);
    d.normalize();
    const p = pole
        .clone()
        .sub(d.clone().multiplyScalar(pole.dot(d)))
        .normalize(),
      k = (l1 * l1 - l2 * l2 + D * D) / (2 * D),
      h = Math.sqrt(max(0, l1 * l1 - k * k));
    const u = d.clone().multiplyScalar(k).add(p.multiplyScalar(h)),
      end = d.clone().multiplyScalar(D).sub(u);
    this.aim(a, b, u.x, u.y, u.z);
    this.aim(b, c, end.x, end.y, end.z);
  }
  apply() {
    this.solve();
    for (const n of this.order) {
      n.o.quaternion.copy(n.q).invert().multiply(n.Q).multiply(n.q);
      n.o.quaternion.premultiply(n.l);
      if (!n.par) {
        n.o.position.copy(n.lp).add(this.off);
      }
    }
  }
  minY(...ks) {
    this.solve();
    return min(...ks.map(k => this.b[k].P.y));
  }
}
export const FL = ['index', 'middle', 'ring', 'pinky'];
export const blobTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'),
    g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,.85)');
  g.addColorStop(0.5, 'rgba(0,0,0,.45)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
export const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
export function prep(gltf, edge, look) {
  // 材質を個体ごとに複製し、演出を足す
  const root = skClone(gltf.scene);
  root.traverse(o => {
    if (o.isMesh) {
      const part = look?.gore && o.material.name === 'teeth' ? { ...look, gore: 0 } : look,
        cloth =
          o.material.name === 'cloth' && look?.gore
            ? { tone: 0xffffff, rot: look.rot * 0.75, wet: (look.wet || 0) * 0.9 }
            : null;
      o.material = patch(o.material.clone(), { edge, ...part, ...cloth });
      o.material.envMapIntensity = 0.5;
      o.frustumCulled = false;
      if (o.material.name === 'cloth' || o.material.name === 'skin' || o.material.name === 'sleeve')
        o.material.side = THREE.DoubleSide;
    }
  });
  return root;
}
export class Actor {
  constructor(w, gltf, edge, look) {
    this.w = w;
    this.g = new THREE.Group();
    this.root = prep(gltf, edge, look);
    this.g.add(this.root);
    w.scene.add(this.g);
    this.rig = new Rig(this.root);
    let lo = 9;
    this.root.traverse(o => {
      if (o.isMesh) {
        o.geometry.computeBoundingBox();
        lo = min(lo, o.geometry.boundingBox.min.y);
      }
    });
    this.lo = lo;
    this.foot = this.rig.b.ball_l.p.y - lo;
    this.blob = new THREE.Mesh(
      blobGeo,
      new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }),
    );
    this.blob.renderOrder = 1;
    w.scene.add(this.blob);
    (w.noRefl ||= []).push(this.blob);
    this.t = rnd(0, 9);
    this.flash = 0;
    this.dead = 0;
    this.gone = false;
  }
  worldP(k, off, out) {
    const n = this.rig.b[k];
    out.copy(off).applyQuaternion(n.R).add(n.P);
    return this.g.localToWorld(out);
  }
  post(dt) {
    this.flash = max(0, this.flash - dt * 6);
    setU(this.root, 'uFlash', this.flash * 0.55);
    this.blob.position.set(this.g.position.x, 0.012, this.g.position.z);
  }
  remove() {
    this.gone = true;
    this.w.scene.remove(this.g, this.blob);
    this.w.noRefl = this.w.noRefl.filter(x => x !== this.blob);
    this.root.traverse(o => {
      if (o.isMesh) {
        o.material.dispose();
        o.skeleton?.dispose();
      }
    });
    this.blob.material.dispose();
  }
}
