import { rnd } from '../actors/math.js';
import { Mob } from '../actors/mob.js';
import { giveGun } from '../battle/gun.js';
import { until, wait, anim } from '../core/flow.js';
import { save } from '../core/save.js';
import { w, snd, fx, st, game } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { L } from '../render/world.js';
import { bossIn } from './boss.js';
import { flashback } from './memory.js';
import { logout } from './opening.js';
import { quip } from './quips.js';
import { cap, say, bossSay, hint, mission } from '../ui/caption.js';
import { on, T } from '../ui/screen.js';

export async function first() {
  const again = st.loop > 1,
    redo = st.redo;
  st.redo = false;
  st.stage = 'first';
  save('first');
  st.canLook = st.canMove = true;
  await mission(tx('mission.first'));
  await wait(1.6);
  if (again && !redo) {
    await say(tx('me.dejavu2'), 2.0);
    await flashback();
    st.mem = 1;
    save('first');
  } else if (!redo) {
    await say(tx('me.dejavu'), 3.6);
    await say(tx('me.game'), 3.2);
    st.mem = 1;
    save('first');
  }
  const m = new Mob(w, 'walk', 0, -(st.s + 16), { spd: 1 });
  game.mobs.push(m);
  m.trigger(snd);
  st.wall = 0;
  st.body = 0;
  cap(again ? tx('me.again') : tx('me.coming'), 2.4);
  hint(T(tx('hint.shoot'), tx('hint.shoot.pc')));
  let h = 0;
  await until(() => {
    if (!h && st.body > 2) {
      h = 1;
      hint(tx('hint.head'));
      cap(tx('me.body'), 2.4);
    }
    if (m.dead && st.shots) return true;
    return m.dead;
  });
  hint('');
  snd.play('clear', 0.6);
  on('#mission', false);
  await wait(1.4);
  st.cp = 0;
  await ten();
}
export const PLAN = [
  [1, 2.2, 'run', 1],
  [1, 5.8, 'run', -1],
  [2, 4, 'drop', 0],
  [2, 7.6, 'rise', 0.1],
  [3, 2.2, 'run', 1],
  [3, 7, 'walk', 0],
  [3, 4, 'drop', 0],
  [4, 3.4, 'rise', -0.25],
  [4, 5.8, 'run', -1],
  [5, 4, 'drop', 0],
];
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
  for (const q of list) {
    const d = q.s - st.s;
    if (!q.m && d < 30) {
      q.m = new Mob(w, q.k, q.k === 'run' ? 0 : q.x, -q.s, { side: q.k === 'run' ? q.x : 0 });
      game.mobs.push(q.m);
    }
    if (
      q.m &&
      q.m.st === 'wait' &&
      d < { run: 4.6, drop: 5.2, rise: 5.4, walk: 15 }[q.k] &&
      game.mobs.filter(m => m.active).length < 3
    ) {
      q.m.trigger(snd);
      if (q.k === 'drop') st.ev.drop = st.t;
      if (q.k !== 'walk' && !st.calm) {
        st.shake = 0.45;
      }
    }
  }
  return st.kills >= 10;
}
export async function ten() {
  const again = st.loop > 1;
  st.stage = 'ten';
  save('ten');
  quip.ten = 0;
  st.canMove = st.canLook = true;
  if (!st.gun) giveGun();
  st.bug = true;
  st.turns = 0;
  const list = spawnTen();
  await mission(tx('mission.ten'), `${st.cp} / 10`);
  const how = () => hint(tx(T('hint.turn', 'hint.turn.pc'), { n: st.turns }));
  if (again) {
    cap(tx('me.turn'), 3.4);
    how();
  } else {
    hint(T(tx('hint.go'), tx('hint.go.pc')));
    const s0 = st.s;
    until(() => st.s > s0 + 2).then(
      () => hint(''),
      () => {},
    );
  }
  let n = 0,
    gr = st.t + 5;
  const lines = again ? [tx('me.once'), tx('me.twice')] : [tx('me.saw'), tx('me.weaker')];
  await until(() => {
    if (st.turns > n && !st.spin) {
      n = st.turns;
      if (n < 3) {
        cap(lines[n - 1], 2.2);
        if (again) how();
      }
    }
    if (st.t > gr) {
      gr = st.t + rnd(6, 11);
      snd.play('growl' + ((Math.random() * 3) | 0), 0.16, { rate: 0.8, pan: rnd(-0.8, 0.8) });
    }
    return st.out || runTen(list);
  });
  if (st.out) return logout(); // 何周目でも、三回振り返れば抜け出せる
  st.bug = false;
  fx.warp = 0;
  snd.play('clear', 0.7);
  on('#mission', false);
  hint('');
  await wait(2);
  if (!again) return bossIn();
  st.canFire = st.canMove = st.canLook = false;
  await anim(1.4, k => (fx.fade = k));
  await bossSay('e1');
  st.cp = 0;
  await anim(1, k => (fx.fade = 1 - k));
  st.canFire = true;
  return ten(); // 2周目に振り返らず倒しきった時
}
