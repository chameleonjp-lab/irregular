// 起動。ここから各ファイルを読み込む
import './core/input.js';
import './ui/pause.js';
import './ui/touch.js';
import { Arms } from './actors/arms.js';
import { Bits } from './actors/bits.js';
import { Boss } from './actors/boss.js';
import { Mob } from './actors/mob.js';
import { damage } from './battle/damage.js';
import { ray } from './battle/gun.js';
import { go, rescue } from './core/flow.js';
import { look, keys, cv } from './core/input.js';
import { tick, frame, size } from './core/loop.js';
import { Blood } from './render/blood.js';
import { readRecord, resetRecord } from './core/record.js';
import { $, KEY, w, snd, st, game } from './core/state.js';
import { tx, applyText, langReady, setLang } from './i18n/text.js';
import { wakeSrc, opening, logout } from './story/opening.js';
import { countStart, pick, picking, resumeButton, toTitle, STAGE, startAt } from './story/start.js';
import { heal } from './ui/glitch.js';
import { coreUI } from './ui/hud.js';
import { vid, pause } from './ui/pause.js';
import { screen } from './ui/screen.js';

const STARTS = () => document.querySelectorAll('.starts [data-mode]');
applyText();
rescue.fn = toTitle;
$('#lang').onchange = async e => {
  // 選ぶ欄に印が残ると、遊んでいる間のキー操作で言語が変わる。画面の位置も、端末の一覧でずれることがある
  e.target.blur();
  scrollTo(0, 0);
  await setLang(e.target.value);
  heal();
  applyText();
  coreUI();
  if (st.scr === 'title') resumeButton();
};
/** 選んだ難易度で、初めから始める */
const begin = async b => {
  if (picking()) return;
  snd.unlock();
  vid.src = wakeSrc();
  vid.play().catch(() => {});
  await Promise.all([langReady(), pick(b)]); // 言語を変えた直後でも、前の言語のまま始めない
  if (st.scr !== 'title') return;
  // 動画の途中で中断しても、以前の進行と新しい成績が混ざらないようにする。
  try {
    localStorage.removeItem(KEY);
  } catch {}
  resetRecord();
  st.mode = b.dataset.mode;
  $('#resume').hidden = $('#resumeLost').hidden = true;
  go(() => {
    $('.title-links').hidden = false; // 次にホームへ戻った時から出す
    countStart();
    return opening();
  });
};
for (const b of STARTS()) b.onclick = () => begin(b);
$('#resume').onclick = async () => {
  if (picking() || !resumeButton()) return;
  snd.unlock();
  await Promise.all([langReady(), pick($('#resume'))]);
  if (st.scr !== 'title') return;
  const q = resumeButton();
  if (!q) return;
  readRecord();
  st.loop = q.loop;
  st.mode = q.mode;
  st.cp = q.cp;
  st.met = q.met;
  st.lost = q.lost;
  st.cores = q.cores;
  st.mem = q.mem;
  st.torn = q.torn;
  st.said = q.said;
  startAt(q.stage, { fromPlayer: true });
};
$('#cont').onclick = () => {
  if (st.scr !== 'over' || !$('#over').classList.contains('ready')) return;
  st.loop = 3;
  startAt('wake', { fromPlayer: true });
};
$('#retry').onclick = () => {
  if (st.scr === 'dead') startAt(STAGE[st.stage] ? st.stage : 'wake', { fromPlayer: true });
};
for (const n of [1, 2, 3, 4]) $('#toTitle' + n).onclick = toTitle;
cv.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  pause();
});
cv.addEventListener('webglcontextrestored', () => location.reload()); // 描画が止まったら読み直す（進み具合は残る）
/** 題名の曲が鳴り始めるまで待つ。触れるまで音を止める端末では、待たずに通す（「開始」も含めて、最初に触れた時に鳴る）。
 *  音を許されているのに鳴らない時も、閉じ込めないよう5秒で通す */
async function sounding() {
  const ready = performance.now();
  while (!snd.heard('title') && snd.vol > 0 && snd.buf.title) {
    const t = window.loading.touched || (snd.c?.state === 'running' && ready);
    if (!t) break;
    if (performance.now() - Math.max(t, ready) > 5000) break;
    await new Promise(r => setTimeout(r, 60));
  }
}
size();
requestAnimationFrame(frame);
(async () => {
  const p = $('#load'),
    wait = s => new Promise(r => setTimeout(r, s * 1000));
  try {
    await Promise.race([snd.early, wait(20)]); // 絵より先に、始まりで使う音を全部届ける
    await w.load();
    game.arms = new Arms(w);
    game.bits = new Bits(w);
    game.gore = new Bits(w, 360, true);
    game.blood = new Blood(w);
    size();
    for (const n of ['worker', 'crawler', 'riser']) {
      const m = new Mob(w, { worker: 'walk', crawler: 'drop', riser: 'rise' }[n], 0, -9);
      m.g.visible = true;
      game.mobs.push(m);
    }
    const loop = st.loop;
    st.loop = 2;
    const bloody = new Boss(w); // 1000回目の、血にまみれた姿
    st.loop = loop;
    game.boss = new Boss(w);
    game.boss.g.position.z = -8;
    game.arms.show(true, true);
    game.arms.pick.visible = true;
    w.place(2);
    w.setLights(() => 1);
    game.blood.hall(8, true, 0); // 初めて出る時に止まらないよう、先に準備しておく
    w.r.compile(w.scene, w.cam);
    w.render();
    // 材質は捨てずに持っておく。捨てると準備した分も消えて、本番で画面が止まる
    bloody.aura.remove();
    w.scene.remove(bloody.g, bloody.blob);
    game.ready = true;
    toTitle();
    window.loading?.end();
    p.classList.add('wait');
    await sounding();
    p.hidden = true;
    for (const b of [...STARTS(), $('#resume')]) b.disabled = false;
  } catch (e) {
    window.loading.fail(e);
  }
})();
window.__irregular = {
  st,
  w,
  snd,
  get mobs() {
    return game.mobs;
  },
  get boss() {
    return game.boss;
  },
  get arms() {
    return game.arms;
  },
  startAt,
  escape: () => (screen('play'), go(logout)), // 検査用: 脱出した所から始める
  tick,
  damage,
  ray,
  look,
  keys,
  get orbs() {
    return game.orbs;
  },
};
