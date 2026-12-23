import { dragged, knows, worse } from '../core/save.js';
import { max, snd, st, game } from '../core/state.js';
import { tx, size as letters } from '../i18n/text.js';
import { cap } from '../ui/caption.js';

/** 戦いながらのぼやき。思い出すまでの間だけ、1つの台詞は1回だけ。ほかの字幕が出ている間は待つ
 *  [名前, 出す条件, 台詞]。上にあるものほど先に出る。ev は、できごとが起きた時刻（5秒たつと流す） */
const brave = () => dragged() && st.kills < 6; // 強がっていられるのは、999回目の6体目まで
export const QUIPS = [
  ['blackout', q => q.ev('blackout')],
  ['shade', q => q.ev('figure')],
  ['hurt', q => q.ev('hurt')],
  ['drop', q => q.ev('drop', 12)],
  ['reload', q => brave() && q.ev('reload')],
  ['world', q => brave() && q.ten > 1.6],
  ['legs', q => brave() && q.did('world') && st.move > 0.4], // 体が勝手に動くことへの文句は、999回目だけ
  ['old', q => brave() && q.did('world')],
  ['old2', q => brave() && q.did('old')],
  ['side', q => brave() && q.did('legs') && st.kills >= 2 && st.move > 0.4],
  ['ai', q => brave() && q.did('old2') && st.kills >= 2],
  ['aim', q => dragged() && st.kills < 8 && q.did('ai') && st.kills >= 3],
  ['aim2', q => dragged() && st.kills < 8 && q.did('aim')],
];
const SOON = ['blackout', 'shade', 'reload', 'hurt', 'drop', 'world', 'old2', 'aim2']; // できごとの直後や、続きの台詞。ほかは、間を空ける
const EVENT = ['blackout', 'shade', 'reload', 'hurt', 'drop'];
const FAST = ['reload', 'hurt']; // 戦っている最中に言ってよい、短い台詞
/** 怪物を倒すたびに言う台詞。生々しさに驚き、ゲームの話で強がり、奥へ進むほど、おびえていく。[名前, 倒した数の始まり, 終わり, ほかの条件]。
 *  1つの台詞は1回だけ */
export const KILLS = [
  ['warm', 1, 3],
  ['look', 2, 7],
  ['bgm', 3, 5, () => snd.vol > 0],
  ['child', 4, 5],
  ['ps1', 5, 5, () => st.said['k.child']],
  ['smell', 6, 8],
  ['how', 7, 8],
  ['hand', 8, 9],
  ['near', 9, 9],
];
/** 1000回目。記憶はないのに、体が覚えている。強がる余裕はもうない */
const DEEP = { 1: 'deep.1', 3: 'deep.2', 5: 'deep.3', 7: 'deep.4', 9: 'deep.5' };
function pick() {
  const n = st.kills;
  if (st.stage === 'first') return worse() ? 'deep.0' : 'kill.first';
  if (worse()) return DEEP[n];
  const q = KILLS.find(([k, a, b, f]) => n >= a && n <= b && !st.said['k.' + k] && (!f || f()));
  return q && 'kill.' + q[0];
}
let next = null; // 長い台詞の途中で次を倒した時は、言い終わるまで待つ
export function killLine() {
  if (knows() || (st.stage === 'ten' && st.kills >= 10)) return; // 思い出した後は、初回と同じことを言わない
  if (st.out || st.force || !(st.stage === 'first' || st.stage === 'ten')) return;
  const k = pick(),
    done = k && 'k.' + k.replace('kill.', '');
  if (!k || next || st.said[done]) return;
  next = k;
  st.said[done] = 1;
  if (!game.capEnd) speak(); // ほかの台詞の途中なら、言い終わるまで待つ
}
/** 台詞が出ているか、これから出る */
export const talking = () => !!game.capEnd || !!next;
/** 言い終わるまでの秒数 */
export const talkLeft = () =>
  (game.capEnd ? max(0, game.capEnd - st.t) : 0) + (next ? 1.5 + letters(tx(next)) * 0.095 : 0);
function speak() {
  const s = tx(next);
  next = null;
  cap(s, 1.5 + letters(s) * 0.095);
  quip.kill = true;
  quip.next = game.capEnd + 0.5;
}
/** 場面が変わったら、待っている台詞を捨てる */
export function hush() {
  next = null;
  quip.kill = false;
}
export const quip = {
  ten: 0,
  next: 0,
  idle: 0,
  ev: (n, w = 5) => st.t >= st.ev[n] && st.t - st.ev[n] < w,
  did: n => st.said[n],
};
export function mutter(dt) {
  if (!game.capEnd) quip.kill = false;
  if (next && !game.capEnd) speak();
  if (
    knows() ||
    !(st.stage === 'first' || st.stage === 'ten') ||
    !st.canFire ||
    st.spin ||
    st.force ||
    st.out ||
    st.hp <= 0
  )
    return;
  if (st.stage === 'ten') quip.ten += dt;
  if (game.capEnd) {
    quip.next = max(quip.next, game.capEnd + 0.6);
    quip.idle = max(quip.idle, game.capEnd + (brave() ? 0.9 : 3.4)); // 強がっている間は、口数が多い
    return;
  }
  if (st.t < quip.next) return;
  const foe = game.mobs.some(m => m.active),
    fits = n => EVENT.includes(n) || !dragged() || 1.5 + letters(tx('quip.' + n)) * 0.09 < game.room, // 次が現れる前に、言い終えられるか
    q = QUIPS.find(
      ([n, f]) =>
        !st.said[n] && (!foe || FAST.includes(n)) && (st.t >= quip.idle || SOON.includes(n)) && f(quip) && fits(n),
    );
  if (!q) return;
  st.said[q[0]] = 1;
  const s = tx('quip.' + q[0]);
  cap(s, 1.5 + letters(s) * 0.09);
}
