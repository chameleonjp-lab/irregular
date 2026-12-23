import { worse } from '../core/save.js';
import { rnd } from '../actors/math.js';
import { $, sin, PI, max, st, game } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { phrase } from '../i18n/phrase.js';
import { mangle } from './glitch.js';
import { on } from './screen.js';

let errT = 1;
/** 1000回目からの「進む」。壊れかけていて、字が時々化ける。押すことはいつでもできる */
export function goErr(dt) {
  const b = $('#go'),
    e = worse() && !st.title;
  if (b.classList.contains('err') !== e) {
    b.classList.toggle('err', e);
    errT = 1;
    label(false);
  }
  if (!e || (errT -= dt) > 0) return;
  const bad = !b.classList.contains('bad');
  b.classList.toggle('bad', bad);
  label(bad);
  errT = bad ? (st.calm ? 0.9 : rnd(0.12, 0.4)) : rnd(0.7, 2);
}
function label(bad) {
  const s = $('#go span'),
    t = tx('ui.go');
  if (!bad) $('#go').classList.remove('bad');
  s.textContent = s.dataset.t = phrase(bad ? mangle(t, 0.6) : t);
}
/** 頭1発ぶんの傷が、何発ぶん入ったか。half は、胸に1発だけ当たっている時 */
export function pips(n, half) {
  $('#pips').innerHTML = [0, 1, 2].map(i => `<i class="${i < n ? 'x' : half && i === n ? 'h' : ''}"></i>`).join('');
  on('#pips');
  game.pipEnd = st.t + 1.1;
}
export const coreUI = () => {
  $('#cores').innerHTML = game.boss
    ? game.boss.cores
        .map(
          (c, i) =>
            `<div class="${c.hp <= 0 ? 'x' : ''}"><i style="--v:${max(0, c.hp / c.max) * 100}%"></i>${tx('core.' + i)}</div>`,
        )
        .join('')
    : '';
};
// 体力はハート3つ。3・6・9体目で、記録と回復
export const HEART = (() => {
  const g = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
    d = f => g.map((r, y) => [...r].map((c, x) => (f(c, x, y) ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');
  return `<svg viewBox="-1 -1 9 8" shape-rendering="crispEdges" aria-hidden="true"><path class="o" d="${d(c => c === 'X')}"/><path class="f" d="${d(c => c === 'X')}"/><path class="s" d="${d((c, x, y) => c === 'X' && (y > 3 || (y > 1 && x > 4)))}"/><path class="h" d="M1 1h1v1h-1z"/></svg>`;
})();
export function hearts(ev) {
  const h = $('#hearts');
  if (!h.children.length) h.innerHTML = `<i>${HEART}</i>`.repeat(3);
  [...h.children].forEach((e, i) => {
    const on = i < st.hp;
    if (ev === 'off' && i === st.hp) e.className = 'lost';
    else if (ev === 'on' && on && !e.classList.contains('full')) e.className = 'full gain';
    else if (ev !== 'off' || on) e.className = on ? 'full' : '';
  });
  h.setAttribute('aria-label', tx('ui.hp', { n: max(0, st.hp) }));
  h.classList.toggle('low', st.hp === 1);
}
// 画面に残る傷あと
export function wound(mark, flip) {
  const h = $('#wound');
  if (!mark) return;
  h.className = '';
  void h.offsetWidth;
  h.innerHTML =
    mark === 'claw'
      ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${[0, 1, 2, 3, 4]
          .map(i => {
            // 画面の上から下まで、斜めに裂く
            const x = 22 + i * 21 + rnd(-3, 3),
              y = -8 + i * 2 + rnd(-4, 4),
              l = rnd(104, 122),
              q = rnd(15, 21);
            return `<path d="M${x} ${y}q${-6} ${l * 0.5} ${-26 - i} ${l}q${q + 13} ${-l * 0.45} ${26 + i} ${-l}"/>`;
          })
          .join('')}</svg>`
      : mark === 'bite'
        ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${[1, 0]
            .map(up => {
              let d = `M0 ${up ? -40 : 140}V${up ? 10 : 90}`;
              const n = innerWidth < innerHeight ? 5 : 9, // 縦の画面では、牙を太くする
                q = 100 / n;
              for (let i = 0; i < n; i++) {
                const l = (i % 2 ? 27 : 38) + 7 * sin(((i + 0.5) / n) * PI) + rnd(-3, 3), // 上下の牙が、画面の真ん中でかみ合う
                  x = i * q;
                d += `L${x + q / 2} ${up ? 10 + l : 90 - l}L${x + q} ${up ? 10 : 90}`;
              }
              return `<path class="${up ? 'u' : 'd'}" d="${d}V${up ? -40 : 140}Z"/>`;
            })
            .join('')}</svg>`
        : '';
  const wet = worse();
  // 1000回目から: 赤黒い血が、画面の上から垂れてくる
  if (wet)
    h.insertAdjacentHTML(
      'beforeend',
      `<svg class="drip" viewBox="0 0 100 100" preserveAspectRatio="none">${Array.from({ length: 13 }, (_, i) => {
        const x = i * 8 + rnd(-2, 2),
          r = rnd(1.6, 4.6),
          l = rnd(12, 66);
        return `<path style="animation-duration:${rnd(0.5, 1.5).toFixed(2)}s" d="M${x - r * 2.2} -4Q${x - r} 3 ${x - r * 0.6} 8V${l}A${r * 0.8} ${r * 0.55} 0 0 0 ${x + r * 0.6} ${l}V8Q${x + r} 3 ${x + r * 2.2} -4Z"/>`;
      }).join('')}</svg>`,
    );
  h.className = `on ${mark}${flip ? ' flip' : ''}${wet ? ' wet' : ''}`;
}
