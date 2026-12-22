import { max, snd, st, game } from '../core/state.js';
import { tx, size as letters } from '../i18n/text.js';
import { cap } from '../ui/caption.js';

/** 戦いながらのぼやき。1周目だけ、1つの台詞は1回だけ。ほかの字幕が出ている間は待つ
 *  [名前, 出す条件, 台詞]。上にあるものほど先に出る。ev は、できごとが起きた時刻（5秒たつと流す） */
export const QUIPS = [
  ['reload', q => q.ev('reload')],
  ['old', q => q.did('world')],
  ['old2', q => q.did('old')],
  ['aim2', q => q.did('aim')],
  ['world', q => q.ten > 1.6],
  ['hp', q => q.ev('crit') && q.did('old2')],
  ['side', q => q.did('old2') && st.move > 0.5],
  ['ai', q => q.did('side') && st.kills >= 3],
  ['aim', q => q.did('ai') && (st.heads > st.shotN * 0.4 || st.kills >= 6)],
  ['hurt', q => q.ev('hurt') && q.did('old2')],
  ['drop', q => q.ev('drop') && q.did('old2')],
  ['save', q => q.ev('save') && q.did('old2')],
];
/** 怪物を倒すたびに言う、ゲームの出来への文句。[名前, 言ってよい条件]。1つの台詞は1回だけ。
 *  条件は、見ていないことを言わないため（n: 倒した数、kind: 倒した怪物の種類） */
export const KILLS = [
  ['fall'],
  ['child', n => n >= 4 && st.said.old2],
  ['bgm', n => n >= 3 && snd.vol > 0],
  ['ps1', () => st.said['k.child']],
  ['drop', (n, kind) => kind === 'drop'],
  ['rise', (n, kind) => kind === 'rise'],
  ['same', n => n >= 2],
  ['vanish'],
  ['scream', n => n >= 2],
  ['hall'],
  ['shadow', (n, kind) => kind === 'run' || kind === 'walk'],
  ['exp'],
  ['dumb', (n, kind) => kind === 'run' || kind === 'walk'],
  ['blood'],
  ['test'],
  ['cloth'],
  ['stars'],
  ['story'],
  ['bugs'],
];
let next = null; // 長い台詞の途中で次を倒した時は、言い終わるまで待つ
export function killLine(m) {
  if (st.out || st.force || !(st.stage === 'first' || st.stage === 'ten')) return;
  const q = KILLS.find(([k, f]) => !st.said['k.' + k] && (!f || f(st.kills, m.kind)));
  if (!q || next) return;
  next = q[0];
  st.said['k.' + next] = 1;
  if (!(game.capEnd - st.t > 0.7 && quip.kill)) speak();
}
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
export const quip = { ten: 0, next: 0, ev: n => st.ev[n] && st.t - st.ev[n] < 5, did: n => st.said[n] };
export function mutter(dt) {
  if (!game.capEnd) quip.kill = false;
  if (next && !quip.kill) speak();
  if (
    st.loop > 1 ||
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
    return;
  }
  if (st.t < quip.next) return;
  const q = QUIPS.find(([n, f]) => !st.said[n] && f(quip));
  if (!q) return;
  st.said[q[0]] = 1;
  const s = tx('quip.' + q[0]);
  cap(s, 1.3 + letters(s) * 0.075);
}
