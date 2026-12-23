import { $, doc, st } from '../core/state.js';

/** 画面を切り替える。映像などからゲームへ移る時は、前に描いた絵が見えないよう、次の1枚を描き終えるまで隠す（render/world.js が外す） */
export const screen = n => {
    if (n === 'play' && /^(video|over|end)$/.test(st.scr)) doc.dataset.veil = '';
    st.scr = n;
    document.activeElement?.blur?.(); // 前に押したボタンが、スペースキーでもう一度押されないように
    doc.dataset.screen = n;
  },
  on = (q, v = true) => $(q).classList.toggle('on', v);
export const T = (touch, mouse) => (st.touch ? touch : mouse);
