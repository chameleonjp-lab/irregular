import * as THREE from 'three';
import { V, sin, cos, PI, min, max, abs, clamp, lerp, rnd } from './math.js';
import { patch } from '../render/world.js';

/** 自分の手と銃 */
export class Arms {
  constructor(w) {
    const g = w.gltf.arms;
    this.w = w;
    this.root = g.scene;
    this.hold = new THREE.Group();
    this.root.traverse(o => {
      if (o.isMesh) {
        o.material = patch(o.material, { edge: 0x36e6ff, amp: 0.035 });
        o.material.vertexColors = false;
        o.material.envMapIntensity = o.material.metalness > 0.5 ? 1.6 : 0.5;
        o.frustumCulled = false;
      }
    });
    const e = this.root.getObjectByName('eye').position;
    this.root.position.set(e.x, -e.y, e.z);
    this.root.rotation.y = PI;
    this.gun = this.root.getObjectByName('gun_frame');
    this.slide = this.root.getObjectByName('gun_slide');
    this.sl0 = this.slide.position.clone();
    const gm = this.gun.clone(true);
    this.pick = new THREE.Group();
    gm.position.set(0, 0, 0);
    gm.quaternion.identity();
    this.pickIn = gm;
    this.pick.add(gm);
    w.scene.add(this.pick);
    this.pick.visible = false;
    this.pick.traverse(o => {
      if (o.isMesh) o.material = patch(o.material.clone(), { edge: 0x36e6ff, amp: 0.06 });
    });
    this.hold.add(this.root);
    w.cam.add(this.hold);
    this.mix = new THREE.AnimationMixer(this.root);
    this.act = {};
    for (const c of g.animations) {
      const a = (this.act[c.name] = this.mix.clipAction(c));
      a.clampWhenFinished = true;
      a.setLoop(THREE.LoopOnce);
    }
    this.rec = 0;
    this.rv = 0;
    this.kick = 0;
    this.sway = new THREE.Vector2();
    this.bob = 0;
    this.gunOn = false;
    this.see = 0;
    this.show(false);
    this.muz = new V();
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.translate(64, 64);
    const gr = x.createRadialGradient(0, 0, 0, 0, 0, 62);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.2, '#ffe9b0');
    gr.addColorStop(0.5, 'rgba(255,140,40,.5)');
    gr.addColorStop(1, 'rgba(255,80,0,0)');
    x.fillStyle = gr;
    for (let i = 0; i < 9; i++) {
      x.rotate(0.7);
      x.beginPath();
      x.ellipse(0, 0, 62, i % 2 ? 9 : 16, 0, 0, 7);
      x.fill();
    }
    this.fl = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(c),
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        color: new THREE.Color(5, 4, 3),
      }),
    );
    this.fl.visible = false;
    w.scene.add(this.fl);
  }
  show(v, gun = this.gunOn) {
    this.root.visible = v;
    this.gunOn = gun;
    this.gun.visible = gun;
  }
  play(n, f = 0.15) {
    for (const k in this.act) if (k !== n && this.act[k].isRunning()) this.act[k].fadeOut(f);
    const a = this.act[n];
    this.mix.stopAllAction();
    a.reset().setEffectiveWeight(1).play();
    this.cur = n;
    return a.getClip().duration;
  }
  fire() {
    this.rv += 5.2;
    this.kick = 1;
    this.flT = 0.05;
    this.fl.material.rotation = rnd(0, 6);
    this.fl.scale.setScalar(rnd(0.16, 0.26));
  }
  update(dt, look, move) {
    this.mix.update(dt);
    this.rv += (-this.rec * 210 - this.rv * 19) * dt;
    this.rec += this.rv * dt;
    this.kick = max(0, this.kick - dt * 9);
    this.sway.x = lerp(this.sway.x, clamp(look.x * -0.9, -0.06, 0.06), min(1, dt * 9));
    this.sway.y = lerp(this.sway.y, clamp(look.y * 0.9, -0.05, 0.05), min(1, dt * 9));
    this.bob += dt * move * 7.2;
    const h = this.hold,
      bx = sin(this.bob) * 0.006 * move,
      by = -abs(cos(this.bob)) * 0.008 * move;
    const pt = this.w.vw < this.w.vh,
      lk = this.cur === 'look' || this.cur === 'lose',
      sh = this.cur === 'lose' ? 0.0016 : 0,
      tt = (this.tt = (this.tt || 0) + dt);
    h.position.set(
      this.sway.x * 0.35 + bx + sin(tt * 47) * sh + (pt && !lk ? 0.035 : 0),
      this.sway.y * 0.3 + by + sin(tt * 39) * sh + this.rec * 0.018 - (pt && !lk ? 0.045 : 0),
      this.rec * 0.085 - (pt ? (lk ? 0.16 : 0.02) : 0),
    );
    h.rotation.set(this.rec * 0.26 + this.sway.y * 0.3, this.sway.x * 0.6, this.sway.x * 0.5);
    // 撃てない間は、銃を下げておく
    this.dip = lerp(this.dip || 0, this.low && this.cur === 'hold' ? 1 : 0, min(1, dt * 7));
    h.position.y -= this.dip * 0.04;
    h.rotation.x -= this.dip * 0.13;
    // see: 銃を構えたまま、両手が画面の中ほどに大きく写る所まで持ち上げる
    const v = this.cur === 'hold' ? this.see : 0;
    if (v) {
      h.position.x = lerp(h.position.x, -0.012 + sin(tt * 41) * 0.0014, v);
      h.position.y = lerp(h.position.y, 0.042 + sin(tt * 37) * 0.0014, v);
      h.position.z = lerp(h.position.z, -0.12, v);
      h.rotation.x = lerp(h.rotation.x, 0.1, v);
    }
    this.slide.position.copy(this.sl0);
    if (this.kick > 0) this.slide.position.z -= sin(this.kick * PI) * 0.03;
    this.flT = (this.flT || 0) - dt;
    this.fl.visible = this.flT > 0 && this.root.visible;
    if (this.gunOn) {
      this.gun.updateWorldMatrix(true, false);
      this.muz.set(0, 0.076, 0.175);
      this.gun.localToWorld(this.muz);
      this.fl.position.copy(this.muz);
    }
  }
}
