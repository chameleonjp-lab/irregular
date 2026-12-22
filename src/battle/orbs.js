import * as THREE from 'three';
import { lerp } from '../actors/math.js';
import { damage } from './damage.js';
import { sin, w, snd, st, game } from '../core/state.js';

export const orbG = new THREE.IcosahedronGeometry(0.13, 1);
export function orb(x, y) {
  const m = new THREE.Mesh(orbG, new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 0.9, 0.4) }));
  m.position.set(x, y, game.boss.g.position.z + 0.7);
  w.scene.add(m);
  game.orbs.push({ m, t: 0 });
  snd.play('orb', 0.7, { pan: x });
}
export function orbStep(dt) {
  for (const o of game.orbs) {
    o.t += dt;
    const p = o.m.position;
    p.z += dt * (game.boss?.left <= 2 ? 4.9 : 4);
    p.x = lerp(p.x, 0, dt * 1.1);
    p.y = lerp(p.y, st.eye - 0.08, dt * 1.1);
    o.m.rotation.x += dt * 9;
    o.m.rotation.y += dt * 7;
    o.m.scale.setScalar(1 + sin(o.t * 30) * 0.12);
    if (Math.random() < dt * 30) game.bits.add(p, 1, [0xff3b2a], { v: 0.5, g: -0.4, hot: 3, s: 0.02 });
    if (p.z > -st.s - 0.35) {
      if (!o.dead) damage(1);
      o.dead = true;
    }
    if (o.dead) w.scene.remove(o.m);
  }
  game.orbs = game.orbs.filter(o => !o.dead);
}
