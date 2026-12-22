// 画面に出る言葉。言葉そのものは lang/ にあり、言語を足す時は lang/xx.js を置いて LANGS に加える
import ja from '../lang/ja.js';
const LANGS = ['ja'];   // 用意できた言語。先頭が、合う言語がない時に使う言語
const pick = () => { let s; try { s = localStorage.getItem('irregular.lang'); } catch { } for (const q of [s, ...navigator.languages ?? []]) { const l = q && LANGS.find(l => l.toLowerCase() === q.toLowerCase()) || q && LANGS.find(l => l.split('-')[0] === q.split('-')[0]); if (l) return l; } return LANGS[0]; };
export const lang = pick(); let words = ja;
if (lang !== 'ja') try { words = { ...ja, ...(await import(`../lang/${lang}.js`)).default }; } catch (e) { console.error(e); }   // 訳がない言葉は日本語のまま出る
/** 鍵の言葉を返す。{名前} は v の値に置きかわる */
export const tx = (k, v) => { const s = words[k] ?? k; return v ? s.replace(/\{(\w+)\}/g, (m, n) => v[n] ?? m) : s; };
/** index.html の data-tx（文字）と data-al（読み上げ用の名前）に言葉を入れる */
export function applyText() {
  const h = document.documentElement; h.lang = lang; h.dir = /^(ar|he|fa|ur)/.test(lang) ? 'rtl' : 'ltr'; document.title = tx('ui.title');
  for (const e of document.querySelectorAll('[data-al]')) e.setAttribute('aria-label', tx(e.dataset.al));
  for (const e of document.querySelectorAll('[data-tx]')) { const s = tx(e.dataset.tx), a = e.querySelector('a'); if (a) e.replaceChildren(...s.split('{link}').flatMap((q, i) => i ? [a, q] : [q])); else e.textContent = s; if (e.classList.contains('gl')) e.dataset.t = s; }
}
