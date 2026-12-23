// 成績の画像と、Xへの投稿。クリアした時（#end）と、倒れた時（#dead）の2か所で使う。
// Xの投稿用リンクが受け取れるのは文だけで、画像は付けられない。そこで、使えるものから順に試す。
//  1. 端末の共有（画像と文を渡せる）
//  2. 試用ページ（Claude のアプリの中）では 1 が使えないので、代わりの保存機能を使う。iPhone では共有の画面が開き、画像を渡せる
//  3. 画像をコピーし終えてから投稿画面を開き、貼り付けてもらう（パソコンなど）
import { PAGE, HASHTAG } from '../config.js';
import { $ } from '../core/state.js';
import { phrase } from '../i18n/phrase.js';
import { tx } from '../i18n/text.js';
import { drawCard, drawDead } from './card.js';

const post = key => [tx(key), PAGE, HASHTAG].join('\n');
const link = text => 'https://x.com/intent/tweet?' + new URLSearchParams({ text });
/** Xのアプリの中で開いている時は、端末の共有が動かないことがある */
const inX = () => /Twitter/i.test(navigator.userAgent);
/** 試用ページの保存機能。ふつうのサイトに置いた時は null のまま */
let saver = null;
window.claude?.use?.('downloads').then(
  d => (saver = d),
  () => {},
);
const iPhone =
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
const canCopy = () =>
  !!(
    navigator.clipboard?.write &&
    window.ClipboardItem &&
    (!ClipboardItem.supports || ClipboardItem.supports('image/png'))
  );
/** 画像をコピーする。返事がない時は待ち続けず、投稿へ進む */
const copyImage = file =>
  Promise.race([
    navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]).then(
      () => true,
      () => false,
    ),
    new Promise(ok => setTimeout(ok, 1200, false)),
  ]);
/** 画像、投稿ボタン、保存ボタンのひと組。key: 投稿文の言葉。戻り値は、画像を差し替える関数 */
function panel({ img, share, save, say }, key) {
  let file = null,
    shown = '',
    turn = 0;
  const x = $(share),
    text = () => post(key),
    note = k => ($(say).textContent = k ? phrase(tx(k)) : ''),
    canSend = () => {
      try {
        return !!file && !inX() && !!navigator.share && !!navigator.canShare?.({ files: [file], text: text() });
      } catch {
        return false;
      }
    };
  /** 画像を保存機能へ渡す。文は先にコピーしておく。sheet: 共有の画面が開く端末か */
  const handOver = sheet => {
    const copied = sheet
      ? Promise.resolve(navigator.clipboard?.writeText(text())).then(
          () => !!navigator.clipboard,
          () => false,
        )
      : null;
    saver.save({ filename: file.name, data: file }).catch(e => {
      if (e?.code !== 'declined' && e?.code !== 'rate_limited') note('end.failed');
    });
    copied?.then(ok => note(ok ? 'end.sheet' : 'end.sheet2'));
  };
  x.onclick = e => {
    if (canSend()) {
      // 端末の共有: 画像と文が入った投稿画面が開く
      e.preventDefault();
      navigator.share({ files: [file], text: text() }).catch(err => {
        if (err?.name === 'AbortError') return;
        if (saver && iPhone) handOver(true);
        else note('end.failed');
      });
      return;
    }
    if (file && saver && iPhone) {
      e.preventDefault();
      handOver(true);
      return;
    }
    if (file && canCopy()) {
      // 先に移ると、コピーが途中で止まることがある。終わってから投稿画面へ移る
      e.preventDefault();
      copyImage(file).then(ok => {
        note(ok ? 'end.copied' : 'end.save2');
        if (x.target === '_self') location.assign(x.href);
        else if (!window.open(x.href, '_blank')) location.assign(x.href);
      });
    } else note('end.save2');
  };
  $(save).onclick = e => {
    if (!file || !saver) return;
    e.preventDefault();
    handOver(false);
  };
  return async (draw, alt) => {
    const my = ++turn;
    file = null;
    note('');
    x.href = link(text());
    x.target = matchMedia('(pointer: coarse)').matches ? '_self' : '_blank';
    x.classList.add('wait'); // 画像ができるまでは、倒れた画面では押せない
    try {
      const cv = await draw(),
        blob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
      if (my !== turn) return; // 作っている間に、次の画像が始まった
      if (blob) {
        if (shown) URL.revokeObjectURL(shown);
        file = new File([blob], 'irregular.png', { type: 'image/png' });
        shown = URL.createObjectURL(blob);
        $(img).src = shown;
        $(save).href = shown;
      }
      $(img).alt = alt;
    } finally {
      if (my === turn) x.classList.remove('wait');
    }
  };
}
const end = panel({ img: '#card', share: '#shareX', save: '#saveCard', say: '#shareNote' }, 'end.real'),
  dead = panel({ img: '#deadCard', share: '#shareDead', save: '#saveDead', say: '#deadNote' }, 'dead.post');
/** クリアした時の成績 */
export const showCard = d =>
  end(
    () => drawCard(d),
    `${tx('end.deaths')} ${d.deaths}、${tx('end.hurt')} ${d.hurt}、${tx('end.accuracy')} ${d.accuracy ?? '--'}%`,
  );
/** 倒れた時。死亡回数だけが読める */
export const showDead = d => dead(() => drawDead(d), `${tx('end.deaths')} ${d.deaths}`);
