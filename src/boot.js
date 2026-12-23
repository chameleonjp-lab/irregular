// いちばん先に動く小さなプログラム。題名の曲を届けて鳴らし、その後で残りのプログラムを読む
import { snd } from './core/sound.js';

const doc = document.documentElement,
  tap = document.querySelector('#tap'),
  wait = s => new Promise(r => setTimeout(r, s * 1000)),
  EV = ['pointerup', 'touchend', 'click', 'keydown'];

/** 題名の曲を鳴らす。端末が音を許すまでは、触れるたびに頼み直す */
async function play() {
  snd.open(); // 触れた時の中で開かないと、端末が音を出させてくれない
  snd.c?.resume().then(
    () => {
      tap.remove();
      for (const e of EV) removeEventListener(e, touched);
    },
    () => {},
  );
  await snd.get('title');
  if (doc.dataset.screen === 'title') snd.music('title', 0.45, 0.6);
}
function touched() {
  window.loading.touched ||= performance.now();
  play();
}
for (const e of EV) addEventListener(e, touched);

// 触れなくても音を出してよいブラウザなら、そのまま鳴らす。本番の音の出口とは別の物で試す
try {
  const c = new (window.AudioContext || window.webkitAudioContext)();
  wait(0.3).then(() => {
    if (c.state === 'running') play();
    c.close();
  });
} catch {}

snd.prefetch();
if (matchMedia('(hover: hover) and (pointer: fine)').matches) tap.dataset.tx = 'ui.tap.pc';
import('./i18n/text.js').then(t => {
  // 残りのプログラムが届くまでの間も、選ばれた言語で出す
  const box = document.querySelector('#lang');
  box.onchange ||= async () => {
    await t.setLang(box.value);
    t.applyText();
  };
  t.applyText();
});
await Promise.race([snd.title, wait(20)]); // 曲と回線を取り合わないよう、届いてから残りを読む
document.body.append(document.querySelector('#rest').content);
