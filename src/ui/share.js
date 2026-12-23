// Xの投稿リンクは文だけを渡す。画像の共有や保存は別の操作にして、ゲーム画面を残す。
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
const canCopy = () =>
  !!(
    navigator.clipboard?.write &&
    window.ClipboardItem &&
    (!ClipboardItem.supports || ClipboardItem.supports('image/png'))
  );
/** 画像のコピー結果を案内する。Xの画面を開くのを待たせない */
const copyImage = async file =>
  Promise.race([
    navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]).then(
      () => true,
      () => false,
    ),
    new Promise(ok => setTimeout(ok, 1200, false)),
  ]);
/** 画像、投稿ボタン、保存ボタンのひと組。key: 投稿文の言葉。戻り値は、画像を差し替える関数 */
function panel({ img, share, send, save, say }, key) {
  let file = null,
    shown = '',
    text = '',
    turn = 0;
  const x = $(share),
    native = $(send),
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
  native.onclick = () => {
    if (canSend()) {
      navigator.share({ files: [file], text }).catch(err => {
        if (err?.name === 'AbortError') return;
        if (saver && iPhone) handOver(true);
        else note('end.failed');
      });
    } else if (file && saver && iPhone) handOver(true);
  };
  x.onclick = () => {
    if (!file) return;
    if (canCopy()) {
      const my = turn;
      copyImage(file).catch(() => false).then(ok => {
        if (my === turn) note(ok ? 'end.copied' : 'end.save2');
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
    text = postText(tx(key), alt);
    x.href = xLink(text);
    native.hidden = $(save).hidden = true;
    if (shown) URL.revokeObjectURL(shown);
    shown = '';
    $(img).removeAttribute('src');
    $(img).alt = alt;
    const cv = await draw(),
      blob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
    if (my !== turn || !blob) return;
    file = new File([blob], 'irregular.png', { type: 'image/png' });
    shown = URL.createObjectURL(blob);
    $(img).src = $(save).href = shown;
    $(save).hidden = false;
    native.hidden = !canSend() && !(saver && iPhone);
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
