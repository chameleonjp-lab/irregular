// 警報の画面と、倒れた時の画面の乱れ。文字が帯にちぎれてずれ、記憶の中身が漏れ出し、同じ警報の写しが積み重なって埋まっていく。
// 端末の「動きを減らす」や、ゲームの「ゆれと点滅を弱くする」が入っている時は、点滅させずに、壊れた所をゆっくり増やす
import { phrase } from '../i18n/phrase.js';
import { tx } from '../i18n/text.js';
import { mangle } from './glitch.js';
import { $ } from '../core/state.js';

const R = (a, b) => a + Math.random() * (b - a),
  hit = k => Math.random() < k,
  hex = n => ((Math.random() * 16 ** n) | 0).toString(16).toUpperCase().padStart(n, '0'),
  el = (tag, cls, text = '') => {
    const e = Object.assign(document.createElement(tag), { className: cls, textContent: text });
    e.setAttribute('aria-hidden', 'true');
    return e;
  };
const RED = '#ff3040',
  CYAN = '#35e4ff',
  BANDS = 9;
let host = '#crash', // 乱れを出す場所
  word0 = 'alarm.1', // くり返し写る言葉
  bits = [], // 画面に足した物 [要素, 消える時刻]
  tears = [], // ちぎれた文字
  dump = null,
  next = 0,
  beat = 0;
const add = (e, end) => {
  $(host).append(e);
  bits.push([e, end]);
  return e;
};
/** 乱れを出す場所と、くり返し写る言葉を決める。前の場所の分は片付ける */
export function noiseAt(where, key) {
  clearNoise();
  host = where;
  word0 = key;
}
export function clearNoise() {
  for (const [e] of bits) e.remove();
  for (const q of tears) q.box.remove();
  dump?.remove();
  dump = null;
  bits = [];
  tears = [];
  next = beat = 0;
  for (const p of $(host).querySelectorAll('p')) p.classList.remove('torn');
}
const rotted = new Map();
/** 下の記録の文字を、強さ k で化けさせる。化け方は noise() の刻みごとにだけ変わる */
export function rot(key, s, k) {
  const q = rotted.get(key);
  if (q && q.beat === beat) return q.s;
  const v = mangle(s, k);
  rotted.set(key, { beat, s: v });
  return v;
}

/** 文字を横の帯に切り、帯ごとに左右へずらす */
function tear(p, k, calm) {
  let q = tears.find(q => q.p === p);
  if (!q) {
    q = { p, box: el('div', 'tear'), rows: [] };
    let y = 0;
    for (let i = 0; i < BANDS; i++) {
      const h = i === BANDS - 1 ? 100 - y : Math.min(100 - y, R(4, 20)),
        b = el('div', '');
      b.style.clipPath = `inset(${y}% -100vw ${Math.max(0, 100 - y - h)}% -100vw)`;
      y += h;
      q.rows.push(b);
      q.box.append(b);
    }
    $(host).append(q.box);
    p.classList.add('torn');
    tears.push(q);
  }
  const c = getComputedStyle(p);
  q.box.style.cssText = `left:${p.offsetLeft}px;top:${p.offsetTop}px;width:${Math.ceil(p.getBoundingClientRect().width) + 1}px;height:${p.offsetHeight}px;font-size:${c.fontSize};line-height:${c.lineHeight};color:${c.getPropertyValue('--ink')}`;
  // 題字の「イレギュラー発生！」は、壊れても最後まで読めるようにする
  if (p.matches('p:first-of-type')) k *= 0.3;
  for (const b of q.rows) {
    if (b.textContent !== p.textContent) b.textContent = p.textContent;
    // 点滅を抑える時は、一度に動くのは一部の帯だけ
    if (b.style.transform && !hit(calm ? 0.22 : 0.5)) continue;
    const off = hit(0.26 + k * 0.5),
      far = hit(0.05 + k * 0.25);
    b.style.transform = off
      ? `translateX(${R(-1, 1) * (far ? 2.2 : 0.5) * (0.5 + k)}em) scaleX(${far ? R(0.8, 1.7) : 1})`
      : 'translateX(0)';
    const f = off ? R(0.05, 0.16) : 0.04;
    b.style.textShadow = `${f}em 0 ${RED}bb, ${-f}em 0 ${CYAN}bb, 0 0 0.22em #070102, 0 0 0.22em #070102`;
    b.style.color = off && hit(0.3) ? (hit(0.5) ? CYAN : '#fff') : '';
  }
}
/** 記憶の中身が漏れ出したような、意味の読めない文字の列 */
function leak(k) {
  if (!dump) {
    dump = el('div', 'dump');
    $(host).prepend(dump);
  }
  const want = Math.floor(k * 46);
  for (let n = 0; dump.childElementCount < want && n < 5; n++) {
    const words = [tx(word0), tx('alarm.2'), tx('ui.title'), 'LOGOUT', 'NULL', 'MOBIUS'],
      w = words[(Math.random() * words.length) | 0].replace(/\s+/g, ' ');
    dump.append(
      el(
        'div',
        hit(0.16) ? 'hot' : '',
        `0x${hex(6)}  ${hex(4)} ${hex(4)}  ${mangle((w + ' ').repeat(6), R(0.35, 0.95))}`,
      ),
    );
  }
  const rows = dump.children;
  for (let i = 0; i < 2 && rows.length; i++) {
    const r = rows[(Math.random() * rows.length) | 0];
    r.style.transform = `translateX(${R(-30, 12)}%)`;
  }
}
/** t: 警報が始まってからの秒数  k: 乱れの強さ 0〜1  calm: 点滅とゆれを抑える */
export function noise(t, k, calm) {
  const box = $(host);
  bits = bits.filter(([e, end]) => t < end || (e.remove(), false));
  if (t < next) return;
  next = t + (calm ? 0.4 : 0.07);
  beat++;
  leak(k);
  for (const p of box.querySelectorAll('p')) if (p.textContent) tear(p, k, calm);
  const stay = s => (calm ? 1e9 : t + s),
    word = tx(word0).replace('\n', ' '),
    count = c => bits.filter(([e]) => e.classList.contains(c)).length,
    more = calm ? 0.95 : 0.6;
  // 四角く欠けた所
  while (count('blk') < 2 + k * 12 && hit(more)) {
    const e = add(el('div', 'blk' + (hit(0.45) ? ' bars' : '')), stay(R(0.1, 0.5 + k)));
    const y = R(0, 97);
    e.style.cssText = `left:${R(-10, 88)}%;top:${y}%;width:${R(5, 46)}%;height:${y > 28 && y < 52 ? R(0.3, 0.8) : R(0.4, hit(0.3) ? 6 : 2.2)}%;--c:${hit(0.6) ? RED : CYAN}`;
  }
  // 同じ警報の写し
  while (count('ghost') < k * 9 && hit(more)) {
    const e = add(el('div', 'ghost', mangle(word, R(0.05, 0.5))), stay(R(0.15, 0.3 + k * 1.3)));
    e.style.cssText = `left:${R(-20, 60)}%;top:${R(-2, 94)}%;font-size:${R(20, 34 + k * 74)}px;opacity:${R(0.2, 0.6)};transform:skewX(${R(-20, 20)}deg);color:${hit(0.7) ? RED : CYAN}`;
  }
  // 閉じられないまま、少しずつずれて重なる小窓
  while (count('win') < Math.floor(k * k * 15) && hit(more)) {
    const n = count('win'),
      e = el('div', 'win');
    e.append(el('b', '', 'ERROR 0x' + hex(4)), phrase(mangle(word, R(0, 0.4))));
    add(e, stay(R(0.5, 2.5)));
    const run = (n / 5) | 0,
      i = n % 5;
    e.style.cssText = `left:${[34, 4, 48][run % 3] + i * 5}%;top:${[3, 64, 76][run % 3] + i * 3.6}%;font-size:${R(13, 17)}px`;
  }
}
