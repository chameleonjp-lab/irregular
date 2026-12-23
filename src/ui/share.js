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
import { drawCard, drawDead, level } from './card.js';

/** Xのアプリの中で開いている時は、端末の共有が動かないことがある */
function inX() {
  if (/Twitter|\bX(?:Android|iOS| for (?:iPhone|iPad|Android))\b/i.test(navigator.userAgent)) return true;
  // 埋め込みブラウザが固有名を送らない場合の補助。PCの通常のリンクは除く。
  if (!touch()) return false;
  try {
    const u = new URL(document.referrer);
    return u.protocol === 'android-app:'
      ? u.hostname === 'com.twitter.android'
      : /^https?:$/.test(u.protocol) && /(^|\.)(x\.com|twitter\.com|t\.co)$/i.test(u.hostname);
  } catch {
    return false;
  }
}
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
function canCopy() {
  try {
    return !!(
      navigator.clipboard?.write && window.ClipboardItem &&
      (!ClipboardItem.supports || ClipboardItem.supports('image/png'))
    );
  } catch {
    return false;
  }
}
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
    busy = false,
    direct = false;
  const x = $(share),
    native = $(sendB),
    note = (...keys) => ($(say).textContent = keys.map(k => phrase(tx(k))).join(' ')),
    current = my => my === turn && document.documentElement.dataset.screen === x.closest('.screen').id,
    canSend = () => {
      try {
        if (!file || inX() || !navigator.share || !navigator.canShare) return false;
        const files = [file];
        return navigator.canShare({ files }) && navigator.canShare({ files, text });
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
  // 失敗後は非同期処理を繰り返さず、次のタップでリンクを直接開けるようにする。
  function retry(copied) {
    direct = true;
    note(copied ? 'end.copyDone' : 'end.save2', 'end.retryX');
  }
  async function shareImage(preferNative) {
    if (busy || !file) return;
    const my = turn;
    busy = true;
    note();
    try {
      if (preferNative && canSend()) {
        try {
          await navigator.share({ files: [file], text });
          return;
        } catch (err) {
          if (err?.name === 'AbortError' || !current(my)) return;
        }
      }
      if (preferNative && saver && iPhone) return handOver(true);
      if (!canCopy()) return retry(false);
      const copied = await copyImage(file).catch(() => false);
      if (!current(my)) return;
      try {
        const win = window.open(x.href, '_blank');
        if (!win) return retry(copied);
        win.opener = null;
        note(copied ? 'end.copied' : 'end.save2');
      } catch {
        retry(copied);
      }
    } finally {
      if (my === turn) busy = false;
    }
  }
  native.onclick = () => shareImage(true);
  x.onclick = e => {
    if (busy || x.classList.contains('wait')) return e.preventDefault();
    if (!file || direct) return;
    if (!(touch() && (canSend() || (saver && iPhone))) && !canCopy()) return note('end.save2');
    e.preventDefault();
    shareImage(touch());
  };
  $(save).onclick = e => {
    if (!file || !saver) return;
    e.preventDefault();
    handOver(false);
  };
  return async (draw, alt) => {
    const my = ++turn;
    file = null;
    busy = false;
    note();
    text = postText(tx(key), alt);
    x.href = xLink(text);
    direct = false;
    x.classList.add('wait');
    x.setAttribute('aria-disabled', 'true');
    native.hidden = $(save).hidden = true;
    if (shown) URL.revokeObjectURL(shown);
    shown = '';
    $(img).removeAttribute('src');
    $(img).alt = alt;
    try {
      const cv = await draw(),
        blob = await new Promise(ok => {
          const timeout = setTimeout(ok, 3500, null);
          cv.toBlob(data => {
            clearTimeout(timeout);
            ok(data);
          }, 'image/png');
        });
      if (my !== turn || !blob) return;
      shown = URL.createObjectURL(blob);
      file = new File([blob], 'irregular.png', { type: 'image/png' });
      $(img).src = $(save).href = shown;
      $(save).hidden = false;
      native.hidden = !canSend() && !(saver && iPhone);
    } catch (err) {
      console.warn('Result image unavailable', err);
    } finally {
      if (my === turn) {
        x.classList.remove('wait');
        x.removeAttribute('aria-disabled');
        if (!file) note('end.textOnly');
      }
    }
  };
}
/** ボス戦後のコンティニュー画面は、成績画像のないテキスト投稿。 */
export function shareOver(mode) {
  $('#shareOver').href = xLink(postText(tx('ui.over'), level({ mode })));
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
      level(d),
      `${tx('end.deaths')} ${d.deaths}`,
      `${tx('end.hurt')} ${d.hurt}`,
      `${tx('end.accuracy')} ${d.accuracy == null ? '--' : d.accuracy + '%'}`,
    ].join(' / '),
  );
/** 倒れた時。死亡回数と難易度だけが読める */
export const showDead = d => dead(() => drawDead(d), `${level(d)} / ${tx('end.deaths')} ${d.deaths}`);
