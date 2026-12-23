import { rnd } from '../actors/math.js';
import { IN, Mob } from '../actors/mob.js';
import { giveGun } from '../battle/gun.js';
import { until, wait, anim } from '../core/flow.js';
import { dragged, easy, hard, save, knows, worse } from '../core/save.js';
import { abs, max, w, snd, fx, st, game } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { L } from '../render/world.js';
import { bossIn } from './boss.js';
import { remember } from './memory.js';
import { quip, talking, talkLeft } from './quips.js';
import { passable } from './scene.js';
import { teach } from './teach.js';
import { howTo, openBug } from './window.js';
import { cap, say, bossSay, hint, hintIs, mission } from '../ui/caption.js';
import { on, T } from '../ui/screen.js';
import { SAVES, SPEED } from '../config.js';

export async function first() {
  const again = knows(),
    redo = st.redo;
  st.redo = false;
  st.stage = 'first';
  save('first');
  st.canLook = st.canMove = true;
  if (dragged()) st.wall = 0;
  if (again || redo) {
    await mission(tx('mission.first'));
    await wait(1.6);
    if (!redo) await remember();
  } else
    await passable(
      async () => {
        await mission(tx('mission.first'));
        await wait(0.9);
        await say(tx('me.game'), 3.6); // 題目が出たのを見て、本当にゲームだと気づく
        await say(tx('me.dejavu'), 3.6);
      },
      () => {
        on('#toast', false);
        on('#mission');
      },
    );
  st.mem = 1;
  save('first');
  {
    // うなり声が先に聞こえ、明かりが一度落ちて、ついた時には、すぐそこに立っている
    cap(again ? tx('me.again') : tx('me.coming'), 2.4);
    snd.play('growl0', 0.8, { rate: 0.8 });
    await wait(1.5);
    snd.play('off', 0.6, { rate: 0.8 });
    const a = st.t;
    await until(() => {
      st.black = 1;
      st.blackAt = st.t;
      return st.t - a > 0.45;
    });
    snd.play('buzz', 0.7);
  }
  const m = new Mob(w, 'walk', 0, -(st.s + 4.4), { near: true, worse: worse(), easy: dragged() });
  game.mobs.push(m);
  m.trigger(snd);
  st.wall = 0;
  st.body = 0;
  if (dragged() && !st.said.tut) await teach(m);
  let h = 0;
  await until(() => {
    if (!h && st.body > 2) {
      h = 1;
      cap(tx('me.body'), 2.4);
    }
    if (m.dead && st.shots) return true;
    return m.dead;
  });
  hint('');
  st.downed = true;
  openBug();
  snd.play('clear', 0.6);
  on('#mission', false);
  await wait(1.0);
  await until(() => !talking()); // 倒した時の台詞を言い終えるまで待つ
  await wait(0.4);
  st.cp = 0;
  await ten();
}
let aimed = '';
/** 2体目を倒すまで、「胸から上をねらえ！」を出す。1体目で、まだ1発も撃っていない間は、撃ち方も添える */
export function aimHint() {
  const one = st.stage === 'first' && !st.downed,
    t =
      st.ready && (one || (st.stage === 'ten' && !st.kills)) && game.mobs.some(m => m.target(st.s))
        ? [
            easy() ? '' : tx(hard() ? 'hint.head2' : 'hint.head'),
            one && !st.shots && T(tx('hint.shoot'), tx('hint.shoot.pc')),
          ]
            .filter(Boolean)
            .join('\n')
        : '';
  if (t !== aimed && aimed && hintIs(aimed)) hint('');
  if (t && hintIs('')) hint(t);
  aimed = t;
}
/** 10体の並び。[区画, 奥行き, 現れ方, 横の向き]。現れ方（src/actors/mob.js の IN）は、すべて違うものにする。
 *  burst は横の扉の場所（右は 2.2、左は 5.8）にだけ置ける。3・6・9体目の後が、記録の場所 */
export const PLAN = [
  [1, 2.2, 'burst', 1],
  [1, 7.6, 'corpse', 0.22],
  [2, 5, 'drop', 0],
  [3, 4.4, 'back', 0],
  [4, 2.4, 'rise', 0],
  [5, 4, 'wall', -1],
  [6, 1.6, 'hang', 0],
  [6, 7.8, 'through', -1],
  [7, 7, 'dark', 0],
  [8, 6, 'over', 0],
];
const ALONE = ['dark', 'back', 'over', 'corpse']; // ほかの怪物と重ねない
export function spawnTen() {
  const b = Math.floor((st.s + 1) / L);
  const from = st.cp;
  st.kills = from;
  st.count = true;
  const l = PLAN.slice(from),
    m0 = l[0][0] - 1;
  return l.map(([m, y, k, x]) => ({ s: (b + m - m0) * L + y, k, x, m: null }));
}
const PAIR = ['wall', 'through'], // 前の怪物が残っているうちに、続けて現れる
  PACK = ['drop', 'wall', 'through', 'rise']; // 1000回目からは、もっと重なる
const clearDoor = s => (abs((s % L) - 5.8) < 1.3 ? s + 7.3 - (s % L) : s); // 左の扉をよけて、壁のある所
/** 1000回目から: 前の怪物と戦っている間に、次の1体を近くへ寄せる */
function crowd(list) {
  const q = list.find(q => !q.m || q.m.st === 'wait'),
    prev = list[list.indexOf(q) - 1]?.m;
  if (!q?.m || q.near || !PACK.includes(q.k) || !prev?.active || prev.tm < 0.1) return;
  q.t ??= st.t + 1.4;
  if (st.t < q.t) return;
  q.near = 1;
  const s = st.s + q.m.at - 0.1;
  if (q.s < s) return;
  q.s = q.k === 'through' ? clearDoor(s) : s;
  q.m.z = q.m.g.position.z = -q.s;
  if (q.m.hole) q.m.hole.position.z = -q.s;
}
/** 999回目の置き場所。足を止めずに台詞を言い終えられるだけ歩いた先に、次の1体を置く。前の1体が片付くたびに決める */
function placeNext(list) {
  const i = list.findIndex(q => !q.m),
    q = list[i],
    prev = list[i - 1]?.m;
  if (!q || (prev && (PAIR.includes(q.k) ? prev.st === 'wait' : !prev.dead))) return;
  const at = IN[q.k].near,
    pair = prev && !prev.dead,
    n = st.kills,
    sec = pair
      ? 0
      : talkLeft() +
        (n > 1 && n < 5 ? 10 : n < 6 || (n < 8 && !st.said.aim2) ? 7.5 : 3) +
        (SAVES.includes(n) ? 2.6 : 0); // 強がっている間は、ぼやきの分も歩く
  let s = st.s + at + sec * SPEED * st.pace;
  if (q.k === 'burst') {
    // 横の扉の前
    const a = Math.ceil((s - 2.2) / L) * L + 2.2,
      b = Math.ceil((s - 5.8) / L) * L + 5.8;
    q.x = a < b ? 1 : -1;
    s = Math.min(a, b);
  }
  if (q.k === 'through') s = clearDoor(s);
  q.s = s;
  q.t = pair ? st.t + 1.6 : 0;
  make(q);
}
function make(q) {
  const side = abs(q.x) === 1 ? q.x : 0;
  q.m = new Mob(w, IN[q.k].kind, side ? 0 : q.x, -q.s, { in: q.k, side, near: true, worse: worse() });
  game.mobs.push(q.m);
}
export function runTen(list) {
  const busy = game.mobs.filter(m => m.active).length,
    near = dragged();
  if (near) placeNext(list);
  else if (worse()) crowd(list);
  const wait = list.find(q => q.m?.st === 'wait');
  game.room = wait ? max(0, wait.s - wait.m.at - st.s) / (SPEED * (near ? st.pace : 1)) : near ? 0 : 99; // 次が現れるまでの秒数
  for (const [i, q] of list.entries()) {
    const d = q.s - st.s;
    if (!q.m && !near && d < 30) make(q);
    if (
      q.m &&
      q.m.st === 'wait' &&
      d < q.m.at &&
      st.t >= (q.t || 0) &&
      (st.loop === 2 || !talking() || (near && (q.t || d < q.m.at - 0.7))) &&
      busy < (ALONE.includes(q.k) ? 1 : 2) + worse() &&
      (!i || (list[i - 1].m && list[i - 1].m.st !== 'wait'))
    ) {
      q.m.trigger(snd);
      if (q.k === 'drop') st.ev.drop = st.t;
      if (/burst|drop|rise/.test(q.k) && !st.calm) st.shake = 0.45;
      break;
    }
  }
  return st.kills >= 10;
}
export async function ten() {
  const again = knows();
  st.stage = 'ten';
  st.noGo = false;
  save('ten');
  quip.ten = 0;
  st.canMove = st.canLook = true;
  if (!st.gun) giveGun();
  const list = spawnTen();
  if (!st.cp) openBug(); // 記録からの続きでは、もう抜け出せない
  await mission(tx('mission.ten'), `${st.cp} / 10`);
  if (again) {
    if (st.bug) {
      cap(tx('me.turn'), 3.4);
      howTo();
    }
  } else if (!dragged()) {
    const s0 = st.s;
    until(() => st.canGo)
      .then(() => {
        hint(T(tx('hint.go'), tx('hint.go.pc')), () => st.canGo);
        return until(() => st.s > s0 + 2);
      })
      .then(
        () => hint(''),
        () => {},
      );
  }
  let gr = st.t + 5;
  await until(() => {
    if (st.t > gr) {
      gr = st.t + rnd(6, 11);
      snd.play('growl' + ((Math.random() * 3) | 0), 0.16, { rate: 0.8, pan: rnd(-0.8, 0.8) });
    }
    return runTen(list);
  });
  st.canFire = st.canMove = false;
  st.noGo = true; // 10体目を倒したら、「進む」は出さない
  snd.play('clear', 0.7);
  on('#mission', false);
  hint('');
  await wait(1.2);
  await until(() => !talking());
  await wait(0.8);
  return bossIn(); // バグを知っていても、振り返らずに倒しきると、ボスが現れる
}
