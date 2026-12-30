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
/** 撃っている指（「撃つ」のボタン）か、マウスの左ボタン */
export let press = null;
/** 画面をなぞって見回している指。撃つことはない */
let drag = null;
const mouseDuringTouch = e => e.pointerType === 'mouse' && (drag || (press && !press.mouse));
// 画面が回転したり、ブラウザのバーで表示領域が変わった時は、新しい座標から測り直す。
function position(p, e) {
  p.x = e.clientX;
  p.y = e.clientY;
  p.width = innerWidth;
  p.height = innerHeight;
  return p;
}
/** 短く押しただけでも、1発は撃つ。押した時に撃てた場合だけ、次のコマまで覚えておく */
export const tapped = () => st.t < (st.tapT || 0);
cv.addEventListener('pointerdown', e => {
  if (st.scr !== 'play' || (e.pointerType === 'mouse' && e.button !== 0)) return;
  e.preventDefault();
  if (mouseDuringTouch(e)) return;
  st.touch = e.pointerType !== 'mouse';
  pickup();
  if (e.pointerType === 'mouse') {
    if (document.pointerLockElement !== cv) {
      try {
        cv.requestPointerLock?.()?.catch?.(() => {});
      } catch {}
    }
    pull({ id: e.pointerId, mouse: true });
    return;
  }
  if (drag) return;
  try {
    cv.setPointerCapture(e.pointerId);
  } catch {}
  drag = position({ id: e.pointerId }, e);
});
function pull(p) {
  press = p;
  st.tapT = st.ready ? st.t + 0.25 : 0;
}
const fireB = $('#fire');
fireB.addEventListener('pointerdown', e => {
  e.preventDefault();
  e.stopPropagation();
  if (press || e.button !== 0 || st.scr !== 'play' || mouseDuringTouch(e)) return;
  st.touch = e.pointerType !== 'mouse';
  try {
    fireB.setPointerCapture(e.pointerId);
  } catch {}
  pull(position({ id: e.pointerId }, e));
  fireB.classList.add('held');
});
// 見回している指が残っている時は click が届かないので、押した時に受ける
$('#ammo').addEventListener('pointerdown', e => {
  e.preventDefault();
  e.stopPropagation();
  if (e.button === 0 && st.scr === 'play') reload();
});
$('#ammo').addEventListener('click', e => e.detail === 0 && st.scr === 'play' && reload());
addEventListener('pointermove', e => {
  if (st.scr !== 'play') return;
  if (e.pointerType === 'mouse') {
    if (st.touch) return; // マウスへの切り替えはゲーム画面をクリックした時だけ
    const k = 0.0021 * st.sens;
    look.x += e.movementX * k;
    look.y += e.movementY * k;
    return;
  }
  // 見回す指を優先する。「撃つ」の指も位置だけは追い、1本に戻った瞬間に飛ばないようにする。
  const p = [drag, press].find(p => p?.id === e.pointerId);
  if (!p || p.mouse) return;
  const dx = e.clientX - p.x,
    dy = e.clientY - p.y,
    resized = p.width !== innerWidth || p.height !== innerHeight;
  position(p, e);
  if (p !== (drag || press)) return;
  if (resized) return look.set(0, 0);
  const k = (press ? 0.004 : 0.0052) * st.sens * (390 / clamp(min(innerWidth, innerHeight), 330, 520));
  look.x += dx * k;
  look.y += dy * k;
});
export const release = e => {
  // OS が操作を取り消したら、まだ描画に使っていない分も破棄する。正常に離した時は最後の移動を残す。
  if (e && e.type !== 'pointerup' && (drag || press)?.id === e.pointerId) look.set(0, 0);
  if (press && (!e || press.id === e.pointerId)) {
    // 正常な pointerup の後にも lostpointercapture が来る。まだ押している指だけ取り消す。
    if (e?.type !== 'pointerup') st.tapT = 0;
    press = null;
    fireB.classList.remove('held');
  }
  if (drag && (!e || drag.id === e.pointerId)) drag = null;
};
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(n, release, true);
export const goB = $('#go');
let goDown = 0,
  goPointer = null;
goB.addEventListener('pointerdown', e => {
  e.preventDefault();
  e.stopPropagation();
  if (goPointer !== null || e.button !== 0 || st.scr !== 'play') return;
  if (game.pass) return game.pass();
  goPointer = e.pointerId;
  try {
    goB.setPointerCapture(e.pointerId);
  } catch {}
  st.auto = st.auto ? null : false;
  goDown = performance.now();
  goB.classList.add('held');
  keys.add('go');
});
const goUp = e => {
  if (goPointer !== e.pointerId) return;
  goPointer = null;
  keys.delete('go');
  goB.classList.remove('held');
  st.auto = e.type === 'pointerup' && e.composedPath().includes(goB) && performance.now() - goDown < 230 && st.auto !== null;
  goB.classList.toggle('lock', st.auto);
};
// ポインターを捕まえられず、別の場所で指を離した時にも止める。
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(n, goUp, true);
goB.addEventListener('click', e => {
  if (e.detail === 0 && st.scr === 'play') {
    if (game.pass) return game.pass();
    st.auto = !st.auto;
    goB.classList.toggle('lock', st.auto);
  }
});
addEventListener('keydown', e => {
  if (e.repeat) return;
  // 左右の選択ボタンにフォーカスがある時は、決定キーをスキップや移動に使わない。
  if (st.scr === 'play' && /^(Enter|NumpadEnter|Space)$/.test(e.code) && e.target.closest?.('#side.on button')) return;
  if (st.scr === 'play') {
    keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyE' || e.code === 'Space') pickup();
    if (e.code === 'KeyR') reload();
    if (game.pass && /^(Space|KeyW|ArrowUp)$/.test(e.code)) game.pass();
  }
  if (/Enter$/.test(e.code) && 'skip' in document.documentElement.dataset && st.scr !== 'pause') {
    e.preventDefault();
    $('#skip').click();
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (st.scr === 'pause') unpause();
    else pause(); // play / video のみ
  }
});
addEventListener('keyup', e => keys.delete(e.code), true);
export const letGo = () => {
  release();
  st.tapT = 0;
  keys.clear();
  goPointer = null;
  goB.classList.remove('held', 'lock');
  st.auto = false;
  look.set(0, 0);
};
addEventListener('blur', letGo);
addEventListener('pagehide', letGo);
// 回転で指の座標系が変わる。短押しで設定した自動前進は維持する。
function cancelPointers() {
  release();
  if (goPointer !== null) goUp({ pointerId: goPointer, type: 'pointercancel' });
  look.set(0, 0);
}
addEventListener('orientationchange', cancelPointers);
window.screen?.orientation?.addEventListener?.('change', cancelPointers);
