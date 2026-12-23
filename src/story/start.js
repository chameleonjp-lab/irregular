import { giveGun } from '../battle/gun.js';
import { anim, chk, tickWaits, go } from '../core/flow.js';
import { load, seen } from '../core/save.js';
import { setupStarts } from '../core/starts.js';
import { $, KEY, snd, fx, st } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { bossIn } from './boss.js';
import { reset } from './scene.js';
import { first, ten } from './ten.js';
import { wake } from './wake.js';
import { vid, walkKey } from '../ui/pause.js';
import { screen } from '../ui/screen.js';

// ゲーム中の自動遷移や時間停止の解除は、実験場への開始報告に含めない。
export const countStart = setupStarts(window);

export function resumeButton() {
  const q = load();
  const available = !!q && (q.stage !== 'wake' || q.loop > 1);
  const button = $('#resume');
  $('#resumeLost').hidden = available || button.hidden;
  button.hidden = !available;
  $('#resume small').textContent = available ? `${label(q.stage, q.cp)} / ${tx('mode.' + q.mode)}` : '';
  walkKey((available && q.loop > 1) || seen()); // 別タブで記録が変わった時も案内をそろえる
  return available ? q : null;
}
addEventListener('storage', e => {
  if (st.scr === 'title' && (e.key === KEY || e.key === null)) resumeButton();
});
let busy = false;
export const picking = () => busy;
/** 選んだボタンを点滅させる。ほかのボタンは暗い色にして、どれを選んだかを見せてから始める */
export async function pick(b) {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  unpick();
  b.parentElement.classList.add('picked');
  b.classList.add('pick');
  busy = true;
  const blink = b.getAnimations().find(a => a.animationName === 'pick');
  await Promise.race([blink ? blink.finished.catch(() => {}) : sleep(700), sleep(1400)]);
  busy = false;
}
function unpick() {
  for (const e of document.querySelectorAll('.picked, .pick')) e.classList.remove('picked', 'pick');
}
export function toTitle() {
  st.run++;
  unpick();
  tickWaits();
  $('#resume').hidden = $('#resumeLost').hidden = true;
  reset(2, 'title'); // もう鳴っている題名の曲は、止めない
  st.title = true;
  vid.classList.remove('on');
  vid.pause();
  snd.pause(false);
  screen('title');
  resumeButton();
  titleScene();
  snd.music('title', 0.45, 2);
}
export function titleScene() {
  st.s = 3.2;
  st.eye = 1.35;
  st.title = true;
  st.dark = 0.72;
}
export const label = (g, cp) =>
  ({
    wake: tx('from.wake'),
    first: tx('from.first'),
    ten: tx('from.ten', { n: (cp || 0) + 1 }),
    boss: tx('from.boss'),
  })[g] || tx('from.start');
export const STAGE = { wake, first, ten, boss: bossIn };
export function startAt(stage, { fromPlayer = false } = {}) {
  snd.unlock();
  go(async () => {
    if (stage === 'boss') {
      const run = st.run;
      await Promise.race([snd.rest, new Promise(r => setTimeout(r, 4000))]);
      chk(run); // 音声待ちの間に新規開始・再選択されたら、前の再開を取り消す
    }
    const lp = st.loop,
      cp = st.cp;
    reset(2);
    st.loop = lp;
    st.cp = cp;
    st.redo = (stage === 'first' && !!st.mem) || (stage === 'boss' && !!st.met);
    vid.classList.remove('on'); // 動画の上に、ゲームの表示を重ねない
    vid.pause();
    screen('play');
    if (fromPlayer) countStart(); // ボス戦の保留が取り消された場合はここに来ない
    $('#over h2').style.opacity = '';
    if (stage === 'wake') return wake();
    st.s = 10;
    fx.fade = 1;
    snd.loop('hum', 0.3, 1.5);
    snd.music('hall', 0.42, 3);
    anim(1, k => (fx.fade = 1 - k)).catch(() => {});
    giveGun();
    await STAGE[stage]();
  });
}
