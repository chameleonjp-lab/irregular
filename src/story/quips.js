import { max, st, game } from '../core/state.js';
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
export const quip = { ten: 0, next: 0, ev: n => st.ev[n] && st.t - st.ev[n] < 5, did: n => st.said[n] };
export function mutter(dt) {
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
