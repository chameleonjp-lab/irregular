import { until, wait } from '../core/flow.js';
import { $, max, snd, st, game } from '../core/state.js';
import { tx, size as letters } from '../i18n/text.js';
import { decode, clean } from './glitch.js';
import { on } from './screen.js';

export const capP = $('#cap p');

// 案内の文字は化けた字から直って出る。主人公の言葉は、体がエラーになっている間だけ化ける（ボスの言葉は化けない）
export function cap(text, d = 2.6, who = '') {
  capP.className = 'on ' + who;
  who === 'sys'
    ? decode(capP, text, 0.55, 0.03)
    : who === 'err' || (st.eras && !who)
      ? decode(capP, text, 0.25, 0.07)
      : clean(capP, text);
  game.capEnd = st.t + d;
}
/** 長い字幕が操作の案内に重なる時は、案内を字幕の上へよける */
export function clear() {
  const h = $('#hint');
  if (!h.classList.contains('on')) return;
  const c = capP.classList.contains('on') && !$('#cap').classList.contains('up'),
    y = c ? max(0, h.offsetTop + h.offsetHeight + 10 - capP.offsetTop) : 0;
  if (h.lift !== y) h.style.translate = `-50% ${-(h.lift = y)}px`;
}
export async function say(text, d) {
  cap(text, d ?? 1.1 + letters(text) * 0.11);
  const e = game.capEnd,
    a = st.t;
  await until(() => st.t >= e - 0.15 || game.tapped > a + 0.35);
  game.tapped = 0;
}
export async function bossSay(id) {
  const text = tx('boss.' + id);
  const h = snd.play(id, 1, { key: 1 }),
    d = h ? h.dur - 0.55 : 1.4 + letters(text) * 0.13;
  cap(tx('boss.quote', { text }), d + 0.5, 'boss');
  if (game.boss) game.boss.talk = 1;
  const a = st.t;
  await until(() => st.t >= a + d || game.tapped > a + 0.5);
  if (st.t < a + d - 0.1) h?.stop(0.12);
  game.tapped = 0;
  if (game.boss) game.boss.talk = 0.15;
  await wait(0.25);
}
export const hint = t => {
  $('#hint').textContent = t || '';
  on('#hint', !!t);
};
export async function mission(text, count) {
  decode($('#toast b'), text, 0.55);
  on('#toast');
  snd.play('mission', 0.8);
  $('#mText').textContent = text;
  $('#mCount').textContent = count ?? '';
  const r = st.run;
  wait(3.1, r).then(
    () => {
      on('#toast', false);
      if (!st.out) on('#mission');
    },
    () => on('#toast', false),
  );
  await wait(1.2);
}
