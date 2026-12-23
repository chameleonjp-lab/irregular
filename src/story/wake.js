import { clamp, smooth, lerp } from '../actors/math.js';
import { giveGun } from '../battle/gun.js';
import { shove } from '../battle/turning.js';
import { until, wait, anim } from '../core/flow.js';
import { dragged, save, worse } from '../core/save.js';
import { $, sin, PI, min, max, EYE, REST, snd, fx, st, game } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { setU } from '../render/world.js';
import { reset, passable } from './scene.js';
import { first } from './ten.js';
import { cap, say, hint } from '../ui/caption.js';
import { screen, T } from '../ui/screen.js';

export async function wake() {
  st.cp = 0;
  st.mem = 0;
  st.torn = 0;
  // 台詞は1度きりだが、廊下の怪しい出来事は、次のゲームでもまた起きる
  for (const k of ['figure', 'dead', 'breath']) delete st.said[k];
  st.stage = 'wake';
  save('wake');
  reset(2);
  st.stage = 'wake';
  screen('play');
  snd.loop('hum', 0.3, 2);
  snd.music('hall', 0.42, 6);
  fx.lid = 1;
  fx.blur = 1;
  st.eye = 0.2;
  st.pitch = 1.25;
  st.roll = 0.12;
  const body = async () => {
    await wait(0.9);
    // 暗い所から、一度でゆっくり開く。途中で閉じ直すと、ゲームの画面が一瞬だけ見えたように感じる
    await anim(1.7, k => (fx.lid = 1 - smooth(0, 1, k)));
    await anim(1.2, k => (fx.blur = 1 - k));
    await say(tx('me.ceiling'), 2.2);
    snd.play('step0', 0.3);
    await anim(2.4, k => {
      const e = smooth(0, 1, k);
      st.eye = lerp(0.2, EYE, e);
      st.pitch = lerp(1.25, 0, smooth(0.05, 0.8, k));
      st.roll = lerp(0.12, 0, e) + sin(k * PI) * 0.06;
      fx.blur = max(0, sin(k * PI) * 0.4);
    });
    await say(tx('me.where'), 2.2);
    await hands();
  };
  await passable(body, () => {
    game.arms.show(false, false);
    setU(game.arms.root, 'uGame', REST);
    setU(game.arms.root, 'uScan', -9);
    fx.lid = fx.blur = fx.gamey = fx.glitch = 0;
    st.eye = EYE;
    st.pitch = st.roll = 0;
  });
  await lookBack();
}
export async function hands() {
  // 自分の手を見る
  game.arms.show(true, false);
  setU(game.arms.root, 'uGame', 0);
  st.pitch = -0.12;
  const D = game.arms.play('look'),
    a = st.t;
  let n = 0;
  const line = [
    [0.9, tx('me.hand1'), 1.7],
    [2.5, tx('me.hand2'), 1.0],
    [3.7, tx('me.hand3'), 1.8],
    [5.6, tx('me.hand4'), 2.4],
  ];
  await until(() => {
    const t = st.t - a;
    while (n < line.length && t > line[n][0]) {
      cap(line[n][1], line[n][2]);
      if (n === 1) {
        snd.play('glitch', 0.8);
        snd.play('gasp', 0.7);
        if (!st.calm) st.shake = 0.35;
      }
      if (n === 3) snd.play('heart', 1);
      n++;
    }
    const g = smooth(2.4, 4.6, t);
    setU(game.arms.root, 'uGame', t > 6.6 ? lerp(1, REST, smooth(6.6, 7.6, t)) : g);
    setU(game.arms.root, 'uScan', lerp(0.75, -0.45, clamp((t - 2.3) / 2.6)));
    fx.glitch = (t > 2.4 && t < 2.75) || (t > 4.4 && t < 4.6) ? 0.5 : 0;
    fx.gamey = t > 2.45 && t < 2.6 ? 0.8 : 0;
    st.pitch = -0.12 - 0.06 * smooth(5, 5.6, t);
    return t > D - 0.1;
  });
  game.arms.show(false, false);
  st.pitch = 0;
  fx.gamey = fx.glitch = 0;
}
export async function lookBack() {
  await passable(
    async () => {
      await tryBack();
      await gunFalls();
    },
    () => {
      hint('');
      st.canLook = true;
      st.force = st.yaw = st.pitch = 0;
      fx.glitch = 0;
      const g = game.arms.pick;
      g.visible = true;
      g.position.set(0.06, 0.025, -(st.s + 2.7));
      g.rotation.set(0, PI * 0.75 + 1.4, PI / 2);
      setU(g, 'uGame', 0.4);
      setU(g, 'uDis', 0);
    },
  );
  await takeGun();
  await first();
}
/** 後ろを見ようとして、前へ戻される */
async function tryBack() {
  st.canLook = true;
  hint(T(tx('hint.look'), tx('hint.look.pc')));
  await wait(2.6);
  cap(tx('me.behind'), 3);
  hint(T(tx('hint.behind'), tx('hint.behind.pc')));
  const n = st.forced,
    a = st.t;
  await until(() => st.forced > n || st.t - a > 16);
  if (st.forced === n) {
    shove(false);
  }
  hint('');
  await wait(0.8);
  await say(tx(worse() ? 'me.forced2' : 'me.forced'), 3); // 体が思いどおりに動かない話は、999回目だけ
}
export async function gunFalls() {
  // 何もない空間に銃が現れて、落ちる
  const g = game.arms.pick,
    z = -(st.s + 2.7);
  g.visible = true;
  g.position.set(0.06, 1.35, z);
  g.rotation.set(0, PI * 0.75, 0);
  setU(g, 'uGame', 0.4);
  setU(g, 'uDis', 1);
  snd.play('spawn', 0.9);
  let q = 0;
  await anim(1.5, k => {
    setU(g, 'uDis', 1 - k);
    g.rotation.y += 0.02;
    g.position.y = 1.35 + sin(k * 5) * 0.02;
    if (st.t > q) {
      q = st.t + 0.03;
      game.bits.add(g.position, 4, [0x36e6ff, 0xffffff], { v: 0.5, r: 0.35, g: -0.3, s: 0.02, hot: 2.4, life: 0.5 });
    }
    fx.glitch = k > 0.1 && k < 0.2 ? 0.4 : 0;
  });
  await wait(0.35);
  let vy = 0,
    hits = 0,
    y = g.position.y,
    lt = st.t;
  const ry = g.rotation.y;
  await until(() => {
    const d = st.t - lt;
    lt = st.t;
    vy -= 9.8 * d;
    y += vy * d;
    if (y < 0.025) {
      y = 0.025;
      if (vy < -0.6) {
        snd.play(hits ? 'pick' : 'clank', hits ? 0.3 : 0.9);
        game.bits.add(g.position, 6, [0xffc27a], { hot: 2, v: 1 });
      }
      vy *= -0.3;
      hits++;
    }
    g.position.y = y;
    const k = clamp((1.35 - y) / 1.3);
    g.rotation.set((1 - min(1, hits)) * k * 2.2, ry + k * 0.8, hits ? PI / 2 : (k * PI) / 2);
    return hits > 3;
  });
  g.position.y = 0.025;
}
/** 999回目だけ。足が勝手に動きだし、銃の前まで連れて行かれる */
async function feet() {
  await say(tx('me.gun'), 2.4);
  await wait(0.3);
  st.pace = 0.3;
  st.canMove = true;
  snd.play('force', 0.7);
  snd.play('gasp', 0.8);
  if (!st.calm) st.shake = 0.45;
  await say(tx('me.walk1'), 2.6);
  await until(() => st.s > st.wall - 0.1);
  await say(tx('me.walk2'), 4.4);
  st.pace = 0.72;
}
export async function takeGun() {
  st.armed = true;
  st.wall = -game.arms.pick.position.z - 0.95;
  if (dragged())
    await passable(feet, () => {
      st.canMove = true;
      st.s = st.wall;
      st.pace = 0.72;
    });
  else {
    cap(tx('me.gun'), 3);
    st.canMove = true;
    hint(T(tx('hint.gun'), tx('hint.gun.pc')), () => st.canGo);
  }
  st.pickOk = true;
  let ok = false;
  await until(() => {
    game.near = -game.arms.pick.position.z - st.s < 1.5;
    if (game.near && !ok) {
      ok = true;
      hint('');
      $('#pick').textContent = T(tx('ui.pick'), tx('ui.pick.pc'));
    }
    if (game.near && st.pitch > -0.35) st.pitch = lerp(st.pitch, -0.42, 0.04);
    return st.picked;
  });
  game.near = false;
  hint('');
  st.canMove = st.canLook = false;
  const p0 = st.pitch,
    y0 = st.yaw;
  game.arms.show(true, false);
  const D = game.arms.play('grab');
  let got = false;
  const e0 = st.eye;
  await anim(D, k => {
    const t = k * D;
    st.eye = e0 - 0.55 * (smooth(0, 0.5, t) - smooth(0.75, 1.35, t));
    st.pitch = lerp(p0, -0.75, smooth(0, 0.45, t)) * (1 - smooth(0.8, 1.5, t));
    st.yaw = y0 * (1 - k);
    if (t > 0.68 && !got) {
      got = true;
      game.arms.pick.visible = false;
      game.arms.show(true, true);
      snd.play('pick', 0.9);
    }
  });
  st.eye = EYE;
  st.pitch = 0;
  st.canLook = true;
  giveGun();
  st.wall = st.s + 1.5;
  st.canMove = true;
  await wait(0.5);
}
