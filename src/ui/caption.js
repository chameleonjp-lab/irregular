import { until, wait } from '../core/flow.js';
import { $, V, max, min, snd, st, w, game } from '../core/state.js';
import { lines, phrase, room, split, weight } from '../i18n/phrase.js';
import { tx, size as letters } from '../i18n/text.js';
import { decode, clean } from './glitch.js';
import { on } from './screen.js';

export const capP = $('#cap p');
/** 1行に入る字数。画面の向きや大きさが変わっても、その時の幅に合わせる */
room.line = () => {
  capP.classList.remove('sys');
  const c = getComputedStyle(capP),
    px = parseFloat(c.fontSize);
  return (parseFloat(c.maxWidth) - parseFloat(c.paddingLeft) * 2) / px || 16;
};
let queue = []; // これから出す字幕 [出す時刻, 文]

// 案内の文字は化けた字から直って出る。主人公の言葉は、体がエラーになっている間だけ化ける（ボスの言葉は化けない）
function show(s, who) {
  const text = who === 'sys' || who === 'breath' ? s : lines(s);
  capP.className = 'on ' + who;
  who === 'sys'
    ? decode(capP, text, 0.55, t => (t < 1.5 ? 0.05 : 0.3))
    : who === 'err' || (st.eras && !who)
      ? decode(capP, text, 0.25, 0.07)
      : clean(capP, text);
}
/** 字幕を d 秒出す。長い文は短く分けて、声や読む速さに合わせて順に出す。戻り値は、分けた文が出る時刻 */
export function cap(text, d = 2.6, who = '') {
  const part = who === 'sys' || who === 'breath' ? [text] : split(text),
    all = part.reduce((n, p) => n + weight(p), 0) || 1;
  let t = st.t;
  queue = part.map(p => {
    const q = [t, p, who];
    t += (weight(p) / all) * d;
    return q;
  });
  const times = queue.map(q => q[0]);
  game.capEnd = st.t + d;
  nextCap();
  return times;
}
function nextCap() {
  while (queue.length && st.t >= queue[0][0] - 1e-4) {
    const [, text, who] = queue.shift();
    show(text, who);
  }
}
/** 画面を軽く押した時、次の区切りへ進める。残りがなければ false */
function skipCap() {
  if (!queue.length) return false;
  const gap = queue[0][0] - st.t;
  for (const q of queue) q[0] -= gap;
  game.capEnd -= gap;
  nextCap();
  return true;
}
/** 場面が変わる時に、残りの字幕を消す */
export function capOff() {
  queue = [];
  game.capEnd = 0;
  capP.classList.remove('on');
}
const _p = new V();
/** 毎回の更新。字幕を進め、ボスと話している間は、ボスの腰の高さへ置く */
export function capStep() {
  nextCap();
  if (game.capEnd && st.t > game.capEnd) {
    capP.classList.remove('on');
    game.capEnd = 0;
    queue = [];
  }
  const B = game.boss,
    talk = !!B && !st.fight && st.scr === 'play' && !st.title,
    box = $('#cap');
  if (box.classList.contains('waist') !== talk) box.classList.toggle('waist', talk);
  if (talk && B.g.visible) {
    B.worldP('pelvis', _p.set(0, 0.06, 0), _p).project(w.cam);
    const y = min(0.64, max(0.46, 0.5 - _p.y / 2));
    if (!capP.classList.contains('on') || !box.y0) box.y0 = y;
    else box.y0 += (y - box.y0) * 0.06; // 読んでいる間は、ゆっくりだけ動かす
    box.style.setProperty('--waist', (box.y0 * 100).toFixed(1) + '%');
  }
}
/** 字幕が操作の案内に重なる時は、案内を字幕の下へよける */
export function clear() {
  const h = $('#hint');
  if (!h.classList.contains('on')) return;
  const y = capP.classList.contains('on') ? max(0, capP.offsetTop + capP.offsetHeight / 2 + 8 - h.offsetTop) : 0;
  if (h.lift !== y) h.style.translate = `-50% ${(h.lift = y)}px`;
}
export async function say(text, d) {
  const need = split(text).reduce((n, p) => n + 0.75 + letters(p) * 0.105, 0.3);
  cap(text, max(d ?? 0, need));
  let a = st.t;
  await until(() => {
    if (game.tapped > a + 0.35) {
      a = game.tapped;
      if (!skipCap()) return true;
    }
    return st.t >= game.capEnd - 0.15;
  });
  game.tapped = 0;
}
export async function bossSay(id) {
  const text = tx('boss.' + id),
    line = tx('boss.quote', { text });
  let h = snd.play(id, 1, { key: 1 });
  const d = h ? h.dur - 0.72 : 1.4 + letters(text) * 0.13;
  const times = cap(line, d, 'boss'),
    a = st.t;
  game.capEnd += 0.6;
  if (game.boss) game.boss.talk = 1;
  let end = a + d + 0.15,
    from = a,
    i = 0,
    skipped = 0; // 早送りした長さ
  await until(() => {
    if (game.tapped > from + 0.4) {
      // 押すと、次の区切りの声と字幕へ進む
      from = game.tapped;
      while (i < times.length && times[i] <= st.t + 1e-3) i++;
      h?.stop(0.06);
      if (i >= times.length) return true;
      const gap = times[i] - st.t;
      if (h) h = snd.play(id, 1, { key: 1, at: times[i] - a + skipped });
      skipCap();
      for (let j = i; j < times.length; j++) times[j] -= gap;
      end -= gap;
      skipped += gap;
    }
    return st.t >= end;
  });
  game.tapped = 0;
  if (game.boss) game.boss.talk = 0.15;
  await wait(0.2);
}
let hinted = '';
export const hint = t => {
  hinted = t || '';
  $('#hint').textContent = phrase(hinted);
  on('#hint', !!t);
};
export const hintIs = t => hinted === t;
export async function mission(text, count) {
  decode($('#toast b'), text, 0.55);
  on('#toast');
  snd.play('mission', 0.8);
  $('#mText').textContent = phrase(text);
  $('#mCount').textContent = count ?? '';
  const r = st.run;
  wait(3.1, r).then(
    () => {
      on('#toast', false);
      if (!st.out && !st.fight) on('#mission');
    },
    () => on('#toast', false),
  );
  await wait(1.2);
}
