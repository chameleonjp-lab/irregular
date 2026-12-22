import { clamp, smooth, lerp, rnd } from '../actors/math.js';
import { G } from '../battle/damage.js';
import { reload, fire } from '../battle/gun.js';
import { orbStep } from '../battle/orbs.js';
import { SPIN, turning } from '../battle/turning.js';
import { tickWaits } from './flow.js';
import { frameLook, keys, press } from './input.js';
import { $, doc, sin, abs, min, max, exp, FREE, MAG, w, snd, fx, st, game } from './state.js';
import { tx } from '../i18n/text.js';
import { U, L } from '../render/world.js';
import { mutter } from '../story/quips.js';
import { capP, clear, hint } from '../ui/caption.js';
import { tickText } from '../ui/glitch.js';
import { on } from '../ui/screen.js';

export let slow = 0,
  fc = 0;
export function lights(k) {
  let v = 1;
  const h = (abs(sin(k * 127.1 + 3.7)) * 43758.5) % 1,
    t = st.t;
  if (h > 0.72) v = 0.55 + 0.45 * (sin(t * 31 + k) > -0.3 ? 1 : 0) * (sin(t * 2.3 + k * 9) > 0.55 ? 0.5 : 1);
  else if (h < 0.16) v = 0.16;
  if (st.calm && h > 0.72) v = 0.8;
  if (k < 1) v = 1;
  const c = Math.floor(st.s / L);
  if (st.dark) v *= 1 - st.dark * smooth(-1, 5, k - c) * 0.96;
  return v * (1 - 0.35 * st.red);
}
export function step(dt) {
  tickText(st.t, st.calm);
  clear();
  if (doc.classList.contains('calm') !== !!st.calm) doc.classList.toggle('calm', !!st.calm);
  mutter(dt);
  st.t += dt;
  U.time.value = st.t % 1000;
  if (game.capEnd && st.t > game.capEnd) {
    capP.classList.remove('on');
    game.capEnd = 0;
  }
  turning(dt);
  st.shake *= exp(-dt * 6);
  const wantGo =
    st.canMove &&
    !st.force &&
    abs(st.yaw) < FREE + 0.1 &&
    !st.spin &&
    (keys.has('go') || st.auto || keys.has('KeyW') || keys.has('ArrowUp'));
  st.move = lerp(st.move, wantGo ? 1 : 0, min(1, dt * 8));
  let v = st.move * 1.95 * dt,
    stop = 1e9;
  for (const m of game.mobs)
    if (!m.dead) {
      const D = -m.g.position.z - st.s;
      if (D > -0.5) stop = min(stop, st.s + max(0, D - (m.st === 'wait' ? 2 : 1.3)));
    }
  if (st.wall) stop = min(stop, st.wall);
  const s0 = st.s;
  st.s = max(st.s, min(st.s + v, stop));
  const real = clamp((st.s - s0) / (1.95 * dt + 1e-6));
  st.walked = (st.walked || 0) + (st.s - s0);
  if (st.walked > 0.82) {
    st.walked = 0;
    snd.play('step' + ((Math.random() * 3) | 0), 0.5, { rate: rnd(0.92, 1.08) });
  }
  st.inv -= dt;
  {
    const e = exp(-dt * 7);
    st.kx = (st.kx || 0) * e;
    st.ky = (st.ky || 0) * e;
    st.kr = (st.kr || 0) * e;
    st.duck = (st.duck || 0) * exp(-dt * 4);
    if (st.freeAt && st.t > st.freeAt) {
      st.freeAt = 0;
      if ($('#hint').textContent === tx('hint.grab')) hint('');
    }
  }
  const low = st.hp === 1 && !st.safe;
  fx.hurt = max(low ? 0.34 + 0.08 * sin(st.t * 5.6) : 0, fx.hurt - dt * 1.6);
  if (low && st.canFire && st.t > (st.beatT || 0)) {
    st.beatT = st.t + 1.12;
    snd.play('heart', 0.55);
  }
  if (st.reload > 0) {
    st.reload -= dt;
    if (st.reload <= 0) {
      st.ammo = MAG;
      game.arms.play('hold');
    }
  }
  st.fireT -= dt;
  if (press && !press.on && st.t - press.still > 0.17) press.on = true;
  if (
    st.canFire &&
    st.gun &&
    (press?.on || keys.has('Space')) &&
    st.fireT <= 0 &&
    st.reload <= 0 &&
    !st.force &&
    !st.spin
  ) {
    if (st.ammo > 0) fire();
    else reload();
  }
  if (st.gun && st.ammo <= 0 && st.reload <= 0 && st.fireT < -0.05) reload();
  const c = w.cam,
    sh = st.shake * (st.calm ? 0.2 : 1),
    t = st.t;
  c.position.set(
    sin(game.arms.bob * 0.5) * 0.02 * st.move,
    st.eye +
      abs(sin(game.arms.bob * 0.5)) * 0.03 * st.move +
      sin(t * 1.3) * 0.004 +
      sh * 0.02 * sin(t * 57) -
      (st.duck || 0),
    -st.s,
  );
  c.rotation.set(
    st.pitch + (st.ky || 0) + game.arms.rec * 0.018 + sh * 0.02 * sin(t * 71),
    st.yaw + (st.kx || 0) + sh * 0.02 * sin(t * 63),
    st.roll + (st.kr || 0) + sh * 0.025 * sin(t * 49),
  );
  w.behind = !(st.bug && abs(st.yaw) > SPIN);
  w.place(st.s);
  w.setLights(lights);
  U.tint.value.setRGB(1, 1 - 0.62 * st.red, 1 - 0.7 * st.red);
  w.muzzle.position.copy(game.arms.muz);
  w.muzzle.intensity *= exp(-dt * 26);
  w.red.intensity = lerp(w.red.intensity, game.boss ? st.red * 2.4 : 0, dt * 3);
  if (game.boss) w.red.position.set(game.boss.x, 1.6, game.boss.g.position.z + 0.9);
  game.arms.update(dt, frameLook, real);
  c.updateMatrixWorld();
  for (const m of game.mobs) m.update(dt, st, G);
  game.mobs = game.mobs.filter(m => !m.gone);
  if (game.boss) game.boss.update(dt);
  orbStep(dt);
  game.bits.update(dt);
  if (game.pipEnd && st.t > game.pipEnd) {
    game.pipEnd = 0;
    on('#pips', false);
  }
  $('#ammo b').textContent = st.reload > 0 ? '…' : st.ammo;
  on('#cross', st.gun && st.canFire);
  on('#hearts', st.gun && !st.safe);
  on('#ammo', st.gun && st.canFire);
  on('#go', st.canMove);
  on('#pick', game.near && !!st.pickOk);
  tickWaits();
}
export function tick(dt) {
  // 映像や文字だけの画面では、廊下を動かさない
  if (st.scr === 'play' || st.scr === 'title') return step(dt);
  if (st.scr === 'pause' || st.scr === 'dead') return;
  st.t += dt;
  tickText(st.t, st.calm);
  if (game.capEnd && st.t > game.capEnd) {
    capP.classList.remove('on');
    game.capEnd = 0;
  }
  tickWaits();
}
export function frame(now) {
  requestAnimationFrame(frame);
  let dt = min(0.05, (now - game.last) / 1000);
  game.last = now;
  if (!game.ready || dt <= 0) return;
  if (st.scr === 'pause' || st.scr === 'dead' || document.hidden) return;
  if (st.manual) return;
  tick(dt);
  if (st.scr === 'play' || st.scr === 'title') w.render();
  else return;
  // 重い時は描く細かさを下げる
  if (++fc > 40) {
    slow = slow * 0.95 + dt * 0.05;
    if (fc % 90 === 0) {
      const q = w.scale;
      if (slow > 0.026 && q > 0.55) w.scale = max(0.55, q - 0.12);
      else if (slow < 0.0175 && q < 1) w.scale = min(1, q + 0.05);
      if (q !== w.scale) size();
    }
  } else slow = dt;
}
export const size = () => w.resize(innerWidth, innerHeight, devicePixelRatio || 1);
addEventListener('resize', size);
