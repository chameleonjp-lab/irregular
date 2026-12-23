// いちばん先に動く小さなプログラム。題名の曲を届けて鳴らし、その後で残りのプログラムを読む
import { snd } from './core/sound.js';

const doc = document.documentElement,
  links = document.querySelector('.title-links'),
  wait = s => new Promise(r => setTimeout(r, s * 1000)),
  EV = ['mousedown', 'pointerup', 'touchend', 'click', 'keydown'];

/** 題名の曲を鳴らす。端末が音を許すまでは、触れるたびに頼み直す */
async function play() {
  snd.open(); // 触れた時の中で開かないと、端末が音を出させてくれない
  snd.c?.resume().then(
    () => {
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
// 「その他のゲーム」と「Xにシェア」は、初めて開いた時は出さない。前に開いたことがあるか、遊んでホームに戻った時に出す
try {
  const KEY = 'irregular.opened';
  links.hidden = !['', '.v1', '.seen'].some(k => localStorage.getItem(k ? 'irregular' + k : KEY));
  localStorage.setItem(KEY, 1);
} catch {}
import('./i18n/text.js').then(t => {
  // 残りのプログラムが届くまでの間も、選ばれた言語で出す
  const box = document.querySelector('#lang');
  box.onchange ||= async () => {
    await t.setLang(box.value);
    t.applyText();
  };
  t.applyText();
}).catch(window.loading.fail);
await Promise.race([snd.title, wait(20)]); // 曲と回線を取り合わないよう、届いてから残りを読む
document.body.append(document.querySelector('#rest').content);
await import('./main.js'); // モジュールの取得・初期化失敗も起動側で捕捉する
