// いちばん先に動く小さなプログラム。絵の準備を待たずに、最初に触れた時から題名の曲を鳴らす
import { snd } from './core/sound.js';

const doc = document.documentElement;
async function firstTouch() {
  snd.open(); // 触れた時の中で開かないと、端末が音を出させてくれない
  document.querySelector('#tap')?.remove();
  await snd.get('title');
  if (doc.dataset.screen === 'title') snd.music('title', 0.45, 1);
}
for (const e of ['pointerup', 'keydown']) addEventListener(e, firstTouch, { once: true });
snd.prefetch();
