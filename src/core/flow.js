import { clamp } from '../actors/math.js';
import { st } from './state.js';

export class Stop extends Error {}
export const waits = new Set(),
  chk = r => {
    if (r !== st.run) throw new Stop();
  };
export const until = (fn, r = st.run) => new Promise((ok, ng) => waits.add({ fn, ok, ng, r })),
  wait = (s, r) => {
    const e = st.t + s;
    return until(() => st.t >= e, r);
  };
export const anim = (d, fn) => {
  const a = st.t;
  return until(() => {
    const k = clamp((st.t - a) / d);
    fn(k);
    return k >= 1;
  });
};
export function tickWaits() {
  for (const q of [...waits]) {
    if (q.r !== st.run) {
      waits.delete(q);
      q.ng(new Stop());
    } else {
      let v;
      try {
        v = q.fn();
      } catch (e) {
        waits.delete(q);
        q.ng(e);
        continue;
      }
      if (v) {
        waits.delete(q);
        q.ok(v);
      }
    }
  }
}
/** 思わぬエラーで話が止まった時に呼ぶ。main.js が、題名の画面へ戻る処理を入れる（進み具合は残る） */
export const rescue = { fn: null };
export const go = fn => {
  st.run++;
  fn().catch(e => {
    if (!(e instanceof Stop)) {
      console.error(e);
      rescue.fn?.();
    }
  });
};
