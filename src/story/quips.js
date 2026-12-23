import { dragged, knows } from '../core/save.js';
import { max, snd, st, game } from '../core/state.js';
import { tx, size as letters } from '../i18n/text.js';
import { cap } from '../ui/caption.js';

/** 戦いながらのぼやき。思い出すまでの間だけ、1つの台詞は1回だけ（1000回目では、999回目に言わなかった分だけを言う）。ほかの字幕が出ている間は待つ
 *  [名前, 出す条件, 台詞]。上にあるものほど先に出る。ev は、できごとが起きた時刻（5秒たつと流す） */
export const QUIPS = [
  ['blackout', q => q.ev('blackout')],
  ['shade', q => q.ev('figure')],
  ['steps', q => q.ev('steps')],
  ['tally', q => q.ev('tally')],
  ['reload', q => q.ev('reload')],
  ['old', q => q.did('world')],
  ['old2', q => q.did('old')],
  ['aim2', q => q.did('aim')],
  ['world', q => q.ten > 1.6],
  ['hp', q => q.ev('crit') && q.did('old2')],
  ['legs', q => dragged() && q.did('old2') && st.move > 0.4], // 体が勝手に動くことへの文句は、999回目だけ
  ['side', q => dragged() && q.did('legs') && st.kills >= 2 && st.move > 0.4],
  ['ai', q => (q.did('side') || !dragged()) && q.did('old2') && st.kills >= 3],
  ['aim', q => q.did('ai') && (st.heads > st.shotN * 0.4 || st.kills >= 6)],
  ['hurt', q => q.ev('hurt') && q.did('old2')],
  ['drop', q => q.ev('drop') && q.did('old2')],
  ['save', q => q.ev('save') && q.did('old2')],
];
const SOON = ['blackout', 'shade', 'steps', 'tally', 'reload', 'hurt', 'world', 'save']; // できごとの直後に言う台詞。ほかは、間を空ける
const FAST = ['reload', 'hp', 'hurt']; // 戦っている最中に言ってよい、短い台詞
/** 怪物を倒すたびに言う台詞。強がりの文句で始まり、奥へ進むほど、おびえていく。[名前, 言ってよい条件]。
 *  1つの台詞は1回だけ。条件は、見ていないことを言わないため（n: 倒した数、kind: 倒した怪物の種類） */
export const KILLS = [
  ['fall', () => st.stage === 'first'],
  ['near', n => n >= 9],
  ['hand', n => n >= 8],
  ['how', n => n >= 7],
  ['child', n => n >= 4 && st.said.old2],
  ['ps1', () => st.said['k.child']],
  ['bgm', n => n >= 3 && snd.vol > 0],
  ['look', n => n >= 2],
  ['warm'],
  ['smell', n => n >= 2],
  ['test', n => n >= 5],
  ['hall'],
];
let next = null; // 長い台詞の途中で次を倒した時は、言い終わるまで待つ
export function killLine(m) {
  if (knows() || (st.stage === 'ten' && st.kills >= 10)) return; // 思い出した後は、初回と同じことを言わない
  if (st.out || st.force || !(st.stage === 'first' || st.stage === 'ten')) return;
  const q = KILLS.find(([k, f]) => !st.said['k.' + k] && (!f || f(st.kills, m.kind)));
  if (!q || next) return;
  next = q[0];
  st.said['k.' + next] = 1;
  if (!game.capEnd) speak(); // ほかの台詞の途中なら、言い終わるまで待つ
}
/** 台詞が出ているか、これから出る */
export const talking = () => !!game.capEnd || !!next;
function speak() {
  const s = tx('kill.' + next);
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
  ev: n => st.t >= st.ev[n] && st.t - st.ev[n] < 5,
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
    quip.idle = max(quip.idle, game.capEnd + 3.4);
    return;
  }
  if (st.t < quip.next) return;
  const foe = game.mobs.some(m => m.active),
    q = QUIPS.find(
      ([n, f]) => !st.said[n] && (!foe || FAST.includes(n)) && (st.t >= quip.idle || SOON.includes(n)) && f(quip),
    );
  if (!q) return;
  st.said[q[0]] = 1;
  const s = tx('quip.' + q[0]);
  cap(s, 1.3 + letters(s) * 0.075);
}
