import { letGo } from '../core/input.js';
import { dragged } from '../core/save.js';
import { $, KEY, doc, snd, st, game } from '../core/state.js';
import { on, screen } from './screen.js';

// PC の操作の案内。ホームにある物を、一時停止の画面にも写す
$('#pause').append($('#title .keys').cloneNode(true));
/** 「進む」の案内は、自分で歩ける時だけ見せる（999回目は、足が勝手に進む） */
export const walkKey = v => document.querySelectorAll('.keys .go').forEach(e => (e.hidden = !v));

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
  walkKey(!dragged());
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
// 「スキップ」を続けて押した時に、その場所へ上がってきた一時停止を押してしまわないようにする
const pauseFromMenu = () => performance.now() - (game.skipAt || -999) > 700 && pause();
$('#menu').onclick = pauseFromMenu;
// もう1本の指で見回している間は、2本目のタッチに click が届かない。
$('#menu').addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' && !e.isPrimary) {
    e.preventDefault();
    pauseFromMenu();
  }
});
$('#back').onclick = () => {
  snd.unlock();
  unpause();
};
// 音が出ない時の、手での直し方。音の出口を作り直し、少しだけ鳴らして確かめてもらう
let test = 0;
$('#fix').onclick = () => {
  snd.held = false;
  snd.rebuild();
  snd.play('hearton', 1, { key: 1 });
  clearTimeout(test);
  test = setTimeout(() => st.scr === 'pause' && snd.pause(true), 1600);
};
snd.onlost = v => on('#mute', v);
snd.watch();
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
/** 「撃つ」を置く側。「進む」は反対側へ移る（置き方は style.css の data-fire） */
export const setSide = v => {
  st.side = v;
  doc.dataset.fire = v;
  $('#left').checked = v === 'left';
};
$('#left').onchange = e => {
  setSide(e.target.checked ? 'left' : 'right');
  keep();
};
export const keep = () => {
  try {
    localStorage.setItem(KEY + '.set', JSON.stringify({ vol: $('#vol').value, sens: $('#sens').value, calm: st.calm, side: st.side }));
  } catch {}
};
try {
  const q = JSON.parse(localStorage.getItem(KEY + '.set'));
  if (q) {
    $('#vol').value = q.vol;
    $('#sens').value = q.sens;
    st.calm = q.calm;
    if (['left', 'right'].includes(q.side)) setSide(q.side);
  }
} catch {}
snd.vol = $('#vol').value / 100;
st.sens = $('#sens').value / 100;
$('#calm').checked = st.calm;
