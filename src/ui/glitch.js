// 文字の壊れ方。化けた字から正しい字へ直る／直った後も時々化ける／最後に全部くずれる
import { wide } from '../i18n/text.js';
const WIDE = '縺繧繝譁蟄螟荳隱髮蜒菴遘蛟▓▒░█＃％＆／＼＿ﾒﾋﾞｳｽﾛｸﾞ',
  THIN = '#%&/<>=+*~^?0123456789XZKW',
  run = new Map();
let now = 0,
  next = 0,
  calm = false;
const bad = () => {
    const b = wide() ? WIDE : THIN;
    return b[(Math.random() * b.length) | 0];
  },
  put = (el, s) => {
    el.textContent = s;
    if (el.classList.contains('gl')) el.dataset.t = s;
  };
/** el に text を d 秒で打ち出す。err: 直った後に化ける割合  rot: この秒数の後、全部がくずれていく */
export function decode(el, text, d = 0.5, err = 0, rot = 0) {
  if (calm) {
    clean(el, text);
    return;
  }
  run.set(el, { text, t0: now, d, err, rot });
  draw(el, run.get(el));
}
export function clean(el, text) {
  run.delete(el);
  put(el, text);
}
function draw(el, q) {
  const t = now - q.t0,
    T = [...q.text],
    n = T.length,
    k = Math.min(n, Math.ceil((n * t) / q.d)),
    r = q.rot && t > q.rot ? Math.min(1, (t - q.rot) / 0.4) : 0;
  let s = '';
  for (let i = 0; i < n; i++) {
    const c = T[i];
    s +=
      c === '\n' || (c === ' ' && i < k)
        ? c
        : i >= k + 3
          ? c === ' '
            ? c
            : wide()
              ? '　'
              : '\u2007'
          : i >= k || Math.random() < Math.max(q.err, r)
            ? bad()
            : c;
  }
  put(el, s);
  if (k >= n && !q.err && !q.rot) clean(el, q.text);
}
export function tickText(t, still) {
  now = t;
  calm = still;
  if (t < next && next - t < 1) return;
  next = t + 0.055;
  for (const [el, q] of run) calm ? clean(el, q.text) : draw(el, q);
}
