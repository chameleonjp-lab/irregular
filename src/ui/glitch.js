// 文字の壊れ方。化けた字から正しい字へ直る／直った後も時々化ける／最後に全部くずれる
import { phrase } from '../i18n/phrase.js';
import { wide } from '../i18n/text.js';
const WIDE = '縺繧繝譁蟄螟荳隱髮蜒菴遘蛟▓▒░█＃％＆／＼＿ﾒﾋﾞｳｽﾛｸﾞ',
  THIN = '#%&/<>=+*~^?0123456789XZKW',
  KEEP = '\n\u200b',
  run = new Map();
let now = 0,
  next = 0,
  burst = 2,
  calm = false;
const bad = () => {
    const b = wide() ? WIDE : THIN;
    return b[(Math.random() * b.length) | 0];
  },
  put = (el, s) => {
    el.textContent = s;
    if (el.classList.contains('gl')) el.dataset.t = s;
  };
/** 読めなくなった回数。4つの記号 */
export const junk = () => {
  const b = wide() ? '▓▒░█＃％＆' : '#%&@';
  return Array.from({ length: 4 }, () => b[(Math.random() * b.length) | 0]).join('');
};
/** 文のうち k の割合を、化けた字に変える */
export const mangle = (s, k) =>
  [...s].map(c => (KEEP.includes(c) || c === ' ' || Math.random() > k ? c : bad())).join('');
/** 字幕用。結合する記号（タイ語など）は、前の字とひとまとまりにして化けさせる */
export const spoil = (s, k) =>
  s.replace(/\P{M}\p{M}*/gu, c => (KEEP.includes(c) || /\s/.test(c) || Math.random() > k ? c : bad()));
/** el に text を d 秒で打ち出す。err: 直った後に化ける割合（秒数を受け取る関数でもよい）  rot: この秒数の後、全部がくずれていく */
export function decode(el, text, d = 0.5, err = 0, rot = 0) {
  run.set(el, { text: phrase(text), t0: now, d, err, rot });
  draw(el, run.get(el));
}
export function clean(el, text) {
  run.delete(el);
  put(el, phrase(text));
}
function draw(el, q) {
  const t = now - q.t0,
    T = [...q.text],
    n = T.length,
    k = Math.min(n, Math.ceil((n * t) / q.d)),
    r = q.rot && t > q.rot ? Math.min(1, (t - q.rot) / 0.4) : 0,
    e = Math.max(typeof q.err === 'function' ? q.err(t) : q.err, r);
  let s = '';
  for (let i = 0; i < n; i++) {
    const c = T[i];
    s +=
      KEEP.includes(c) || (c === ' ' && i < k)
        ? c
        : i >= k + 3 && !calm
          ? c === ' '
            ? c
            : wide()
              ? '　'
              : '\u2007'
          : i >= k || Math.random() < e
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
  next = t + (still ? 0.4 : 0.055); // 点滅を抑える時は、化ける速さだけを落とす
  for (const [el, q] of run) draw(el, q);
}
/** 化けている途中の文字をすべて元へ戻す。言語を変える前に呼ぶ（古い言語の題名が戻ってこないようにする） */
export function heal() {
  run.clear();
  for (const el of document.querySelectorAll('.broken')) {
    el.classList.remove('broken');
    el.style.transform = '';
  }
}
/** 題名などの大きな文字が、時々まとめて化けて戻る。画面の時計で動かす */
export function flickerTitles(sec) {
  if ((burst -= sec) > 0) return;
  const on = burst > (calm ? -0.9 : -0.34);
  for (const el of document.querySelectorAll('.screen h1.gl, .screen h2.gl')) {
    if (run.has(el) || !el.offsetParent) continue;
    el.home ??= '';
    if (!el.classList.contains('broken')) el.home = el.textContent;
    if (on) {
      if (calm ? el.classList.contains('broken') : Math.random() < 0.45) continue;
      el.classList.add('broken');
      put(el, mangle(el.home, 0.42));
      el.style.transform = `translateX(${(Math.random() - 0.5) * 0.16}em) skewX(${(Math.random() - 0.5) * 16}deg)`;
    } else if (el.classList.contains('broken')) {
      el.classList.remove('broken');
      put(el, el.home);
      el.style.transform = '';
    }
  }
  if (!on) burst = (calm ? 2.2 : 1.1) + Math.random() * 2.6;
}
