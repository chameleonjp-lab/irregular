import * as THREE from 'three';
import { lerp } from '../actors/math.js';
import { damage } from './damage.js';
import { sin, w, snd, st, game } from '../core/state.js';

export const orbG = new THREE.IcosahedronGeometry(0.13, 1);
/** 弾を出す。p: 出る場所  o.size 大きさ  o.hp 壊れるまでの発数  o.hold ためている間は動かない */
export function orb(p, o = {}) {
  const m = new THREE.Mesh(orbG, new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 0.9, 0.4) }));
  m.position.copy(p);
  w.scene.add(m);
  const q = { m, t: 0, size: 1, hp: 1, hold: false, speed: 1, flash: 0, ...o };
  game.orbs.push(q);
  if (!q.hold) snd.play('orb', 0.7, { pan: p.x });
  return q;
}
/** 弾に当たった。壊れたら true */
export function orbHit(o) {
  o.hp--;
  o.flash = 1;
  o.dead = o.hp <= 0;
  return o.dead;
}
export function orbStep(dt) {
  for (const o of game.orbs) {
    o.t += dt;
    const p = o.m.position;
    if (!o.hold) {
      p.z += dt * o.speed * (game.boss?.left <= 2 ? 4.9 : 4);
      p.x = lerp(p.x, 0, dt * 1.1);
      p.y = lerp(p.y, st.eye - 0.08, dt * 1.1);
    }
    o.flash = Math.max(0, o.flash - dt * 7);
    o.m.rotation.x += dt * 9;
    o.m.rotation.y += dt * 7;
    o.m.scale.setScalar(o.size * (1 + sin(o.t * 30) * 0.12 + o.flash * 0.25));
    o.m.material.color.setRGB(7, 0.9 + o.flash * 5, 0.4 + o.flash * 4);
    if (Math.random() < dt * 30 * o.size)
      game.bits.add(p, 1, [0xff3b2a], { v: 0.5, g: -0.4, hot: 3, s: 0.02, r: 0.13 * o.size });
    if (p.z > -st.s - 0.35 - 0.1 * (o.size - 1)) {
      if (!o.dead) damage(1);
      o.dead = true;
    }
    if (o.dead) {
      w.scene.remove(o.m);
      o.m.material.dispose();
    }
  }
  game.orbs = game.orbs.filter(o => !o.dead);
}
