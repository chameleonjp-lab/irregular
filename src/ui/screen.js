import { $, doc, st } from '../core/state.js';

export const screen = n => {
    st.scr = n;
    doc.dataset.screen = n;
  },
  on = (q, v = true) => $(q).classList.toggle('on', v);
export const T = (touch, mouse) => (st.touch ? touch : mouse);
