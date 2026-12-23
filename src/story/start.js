import { giveGun } from '../battle/gun.js';
import { anim, tickWaits, go } from '../core/flow.js';
import { load } from '../core/save.js';
import { $, snd, fx, st } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { bossIn } from './boss.js';
import { reset } from './scene.js';
import { first, ten } from './ten.js';
import { wake } from './wake.js';
import { vid } from '../ui/pause.js';
import { screen } from '../ui/screen.js';

export function resumeButton() {
  const q = load();
  $('#resume').hidden = !(q && (q.stage !== 'wake' || q.loop > 1));
  if (q) $('#resume small').textContent = label(q.stage === 'escape' ? 'ten' : q.stage, q.cp);
}
export function toTitle() {
  st.run++;
  tickWaits();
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
export function startAt(stage) {
  snd.unlock();
  go(async () => {
    if (stage === 'boss') await Promise.race([snd.rest, new Promise(r => setTimeout(r, 4000))]); // 声と曲を待つ
    const lp = st.loop,
      cp = st.cp;
    reset(2);
    st.loop = lp;
    st.cp = cp;
    st.redo = (stage === 'first' && !!st.mem) || (stage === 'boss' && !!st.met);
    screen('play');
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
