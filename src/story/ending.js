// エンディング。成績の画像を見せ、共有するか、もう一度目を開けるかを選んでもらう
import { until, wait } from '../core/flow.js';
import { record, resetRecord } from '../core/record.js';
import { $, KEY, snd, st, fx } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { decode } from '../ui/glitch.js';
import { freeMouse } from '../ui/pause.js';
import { screen } from '../ui/screen.js';
import { showCard } from '../ui/share.js';
import { countStart } from './start.js';

let choice = '';
$('#again').onclick = () => (choice = 'again');
export async function ending(no) {
  choice = '';
  freeMouse();
  await wait(0.5);
  const box = $('#end');
  box.classList.remove('ready');
  screen('end');
  box.scrollTop = 0;
  decode($('#end h2'), tx('end.title'), 0.7, t => (t < 2.4 ? 0.1 : 0));
  snd.play('over', 0.8);
  snd.play('glitch', 0.6);
  snd.music('title', 0.45, 4);
  // カード生成の完了を待たずに、再プレイとホームを使えるようにする。
  showCard({ ...record(), no, mode: st.mode }).catch(console.error);
  await wait(0.5);
  box.classList.add('ready');
  $('#again').focus({ preventScroll: true });
  await until(() => choice === 'again');
  countStart();
  resetRecord();
  try {
    localStorage.removeItem(KEY);
  } catch {}
  snd.silence(0.4);
  fx.lid = 1;
  st.pitch = 0;
  screen('play');
  await wait(0.6);
}
