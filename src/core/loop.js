import { SPEED } from '../config.js';
import { dragged, worse, easy } from './save.js';
import { clamp, smooth, lerp, rnd } from '../actors/math.js';
import { G, deadNoise } from '../battle/damage.js';
import { reload, fire, aimHelp } from '../battle/gun.js';
import { orbStep } from '../battle/orbs.js';
import { SPIN, turning } from '../battle/turning.js';
import { tickWaits } from './flow.js';
import { frameLook, keys, press, tapped } from './input.js';
import { $, doc, sin, abs, min, max, exp, FREE, MAG, w, snd, fx, st, game } from './state.js';
import { tx } from '../i18n/text.js';
import { U, L } from '../render/world.js';
import { dread, flutter } from '../story/dread.js';
import { mutter, talking } from '../story/quips.js';
import { aimHint } from '../story/ten.js';
import { capStep, clear, hint, hintIs, hintStep } from '../ui/caption.js';
import { tickText, flickerTitles } from '../ui/glitch.js';
import { goErr } from '../ui/hud.js';
import { on } from '../ui/screen.js';

export let slow = 0,
  fc = 0;
/** 区画 k の明るさ。場面が game.lamp を置いている間は、それに任せる */
export function lights(k) {
  const c = Math.floor(st.s / L),
    red = 1 - 0.35 * st.red,
    out = 1 - st.black;
  if (game.lamp) return game.lamp(k - c, k) * red * out;
  const h = (abs(sin(k * 127.1 + 3.7)) * 43758.5) % 1,
    bad = worse(),
    hunt = min(1, (st.stage === 'ten' ? 0.45 + st.kills * 0.055 : st.stage === 'first' ? 0.35 : 0) + (bad ? 0.25 : 0));
  let v = 0.92;
  if (h > (bad ? 0.42 : 0.6))
    v = flutter(st.t, k); // 切れかけの明かり
  else if (h < (bad ? 0.27 : 0.2)) v = 0.1; // 切れた明かり
  if (k < 1) v = 0.9;
  else v *= 1 - hunt * (0.25 + 0.4 * ((h * 7.3) % 1)); // 奥へ進むほど暗い
  if (st.gun && hunt) v *= 1 - 0.88 * smooth(0.5, 2.6, k - c); // 奥は黒くつぶれていて、進むと明かりがつく
  if (game.flick?.k === k) v = min(v, game.flick.v * flutter(st.t * 1.3, k));
  if (game.glow?.k === k) v = game.glow.v;
  if (game.face && (k === game.face.k || k === c)) v = max(v, game.face.v); // 近い怪物の姿がわかる明るさ
  if (st.dark) v *= 1 - st.dark * smooth(-1, 5, k - c) * 0.96;
  if (game.cut) v = game.cut(k, v);
  return v * red * out;
}
/** 怪物が画面いっぱいに迫っている間。手、銃、照準を隠して、近さを出す */
const mauled = () => st.t < (st.maul || 0);
/** 進むボタンと引き金の決まり。台詞の間と、怪物がいる間は進めない（1度見た1000回目だけは、いつでも進める）。1体目とボスは、敵が出ている間だけ撃てる */
function rules() {
  const story = st.stage === 'first' || st.stage === 'ten',
    walk = st.stage === 'ten' || st.bug, // 10体のミッションの間は、敵がいない時も、台詞の間も撃てる
    foe = st.fight ? !!game.boss : game.mobs.some(m => m.target(st.s));
  const drag = dragged(), // 999回目は、台詞の間も足が止まらない。止まるのは、怪物がいる間と、長い停電の間だけ
    dark = drag ? st.t < (st.ev.blackout ?? -9) + 2.5 : st.black > 0.3;
  if (story && ((!drag && talking()) || game.mobs.some(m => m.active) || dark)) st.goAt = st.t + 0.45;
  // 1000回目は、いつでも進める（怪物は、すり抜けられない）
  st.canGo = st.canMove && (st.loop === 2 || !(story && st.t < (st.goAt || 0)));
  if (foe) st.foeAt = st.t;
  const ok = st.gun && st.canFire && !game.voice && (walk || st.t - (st.foeAt ?? -9) < 0.3);
  // イージーは、敵が現れてから1秒たつと「撃つ」が使えるようになる
  const here = st.fight ? !!game.boss : game.mobs.some(m => m.active && m.target(st.s));
  if (!here) st.hereAt = 0;
  else st.hereAt ||= st.t;
  st.hold = easy() && (!here || st.t - st.hereAt < 1);
  // 構える前から押していた指では撃たない。敵が出てから、押し直してもらう（イージーの1秒を待つ間に押した分は、そのまま撃てる）
  if (!ok || st.lock || (st.hold && !here)) {
    if (press) press.stale = true;
  }
  st.ready = ok && !st.lock && !st.hold && !mauled(); // 食らいつかれている間は、撃てない
  game.arms.low = !ok;
}
export function step(dt) {
  tickText(st.t, st.calm);
  clear();
  if (doc.classList.contains('mouse') === st.touch) doc.classList.toggle('mouse', !st.touch);
  if (doc.classList.contains('calm') !== !!st.calm) doc.classList.toggle('calm', !!st.calm);
  mutter(dt);
  st.t += dt;
  U.time.value = st.t % 1000;
  turning(dt);
  rules();
  const held = !!press && !press.stale;
  aimHelp(dt, held);
  st.shake *= exp(-dt * 6);
  const wantGo =
    st.canGo &&
    !st.force &&
    abs(st.yaw) < FREE + 0.1 &&
    !st.spin &&
    (dragged() || keys.has('go') || st.auto || keys.has('Space') || keys.has('KeyW') || keys.has('ArrowUp'));
  st.move = lerp(st.move, wantGo ? 1 : 0, min(1, dt * 8));
  let v = st.move * SPEED * dt * (dragged() ? st.pace : 1),
    stop = 1e9;
  for (const m of game.mobs)
    if (!m.dead) {
      const D = -m.g.position.z - st.s;
      if (D > -0.5) stop = min(stop, st.s + max(0, D - (m.st === 'wait' ? 2 : 1.3)));
    }
  if (st.wall) stop = min(stop, st.wall);
  const s0 = st.s;
  st.s = max(st.s, min(st.s + v, stop));
  const real = clamp((st.s - s0) / (SPEED * dt + 1e-6));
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
      if (hintIs(tx('hint.grab')) || hintIs(tx('hint.grab2'))) hint('');
    }
  }
  const low = st.hp === 1 && !st.safe;
  fx.hurt = max(low ? 0.34 + 0.08 * sin(st.t * 5.6) : 0, fx.hurt - dt * 1.6);
  if (low && st.canFire && !game.mobs.length && st.t > (st.beatT || 0)) {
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
  if (st.ready && (held || tapped()) && st.fireT <= 0 && st.reload <= 0 && !st.force && !st.spin) {
    st.tapT = 0;
    if (st.ammo > 0) fire();
    else reload(true);
  }
  if (st.gun && st.ammo <= 0 && st.reload <= 0 && st.fireT < -0.05) reload(true);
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
  const red = max(st.red, worse() && !st.title ? 0.3 : 0); // 1000回目からは、明かりがうっすら赤い
  U.tint.value.setRGB(1, 1 - 0.62 * red, 1 - 0.7 * red);
  w.muzzle.position.copy(game.arms.muz);
  w.muzzle.intensity *= exp(-dt * 26);
  w.red.intensity = lerp(w.red.intensity, game.boss ? st.red * 2.4 : 0, dt * 3);
  if (game.boss) w.red.position.set(game.boss.x, 1.6, game.boss.g.position.z + 0.9);
  game.arms.update(dt, frameLook, real);
  c.updateMatrixWorld();
  for (const m of game.mobs) m.update(dt, st, G);
  game.mobs = game.mobs.filter(m => !m.gone);
  const maul = mauled();
  if (maul) {
    game.arms.dip = 4.5; // 終わったら、下から構え直す
    game.pipEnd = min(game.pipEnd, st.t);
    w.muzzle.position.copy(c.position);
    w.muzzle.intensity = max(w.muzzle.intensity, 0.35);
  }
  if (doc.classList.contains('maul') !== maul) doc.classList.toggle('maul', maul);
  game.arms.hold.visible = !maul;
  if (game.boss) game.boss.update(dt);
  dread(dt);
  orbStep(dt);
  game.bits.update(dt);
  game.gore.update(dt);
  game.blood.hall(st.s, worse() && !st.title, st.t);
  if (game.pipEnd && st.t > game.pipEnd) {
    game.pipEnd = 0;
    on('#pips', false);
  }
  $('#ammo b').textContent = st.reload > 0 ? '…' : st.ammo;
  // 練習で引き金を止めていても、合わせる照準は見せる。
  const aiming = st.ready || ((st.lock || st.hold) && st.gun && !game.arms.low);
  on('#cross', aiming && !maul);
  on('#hearts', st.gun && !st.safe);
  on('#ammo', !maul && (aiming || (st.gun && st.reload > 0 && st.canFire)));
  const always = st.loop === 2 && st.armed && !st.title && st.hp > 0 && !st.noGo; // 1000回目は、銃が出てから10体目を倒すまで、進むボタンをいつも出しておく
  on('#go', !dragged() && (st.canGo || always)); // 999回目は、自分の意思では進めないので出さない
  $('#go').classList.toggle('off', always && !st.canGo && !game.pass);
  on('#fire', st.touch && !maul && !game.arms.low && !st.lock);
  $('#fire').classList.toggle('off', st.reload > 0 || !!st.hold);
  $('#cross').classList.toggle('hold', st.hold || (easy() && st.lock));
  $('#ammo').classList.toggle('full', st.reload > 0 || st.ammo === MAG);
  goErr(dt);
  aimHint();
  hintStep();
  on('#pick', game.near && !!st.pickOk);
  capStep();
  tickWaits();
}
export function tick(dt) {
  // 映像や文字だけの画面では、廊下を動かさない
  if (st.scr === 'play' || st.scr === 'title') return step(dt);
  if (st.scr === 'pause') return;
  if (st.scr === 'dead') {
    st.t += dt;
    return deadNoise();
  }
  st.t += dt;
  tickText(st.t, st.calm);
  capStep();
  tickWaits();
}
export function frame(now) {
  requestAnimationFrame(frame);
  let dt = min(0.05, (now - game.last) / 1000);
  game.last = now;
  if (!game.ready || dt <= 0) return;
  flickerTitles(dt);
  if (st.scr === 'pause' || document.hidden) return;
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
