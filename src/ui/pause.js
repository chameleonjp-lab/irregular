import { letGo } from '../core/input.js';
import { $, KEY, snd, st, game } from '../core/state.js';
import { screen } from './screen.js';

export let locked = false;
export const freeMouse = () => {
  locked = false;
  document.exitPointerLock?.();
};
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) locked = true;
  else if (locked) {
    locked = false;
    pause();
  }
}); // Escでマウスが外れたら止める
export let before = null;
export const vid = $('#vid');
export function pause() {
  if (st.scr !== 'play' && st.scr !== 'video') return;
  before = st.scr;
  letGo();
  vid.pause();
  snd.pause(true);
  freeMouse();
  screen('pause');
}
export function unpause() {
  if (st.scr !== 'pause') return;
  screen(before);
  snd.pause(false);
  if (before === 'video') vid.play().catch(() => {});
  game.last = performance.now();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (st.scr === 'play' || st.scr === 'video') pause();
    else {
      snd.pause(true);
    }
  } else if (st.scr !== 'pause') {
    snd.pause(false);
    game.last = performance.now();
  }
});
$('#menu').onclick = pause;
$('#back').onclick = () => {
  snd.unlock();
  unpause();
};
$('#vol').oninput = e => {
  snd.setVol(e.target.value / 100);
  keep();
};
$('#sens').oninput = e => {
  st.sens = e.target.value / 100;
  keep();
};
$('#calm').onchange = e => {
  st.calm = e.target.checked;
  keep();
};
export const keep = () => {
  try {
    localStorage.setItem(KEY + '.set', JSON.stringify({ vol: $('#vol').value, sens: $('#sens').value, calm: st.calm }));
  } catch {}
};
try {
  const q = JSON.parse(localStorage.getItem(KEY + '.set'));
  if (q) {
    $('#vol').value = q.vol;
    $('#sens').value = q.sens;
    st.calm = q.calm;
  }
} catch {}
snd.vol = $('#vol').value / 100;
st.sens = $('#sens').value / 100;
$('#calm').checked = st.calm;
