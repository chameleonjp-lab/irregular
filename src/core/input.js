import * as THREE from 'three';
import { clamp } from '../actors/math.js';
import { pickup, reload } from '../battle/gun.js';
import { $, min, st, game } from './state.js';
import { pause, unpause } from '../ui/pause.js';

export const ptr = new Map(),
  look = new THREE.Vector2(),
  frameLook = new THREE.Vector2(),
  keys = new Set(),
  cv = $('#gl');
export let press = null;
cv.addEventListener('pointerdown', e => {
  if (st.scr !== 'play') return;
  e.preventDefault();
  st.touch = e.pointerType !== 'mouse';
  pickup();
  if (e.pointerType === 'mouse') {
    if (document.pointerLockElement !== cv) {
      try {
        cv.requestPointerLock?.()?.catch?.(() => {});
      } catch {}
    }
    press = { id: e.pointerId, mouse: true, on: true, t: st.t };
    return;
  }
  if (press) return;
  try {
    cv.setPointerCapture(e.pointerId);
  } catch {}
  press = { id: e.pointerId, x: e.clientX, y: e.clientY, still: st.t, ax: e.clientX, ay: e.clientY, on: false };
});
addEventListener('pointermove', e => {
  if (st.scr !== 'play') return;
  if (e.pointerType === 'mouse') {
    const k = 0.0021 * st.sens;
    look.x += e.movementX * k;
    look.y += e.movementY * k;
    return;
  }
  if (!press || press.id !== e.pointerId) return;
  const k = (press.on ? 0.0034 : 0.0052) * st.sens * (390 / clamp(min(innerWidth, innerHeight), 330, 520));
  look.x += (e.clientX - press.x) * k;
  look.y += (e.clientY - press.y) * k;
  press.x = e.clientX;
  press.y = e.clientY;
  if (Math.hypot(e.clientX - press.ax, e.clientY - press.ay) > 7) {
    press.ax = e.clientX;
    press.ay = e.clientY;
    press.still = st.t;
  }
});
export const release = e => {
  if (press && (!e || press.id === e.pointerId)) press = null;
};
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(n, release);
export const goB = $('#go');
export let goDown = 0;
goB.addEventListener('pointerdown', e => {
  e.preventDefault();
  e.stopPropagation();
  if (game.pass) return game.pass();
  try {
    goB.setPointerCapture(e.pointerId);
  } catch {}
  st.auto = st.auto ? null : false;
  goDown = performance.now();
  goB.classList.add('held');
  keys.add('go');
});
export const goUp = () => {
  if (!keys.delete('go')) return;
  goB.classList.remove('held');
  if (performance.now() - goDown < 230 && st.auto !== null) st.auto = true;
  else st.auto = false;
  goB.classList.toggle('lock', !!st.auto);
};
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) goB.addEventListener(n, goUp);
goB.addEventListener('click', e => {
  if (e.detail === 0) {
    if (game.pass) return game.pass();
    st.auto = !st.auto;
    goB.classList.toggle('lock', st.auto);
  }
});
addEventListener('keydown', e => {
  if (e.repeat) return;
  keys.add(e.code);
  if (st.scr === 'play') {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyE') pickup();
    if (e.code === 'KeyR') reload();
    if (game.pass && (e.code === 'KeyW' || e.code === 'ArrowUp')) game.pass();
  }
  if (e.code === 'Escape' || e.code === 'KeyP') st.scr === 'pause' ? unpause() : st.scr === 'play' && pause();
});
addEventListener('keyup', e => keys.delete(e.code));
export const letGo = () => {
  press = null;
  keys.clear();
  goB.classList.remove('held', 'lock');
  st.auto = false;
  look.set(0, 0);
};
addEventListener('blur', letGo);
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => {
  if (st.scr === 'play') e.preventDefault();
});
