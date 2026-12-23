import { FIRST, SAVES } from '../config.js';
import { KEY, st } from './state.js';

export const save = s => {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({
          stage: s,
          loop: st.loop,
          cp: st.cp,
          met: st.met,
          lost: st.lost,
          mem: st.mem,
          said: st.said,
          torn: st.torn,
        }),
      );
    } catch {}
  },
  load = () => {
    try {
      const q = JSON.parse(localStorage.getItem(KEY));
      if (!q || !['wake', 'first', 'ten', 'boss', 'escape'].includes(q.stage)) return null;
      // 古い保存には周回やチェックポイントがない。範囲外の記録からは開始しない。
      q.loop ??= 1;
      q.cp ??= 0;
      if (![1, 2, 3].includes(q.loop) || (q.cp !== 0 && !SAVES.includes(q.cp))) return null;
      if (q.stage === 'escape') q.stage = 'ten';
      if (q.stage === 'first' || q.stage === 'wake') q.cp = 0;
      if (!Number.isSafeInteger(q.lost) || q.lost < 0) q.lost = 0;
      if (!q.said || typeof q.said !== 'object' || Array.isArray(q.said)) q.said = {};
      return q;
    } catch {
      return null;
    }
  };
/** 話を1度でも最後（ゲームオーバーか脱出）まで見たか。見るまでは、早送りも台詞送りもできない */
export const seen = set => {
  try {
    if (set) localStorage.setItem('irregular.seen', 1);
    return !!localStorage.getItem('irregular.seen') || +localStorage.getItem('irregular.met') > 0; // met は前の版の記録
  } catch {
    return false;
  }
};
/** いまのゲームが何回目か（999 → 1000 → 1001）。抜け出すと時刻が巻き戻り、999回目からくり返す */
export const gameNo = () => FIRST + st.loop - 1;
/** いま話されている言葉が、何周目のものか。暗い画面でのひとりごとは、終わったばかりの周の言葉 */
export const era = () => (st.scr === 'over' ? st.was || st.loop : st.loop);
/** 999回目。足が勝手に前へ進み、自分では歩くことも止まることもできない */
export const dragged = () => st.loop === 1;
/** 1000回目から。敵が強くなり、廊下も怪物も、血にまみれて壊れていく */
export const worse = () => st.loop > 1;
/** バグが見つかった後で、記憶が戻る回か。999回目と1000回目は、何も覚えていない */
export const knows = () => st.loop > 2;
