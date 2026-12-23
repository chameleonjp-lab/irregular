import * as THREE from 'three';
import { rnd } from '../actors/math.js';
import { heal, killed } from './damage.js';
import { orbHit } from './orbs.js';
import { $, V, abs, max, MAG, w, snd, fx, st, game } from '../core/state.js';
import { count } from '../core/record.js';
import { easy, hard, keepCores, worse } from '../core/save.js';
import { L, W, H } from '../render/world.js';
import { pips, coreUI, hearts } from '../ui/hud.js';

export function pickup() {
  if (game.near && st.pickOk) {
    st.pickOk = false;
    st.picked = true;
  }
}
$('#pick').onclick = pickup;
export function reload(auto) {
  if (!st.gun || st.reload > 0 || st.ammo === MAG) return;
  st.reload = 1.4;
  if (auto) st.ev.reload = st.t; // 「リロードはオートか。」は、勝手に入った時だけ言う
  game.arms.play('reload');
  snd.play('reload', 0.8);
}
/** イージーで、いま狙うもの。飛んでくる弾、いちばん近い敵の頭、ボスの壊れていない弱点の順 */
function prey() {
  const c = w.cam.position,
    near = list => list.reduce((a, b) => (!a || b.distanceTo(c) < a.distanceTo(c) ? b : a), null);
  if (st.fight && game.boss) {
    const fly = near(game.orbs.filter(o => !o.hold && !o.dead).map(o => o.m.position));
    if (fly && fly.distanceTo(c) < 3.4) return fly;
    const big = game.orbs.find(o => o.hold && !o.dead && o.size > 1);
    return big ? big.m.position : game.boss.cores.find(q => q.hp > 0)?.p;
  }
  return near(game.mobs.filter(m => m.active && m.target(st.s)).map(m => m.head));
}
/** イージー: 照準を敵へ合わせ続ける。振り返って抜け出そうとしている間は、じゃまをしない */
function autoAim(dt) {
  if (!st.gun || !st.canLook || st.force || st.spin || (st.bug && st.t - (st.lookT ?? -9) < 0.6)) return;
  const p = prey();
  if (!p) return;
  const c = w.cam.position,
    x = p.x - c.x,
    z = p.z - c.z,
    k = 1 - Math.exp(-dt * 10);
  if (z > -0.1) return;
  st.yaw += (Math.atan2(-x, -z) - st.yaw) * k;
  st.pitch += (Math.atan2(p.y - c.y, Math.hypot(x, z)) - st.pitch) * k;
}
/** 指で狙う時の手助け。頭の近くでは視点がゆっくり動き、撃っている間は少しだけ頭へ寄る。マウスには効かない */
export function aimHelp(dt, firing) {
  st.grip = 1;
  if (easy()) return autoAim(dt);
  if (!st.touch || !st.ready || st.force || st.spin) return;
  const c = w.cam.position;
  let near = 0.16,
    dy = 0,
    dp = 0;
  for (const m of game.mobs) {
    if (m.dead || !m.target(st.s)) continue;
    const x = m.head.x - c.x,
      y = m.head.y - c.y,
      z = m.head.z - c.z,
      a = Math.atan2(-x, -z) - st.yaw,
      b = Math.atan2(y, Math.hypot(x, z)) - st.pitch,
      q = Math.hypot(a, b);
    if (z < 0 && q < near) [near, dy, dp] = [q, a, b];
  }
  if (near >= 0.16) return;
  st.grip = 0.6;
  if (!firing) return;
  const k = Math.min(1, dt * 3);
  st.yaw += dy * k;
  st.pitch += dp * k;
}
export const ray = { o: new V(), d: new V() },
  tmp = new V(),
  decals = [];
export const decT = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'),
    g = x.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, '#000');
  g.addColorStop(0.25, 'rgba(10,10,10,.95)');
  g.addColorStop(0.38, 'rgba(120,120,115,.7)');
  g.addColorStop(1, 'rgba(90,90,85,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
export function wallHit() {
  // 廊下の箱のどこへ当たったか
  const { o, d } = ray;
  let t = 60,
    n = new V();
  const tr = (v, dv, p, nx, ny) => {
    if (abs(dv) < 1e-5) return;
    const q = (p - v) / dv;
    if (q > 0 && q < t) {
      t = q;
      n.set(nx, ny, 0);
    }
  };
  tr(o.x, d.x, -W / 2, 1, 0);
  tr(o.x, d.x, W / 2, -1, 0);
  tr(o.y, d.y, 0, 0, 1);
  tr(o.y, d.y, H, 0, -1);
  const p = o.clone().addScaledVector(d, t);
  if (t > 45) return null;
  const m = ((-p.z % L) + L) % L;
  if (n.x && p.y < 2.15 && ((n.x > 0 && m > 5.2 && m < 6.4) || (n.x < 0 && m > 1.6 && m < 2.8))) return null;
  return { t, p, n };
}
export function decal(h) {
  let m =
    decals.length > 26
      ? decals.shift()
      : new THREE.Mesh(
          new THREE.PlaneGeometry(1, 1),
          new THREE.MeshBasicMaterial({
            map: decT,
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
          }),
        );
  m.scale.setScalar(rnd(0.045, 0.07));
  m.position.copy(h.p).addScaledVector(h.n, 0.004);
  m.lookAt(tmp.copy(h.p).add(h.n));
  w.scene.add(m);
  decals.push(m);
}
const BLOOD = [0x2c0306, 0x1c0204, 0x3a0509, 0x120103];
/** 赤黒い血が飛び散る。後ろの壁に当たった分は、そこから垂れ落ちる */
function bleed(p, n, wl, big) {
  game.gore.add(p, n, BLOOD, { v: 2.3, s: 0.05, r: 0.05, life: 1.6, dir: ray.d });
  game.gore.add(p, n >> 1, BLOOD, { v: 1.5, s: 0.034, r: 0.04, life: 1.6 });
  if (wl && !wl.n.y && wl.t < 14) game.blood.run(wl.n.x, wl.p.y + 0.15, wl.p.z, rnd(0.4, 0.7) * (big ? 1.7 : 1), 3);
  else if (wl && wl.n.y > 0) game.blood.pool(wl.p.x, wl.p.z, rnd(0.16, 0.3) * (big ? 2 : 1), 1);
  if (big) for (const x of [-1, 1]) game.blood.run(x, rnd(1.4, 2.3), p.z + rnd(-0.5, 0.3), rnd(0.7, 1.15), 4);
}
export function fire() {
  st.ammo--;
  st.fireT = 0.19;
  st.shots++;
  count('shots');
  st.shotN++;
  game.arms.fire();
  snd.play('shot', 0.75, { rate: rnd(0.96, 1.04) });
  w.muzzle.intensity = 7;
  if (!st.calm) st.shake = max(st.shake, 0.12);
  w.cam.updateMatrixWorld();
  w.cam.getWorldPosition(ray.o);
  w.cam.getWorldDirection(ray.d);
  const wl = wallHit();
  let best = wl ? { t: wl.t, wall: wl } : { t: 99 };
  for (const m of game.mobs) {
    const h = m.hit(ray.o, ray.d, st.touch);
    if (h && h.t < best.t) best = { ...h, mob: m };
  }
  for (const o of game.orbs) {
    tmp.copy(o.m.position).sub(ray.o);
    const t = tmp.dot(ray.d),
      q = tmp.lengthSq() - t * t,
      r = (st.touch ? 0.3 : 0.23) * (o.size > 1 ? o.size * 0.62 : 1);
    if (t > 0 && q < r * r && t - 0.2 < best.t) best = { t, orb: o };
  }
  if (game.boss && st.fight) {
    const h = game.boss.hit(ray.o, ray.d, st.touch);
    if (h && h.t < best.t) best = { ...h, boss: 1 };
  }
  const p = ray.o.clone().addScaledVector(ray.d, best.t),
    back = ray.d.clone().multiplyScalar(-0.6),
    X = $('#cross i'),
    mark = c => {
      X.className = '';
      void X.offsetWidth;
      X.className = c;
    };
  if (best.mob) {
    count('hits');
    const m = best.mob,
      chest = !!best.chest && !hard(),
      solid = best.head || (chest && m.chest()), // 頭1発ぶんの傷。胸は2発で1発ぶん
      at = best.head ? m.head : p;
    m.hurt(solid, best.part);
    if (solid || chest) pips(3 - m.hp, m.half);
    if (solid && !m.dead) {
      st.ev.crit = st.t;
      mark('crit');
      snd.play('head', 0.8, { rate: 1.25 + 0.15 * (3 - m.hp) });
      snd.play('scream', 0.45, { rate: 1.3 });
      if (worse()) bleed(at, 34, wl);
      else game.bits.add(at, 26, [0x0a0a0c, 0xff3b2a, 0x1a1012], { v: 2.6, s: 0.035, r: 0.08, hot: 1.6, dir: back });
      if (!st.calm) st.shake = max(st.shake, 0.2);
    } else if (solid) {
      mark('kill');
      snd.play('head', 1);
      if (worse()) {
        bleed(at, 110, wl, true);
        game.blood.pool(m.g.position.x, m.g.position.z - 0.25, rnd(0.95, 1.25), 5);
        snd.play('wet', 0.9);
      } else game.bits.add(at, 60, [0x0a0a0c, 0xff3b2a, 0x36e6ff, 0x1a1012], { v: 3.4, s: 0.05, r: 0.1, hot: 1.6 });
      killed(m);
    } else {
      if (!chest) st.body++;
      mark(chest ? 'chest' : 'hit');
      snd.play('hit', 0.8, chest ? { rate: 1.25 } : undefined);
      if (worse()) bleed(p, chest ? 22 : 14, wl);
      else game.bits.add(p, chest ? 15 : 9, chest ? [0x120a0c, 0xff3b2a] : [0x120a0c, 0x2b1216], { v: 1.6, dir: back });
    }
  } else if (best.orb) {
    count('hits');
    const broke = orbHit(best.orb);
    mark(broke && best.orb.size > 1 ? 'kill' : 'hit');
    snd.play('orb', 0.6, { rate: 1.5 });
    game.bits.add(best.orb.m.position, broke ? 26 * best.orb.size : 8, [0xff3b2a, 0xffb070], { v: 2.6, hot: 3, g: 1 });
  } else if (best.boss) {
    count('hits');
    if (best.core >= 0) coreHit(best.core, p);
    else {
      mark('hit');
      snd.play('clank', 0.22, { rate: 2.2 });
      game.bits.add(p, 7, [0xffc27a], { v: 2, dir: back, hot: 3 });
    }
  } else if (best.wall) {
    decal(best.wall);
    game.bits.add(p, 9, [0xa8aca4, 0x6e726c, 0xffc27a], { v: 1.4, dir: best.wall.n, s: 0.018 });
  }
}
export function coreHit(i, p) {
  const c = game.boss.cores[i];
  c.hp--;
  c.f = 1;
  game.boss.flinch(i);
  st.rushHits = (st.rushHits || 0) + 1;
  game.bits.add(p, 14, [0xff3b2a, 0xffb070, 0x14121a], { v: 2.4, hot: 2.4 });
  const X = $('#cross i');
  X.className = '';
  void X.offsetWidth;
  X.className = 'hit';
  snd.play('hit', 0.7, { rate: 1.6 });
  if (c.hp <= 0) {
    game.boss.breakCore(i);
    X.className = 'kill';
    snd.play('core', 1, { key: 1 });
    snd.play('roar', 0.5);
    if (worse()) {
      game.gore.add(c.p, 120, BLOOD, { v: 3.4, s: 0.07, r: 0.1, life: 1.8 });
      for (const x of [-1, 1]) game.blood.run(x, rnd(1.5, 2.4), c.p.z + rnd(-0.4, 0.6), rnd(0.8, 1.3), 4);
    }
    game.bits.add(c.p, 120, [0x14121a, 0xff3b2a, 0xffd0a0, 0x0a0a0c], { v: 4.4, s: 0.06, r: 0.1, hot: 2 });
    w.red.intensity = 12;
    if (!st.calm) st.shake = 0.7;
    fx.glitch = max(fx.glitch, 0.5);
    st.fight.broke = true;
    keepCores();
    heal(1);
  }
  coreUI();
}
export function giveGun() {
  st.gun = st.armed = true;
  hearts();
  st.canFire = true;
  game.arms.show(true, true);
  game.arms.play('hold');
}
