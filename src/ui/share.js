// 成績の画像と、Xへの投稿。クリアした時（#end）と、倒れた時（#dead）の2か所で使う。
// Xの投稿リンクが受け取れるのは文だけで、そのまま開くと、画像の代わりにページのサムネイルが付く。
// そこで「Xにシェア」は、画像を渡せるものから順に試す。
//  1. スマホとタブレットの共有の画面（画像と文を渡せる）
//  2. 試用ページ（Claude のアプリの中）では 1 が使えないので、代わりの保存機能を使う。iPhone では共有の画面が開き、画像を渡せる
//  3. 画像をコピーし終えてから投稿画面を開き、貼り付けてもらう（パソコンなど）
import { postText, xLink } from '../config.js';
import { $ } from '../core/state.js';
import { phrase } from '../i18n/phrase.js';
import { tx } from '../i18n/text.js';
import { drawCard, drawDead } from './card.js';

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
/** 指で使う端末。パソコンの共有の画面には X が並ばないことがあるので、「Xにシェア」では使わない */
const touch = () => matchMedia('(pointer: coarse)').matches;
const canCopy = () =>
  !!(
    navigator.clipboard?.write &&
    window.ClipboardItem &&
    (!ClipboardItem.supports || ClipboardItem.supports('image/png'))
  );
/** 画像をコピーする。返事がない時は待ち続けず、投稿へ進む */
const copyImage = async file =>
  Promise.race([
    navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]).then(
      () => true,
      () => false,
    ),
    new Promise(ok => setTimeout(ok, 1200, false)),
  ]);
/** 画像、投稿ボタン、保存ボタンのひと組。key: 投稿文の言葉。戻り値は、画像を差し替える関数 */
function panel({ img, share, send: sendB, save, say }, key) {
  let file = null,
    shown = '',
    text = '',
    turn = 0,
    direct = false;
  const x = $(share),
    native = $(sendB),
    note = k => ($(say).textContent = k ? phrase(tx(k)) : ''),
    canSend = () => {
      try {
        return !!file && !inX() && !!navigator.share && !!navigator.canShare?.({ files: [file], text });
      } catch {
        return false;
      }
    };
  /** 画像を保存機能へ渡す。文は先にコピーしておく。sheet: 共有の画面が開く端末か */
  const handOver = sheet => {
    const copied = sheet
      ? Promise.resolve(navigator.clipboard?.writeText(text)).then(
          () => !!navigator.clipboard,
          () => false,
        )
      : null;
    saver.save({ filename: file.name, data: file }).catch(e => {
      if (e?.code !== 'declined' && e?.code !== 'rate_limited') note('end.failed');
    });
    copied?.then(ok => note(ok ? 'end.sheet' : 'end.sheet2'));
  };
  /** 画像を渡せる共有の画面を開く。渡せない端末では false */
  const send = failed => {
    if (canSend()) {
      navigator.share({ files: [file], text }).catch(err => {
        if (err?.name === 'AbortError') return;
        if (saver && iPhone) handOver(true);
        else failed();
      });
      return true;
    }
    if (file && saver && iPhone) {
      handOver(true);
      return true;
    }
    return false;
  };
  /** 画像をコピーしてから、投稿画面を開く。先に開くと、コピーが途中で止まることがある */
  const paste = async () => {
    const my = turn,
      ok = await copyImage(file).catch(() => false);
    if (my !== turn) return;
    note(ok ? 'end.copied' : 'end.save2');
    const t = window.open(x.href, '_blank');
    if (t) t.opener = null;
    else if (touch()) location.assign(x.href);
    else direct = true; // 新しい画面を止められた。次に押した時は、リンクとしてそのまま開く
  };
  native.onclick = () => send(() => note('end.failed'));
  x.onclick = e => {
    if (x.classList.contains('wait')) return e.preventDefault(); // 画像ができる前に開くと、サムネイルだけになる
    if (!file || direct) return;
    if (touch() && send(() => (canCopy() ? paste() : note('end.failed')))) return e.preventDefault();
    if (!canCopy()) return note('end.save2');
    e.preventDefault();
    paste();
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
    text = postText(tx(key), alt);
    x.href = xLink(text);
    direct = false;
    x.classList.add('wait');
    native.hidden = $(save).hidden = true;
    if (shown) URL.revokeObjectURL(shown);
    shown = '';
    $(img).removeAttribute('src');
    $(img).alt = alt;
    try {
      const cv = await draw(),
        blob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
      if (my !== turn || !blob) return;
      file = new File([blob], 'irregular.png', { type: 'image/png' });
      shown = URL.createObjectURL(blob);
      $(img).src = $(save).href = shown;
      $(save).hidden = false;
      native.hidden = !canSend() && !(saver && iPhone);
    } finally {
      if (my === turn) x.classList.remove('wait');
    }
  };
}
const end = panel(
    { img: '#card', share: '#shareX', send: '#sendCard', save: '#saveCard', say: '#shareNote' },
    'end.real',
  ),
  dead = panel(
    { img: '#deadCard', share: '#shareDead', send: '#sendDead', save: '#saveDead', say: '#deadNote' },
    'dead.post',
  );
/** クリアした時の成績 */
export const showCard = d =>
  end(
    () => drawCard(d),
    [
      `${tx('end.deaths')} ${d.deaths}`,
      `${tx('end.hurt')} ${d.hurt}`,
      `${tx('end.accuracy')} ${d.accuracy == null ? '--' : d.accuracy + '%'}`,
    ].join(' / '),
  );
/** 倒れた時。死亡回数だけが読める */
export const showDead = d => dead(() => drawDead(d), `${tx('end.deaths')} ${d.deaths}`);
