import { FIRST, SAVES } from '../config.js';
import { KEY, st, game } from './state.js';

/** 負けが続いた時の手助け。999回目は3回目から、1000回目からは2回目から、負けるたびに弱点が1つ壊れる。左肩、右肩、頭の順（番号は 0右肩 1左肩 2腹 3頭） */
const HELP = [1, 0, 3],
  helpFrom = loop => (loop > 1 ? 2 : 3);
export const MODES = ['easy', 'normal', 'hard'];
/** イージー: 照準は自動で合い、敵が現れて1秒たつと撃てる */
export const easy = () => st.mode === 'easy';
/** ハード: 頭にしか効かず、壊したボスの弱点も引き継がない */
export const hard = () => st.mode === 'hard';
export const save = s => {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({
          stage: s,
          loop: st.loop,
          mode: st.mode,
          cp: st.cp,
          met: st.met,
          lost: st.lost,
          cores: st.cores,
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
      if (q.mode === undefined) q.mode = 'normal'; // 難易度のない、前の版の記録
      if (!MODES.includes(q.mode)) return null;
      q.cp ??= 0;
      if (![1, 2, 3].includes(q.loop) || (q.cp !== 0 && !SAVES.includes(q.cp))) return null;
      if (q.stage === 'escape') q.stage = 'ten';
      if (q.stage === 'first' || q.stage === 'wake') q.cp = 0;
      if (q.stage !== 'boss' || !Number.isSafeInteger(q.lost) || q.lost < 0) q.lost = 0;
      // 前の版の記録には、壊した弱点がない。その時は、負けた回数から決める
      if (!Array.isArray(q.cores) || q.cores.length > 3 || q.cores.some(i => ![0, 1, 2, 3].includes(i)))
        q.cores = HELP.slice(0, Math.max(0, q.lost - helpFrom(q.loop) + 1));
      // 同じ弱点を重ねて数えると、最後の1つを残す判定が早く働いてしまう。
      q.cores = q.stage === 'boss' && q.mode !== 'hard' ? [...new Set(q.cores)] : [];
      if (q.cores.length || q.lost) q.met = 1;
      if (!q.said || typeof q.said !== 'object' || Array.isArray(q.said)) q.said = {};
      if (q.said.tut !== 1) delete q.said.tut;
      return q;
    } catch {
      return null;
    }
  };
/** 壊した弱点を覚えておく。負けて続ける時も、同じ状態から始まる */
export function keepCores() {
  if (!game.boss?.left || hard()) return; // 全部壊したら、勝ち
  st.cores = game.boss.cores.flatMap((c, i) => (c.hp <= 0 ? [i] : []));
  save('boss');
}
/** ボスに負けた時。自分で壊した分に、手助けの1つを足す。最後の1つは残す */
export function helped() {
  st.lost = Math.min(Number.MAX_SAFE_INTEGER, st.lost + 1);
  const next = HELP.find(i => !st.cores.includes(i));
  if (!hard() && st.lost >= helpFrom(st.loop) && st.cores.length < 3 && next !== undefined)
    st.cores = [...st.cores, next];
  save('boss');
}
/** 話を1度でも最後（ゲームオーバーか脱出）まで見たか。「スキップ」は初回から使える */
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
