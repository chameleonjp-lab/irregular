import { calmDown } from './dread.js';
import { hush } from './quips.js';
import { decals } from '../battle/gun.js';
import { Stop, chk, until } from '../core/flow.js';
import { letGo } from '../core/input.js';
import { seen } from '../core/save.js';
import { $, doc, EYE, MAG, REST, w, snd, fx, st, game } from '../core/state.js';
import { setU } from '../render/world.js';
import { capP, cap, hint, capOff } from '../ui/caption.js';
import { clearNoise } from '../ui/crash.js';
import { freeMouse, vid } from '../ui/pause.js';
import { screen, on } from '../ui/screen.js';

export function reset(s, keep) {
  calmDown();
  game.voice = false;
  game.pass = null;
  st.goAt = 0;
  st.noGo = false;
  st.title = false;
  for (const m of game.mobs) if (!m.gone) m.remove();
  game.mobs = [];
  if (game.boss) {
    game.boss.remove();
    game.boss = null;
  }
  for (const o of game.orbs) {
    w.scene.remove(o.m);
    o.m.material.dispose(); // 弾の形状は全弾で共用
  }
  game.orbs = [];
  for (const d of decals) {
    w.scene.remove(d);
    d.geometry.dispose();
    d.material.dispose(); // 共用の弾痕テクスチャは再利用
  }
  decals.length = 0;
  for (const k in fx) fx[k] = 0;
  snd.silence(0.1, keep);
  on('#sink', false);
  clearNoise();
  capOff();
  hush();
  game.bmusic = false;
  letGo();
  document.documentElement.classList.remove('memory', 'maul');
  game.arms.hold.visible = true;
  on('#pips', false);
  $('#wound').className = '';
  Object.assign(st, {
    s,
    yaw: 0,
    kx: 0,
    ky: 0,
    kr: 0,
    ev: {},
    heads: 0,
    shots: 0,
    fireT: 0,
    hereAt: 0,
    foeAt: -9,
    ready: false,
    duck: 0,
    freeAt: 0,
    pitch: 0,
    roll: 0,
    eye: EYE,
    hp: 3,
    inv: 0,
    maul: 0,
    spin: null,
    ammo: MAG,
    reload: 0,
    gun: false,
    canMove: false,
    canLook: false,
    canFire: false,
    move: 0,
    pace: 0.72,
    auto: false,
    force: 0,
    forced: 0,
    bug: false,
    downed: false,
    turns: 0,
    noTurn: 0,
    noAt: -9,
    out: false,
    kills: 0,
    count: false,
    wall: 0,
    red: 0,
    dark: 0,
    fight: null,
    pickOk: false,
    armed: false, // 銃が床に落ちた後か。1000回目の「進む」は、ここから出す
    picked: false,
    safe: false,
    lock: false, // 解説の間、引き金を止めている
    eras: false,
    body: 0,
    shake: 0,
  });
  game.near = false;
  game.arms.see = 0;
  game.arms.show(false, false);
  game.arms.pick.visible = false;
  setU(game.arms.root, 'uDis', 0);
  setU(game.arms.root, 'uGame', REST);
  on('#mission', false);
  on('#toast', false);
  on('#cores', false);
  $('#cores').innerHTML = '';
  hint('');
  capP.classList.remove('on');
  $('#over').classList.remove('ready');
  $('#cap').style.display = '';
  scene++;
  delete doc.dataset.skip;
  w.muzzle.intensity = 0;
}
let skipF = false,
  scene = 0;
/** いまの場面を飛ばせるようにする。右上に「スキップ」が出る。戻り値を呼ぶと消える（次の場面が始まっていたら何もしない） */
function skippable() {
  const n = ++scene;
  skipF = false;
  doc.dataset.skip = '';
  return () => {
    if (n !== scene) return;
    delete doc.dataset.skip;
    game.pass = null;
  };
}
const skip = () => {
  if ('skip' in doc.dataset && st.scr !== 'pause') ((skipF = true), (game.skipAt = performance.now()));
};
// 見回している指が残っている時は click が届かないので、押した時に受ける
$('#skip').addEventListener('pointerdown', e => {
  e.preventDefault();
  e.stopPropagation();
  if (e.button === 0) skip();
});
$('#skip').addEventListener('click', e => e.detail === 0 && skip()); // キーボードの Enter もここへ来る（core/input.js）
/** 会話や解説の場面。初めてでも、右上の「スキップ」で終わりまで飛ばせる。
 *  end: 飛ばした時に、見終えた時と同じ状態へそろえる */
export async function passable(body, end) {
  const off = skippable();
  let done = false,
    err = null;
  // 1000回目は、銃が床に落ちた後なら、いつも出ている「進む」でも送れる
  if (st.loop === 2 && st.armed && !st.noGo && seen()) game.pass = () => (skipF = true);
  body().then(
    () => (done = true),
    e => {
      if (!(e instanceof Stop)) err = e;
    },
  );
  try {
    await until(() => done || skipF || err);
  } finally {
    off();
  }
  if (err) throw err;
  if (done) return;
  const id = ++st.run; // 場面の続きを止める
  snd.cut(0.15);
  await until(() => true); // 止めた場面の後始末が済むのを待つ
  chk(id);
  capOff();
  end?.();
}
export async function film(src, sound, len, caps) {
  // 寝室の映像。再生できない端末でも、時間が来れば先へ進む
  screen('video');
  const off = skippable();
  freeMouse();
  vid.muted = true;
  if (!vid.src.endsWith(src)) vid.src = src;
  try {
    vid.currentTime = 0;
  } catch {}
  vid.classList.add('on');
  vid.play().catch(() => {});
  let h = snd.play(sound, 0.9, { key: 1 }),
    i = 0,
    synced = st.t;
  const a = st.t;
  await until(() => {
    const d = vid.duration,
      L = d > 1 && d < 120 ? d - 0.1 : len,
      t = vid.readyState > 1 && vid.currentTime > 0 ? vid.currentTime : st.t - a;
    while (i < caps.length && t >= caps[i][0]) {
      cap(...caps[i].slice(1));
      i++;
    }
    // 音が止まって戻った時などに、映像とずれた音を合わせ直す
    if (h && vid.currentTime > 0.5 && !snd.lost && st.t - synced > 1.5 && Math.abs(snd.pos(h) - t) > 0.5) {
      synced = st.t;
      h.stop(0.1);
      h = t < h.dur - 0.5 ? snd.play(sound, 0.9, { key: 1, at: t }) : null;
    }
    return skipF || vid.ended || st.t - a > L + 4 || t >= L;
  }).finally(off);
  if (skipF) h?.stop(0.2);
  capP.classList.remove('on');
  vid.pause();
}
