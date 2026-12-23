import { Boss } from '../actors/boss.js';
import { rnd } from '../actors/math.js';
import { wait, anim } from '../core/flow.js';
import { $, min, w, snd, fx, st, game } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { passable } from './scene.js';
import { on } from '../ui/screen.js';
import { capP, cap, say, bossSay } from '../ui/caption.js';

/** バグが見つかった後のゲーム。ミッションの文字を見た瞬間に、ボスとの会話がよみがえる */
async function flashback() {
  const pos = { s: st.s, dark: st.dark },
    keep = st.safe,
    m = st.calm ? 0.4 : 1;
  st.safe = true;
  st.canMove = st.canLook = st.canFire = false;
  capP.classList.remove('on');
  document.documentElement.classList.add('memory');
  // 思い出すのは、4つの弱点を壊した後のボス。弱点は、もう付いていない
  game.boss = new Boss(w);
  game.boss.beaten();
  const at = (z, x = 0) => {
      game.boss.g.position.z = -(st.s + z);
      game.boss.x = x;
      game.boss.z0 = null;
    },
    y0 = st.yaw,
    p0 = st.pitch;
  const cut = async (d, f) => {
    snd.play('glitch', 0.9, { rate: rnd(0.8, 1.2) });
    fx.glitch = 0.8 * m;
    game.boss.g.visible = true;
    st.red = 1;
    st.yaw = 0;
    f?.();
    await anim(d, k => {
      fx.glitch = (0.12 + 0.6 * (1 - min(1, k * 5))) * m;
      fx.warp = 0.1 * m;
    });
  };
  const back = async d => {
    game.boss.g.visible = false;
    st.red = 0;
    fx.warp = 0;
    st.yaw = y0;
    st.pitch = p0;
    fx.glitch = 0.5 * m;
    snd.play('heart', 1);
    await anim(d, k => (fx.glitch = 0.5 * (1 - k) * m));
  };
  game.arms.show(true, false);
  game.arms.show(false, false);
  await cut(0.34, () => {
    at(5.2);
    game.boss.rush = 0.7;
    st.pitch = 0.05;
    snd.play('roar', 0.5);
  });
  await back(0.42);
  cap(tx('me.headache'), 1.4);
  await cut(0.42, () => {
    at(1.9);
    game.boss.rush = 0;
    game.boss.play('bslash');
    st.pitch = 0.12;
    snd.play('swipe1', 0.9);
  });
  await back(0.5);
  await cut(0.5, () => {
    at(3.4);
    game.boss.unmask();
    st.pitch = 0.06;
    snd.play('core', 0.7);
  });
  await bossSay('c5');
  await back(0.3);
  await cut(0.3, () => {
    at(2.3);
    st.pitch = 0.13;
  });
  await bossSay('c6');
  await cut(0.4, () => {
    at(1.55);
    st.pitch = 0.22;
    snd.play('erase', 0.6);
  });
  await anim(0.5, k => {
    fx.fade = k;
  });
  game.boss.remove();
  game.boss = null;
  st.red = 0;
  fx.warp = 0;
  st.yaw = y0;
  st.pitch = p0;
  await wait(0.5);
  game.arms.show(true, true);
  document.documentElement.classList.remove('memory');
  snd.play('gasp', 1);
  await anim(0.5, k => {
    fx.fade = 1 - k;
    fx.glitch = (1 - k) * 0.6 * m;
  });
  fx.glitch = 0;
  st.safe = keep;
  st.canLook = st.canFire = true;
  await say(tx('me.remember'), 3.4);
  await say(tx('me.plan'), 3.0);
  st.canMove = true;
}
/** 思い出す場面。飛ばした時も、思い出した後と同じ状態にする */
export const remember = () =>
  passable(
    async () => {
      await say(tx('me.dejavu2'), 2.0);
      await flashback();
    },
    () => {
      game.boss?.remove();
      game.boss = null;
      document.documentElement.classList.remove('memory');
      fx.fade = fx.glitch = fx.warp = 0;
      st.red = st.yaw = st.pitch = 0;
      st.safe = false;
      game.arms.show(true, true);
      st.canLook = st.canFire = st.canMove = true;
      on('#toast', false);
      on('#mission');
    },
  );
