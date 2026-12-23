import { T } from '../ui/screen.js';
import { go, until } from '../core/flow.js';
import { fx, st } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { cap, hint } from '../ui/caption.js';
import { logout } from './opening.js';
import { hush } from './quips.js';

/** 抜け出せる間。1匹目を倒した時に始まり、2匹目（10体のうちの最初）を倒した時に終わる。
 *  この間に三回振り返れば、何周目でも抜け出せる */
export function openBug() {
  if (st.bug) return;
  const again = st.loop > 1,
    lines = again ? ['me.once', 'me.twice'] : ['me.saw', 'me.weaker'];
  let n = 0;
  st.bug = true;
  st.turns = 0;
  until(() => {
    if (st.turns > n && !st.spin) {
      n = st.turns;
      hush(); // 倒した時の台詞が、振り返りの途中に割り込まないようにする
      if (n < 3) {
        cap(tx(lines[n - 1]), 2.2);
        if (again) howTo();
      }
    }
    return st.out || (st.stage === 'ten' && st.kills > 0 && !st.spin);
  }).then(
    () => {
      if (st.out) return go(logout);
      st.bug = false;
      st.turns = 0;
      fx.warp = 0;
    },
    () => {},
  );
}
/** 思い出した後だけ出す、振り返り方の案内 */
export const howTo = () => hint(tx(T('hint.turn', 'hint.turn.pc'), { n: st.turns }), () => st.bug);
