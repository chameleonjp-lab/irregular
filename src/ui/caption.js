import { until, wait } from '../core/flow.js';
import { era, worse } from '../core/save.js';
import { $, V, doc, max, min, snd, st, w, game } from '../core/state.js';
import { lines, phrase, room, split, weight } from '../i18n/phrase.js';
import { tx, size as letters } from '../i18n/text.js';
import { decode, clean, junk, spoil } from './glitch.js';
import { on } from './screen.js';

export const capP = $('#cap p');
/** 1行に入る字数。画面の向きや大きさが変わっても、その時の幅に合わせる */
room.line = () => {
  capP.classList.remove('sys', 'bug');
  const c = getComputedStyle(capP),
    px = parseFloat(c.fontSize);
  return (parseFloat(c.maxWidth) - parseFloat(c.paddingLeft) * 2) / px || 16;
};
const TIMES = /(?:999|1[.,\s]?000|(?:[▓▒░█＃％＆#%&@]\u200b?){4})(?:\u200b?(?:回目?|次|번째?)|-?[a-zà-ÿа-яº°ª]+)?/g,
  JUNK = /^(?:[▓▒░█＃％＆#%&@]\u200b?){4}/;
const el = (tag, ...c) => {
  const e = document.createElement(tag);
  e.append(...c);
  return e;
};
let noise = null; // 読めない回数。出ている間、記号が変わり続ける
let noiseAt = 0;
/** ボスの台詞の「999回目」「1000回目」と、読めなくなった回数を、大きく赤くする。前後の字とひとまとまりにして、「1000回目」と「の」の間で改行させない */
function stress() {
  const s = capP.textContent;
  let i = 0;
  const l = [];
  noise = null;
  for (const m of s.matchAll(TIMES)) {
    const end = m.index + m[0].length,
      a = i + s.slice(i, m.index).match(/[^\u200b\s]*$/).index,
      b = end + s.slice(end).match(/^[^\u200b\s]*/)[0].length;
    const no = m[0].match(JUNK)?.[0];
    if (no) noise = el('i', no);
    const box = el(
      'span',
      s.slice(a, m.index),
      no ? el('em', noise, m[0].slice(no.length)) : el('em', m[0]),
      s.slice(end, b),
    );
    box.style.whiteSpace = 'nowrap';
    l.push(s.slice(i, a), box);
    i = b;
  }
  if (l.length) capP.replaceChildren(...l, s.slice(i));
  if (noise) noise.style.width = getComputedStyle(noise).width; // 記号が変わっても、行がゆれないようにする
}
// 壊れた字幕。1001回目からは、いつも少しずつ化け、時々大きく乱れる。1000回目で続けた後は、ボスの声が乱れた所だけ化ける
let bug = null; // { nodes: [[文字の節, もとの文]], next, burst, torn }
let torn = null; // ボスの声の乱れ { at: 話し始めた時刻, list: [[始まり, 終わり]] }
const memory = () => doc.classList.contains('memory'); // 思い出している間の言葉は、記憶なので乱れない
const broken = () => era() === 3 && !st.title && !memory();
/** 字が化けて幅が変わっても改行の位置が動かないように、いまの改行を固定してから、もとの文を覚えておく */
function fragile(voice) {
  const nodes = [],
    walk = document.createTreeWalker(capP, NodeFilter.SHOW_TEXT),
    em = parseFloat(getComputedStyle(capP).fontSize) || 20,
    r = document.createRange();
  let y = null;
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (noise?.contains(n)) continue;
    let s = '';
    for (let i = 0; i < n.length; i++) {
      const c = n.data[i];
      if (c !== '\u200b' && c !== '\n') {
        r.setStart(n, i);
        r.setEnd(n, i + 1);
        const b = r.getBoundingClientRect();
        if (b.width) {
          const mid = b.top + b.height / 2;
          if (y !== null && mid - y > em * 0.8 && !s.endsWith('\n')) s += '\n';
          y = mid;
        }
      }
      s += c;
    }
    nodes.push([n, s]);
  }
  for (const [n, s] of nodes) n.data = s;
  capP.classList.add('bug');
  bug = { nodes, next: 0, burst: st.t + 0.5, voice };
}
function bugStep() {
  if (!bug || st.t < bug.next) return;
  const calm = st.calm;
  bug.next = st.t + (calm ? 0.45 : 0.075);
  let k = 0;
  if (bug.voice) {
    const t = st.t - (torn?.at ?? 0);
    if (torn?.list.some(([a, b]) => t > a - 0.04 && t < b + 0.06)) k = 0.4;
  } else {
    if (st.t > bug.burst + 0.22) bug.burst = st.t + 0.7 + Math.random() * 1.3;
    k = st.t > bug.burst && !calm ? 0.34 : 0.05;
  }
  const hard = k > 0.2;
  for (const [n, s] of bug.nodes) n.data = k ? spoil(s, calm ? min(k, 0.12) : k) : s;
  if (k && capP.offsetWidth > innerWidth - 12) for (const [n, s] of bug.nodes) n.data = s; // 化けた字が広くて、画面からはみ出す時は戻す
  capP.classList.toggle('jolt', hard && !calm && capP.offsetWidth < innerWidth - 24);
  capP.classList.toggle('quiet', !k);
  if (hard) capP.style.setProperty('--j', (Math.random() - 0.5).toFixed(2));
}
let shown = null;
addEventListener('resize', () => bug && shown && capP.classList.contains('on') && show(...shown));
const LEAST = 1.2;
let queue = []; // これから出す字幕 [出す時刻, 文]

// 案内の文字は化けた字から直って出る。主人公の言葉は、体がエラーになっている間だけ化ける（ボスの言葉は化けない）
function show(s, who) {
  const text = who === 'sys' || who === 'breath' ? s : lines(s),
    voice = who === 'boss' && torn && !memory(),
    bad = who !== 'sys' && (broken() || voice);
  bug = null;
  shown = [s, who];
  capP.className = 'on ' + who;
  who === 'sys'
    ? decode(capP, text, 0.55, t => (t < 1.5 ? 0.05 : 0.3))
    : !bad && (who === 'err' || (st.eras && !who))
      ? decode(capP, text, 0.25, 0.07)
      : clean(capP, text);
  if (who === 'boss') stress();
  if (bad) fragile(voice && !broken());
}
/** 字幕を d 秒出す。長い文は短く分けて、声や読む速さに合わせて順に出す。戻り値は、分けた文が出る時刻 */
export function cap(text, d = 2.6, who = '') {
  const part = who === 'sys' || who === 'breath' ? [text] : split(text),
    all = part.reduce((n, p) => n + weight(p), 0) || 1;
  let t = st.t;
  queue = part.map(p => {
    const q = [t, p, who];
    t += max((weight(p) / all) * d, who === 'boss' ? 0 : LEAST); // 声のない字幕は、短い文でも読める長さだけ出す
    return q;
  });
  const times = queue.map(q => q[0]);
  game.capEnd = max(st.t + d, text ? t : 0);
  nextCap();
  return times;
}
function nextCap() {
  while (queue.length && st.t >= queue[0][0] - 1e-4) {
    const [, text, who] = queue.shift();
    show(text, who);
  }
}
/** 場面が変わる時に、残りの字幕を消す */
export function capOff() {
  queue = [];
  bug = null;
  game.capEnd = 0;
  capP.classList.remove('on');
}
const _p = new V();
/** 毎回の更新。字幕を進め、ボスと話している間は、ボスの腰の高さへ置く */
export function capStep() {
  nextCap();
  bugStep();
  if (noise?.isConnected && st.t > noiseAt) {
    noise.textContent = junk();
    noiseAt = st.t + (st.calm ? 0.6 : 0.07);
  }
  if (game.capEnd && st.t > game.capEnd) {
    capP.classList.remove('on');
    game.capEnd = 0;
    queue = [];
  }
  const B = game.boss,
    late = st.scr === 'play' && !st.title && worse(), // 1000回目からは、主人公の言葉をいちばん下に出す
    low = late && !capP.classList.contains('boss'),
    talk = !!B && !st.fight && !low && !(st.eras && !capP.classList.contains('boss')) && st.scr === 'play' && !st.title,
    box = $('#cap');
  if (box.classList.contains('waist') !== talk) box.classList.toggle('waist', talk);
  if (box.classList.contains('low') !== low) box.classList.toggle('low', low);
  const lift = st.scr === 'play' && !st.title && !late && !talk && !capP.classList.contains('boss'); // 999回目は、下から3行ぶん上
  if (box.classList.contains('lift') !== lift) box.classList.toggle('lift', lift);
  if ('low' in doc.dataset !== late) late ? (doc.dataset.low = '') : delete doc.dataset.low;
  if (talk && B.g.visible) {
    B.worldP('pelvis', _p.set(0, 0.06, 0), _p).project(w.cam);
    const y = min(0.6, max(0.46, 0.5 - _p.y / 2));
    if (!capP.classList.contains('on') || !box.y0) box.y0 = y;
    else box.y0 += (y - box.y0) * 0.06; // 読んでいる間は、ゆっくりだけ動かす
    box.style.setProperty('--waist', (box.y0 * 100).toFixed(1) + '%');
  }
}
/** 字幕が操作の案内に重なる時は、案内を字幕の下へよける */
export function clear() {
  const h = $('#hint');
  if (!h.classList.contains('on')) return;
  const up = /lift|low/.test($('#cap').className); // 字幕が下にある時は、案内を上へよける
  let y = up
    ? capP.classList.contains('on') && !capP.classList.contains('sys')
      ? min(0, capP.offsetTop - 8 - h.offsetTop - h.offsetHeight)
      : 0
    : capP.classList.contains('on')
      ? max(0, capP.offsetTop + capP.offsetHeight / 2 + 8 - h.offsetTop)
      : 0;
  // 縦画面は「撃つ」が消えている練習中も、弾の数を押せるようにする。
  const half = h.offsetWidth / 2;
  for (const b of [$('#fire'), $('#ammo')]) {
    if (!b.classList.contains('on') || (b.id === 'ammo' && innerWidth >= innerHeight)) continue;
    if (h.offsetLeft + half > b.offsetLeft - 6 && h.offsetLeft - half < b.offsetLeft + b.offsetWidth + 6)
      y = min(y, b.offsetTop - 8 - h.offsetTop - h.offsetHeight);
  }
  if (h.lift !== y) h.style.translate = `-50% ${(h.lift = y)}px`;
}
/** 主人公の台詞。言い終わるまで待つ。タップで先へは送れない（ボスの台詞も同じ） */
export async function say(text, d) {
  const need = split(text).reduce((n, p) => n + 0.75 + letters(p) * 0.105, 0.3);
  cap(text, max(d ?? 0, need));
  await until(() => st.t >= game.capEnd - 0.15);
}
export async function bossSay(id, v) {
  const text = tx('boss.' + id, v);
  const worn = era() === 2 && !!st.torn, // 1000回目で倒れて続けた後は、ボスの声がところどころ壊れている
    h = snd.play(id, 1, { key: 1, torn: worn }),
    d = h ? h.dur - 0.72 : 1.4 + letters(text) * 0.13,
    a = st.t;
  torn = worn && h ? { at: a, list: h.torn } : null;
  cap(text, d, 'boss');
  game.capEnd += 0.6;
  game.voice = true; // ボスが話している間は、台詞を送れず、撃てない
  if (game.boss) game.boss.talk = 1;
  await until(() => st.t >= a + d + 0.15).finally(() => (game.voice = false));
  if (game.boss) game.boss.talk = 0.15;
  await wait(0.2);
}
let hinted = '',
  usable = null;
/** 操作の案内。ok を渡すと、その操作ができる間だけ見せる（押せないボタンを案内しない） */
export const hint = (t, ok) => {
  hinted = t || '';
  usable = ok;
  $('#hint').textContent = phrase(hinted);
  on('#hint', !!t && (!ok || ok()));
};
export const hintStep = () => usable && hinted && on('#hint', !!usable());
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
