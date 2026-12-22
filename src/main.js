// 起動。ここから各ファイルを読み込む
import './core/input.js';
import './ui/pause.js';
import { Arms } from './actors/arms.js';
import { Bits } from './actors/bits.js';
import { Boss } from './actors/boss.js';
import { Mob } from './actors/mob.js';
import { damage } from './battle/damage.js';
import { ray } from './battle/gun.js';
import { go } from './core/flow.js';
import { look, keys, cv } from './core/input.js';
import { tick, frame, size } from './core/loop.js';
import { load } from './core/save.js';
import { $, w, snd, st, game } from './core/state.js';
import { tx, applyText, setLang } from './i18n/text.js';
import { wakeSrc, opening } from './story/opening.js';
import { resumeButton, toTitle, STAGE, startAt } from './story/start.js';
import { coreUI } from './ui/hud.js';
import { vid, pause } from './ui/pause.js';

applyText();
$('#lang').onchange = async e => {
  await setLang(e.target.value);
  applyText();
  coreUI();
  if (st.scr === 'title') resumeButton();
};
$('#start').onclick = () => {
  snd.unlock();
  vid.src = wakeSrc();
  vid.play().catch(() => {});
  go(opening);
};
$('#resume').onclick = () => {
  const q = load();
  if (!q) return;
  st.loop = q.loop;
  st.cp = q.cp || 0;
  st.met = q.met;
  st.mem = q.mem;
  st.said = q.said || {};
  startAt(q.stage === 'escape' ? 'ten' : STAGE[q.stage] ? q.stage : 'wake');
};
$('#cont').onclick = () => {
  st.loop = 2;
  startAt('wake');
};
$('#retry').onclick = () => startAt(STAGE[st.stage] ? st.stage : 'wake');
$('#toTitle1').onclick = $('#toTitle2').onclick = toTitle;
cv.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  pause();
});
cv.addEventListener('webglcontextrestored', () => location.reload()); // 描画が止まったら読み直す（進み具合は残る）
size();
requestAnimationFrame(frame);
(async () => {
  const p = $('#load'),
    s = p.querySelector('span'),
    sp = snd.prefetch();
  try {
    await w.load(k => (s.textContent = Math.round(k * 95)));
    await Promise.race([sp, new Promise(r => setTimeout(r, 12000))]);
    game.arms = new Arms(w);
    game.bits = new Bits(w);
    size();
    for (const n of ['worker', 'crawler', 'riser']) {
      const m = new Mob(w, { worker: 'walk', crawler: 'drop', riser: 'rise' }[n], 0, -9);
      m.g.visible = true;
      game.mobs.push(m);
    }
    game.boss = new Boss(w);
    game.boss.g.position.z = -8;
    game.arms.show(true, true);
    game.arms.pick.visible = true;
    w.place(2);
    w.setLights(() => 1);
    w.r.compile(w.scene, w.cam);
    w.render();
    game.ready = true;
    toTitle();
    p.hidden = true;
    $('#start').disabled = false;
  } catch (e) {
    console.error(e);
    p.textContent = tx('ui.failed');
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
  tick,
  damage,
  ray,
  look,
  keys,
  get orbs() {
    return game.orbs;
  },
};
