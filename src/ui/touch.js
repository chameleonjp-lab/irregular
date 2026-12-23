// 端末が持っている操作を止める: 長押しの虫めがね・選択・メニュー、ダブルタップや2本指の拡大、画像やリンクの引きずり。
// ゲームの長押し（撃つ・進む）は、別に pointer の知らせで受けているので、ここで止めても効く
const stop = e => e.cancelable && e.preventDefault(),
  opt = { passive: false, capture: true };
for (const n of ['contextmenu', 'selectstart', 'dragstart', 'dblclick', 'gesturestart', 'gesturechange', 'gestureend'])
  document.addEventListener(n, stop, opt);
const USE = 'button, a, input, select, label'; // 押して使う物。止めると押せなくなる
document.addEventListener(
  'touchstart',
  e => {
    const t = e.target.closest ? e.target : e.target.parentElement;
    if (t?.closest(USE)) return;
    if (e.touches.length > 1 || !t?.closest('.screen')) stop(e); // 縦に送れる画面だけは、1本指の動きを残す
  },
  opt,
);
document.addEventListener('touchmove', e => e.touches.length > 1 && stop(e), opt);
