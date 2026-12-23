import { KEY, st } from './state.js';

export const save = s => {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({ stage: s, loop: st.loop, cp: st.cp, met: st.met, lost: st.lost, mem: st.mem, said: st.said }),
      );
    } catch {}
  },
  load = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY));
    } catch {
      return null;
    }
  };
/** 話を1度でも最後（ゲームオーバーか脱出）まで見たか。見るまでは、早送りも台詞送りもできない */
export const seen = set => {
  try {
    if (set) localStorage.setItem('irregular.seen', 1);
    return !!localStorage.getItem('irregular.seen') || met999() > 0;
  } catch {
    return false;
  }
};
export const met999 = add => {
  try {
    const n = +localStorage.getItem('irregular.met') || 0;
    if (add) localStorage.setItem('irregular.met', n + 1);
    return n;
  } catch {
    return 0;
  }
}; // ボスに会った回数。最初に遊ぶ回が999回目
