// 画面に出る言葉。言葉そのものは lang/<言語>.js にある
import ja from './ja.js';
import { loadPhrase, phrase } from './phrase.js';
export const LANGS = [
  ['ja', '日本語'],
  ['en', 'English'],
  ['es', 'Español'],
  ['pt-BR', 'Português (Brasil)'],
  ['zh-Hans', '简体中文'],
  ['zh-Hant', '繁體中文'],
  ['ko', '한국어'],
  ['fr', 'Français'],
  ['de', 'Deutsch'],
  ['it', 'Italiano'],
  ['ru', 'Русский'],
  ['id', 'Bahasa Indonesia'],
  ['tr', 'Türkçe'],
  ['vi', 'Tiếng Việt'],
  ['th', 'ไทย'],
];
const KEY = 'irregular.lang',
  ids = LANGS.map(l => l[0]);
let words = ja,
  lang = 'ja',
  ticket = 0;
/** 保存した言語 → 端末の言語 → 英語 の順に決める */
function detect() {
  let s;
  try {
    s = localStorage.getItem(KEY);
  } catch {}
  if (ids.includes(s)) return s;
  for (const raw of navigator.languages ?? [navigator.language]) {
    const l = String(raw || '').toLowerCase();
    if (/^zh/.test(l)) return /hant|tw|hk|mo/.test(l) ? 'zh-Hant' : 'zh-Hans';
    if (/^pt/.test(l)) return 'pt-BR';
    if (/^in\b/.test(l)) return 'id';
    const hit = ids.find(i => i === l.split('-')[0]);
    if (hit) return hit;
  }
  return 'en';
}
async function load(l) {
  const my = ++ticket;
  let w = ja;
  if (l !== 'ja')
    try {
      w = (await import(`./${l}.js`)).default;
    } catch (e) {
      console.error(e);
      l = 'ja';
    }
  await loadPhrase(l);
  if (my === ticket) {
    words = w;
    lang = l;
  }
}
/** 言語を切り替えて、端末に覚えさせる */
export async function setLang(l) {
  if (!ids.includes(l)) return;
  await load(l);
  try {
    localStorage.setItem(KEY, lang);
  } catch {}
}
await load(detect());
/** 鍵の言葉を返す。{名前} は v の値に置きかわる */
export const tx = (k, v) => {
  const s = words[k] ?? ja[k] ?? k;
  return v ? s.replace(/\{(\w+)\}/g, (m, n) => v[n] ?? m) : s;
};
/** 読むのにかかる長さ。日本語の1字を1とする。字の多い言語は、1字を軽く数える */
export const size = s => (/^(ja|zh)/.test(lang) ? s.length : s.length * (lang === 'ko' ? 0.85 : 0.5));
/** 1字の幅が広い言語か（化けた字の幅をそろえるため） */
export const wide = () => /^(ja|zh|ko)/.test(lang);
/** index.html の data-tx（文字）と data-al（読み上げ用の名前）に言葉を入れる */
export function applyText() {
  document.documentElement.lang = lang;
  document.title = tx('ui.title');
  const p = document.querySelector('#lang');
  if (!p.options.length) p.append(...LANGS.map(([v, n]) => Object.assign(new Option(n, v), { lang: v })));
  p.value = lang;
  for (const e of document.querySelectorAll('[data-al]')) e.setAttribute('aria-label', tx(e.dataset.al));
  for (const e of document.querySelectorAll('[data-tx]')) {
    const s = tx(e.dataset.tx),
      a = e.querySelector('a');
    if (a) e.replaceChildren(...s.split('{link}').flatMap((q, i) => (i ? [a, phrase(q)] : [phrase(q)])));
    else e.textContent = phrase(s);
    if (e.classList.contains('gl')) e.dataset.t = phrase(s);
  }
}
