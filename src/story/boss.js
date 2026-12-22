import * as THREE from 'three';
import { Boss } from '../actors/boss.js';
import { clamp, smooth, lerp, rnd } from '../actors/math.js';
import { damage } from '../battle/damage.js';
import { giveGun } from '../battle/gun.js';
import { orb } from '../battle/orbs.js';
import { until, wait, anim } from '../core/flow.js';
import { save, met999 } from '../core/save.js';
import { $, V, sin, PI, min, max, w, snd, fx, st, game } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { setU } from '../render/world.js';
import { cap, say, bossSay, mission } from '../ui/caption.js';
import { decode } from '../ui/glitch.js';
import { coreUI, hearts } from '../ui/hud.js';
import { freeMouse } from '../ui/pause.js';
import { screen, on } from '../ui/screen.js';

/** ボスが銃を転送する。エラーで崩れるのではなく、手を離れて浮かび、光の筋になって飛んでいく */
export async function sendGun() {
  const g = game.arms.pick,
    p0 = new V(),
    p1 = new V(),
    q0 = new THREE.Quaternion(),
    q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, PI * 0.75, 0));
  game.arms.gun.updateWorldMatrix(true, false);
  game.arms.gun.getWorldPosition(p0);
  game.arms.gun.getWorldQuaternion(q0);
  p1.set(0, st.eye - 0.06, -(st.s + 0.95));
  g.position.copy(p0);
  g.quaternion.copy(q0);
  g.scale.setScalar(1);
  g.visible = true;
  setU(g, 'uDis', 0);
  setU(g, 'uGame', 0.4);
  game.arms.show(true, false);
  game.arms.play('lose');
  snd.play('pick', 0.6, { rate: 0.8 });
  await anim(1.5, k => {
    const e = smooth(0, 1, k);
    g.position.lerpVectors(p0, p1, e);
    g.position.y += sin(e * PI) * 0.05;
    g.quaternion.slerpQuaternions(q0, q1, e);
    setU(g, 'uScan', lerp(-0.12, 0.16, (k * 2) % 1));
  });
  snd.play('spawn', 0.7, { rate: 1.3 });
  await anim(0.4, k => {
    const e = k * k;
    g.scale.set(1 - e * 0.97, 1 + e * 5, 1 - e * 0.97);
    setU(g, 'uFlash', -e * 2.2);
    if (Math.random() < 0.7)
      game.bits.add(g.position, 4, [0x36e6ff, 0xffffff], { v: 0.6, r: 0.06, g: -1.6, hot: 2.4, s: 0.014 });
  });
  g.visible = false;
  g.scale.setScalar(1);
  setU(g, 'uFlash', 0);
  setU(g, 'uScan', -9);
}
export async function bossIn() {
  const redo = st.redo;
  st.redo = false;
  st.stage = 'boss';
  save('boss');
  st.canMove = false;
  st.canLook = true;
  if (!st.gun) giveGun();
  st.canFire = false;
  snd.music('', 0, 4);
  if (redo) return bossAgain();
  st.pitch *= 0.3;
  for (let i = 0; i < 4; i++) {
    snd.play('off', 0.35, { rate: 0.6 + i * 0.1 });
    const a = i / 4;
    await anim(0.35, k => (st.dark = a + k / 4));
    await wait(0.28);
  }
  game.boss = new Boss(w);
  const D = { v: 24 };
  game.boss.g.position.z = -(st.s + D.v);
  snd.play('roar', 0.5, { rate: 0.8 });
  st.red = 0;
  let q = st.t;
  game.boss.walk = 1;
  const a = st.t;
  await until(() => {
    const k = clamp((st.t - a) / 8.5);
    D.v = lerp(24, 3.9, k);
    st.dark = 1 - smooth(0.35, 0.95, k) * 0.8;
    game.boss.g.position.z = -(st.s + D.v);
    if (st.t > q) {
      q = st.t + 0.95;
      snd.play('step1', 0.35 + k * 0.55, { rate: 0.55 });
    }
    st.yaw *= 0.97;
    st.pitch = lerp(st.pitch, 0.06, 0.02);
    return k >= 1;
  });
  game.boss.walk = 0;
  await wait(0.5);
  await bossSay('b1');
  await say(tx('me.answer'), 4.6);
  await bossSay('b2');
  await bossLast();
}
export const bossLast = async () => {
  st.met = 1;
  save('boss');
  await bossSay('b3');
  await fight();
};
/** 負けが続いた時の手助け。3回負けたら左肩、次に右肩、次に頭の弱点が、始めから壊れている（番号は 0右肩 1左肩 2腹 3頭） */
const HELP = [1, 0, 3],
  HELP_FROM = 3;
/** 再挑戦。目の前に立っている所から、最後の台詞だけを聞いて始まる */
export async function bossAgain() {
  game.boss = new Boss(w);
  game.boss.wounded(HELP.slice(0, max(0, st.lost - HELP_FROM + 1)));
  game.boss.g.position.z = -(st.s + 3.9);
  st.pitch = 0.06;
  st.dark = 0.2;
  await wait(1.2);
  await bossLast();
}
const place = A => {
  game.boss.g.position.z = -(st.s + A.D);
};
/** 向きを変えながら、次の場所へ歩く */
async function roam(A, to, x, d) {
  const B = game.boss,
    d0 = A.D,
    x0 = B.x;
  await anim(d, k => {
    const e = smooth(0, 1, k);
    A.D = lerp(d0, to, e);
    B.x = lerp(x0, x, e);
    place(A);
  });
}
/** 近づく攻撃。弱点に need 発当てると止められる。止めたら true */
async function charge(A, time, clip, need, hitAt) {
  const B = game.boss,
    d0 = A.D,
    a = st.t;
  let swung = false;
  st.rushHits = 0;
  return until(() => {
    const k = clamp((st.t - a) / time);
    B.rush = smooth(0, 0.15, k);
    B.bow = 1 - B.rush;
    A.D = lerp(d0, 1.55, k * k * (1.7 - 0.7 * k)); // 静かに走り出し、勢いを増す
    B.x = lerp(B.x, 0, 0.06);
    place(A);
    if (!swung && st.t - a > time - hitAt) {
      swung = true;
      B.play(clip);
      snd.play('swipe1', 0.9, { rate: 0.8 });
    }
    if (st.rushHits >= need || B.left <= 0) return 'stopped';
    return k >= 1 && 'hit';
  }).then(r => {
    B.rush = B.bow = 0;
    if (r === 'stopped') {
      B.act = null;
      B.stag = 1;
    }
    return r === 'stopped';
  });
}
/** 体が崩れて消え、別の所に現れる */
async function vanish(A, to, x) {
  const B = game.boss;
  snd.play('glitch', 0.8);
  await anim(0.28, k => B.fade(k));
  game.bits.add(new V(B.x, 1.3, -(st.s + A.D)), 40, [0xff3b2a, 0x14121a], { r: 0.5, v: 1.4, hot: 2 });
  A.D = to;
  B.x = x;
  B.g.position.x = x;
  place(A);
  B.z0 = null;
  await wait(0.22);
  snd.play('spawn', 0.5, { rate: 0.7 });
  await anim(0.26, k => B.fade(1 - k));
  B.fade(0);
}
const ATTACK = {
  /** 左右の手で、弾を順に投げる */
  async toss(A, hard) {
    const B = game.boss,
      n = 2 + (hard > 0) + (hard > 2);
    await anim(0.5, k => (B.cast = smooth(0, 1, k)));
    for (let j = 0; j < n && B.left > 0; j++) {
      const right = j % 2 ? B.side < 0 : B.side > 0;
      B.cast = 0;
      B.play('toss', !right);
      await wait(0.22);
      orb(B.hand(right));
      await wait(0.36 - hard * 0.04);
    }
    await wait(0.85 - hard * 0.12);
  },
  /** 腕を横へ払い、弾を並べて飛ばす */
  async fan(A, hard) {
    const B = game.boss,
      n = 3 + (hard > 1);
    B.play('fan');
    await wait(0.46);
    snd.play('swipe1', 0.8);
    const right = !B.flip;
    for (let j = 0; j < n && B.left > 0; j++) {
      orb(B.hand(right), { speed: 0.92 });
      await wait(0.1);
    }
    await wait(1.45 - hard * 0.12);
  },
  /** 両手を上げて浮き、大きな弾をためて投げる。ためている間に撃てば壊せる */
  async storm(A, hard) {
    const B = game.boss,
      p = new V(),
      o = orb(new V(B.x, 2.2, B.g.position.z), { hold: true, size: 0.2, hp: 6 }),
      T = 2.5 - hard * 0.15;
    snd.play('orb', 0.9, { rate: 0.45 });
    const a = st.t;
    await until(() => {
      const k = clamp((st.t - a) / T);
      B.up = smooth(0, 0.25, k);
      B.hand(true, p).add(B.hand(false, new V())).multiplyScalar(0.5);
      o.m.position.set(p.x, min(p.y + 0.1, 2.35), p.z + 0.12);
      o.size = 0.3 + 2.0 * k;
      if (Math.random() < 0.4)
        game.bits.add(o.m.position, 1, [0xff3b2a, 0xffb070], { v: -0.9, r: 0.7, g: 0, hot: 3, s: 0.018 });
      return k >= 1 || o.dead || B.left <= 0;
    });
    if (o.dead) {
      // 弾がはじけて、ボスがよろける
      snd.play('core', 0.7);
      B.stag = 1;
      if (!st.calm) st.shake = 0.5;
      await anim(0.35, k => (B.up = 1 - k));
      B.up = 0;
      await wait(1.3);
      return;
    }
    if (B.left <= 0) {
      o.dead = true;
      B.up = 0;
      return;
    }
    B.play('hurl', false);
    anim(0.4, k => (B.up = 1 - k)).catch(() => {});
    await wait(0.26);
    o.hold = false;
    o.speed = 0.8;
    snd.play('orb', 1, { rate: 0.6 });
    await wait(1.7);
  },
  /** ほえてから走ってきて、爪で裂く */
  async rush(A, hard) {
    const B = game.boss;
    snd.play('roar', 0.8, { rate: 1.25 });
    await anim(0.75, k => (B.bow = smooth(0, 1, k)));
    const stopped = await charge(A, 1.75 - hard * 0.1, 'bslash', 3, 0.44);
    await strike(A, stopped);
  },
  /** 消えて目の前に現れ、両手で続けて裂く */
  async blink(A) {
    const B = game.boss;
    B.play('fan');
    await wait(0.15);
    await vanish(A, 3.1, B.side * 0.5);
    const stopped = await charge(A, 1.15, 'bcombo', 2, 0.42);
    await strike(A, stopped);
  },
};
/** 近づく攻撃の結果。当たったら傷を受け、どちらでも遠くへ下がる */
async function strike(A, stopped) {
  const B = game.boss;
  if (!stopped) damage(1, 0, 'claw', B.flip);
  await wait(stopped ? 0.6 : 0.5);
  if (B.left <= 0) return;
  await vanish(A, rnd(5.4, 6.4), rnd(-0.5, 0.5));
  await wait(0.35);
}
export async function fight() {
  game.boss.talk = 0;
  hearts();
  coreUI();
  snd.play('roar', 1, { key: 1 });
  if (!st.calm) st.shake = 0.8;
  anim(1.2, k => {
    st.red = k;
    st.dark = 0.2 * (1 - k);
  }).catch(() => {});
  snd.music('boss', 0.6, 0.5);
  game.bmusic = true;
  await mission(tx(game.boss.left < 4 ? 'mission.rest' : 'mission.boss'));
  await wait(1.6);
  on('#cores');
  on('#mission', false);
  const F = (st.fight = { broke: false });
  st.canFire = true;
  const B = game.boss,
    A = { D: 3.9 };
  B.play('rage');
  await wait(0.9);
  let i = 0,
    left = B.left;
  const full = left;
  // この戦いで弱点を壊すほど、使う攻撃が増えて、間が短くなる（始めから壊れていた分は数えない）
  const menu = [
    ['toss', 'fan', 'toss', 'rush'],
    ['toss', 'storm', 'fan', 'rush'],
    ['blink', 'toss', 'storm', 'fan', 'rush'],
    ['blink', 'fan', 'rush', 'storm', 'toss', 'blink'],
  ];
  while (B.left > 0) {
    const hard = full - B.left;
    if (B.left < left) {
      // 弱点を壊されると、のけぞった後にほえる。残り2つからは、曲に合唱が重なる
      left = B.left;
      if (left <= 2) snd.lift('boss2', 0.5);
      await wait(0.55);
      B.play('rage');
      await wait(0.45);
      snd.play('roar', 0.8, { rate: 1.1 });
      if (!st.calm) st.shake = 0.5;
      await wait(0.6);
    }
    await roam(A, rnd(4.9, 6.2), rnd(-0.65, 0.65), 1.15 - hard * 0.13);
    if (B.left <= 0) break;
    B.side = -B.side;
    const l = menu[hard];
    await ATTACK[l[i++ % l.length]](A, hard);
  }
  await defeat(A.D);
}
export async function defeat(D) {
  st.canFire = false;
  st.safe = true;
  st.fight = null;
  for (const o of game.orbs) o.dead = true;
  on('#cores', false);
  on('#mission', false);
  snd.music('', 0, 1.8);
  game.bmusic = false;
  game.boss.stag = 1;
  const d0 = D,
    x0 = game.boss.x;
  game.boss.walk = 0.6;
  await anim(1.6, k => {
    game.boss.g.position.z = -(st.s + lerp(d0, 3.6, k));
    game.boss.x = lerp(x0, 0, k);
    game.boss.bow = sin((k * PI) / 2);
    st.red = 1 - k * 0.55;
  });
  game.boss.walk = 0;
  game.boss.unmask();
  snd.play('core', 0.7, { rate: 1.4 });
  game.boss.rig.solve();
  game.bits.add(game.boss.worldP('head', new V(0, 0.1, 0.1), new V()), 90, [0xe8e6de, 0xcfcdc4], {
    v: 1.8,
    s: 0.05,
    r: 0.08,
  });
  await wait(1.2);
  anim(1.4, k => (game.boss.bow = 1 - k)).catch(() => {});
  let vis = 0;
  const er = (to, d) => {
    const a = vis;
    vis = to;
    anim(d, k => {
      setU(game.arms.root, 'uDis', lerp(a, to, k));
      setU(game.arms.gun, 'uDis', 0);
      setU(game.arms.slide, 'uDis', 0);
    }).catch(() => {});
  }; // 崩れるのは、この世界の物ではない体だけ。銃はゲームの物なので無傷で残る
  snd.play('erase', 0.8);
  fx.glitch = 0.5;
  er(0.3, 3.6);
  st.eras = true;
  if (!st.calm) st.shake = 0.4;
  await wait(0.5);
  fx.glitch = 0;
  await say(tx('me.vanish'), 2.8);
  st.red = 0.3;
  await say(tx('me.gunok'), 2.2);
  await bossSay('c1');
  await bossSay('c2');
  er(0.42, 5);
  await bossSay('c3');
  await wait(0.5);
  await bossSay('c4');
  await bossSay('c5');
  er(0.48, 5);
  await bossSay('c6');
  await bossSay('c7');
  const c8 = bossSay('c8');
  game.boss.cast = 0.0;
  anim(1.1, k => (game.boss.cast = sin(k * PI) * 0.8)).catch(() => {});
  await wait(1.4);
  await sendGun();
  await c8;
  st.gun = false;
  er(0.84, 6);
  cap('', 0.1);
  await bossSay('c9');
  await bossSay('c10');
  snd.play('erase', 0.5, { rate: 1.8 });
  await anim(1.5, k => {
    fx.fade = k;
    fx.glitch = k * 0.8;
  });
  fx.glitch = 0;
  st.stage = 'over';
  st.loop = 2;
  st.lost = 0;
  save('wake');
  snd.silence(0.3);
  await gameOver();
}
export async function gameOver() {
  freeMouse();
  await wait(0.8);
  screen('over');
  decode($('#over h2'), tx('ui.over'), 0.8, 0.02);
  snd.play('over', 0.9);
  await wait(3.6);
  $('#over h2').style.opacity = 0;
  await wait(0.9);
  $('#cap').style.display = 'block';
  const n = min(2, met999());
  await bossSay(['d1', 'd1b', 'd1c'][n]);
  met999(1);
  await bossSay('d2');
  await wait(0.8);
  $('#cap').style.display = '';
  $('#over').classList.add('ready');
  $('#cont').focus({ preventScroll: true });
}
