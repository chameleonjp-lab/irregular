// 成績の画像と、Xへの投稿。
// Xの投稿用リンクが受け取れるのは文だけで、画像は付けられない。画像つきの投稿画面を開けるのは、端末の共有を使える時。
// 使えない時は、画像をコピーしてから投稿画面を開き、貼り付けてもらう。
import { PAGE, HASHTAG } from '../config.js';
import { $ } from '../core/state.js';
import { phrase } from '../i18n/phrase.js';
import { tx } from '../i18n/text.js';
import { drawCard } from './card.js';

let file = null,
  shown = '';
export const shareText = () => [tx('end.real'), PAGE, HASHTAG].join('\n');
export const xLink = () => 'https://x.com/intent/tweet?' + new URLSearchParams({ text: shareText() });
const note = k => ($('#shareNote').textContent = k ? phrase(tx(k)) : '');
/** Xのアプリの中で開いている時は、端末の共有が動かないことがある */
const inX = () => /Twitter/i.test(navigator.userAgent);
const canSend = () => {
  try {
    return !!file && !inX() && !!navigator.share && !!navigator.canShare?.({ files: [file], text: shareText() });
  } catch {
    return false;
  }
};
const canCopy = () => !!(navigator.clipboard?.write && window.ClipboardItem);

export async function showCard(d) {
  file = null;
  note('');
  const cv = await drawCard(d),
    blob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
  if (shown) URL.revokeObjectURL(shown);
  const img = $('#card'),
    say = `${tx('end.deaths')} ${d.deaths}、${tx('end.hurt')} ${d.hurt}、${tx('end.accuracy')} ${d.accuracy ?? '--'}%`;
  if (blob) {
    file = new File([blob], 'irregular.png', { type: 'image/png' });
    shown = URL.createObjectURL(blob);
    img.src = shown;
    $('#saveCard').href = shown;
  }
  img.alt = say;
  const x = $('#shareX');
  x.href = xLink();
  x.target = matchMedia('(pointer: coarse)').matches ? '_self' : '_blank';
}
$('#shareX').onclick = e => {
  if (canSend()) {
    // 端末の共有: 画像と文が入った投稿画面が開く
    e.preventDefault();
    navigator.share({ files: [file], text: shareText() }).catch(err => {
      if (err?.name !== 'AbortError') note('end.failed');
    });
    return;
  }
  if (file && canCopy()) {
    // 画像をコピーしてから、投稿画面へ移る（リンクの動きはそのまま）
    navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]).then(
      () => note('end.copied'),
      () => note('end.save2'),
    );
  } else note('end.save2');
};
