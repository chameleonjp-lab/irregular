// 警報の画面の乱れ。同じ文字がずれて増え、途切れ、重なっていく
import { phrase } from '../i18n/phrase.js';
import { tx } from '../i18n/text.js';
import { mangle } from './glitch.js';
import { $ } from '../core/state.js';

const R = (a, b) => a + Math.random() * (b - a);
let ghosts = [],
  next = 0;
export function clearNoise() {
  for (const g of ghosts) g.e.remove();
  ghosts = [];
  next = 0;
  for (const p of $('#crash').querySelectorAll('p')) p.style.cssText = '';
}
/** t: 警報が始まってからの秒数  k: 乱れの強さ 0〜1 */
export function noise(t, k, calm) {
  if (calm) return;
  const box = $('#crash');
  ghosts = ghosts.filter(g => t < g.end || (g.e.remove(), false));
  if (t < next) return;
  next = t + 0.07;
  // 主な文字: 位置がずれ、欠け、たまに消える
  box.querySelectorAll('p').forEach((p, i) => {
    if (!p.textContent) return;
    const hit = Math.random() < 0.3 + k * 0.4,
      s = p.style;
    s.transform = hit ? `translate(${R(-5, 5) * (0.4 + k)}%, ${R(-6, 6) * k}%) skewX(${R(-14, 14) * k}deg)` : '';
    s.opacity = Math.random() < 0.05 + k * 0.1 ? 0 : Math.random() < 0.25 ? 0.55 : 1;
    const y = R(5, 80);
    s.clipPath =
      Math.random() < 0.1 + k * 0.22
        ? `polygon(0 0,100% 0,100% ${y}%,0 ${y}%,0 ${y + 13}%,100% ${y + 13}%,100% 100%,0 100%)`
        : '';
    if (!i) s.letterSpacing = Math.random() < k * 0.25 ? R(-0.16, 0.06) + 'em' : '';
  });
  // 写し: 同じ警報が、あちこちに重なって増える
  const want = 1 + k * 15;
  while (ghosts.length < want && Math.random() < 0.6) {
    const e = document.createElement('div'),
      win = Math.random() < 0.35 + k * 0.2,
      word = tx('alarm.1').replace('\n', ' ');
    e.className = win ? 'win' : 'ghost';
    e.setAttribute('aria-hidden', 'true');
    if (win) {
      e.append(
        Object.assign(document.createElement('b'), {
          textContent: 'ERROR 0x' + ((Math.random() * 65535) | 0).toString(16).toUpperCase().padStart(4, '0'),
        }),
        phrase(mangle(word, R(0, 0.5))),
      );
    } else e.textContent = mangle(word, R(0.1, 0.7));
    e.style.cssText = `left:${R(-12, 74)}%;top:${R(-2, 94)}%;font-size:${win ? R(13, 19) : R(16, 30 + k * 74)}px;opacity:${win ? 1 : R(0.12, 0.6)};transform:skewX(${R(-20, 20)}deg);color:${win ? '' : Math.random() < 0.7 ? '#ff2f3f' : '#35e4ff'}`;
    box.append(e);
    ghosts.push({ e, end: t + R(0.12, 0.3 + k * 1.3) });
  }
}
