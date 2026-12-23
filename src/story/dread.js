// 廊下のこわさ。照明の乱れ、後ろの足音、壁の向こうの音、奥に立つ人影
import { lerp, rnd, smooth } from '../actors/math.js';
import { Mob } from '../actors/mob.js';
import { dragged, worse } from '../core/save.js';
import { V, max, min, sin, w, snd, fx, st, game } from '../core/state.js';
import { H, L, U } from '../render/world.js';
import { talking } from './quips.js';
import { on } from '../ui/screen.js';

let next = 0,
  walked = 0,
  still = 0,
  follow = [],
  drops = [],
  tense = 0,
  beat = 0,
  buzz = 0,
  shade = null,
  dead = 0, // 停電が終わる時刻
  seenAt = 0, // 1000回目から: 次に人影や停電が起きてよい、倒した数
  drop = 0,
  hush = false, // 現れる直前の静けさ
  err = 0,
  tear = 0, // 次に、壁の表示が大きく壊れる時刻
  cut = null, // 1000回目から: いま起きている、蛍光灯の消え方
  cutAt = 0,
  cutKind = -1;
/** 場面が変わった時に、残りを片付ける */
export function calmDown() {
  shade?.m.remove();
  shade = null;
  follow = [];
  drops = [];
  next = st.t + 6;
  walked = still = tense = 0;
  game.flick = null;
  if (dead) fx.fade = 0;
  if (hush) snd.lift('hall', 0.42, 0.5);
  hush = false;
  tear = 0;
  if (st.tear) st.tear = fx.glitch = 0;
  dead = seenAt = drop = cutAt = 0;
  cut = game.cut = null;
  game.lamp = game.glow = game.face = null;
  st.black = 0;
}
const dim = () => {
  st.black = 1;
  st.blackAt = st.t;
};
const quiet = () => !game.mobs.some(m => m.active);
/** 奥に、誰かが立っている。明かりが消えて、次についた時には、もういない */
function figure(D = 12.5, hold = 2.3) {
  const m = new Mob(w, 'walk', rnd(-0.3, 0.3), -(st.s + D), { in: 'figure', look: 'dark', worse: worse() });
  shade = { m, hold, a: st.t, k: Math.floor((st.s + D) / L), s: st.s };
  game.glow = { k: shade.k, v: 1.5 };
  st.said.figure = 1;
  snd.play('sting', 0.22, { rate: 0.6 });
}
/** 1000回目から: 壁や床の表示が壊れていく。倒すほどひどくなり、ときどき画面ごと大きく崩れる */
function broken(dt) {
  const on = worse() && !st.title && st.scr === 'play' && st.stage !== 'escape';
  U.errT.value = st.t * (st.calm ? 0.35 : 1);
  if (!on) return void (U.err.value = err = 0);
  const base = st.stage === 'ten' ? 0.34 + st.kills * 0.035 : st.stage === 'boss' ? 0.6 : st.gun ? 0.3 : 0.16;
  if (st.stage === 'ten' && st.t > tear) {
    if (tear) {
      err = 1.25;
      snd.play('glitch', 0.45, { rate: rnd(0.6, 1.1) });
      fx.glitch = st.calm ? 0.05 : 0.22;
      st.tear = st.t + 0.28;
    }
    tear = st.t + rnd(5, 10);
  }
  if (st.tear && st.t > st.tear) st.tear = fx.glitch = 0;
  err = max(base, err - dt * 0.9);
  U.err.value = min(1, err) * (st.calm ? 0.7 : 1);
}
/** 蛍光灯の消え方。[長さ, 明るさ(前へ何区画目か, 秒, ふだんの明るさ)]。消えてつくまでを1回として、続けて点滅はさせない */
const CUTS = [
  // 一斉に落ちる
  [1.15, (d, t, v) => v * (1 - smooth(0, 0.05, t) * (1 - smooth(0.85, 1.1, t)))],
  // 奥から順に消えて、迫ってくる。つく時は、手前から
  [
    2.6,
    (d, t, v) => {
      const n = min(4, max(0, d));
      return v * (1 - smooth(0, 0.08, t - (4 - n) * 0.3) * (1 - smooth(0, 0.2, t - 1.95 - n * 0.1)));
    },
  ],
  // 奥の1本だけが残る
  [2.1, (d, t, v) => lerp(v, d === 2 ? 1.3 : 0, smooth(0, 0.08, t) * (1 - smooth(1.8, 2.05, t)))],
];
/** 1000回目から: 蛍光灯が、何度も消える。怪物やボスと戦っている間は、一斉に短く落ちるだけ */
function cuts() {
  const on =
    worse() &&
    st.gun &&
    st.hp > 0 &&
    !st.out &&
    !shade &&
    !dead &&
    !game.lamp &&
    (st.stage === 'first' || st.stage === 'ten' || st.fight);
  if (!on) {
    cut = game.cut = null;
    cutAt = max(cutAt, st.t + 1.5);
    return;
  }
  if (cut) {
    // 長い消灯中に戦闘へ入ったら、暗い区画を滑らかに戻す。新しい点滅は重ねない。
    if (cut.k !== 0 && (cut.restore || !quiet() || st.fight)) {
      cut.restore ??= { start: st.t, light: game.cut };
      const { start, light } = cut.restore;
      const mix = smooth(0, st.calm ? 0.35 : 0.15, st.t - start);
      if (light && mix < 1) game.cut = (k, v) => lerp(light(k, v), v, mix);
      else {
        game.cut = cut = null;
        cutAt = st.t + rnd(4.5, 8);
      }
      return;
    }
    const t = st.t - cut.a,
      c = Math.floor(st.s / L);
    if (cut.k === 1 && cut.n < 5 && t > cut.n * 0.3) snd.play('off', 0.3 + cut.n++ * 0.1, { rate: 0.8 });
    if (t < CUTS[cut.k][0])
      game.cut = (k, v) => {
        const q = CUTS[cut.k][1](k - c, t, v);
        return st.calm ? lerp(v, q, 0.55) : q;
      };
    else {
      snd.play('buzz', 0.35, { rate: rnd(0.85, 1.1) });
      cut = game.cut = null;
      cutAt = st.t + (st.fight ? rnd(7, 12) : quiet() ? rnd(3.2, 6) : rnd(4.5, 8));
    }
  } else if (st.t > cutAt) {
    const calm = quiet() && !st.fight;
    cutKind = calm ? (cutKind + 1 + Math.floor(rnd(0, 2))) % 3 : 0; // 同じ消え方を続けない
    cut = { k: cutKind, a: st.t, n: 0 };
    if (cutKind !== 1) snd.play('off', 0.7, { rate: rnd(0.8, 1) });
  }
}
export function dread(dt) {
  broken(dt);
  cuts();
  const go = st.stage === 'first' || st.stage === 'ten';
  if (st.t - (st.blackAt || 0) > 0.06) st.black = max(0, st.black - dt * 7); // 暗くする側が毎回上げ直すので、途中で止まっても明かりは戻る
  if (!go || !st.gun || st.out || st.hp <= 0) {
    if (shade) calmDown();
    return;
  }
  // 近い怪物ほど、心臓と曲がせまってくる
  let near = 99,
    wait = null;
  for (const m of game.mobs) {
    const d = -m.g.position.z - st.s;
    if (m.active && d > -4) near = min(near, d);
    else if (m.st === 'wait' && d > 0 && d < 9 && (!wait || d < wait.d)) wait = { d, z: -m.g.position.z };
  }
  {
    // 怪物が動いている間は、その場所の明かりを強めて、姿をはっきり見せる
    const m = game.mobs.find(m => m.active),
      v = (game.face?.v || 0) + ((m ? (worse() ? 1.2 : 1.25) : 0) - (game.face?.v || 0)) * min(1, dt * 5);
    // 現れる直前に、曲も機械の音も消える。静けさの後に、来る
    const soon = st.stage === 'ten' && !!wait && !m && game.room < 1.7;
    if (soon !== hush) {
      hush = soon;
      snd.lift('hall', soon ? 0.0001 : 0.42, soon ? 0.5 : 0.15);
      snd.lift('hum', soon ? 0.0001 : 0.3, soon ? 0.5 : 0.3);
      if (!soon && m) snd.play('sting', 0.75, { rate: rnd(0.9, 1.1) });
    }
    game.face = { k: m ? Math.floor(-m.g.position.z / L) : (game.face?.k ?? -1), v };
  }
  const want = near < 99 ? 0.35 + 0.65 * max(0, 1 - near / 12) : wait ? 0.3 * (1 - wait.d / 9) : 0;
  tense += (want - tense) * min(1, dt * (want > tense ? 2.4 : 0.5));
  snd.lift('hall2', 0.0001 + tense * 0.55, 0.6);
  if (tense > 0.12 && st.hp > 1 && st.t > beat) {
    beat = st.t + 1.25 - tense * 0.6;
    snd.play('heart', 0.18 + tense * 0.4);
  }
  // 怪物がひそむ場所の明かりは、近づくと弱って、じりじり鳴る
  game.flick = wait ? { k: Math.floor(wait.z / L), v: 1 - 0.75 * (1 - wait.d / 9) } : null;
  if (wait && st.t > buzz) {
    buzz = st.t + rnd(1.1, 2.6);
    snd.play('buzz', 0.12 + 0.3 * (1 - wait.d / 9), { rate: rnd(0.85, 1.1), pan: rnd(-0.4, 0.4) });
  }
  // 立ち止まると、足音が1つ遅れて止まる
  if (st.move > 0.6) {
    walked += dt;
    still = 0;
  } else {
    still += dt;
    if (walked > 1.6 && still > 0.32 && quiet()) {
      walked = 0;
      if (Math.random() < 0.7) {
        follow = [0, 0.62, 1.32].map((d, i) => [st.t + d, 0.34 - i * 0.07]);
      }
    }
  }
  while (follow.length && st.t >= follow[0][0])
    snd.play('step' + (follow.length % 3), follow.shift()[1], { rate: 0.74, pan: rnd(-0.25, 0.25) });
  // 怪物がいない間も、何かの気配がする
  if (st.t > next && quiet() && !shade) {
    next = st.t + rnd(7, 13);
    const side = Math.random() < 0.5 ? -1 : 1,
      r = Math.random();
    if (worse()) next = st.t + rnd(3, 6.5);
    else if (dragged()) next = st.t + rnd(4, 8);
    if (r < 0.34) snd.play('whisper', 0.5, { pan: side * 0.95, rate: rnd(0.88, 1.06) });
    else if (r < 0.6) {
      snd.play('bang', 0.6, { pan: side * 0.8, rate: rnd(0.85, 1.05) });
      if (!st.calm) st.shake = max(st.shake, 0.18);
    } else if (r < 0.8) snd.play('drag', 0.5, { pan: side * 0.6 });
    else snd.play('scream', 0.12, { rate: 0.55, pan: side * 0.5 });
  }
  if (!shade && !st.said.figure && st.stage === 'ten' && st.kills >= 1 && quiet() && !game.capEnd && st.move > 0.5)
    figure(worse() ? max(4.2, 8 - st.kills * 0.45) : 12.5);
  // 999回目: 人影は3度立つ。そのたびに、近くなる
  if (dragged() && st.stage === 'ten' && quiet() && !shade && !dead && !game.capEnd && st.move > 0.5 && game.room > 3)
    for (const [n, D] of [
      [4, 8],
      [7, 5],
    ])
      if (st.kills >= n && st.kills < n + 3 && !st.said['figure' + n]) {
        st.said['figure' + n] = 1;
        figure(D, 1.6);
        break;
      }
  // 1000回目から: 人影と停電が、何度もくり返す。天井からは血が滴る
  if (worse() && st.stage === 'ten') {
    if (st.kills >= seenAt + 2 && quiet() && !shade && !dead) {
      seenAt = st.kills;
      delete st.said[st.kills % 4 < 2 ? 'figure' : 'dead'];
      delete st.said.breath;
    }
    if (st.t > drop) {
      drop = st.t + rnd(0.5, 1.6);
      const p = new V(rnd(-1, 1), H - 0.05, -(st.s + rnd(1.5, 7)));
      game.gore.add(p, 5, [0x2c0306, 0x1c0204], { v: 0.1, s: 0.05, r: 0.02, g: 7, life: 2.4 });
      drops.push([st.t + 0.85, p.x, p.z]);
    }
    while (drops.length && st.t >= drops[0][0]) {
      const [, x, z] = drops.shift();
      game.blood.pool(x, z, rnd(0.08, 0.2), 0.5);
      snd.play('wet', 0.12, { rate: rnd(1.3, 1.7), pan: x * 0.7 });
    }
  }
  if (shade) {
    const t = st.t - shade.a,
      out = t > shade.hold || st.s - shade.s > 4.5;
    shade.m.update(dt, st, null);
    if (out && !shade.off) shade.off = st.t;
    if (shade.off) {
      dim();
      if (st.t - shade.off > 0.3) {
        shade.m.remove();
        shade = game.glow = null;
        snd.play('off', 0.4, { rate: 0.7 });
        st.ev.figure = st.t + 0.5;
      }
    }
  }
  // 1度だけ、すべての明かりが落ちる。暗闇の中で、すぐ耳元の息だけが聞こえる
  if (
    !st.said.dead &&
    st.stage === 'ten' &&
    st.kills >= 5 &&
    quiet() &&
    !shade &&
    !talking() &&
    !wait &&
    st.move > 0.5
  ) {
    st.said.dead = 1;
    dead = st.t + 3.4;
    snd.play('off', 1, { key: 1 });
    snd.lift('hall', 0.0001, 0.2);
    snd.lift('hum', 0.0001, 0.2);
    st.ev.blackout = st.t + 0.9;
  }
  if (dead) {
    const k = dead - st.t;
    dim();
    // 蛍光灯は消したまま、銃口の光が届く瞬間だけ見える。襲撃演出の弱い補助光は除く。
    const flash = smooth(0.35, 1.4, w.muzzle.intensity);
    fx.fade = k > 0 ? 1 - flash * (st.calm ? 0.4 : 1) : 0;
    if (k < 2.1 && !st.said.breath) {
      st.said.breath = 1;
      snd.play('breathe', 1, { pan: 0.9, key: 1 });
    }
    if (k <= 0) {
      dead = 0;
      snd.play('sting', 1);
      snd.play('buzz', 0.6);
      figure(worse() ? 2.7 : 3.4, 0.55); // 明かりが戻った瞬間、目の前に立っている
      snd.lift('hall', 0.42, 3);
      snd.lift('hum', 0.3, 1);
    }
  }
}
/** 明かりの、ふるえるような弱り方。1秒に3回より速くは点滅させない */
export const flutter = (t, k = 0) =>
  st.calm ? 0.75 : 0.62 + 0.38 * (sin(t * 5.3 + k * 2.1) * sin(t * 3.1 + k) > -0.12 ? 1 : 0.1);
