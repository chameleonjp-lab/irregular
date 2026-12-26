import * as THREE from 'three';
import { firstAttackDelay } from '../config.js';
import { Boss } from '../actors/boss.js';
import { clamp, smooth, lerp, rnd } from '../actors/math.js';
import { damage } from '../battle/damage.js';
import { giveGun } from '../battle/gun.js';
import { orb } from '../battle/orbs.js';
import { until, wait, anim } from '../core/flow.js';
import { knows, save, seen, worse } from '../core/save.js';
import { $, V, sin, PI, min, max, w, snd, fx, st, game } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { L, setU } from '../render/world.js';
import { flutter } from './dread.js';
import { startAt } from './start.js';
import { cap, say, bossSay, mission } from '../ui/caption.js';
import { passable } from './scene.js';
import { decode, junk } from '../ui/glitch.js';
import { coreUI, hearts } from '../ui/hud.js';
import { shareOver } from '../ui/share.js';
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
/** ボスの登場。奥から順に蛍光灯が消え、ついた明かりの下に立つ影が、消えるたびに近づいてくる */
async function arrive() {
  const s0 = Math.floor(st.s / L),
    z = D => Math.floor((st.s + D) / L) - s0; // 距離 D の区画
  const A = { lit: 9, k: -9, v: 0, near: 0.42, all: 0 }; // lit より奥は消えている / k だけ v の明るさでつく / near 足元の明かり
  game.lamp = n => {
    let v = n < A.lit ? 0.85 * (n > 0 ? flutter(st.t, n) : 1) : 0;
    if (n <= 0) v = min(v, A.near) * flutter(st.t, 3);
    if (n === A.k) v = max(v, A.v);
    return max(v, A.all);
  };
  const B = (game.boss = new Boss(w));
  const put = D => {
    B.g.position.z = -(st.s + D);
    B.z0 = null;
  };
  B.g.visible = false;
  put(22);
  st.dark = st.red = 0;
  snd.lift('hum', 0.0001, 3);
  // 体がすくむ: 視線を正面へ戻し、だんだん震えが大きくなる
  let fear = 0.15,
    run = true,
    pulse = 0;
  until(() => {
    st.yaw *= 0.96;
    st.pitch = lerp(st.pitch, 0.04, 0.03);
    st.kx = 0.012 * fear * sin(st.t * 23) * (st.calm ? 0.3 : 1);
    st.ky = 0.01 * fear * sin(st.t * 29) * (st.calm ? 0.3 : 1);
    if (st.t > pulse) {
      pulse = st.t + 1.15 - fear * 0.65;
      snd.play('heart', 0.35 + fear * 0.6);
    }
    return !run;
  }).catch(() => {});
  st.canLook = false;
  // 1. 奥の明かりから、順に落ちてくる
  await wait(0.9);
  snd.play('buzz', 0.5, { rate: 0.8 });
  cap(tx('me.dread1'), 3.6);
  await wait(1.5);
  for (let n = 5; n >= 1; n--) {
    A.lit = n;
    snd.play('off', 0.22 + (5 - n) * 0.13, { rate: 0.6 + n * 0.05 });
    fear += 0.05;
    await wait(0.62 - (5 - n) * 0.05);
  }
  await wait(1.5);
  // 2. いちばん奥の1つだけがつき、その下に誰かが立っている
  const flash = async (D, on, walk = 0) => {
    put(D);
    B.g.visible = true;
    A.k = z(D);
    B.walk = walk;
    snd.play('buzz', 0.75);
    const a = st.t,
      soft = st.calm;
    await until(() => {
      const t = st.t - a;
      A.v = soft ? smooth(0, 0.5, t) * 1.5 : t < 0.1 ? 1.4 : t < 0.42 ? 0.02 : t < 0.55 ? 1 : t < 0.86 ? 0.02 : 1.6;
      if (walk) B.g.position.z = -(st.s + D - t * walk);
      return t >= on;
    });
    snd.play('off', 0.5, { rate: 0.7 });
    A.v = 0;
    B.g.visible = false;
    B.walk = 0;
  };
  await flash(22, 2.1);
  cap(tx('me.dread2'), 3.2);
  await wait(1.6);
  // 3. 消えるたびに、足音とともに近づいてくる
  const steps = async n => {
    for (let i = 0; i < n; i++) {
      snd.play('thump', 0.45 + fear * 0.4, { rate: 0.8 });
      if (!st.calm) st.shake = 0.1 + fear * 0.2;
      await wait(0.62 - fear * 0.18);
    }
  };
  fear = 0.5;
  await steps(3);
  await flash(14.5, 1.7, 0.7);
  cap(tx('me.dread3'), 3.4);
  fear = 0.7;
  await steps(3);
  await flash(8.2, 1.6, 0.8);
  // 4. すべて消える。どこにいるのか、わからない
  A.near = 0;
  A.lit = -9;
  fx.fade = 1; // 蛍光灯の管も、火の粉も、銃の光も見えない、本当の真っ暗
  fear = 0.9;
  await wait(0.9);
  cap(tx('me.dread4'), 3.4);
  await wait(1.5);
  snd.play('breathe', 1, { pan: 0.7, key: 1 });
  await wait(2.4);
  // 5. 目の前
  put(1.75);
  fx.fade = 0;
  B.g.visible = true;
  B.play('rage');
  A.all = 0.75;
  st.red = 0.55;
  fear = 1;
  snd.play('sting', 1, { key: 1 });
  snd.play('roar', 0.9, { key: 1 });
  if (!st.calm) st.shake = 1;
  fx.glitch = st.calm ? 0.15 : 0.5;
  cap(tx('me.dread5'), 1.5);
  await anim(0.3, k => (fx.glitch *= 1 - k * 0.2));
  fx.glitch = 0;
  await wait(1.1);
  A.all = 0;
  fx.fade = 1;
  await wait(0.45);
  // 6. 数歩先に立ち、明かりは弱く残る。戦いが始まるまで、廊下は暗いまま
  put(3.9);
  st.red = 0.12;
  fx.fade = 0;
  snd.play('buzz', 0.6);
  await anim(1.2, k => (A.all = 0.5 * smooth(0, 1, k)));
  game.lamp = dim;
  fear = 0.45;
  await wait(0.7);
  run = false;
  st.canLook = true;
}
/** ボスが立った後の、弱い明かり */
const dim = n => 0.5 * (n > 1 ? 0.35 : 1) * flutter(st.t * 0.6, n);
export async function bossIn() {
  const redo = st.redo;
  st.redo = false;
  st.stage = 'boss';
  save('boss');
  st.canMove = false;
  st.noGo = true; // ここからは「進む」を出さず、会話も送れない
  st.canLook = true;
  if (!st.gun) giveGun();
  st.canFire = false;
  snd.music('', 0, 4);
  if (redo) {
    // 再挑戦。目の前に立っている所から、最後の台詞だけを聞いて始まる。前に壊した弱点は、壊れたまま
    game.boss = new Boss(w);
    game.boss.wounded(st.cores);
    game.boss.g.position.z = -(st.s + 3.9);
    st.pitch = 0.06;
    st.dark = 0.2;
  }
  await passable(
    async () => {
      if (redo) await wait(1.2);
      else {
        await arrive();
        await bossSay('b1');
        await say(tx(knows() ? 'me.answer2' : 'me.answer'), 4.6); // 思い出した後は、ボスだけが忘れている
        await bossSay('b2');
        st.met = 1;
        save('boss');
      }
      await bossSay('b3');
    },
    () => stand(redo),
  );
  await fight();
}
/** 登場と会話を飛ばした時。ボスが数歩先に立ち、戦いが始まる直前の状態にする */
function stand(redo) {
  const B = (game.boss ||= new Boss(w));
  B.g.visible = true;
  B.g.position.z = -(st.s + 3.9);
  B.x = B.walk = 0;
  B.z0 = null;
  st.pitch = 0.05;
  fx.fade = fx.glitch = 0;
  if (!redo) {
    game.lamp = dim;
    st.dark = 0;
    st.red = 0.12;
  }
  st.canLook = true;
  st.met = 1;
  save('boss');
}
const place = A => {
  game.boss.g.position.z = -(st.s + A.D);
};
/** 向きを変えながら、次の場所へ歩く */
async function roam(A, to, x, d, extra) {
  const B = game.boss,
    d0 = A.D,
    x0 = B.x,
    start = st.t;
  await until(() => {
    if (extra && !B.left) return true; // 初撃前に倒したら、歩き終わるのを待たない
    const k = (st.t - start) / (d + extra),
      e = smooth(0, 1, k);
    A.D = lerp(d0, to, e);
    B.x = lerp(x0, x, e);
    place(A);
    return k >= 1;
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
  if (game.lamp) st.dark = 0.6;
  game.lamp = null;
  const dk = st.dark;
  anim(1.2, k => {
    st.red = k;
    st.dark = dk * (1 - k);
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
    const hard = min(3, full - B.left + worse()); // 1000回目は、始めから激しい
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
    const walk = (1.15 - hard * 0.13) * (worse() ? 0.7 : 1);
    await roam(A, rnd(4.9, 6.2), rnd(-0.65, 0.65), walk, i === 0 ? firstAttackDelay(st.mode) : 0);
    if (worse()) game.blood.pool(B.x, -(st.s + A.D), rnd(0.35, 0.7), 2);
    if (B.left <= 0) break;
    B.side = -B.side;
    const l = menu[hard];
    await ATTACK[l[i++ % l.length]](A, hard);
  }
  await defeat(A.D);
}
/** 弱点をすべて壊した後。バグの話をするのは、バグが見つかった1000回目だけ */
export async function defeat(D) {
  const bug = st.loop > 1;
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
  await passable(async () => {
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
    // 力が抜けた後、構えた銃の先で、自分の手が崩れ始めているのに気づく。ボスはまだ動いているので、銃は下ろさない
    await say(tx('me.won'), 3);
    st.eras = true;
    snd.play('glitch', 0.6, { rate: 0.8 });
    fx.glitch = st.calm ? 0.15 : 0.4;
    er(0.05, 1.2);
    anim(2.2, k => (game.arms.see = smooth(0, 1, k))).catch(() => {});
    await wait(0.5);
    fx.glitch = 0;
    await say(tx('me.hand2'), 1.6);
    snd.play('erase', 0.8);
    snd.play('gasp', 0.8);
    if (!st.calm) st.shake = 0.4;
    er(0.24, 9);
    await wait(1.2);
    snd.play('heart', 0.9);
    await say(tx('me.vanish'), 3.8);
    st.red = 0.3;
    await wait(0.6);
    snd.play('heart', 1);
    await say(tx('me.stop'), 3.4);
    await wait(0.7);
    er(0.32, 9);
    anim(1.4, k => (game.arms.see = 1 - 0.5 * smooth(0, 1, k))).catch(() => {}); // ボスが話す間は、少し下げる
    await bossSay('c1');
    await bossSay('c2');
    snd.play('heart', 0.9);
    await say(tx(knows() ? 'me.die2' : 'me.die'), 3.4);
    er(0.42, 8);
    await bossSay('c3');
    await wait(0.5);
    await bossSay(bug ? 'c4' : 'c4a');
    await bossSay(bug ? 'c5' : 'c5a'); // 記憶が残るかもしれないのは、1000回目の後だけ
    er(0.48, 5);
    if (bug) {
      await bossSay('c6');
      await bossSay('c7');
    }
    const c8 = bossSay('c8');
    c8.catch(() => {}); // 銃を送る途中で飛ばされた時
    game.boss.cast = 0.0;
    anim(1.1, k => (game.boss.cast = sin(k * PI) * 0.8)).catch(() => {});
    await wait(1.4);
    await sendGun();
    await c8;
    st.gun = false;
    game.arms.see = 0;
    er(0.84, 6);
    cap('', 0.1);
    await bossSay('c9');
    await bossSay('c10');
    snd.play('erase', 0.5, { rate: 1.8 });
    await anim(1.5, k => {
      fx.fade = k;
      fx.glitch = k * 0.8;
    });
  });
  // 飛ばした時も、体が消え、銃を手放した後の暗闇から続ける
  fx.fade = 1;
  fx.glitch = 0;
  st.eras = true;
  st.gun = false;
  game.arms.see = 0;
  game.arms.show(false, false);
  const g = game.arms.pick;
  g.visible = false;
  g.scale.setScalar(1);
  setU(g, 'uFlash', 0);
  setU(g, 'uScan', -9);
  st.stage = 'over';
  const lost = knows(); // 振り返らずに、1001回目も倒してしまった
  st.was = st.loop;
  st.loop = min(3, st.loop + 1);
  st.lost = st.met = 0;
  st.cores = [];
  save('wake');
  snd.silence(0.3);
  await gameOver(lost);
}
/** 暗い画面でのひとりごと。999回目の後は、ボタンを待たずに1000回目が始まる。
 *  lost: 1001回目に振り返らず、倒してしまった時。数はもう数えられず、読めない記号になって、また1001回目が始まる */
export async function gameOver(lost) {
  const auto = lost || st.loop === 2; // 倒した時に、次のゲームの数へ進めてある
  seen(true);
  if (!auto) freeMouse();
  await wait(0.8);
  screen('over');
  decode($('#over h2'), tx('ui.over'), 0.8, 0.02);
  snd.play('over', 0.9);
  await passable(async () => {
    await wait(3.6);
    $('#over h2').style.opacity = 0;
    await wait(0.9);
    $('#cap').style.display = 'block';
    for (const id of lost ? ['d1', 'g2'] : auto ? ['d1', 'd2', 'd3', 'd4', 'd5'] : ['d1', 'f2', 'f3', 'f4']) {
      await bossSay(id, { n: junk() });
      await wait(0.4);
    }
  });
  $('#over h2').style.opacity = 0;
  if (lost) snd.play('off', 1, { key: 1 });
  else await wait(0.6);
  $('#cap').style.display = '';
  if (auto) return startAt('wake');
  shareOver(st.mode);
  $('#over').classList.add('ready');
  $('#cont').focus({ preventScroll: true });
}
