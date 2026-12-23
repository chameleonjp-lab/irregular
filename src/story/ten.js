import { rnd } from '../actors/math.js';
import { IN, Mob } from '../actors/mob.js';
import { giveGun } from '../battle/gun.js';
import { until, wait, anim } from '../core/flow.js';
import { dragged, save, knows, worse } from '../core/save.js';
import { abs, w, snd, fx, st, game } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { L } from '../render/world.js';
import { bossIn } from './boss.js';
import { flashback } from './memory.js';
import { quip, talking } from './quips.js';
import { passable } from './scene.js';
import { howTo, openBug } from './window.js';
import { cap, say, bossSay, hint, mission } from '../ui/caption.js';
import { on, T } from '../ui/screen.js';

export async function first() {
  const again = knows(),
    redo = st.redo;
  st.redo = false;
  st.stage = 'first';
  save('first');
  st.canLook = st.canMove = true;
  if (again || redo) {
    await mission(tx('mission.first'));
    await wait(1.6);
    if (!redo) {
      await say(tx('me.dejavu2'), 2.0);
      await flashback();
    }
  } else
    await passable(
      async () => {
        await mission(tx('mission.first'));
        await wait(1.6);
        await say(tx('me.dejavu'), 3.6);
        await say(tx('me.game'), 3.2);
      },
      () => {
        on('#toast', false);
        on('#mission');
      },
    );
  st.mem = 1;
  save('first');
  const m = new Mob(w, 'walk', 0, -(st.s + 16), { worse: worse() });
  game.mobs.push(m);
  m.trigger(snd);
  st.wall = 0;
  st.body = 0;
  cap(again ? tx('me.again') : tx('me.coming'), 2.4);
  hint(T(tx('hint.shoot'), tx('hint.shoot.pc')), () => st.ready);
  let h = 0;
  await until(() => {
    if (!h && st.body > 2) {
      h = 1;
      hint(tx('hint.head'), () => st.ready);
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
/** 10体の並び。[区画, 奥行き, 現れ方, 横の向き]。現れ方（src/actors/mob.js の IN）は、すべて違うものにする。
 *  burst は横の扉の場所（右は 2.2、左は 5.8）にだけ置ける。3体目と7体目の後が、記録の場所 */
export const PLAN = [
  [1, 2.2, 'burst', 1],
  [1, 7.6, 'corpse', 0.22],
  [2, 5, 'drop', 0],
  [3, 4.4, 'back', 0],
  [4, 2.4, 'rise', 0.1],
  [5, 4, 'wall', -1],
  [6, 1.6, 'hang', 0],
  [6, 7.8, 'through', -1],
  [7, 7, 'dark', 0],
  [8, 6, 'over', 0],
];
const ALONE = ['dark', 'back', 'over', 'corpse', 'through']; // ほかの怪物と重ねない
export function spawnTen() {
  const b = Math.floor((st.s + 1) / L);
  const from = st.cp;
  st.kills = from;
  st.count = true;
  const l = PLAN.slice(from),
    m0 = l[0][0] - 1;
  return l.map(([m, y, k, x]) => ({ s: (b + m - m0) * L + y, k, x, m: null }));
}
export function runTen(list) {
  const busy = game.mobs.filter(m => m.active).length;
  for (const [i, q] of list.entries()) {
    const d = q.s - st.s;
    if (!q.m && d < 30) {
      const side = abs(q.x) === 1 ? q.x : 0;
      q.m = new Mob(w, IN[q.k].kind, side ? 0 : q.x, -q.s, { in: q.k, side, worse: worse() });
      game.mobs.push(q.m);
    }
    if (
      q.m &&
      q.m.st === 'wait' &&
      d < IN[q.k].at &&
      (st.loop === 2 || !talking()) &&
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
  save('ten');
  quip.ten = 0;
  st.canMove = st.canLook = true;
  if (!st.gun) giveGun();
  const list = spawnTen();
  if (!st.cp) openBug(); // 4体目・8体目からの続きでは、もう抜け出せない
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
  snd.play('clear', 0.7);
  on('#mission', false);
  hint('');
  await wait(1.2);
  await until(() => !talking());
  await wait(0.8);
  if (!again) return bossIn();
  st.canFire = st.canMove = st.canLook = false;
  await anim(1.4, k => (fx.fade = k));
  await bossSay('c6'); // 思い出した会話が、もう一度よみがえる
  st.cp = 0;
  await anim(1, k => (fx.fade = 1 - k));
  st.canFire = true;
  return ten(); // 思い出した後に、振り返らず倒しきった時
}
