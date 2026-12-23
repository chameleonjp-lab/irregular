import { clamp, lerp, rnd } from '../actors/math.js';
import { wait, until, anim, go } from '../core/flow.js';
import { count, record } from '../core/record.js';
import { helped, save, hard } from '../core/save.js';
import { $, sin, min, max, w, snd, fx, st, game } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { killLine, quip, talking } from '../story/quips.js';
import { SAVES } from '../config.js';
import { label } from '../story/start.js';
import { capOff, hint } from '../ui/caption.js';
import { noise, noiseAt } from '../ui/crash.js';
import { showDead } from '../ui/share.js';
import { hearts, wound } from '../ui/hud.js';
import { freeMouse } from '../ui/pause.js';
import { screen, on } from '../ui/screen.js';

export function heal(n) {
  if (st.hp <= 0 || st.hp >= 3) return;
  st.hp = min(3, st.hp + n);
  snd.play('hearton', 0.7);
  hearts('on');
}
export function killed(m) {
  st.kills++;
  killLine();
  if (!st.count) return;
  $('#mCount').textContent = `${min(10, st.kills)} / 10`;
  if (SAVES.includes(st.kills)) {
    st.cp = st.kills;
    save('ten');
    const r = st.run;
    wait(0.7, r)
      .then(() => {
        heal(3);
        return until(() => !talking(), r); // 台詞を読んでいる間は、知らせを重ねない
      })
      .then(() => {
        on('#save');
        snd.play('save', 0.7);
        quip.next = max(quip.next, st.t + 2.6);
        return wait(2.4, r);
      })
      .then(
        () => on('#save', false),
        () => on('#save', false),
      );
  }
}
export function damage(n = 1, px = 0, mark = '', flip = false) {
  if (st.hp <= 0 || st.safe || st.inv > 0) return;
  st.hp -= 1;
  count('hurt');
  st.inv = 1.4;
  st.ev.hurt = st.t;
  fx.hurt = 1;
  fx.glitch = max(fx.glitch, 0.35);
  snd.play('hurt', 1);
  snd.play('heartoff', 0.6);
  hearts('off');
  const d = mark === 'claw' ? (flip ? -1 : 1) : rnd(-1, 1),
    k = st.calm ? 0.25 : 1;
  if (!st.calm) st.shake = 1.1;
  st.kx = d * 0.34 * k;
  st.ky = (mark === 'blow' ? -0.36 : mark === 'bite' ? 0.16 : 0.1) * k;
  st.kr = d * 0.2 * k;
  if (mark === 'blow') st.duck = 0.34 * k;
  wound(mark, flip);
  if (st.hp <= 0) die();
}
const still = () => st.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
/** 倒れた画面の後ろで、エラーがゆっくり増減する */
export const deadNoise = () => noise(st.t, 0.42 + 0.12 * sin(st.t * 0.9), still());
export function die() {
  const stage = st.stage;
  count('deaths');
  if (stage === 'boss') {
    helped();
  }
  if (st.loop === 2 && !st.torn) {
    st.torn = 1; // 1000回目は、続けるとボスの声が壊れ始める
    if (/^(first|ten|boss)$/.test(stage)) save(stage);
  }
  go(async () => {
    st.canFire = st.canMove = st.canLook = false;
    snd.play('off', 0.6);
    const y0 = st.eye,
      sink = $('#sink');
    st.gun = false;
    capOff();
    // ふちからエラーが押し寄せて、のみこまれる
    noiseAt('#sink', 'ui.dead');
    sink.style.setProperty('--r', '120%');
    on('#sink');
    snd.play('glitch', 0.9, { rate: 0.8 });
    let beat = 0;
    await anim(1.9, k => {
      const f = min(1, k * 1.7);
      st.eye = lerp(y0, 0.28, f * f);
      st.roll = f * 1.1;
      fx.mono = f * 0.6;
      fx.glitch = still() ? 0.12 : 0.25 + 0.6 * k;
      fx.fade = max(0, k - 0.6) * 1.9;
      sink.style.setProperty('--r', `${120 - 155 * k * k}%`);
      noise(st.t, 0.15 + 0.85 * k, still());
      if (k > 0.3 + beat * 0.3 && beat < 2) snd.play(beat++ ? 'warp' : 'glitch', 0.7, { rate: 0.7 });
    });
    // のみこまれた後も、続きの画面へ行く前に2秒、壊れ続ける画面を見せる
    let late = 0;
    await anim(2, k => {
      noise(st.t, 1, still());
      if (k > 0.45 && !late++) snd.play('glitch', 0.6, { rate: 0.6 });
    });
    snd.silence(0.5);
    game.bmusic = false;
    freeMouse();
    $('#retry small').textContent = label(stage, st.cp);
    showDead({ ...record(), mode: st.mode }).catch(console.error);
    screen('dead');
    st.stage = stage;
  });
}
export const G = {
  damage,
  snd,
  caught() {
    snd.play('hurt', 0.5, { rate: 1.3 });
    snd.play('gasp', 0.8);
    if (!st.calm) st.shake = 0.7;
    if (st.kills < 3) hint(tx(hard() ? 'hint.grab2' : 'hint.grab'));
    st.freeAt = st.t + 1.1;
  },
  held(m, dt) {
    if (st.spin || st.force || !st.canLook) return;
    const c = w.cam.position,
      h = m.head,
      dx = h.x - c.x,
      dz = h.z - c.z,
      k = min(1, dt * 5);
    st.yaw = lerp(st.yaw, clamp(Math.atan2(-dx, -dz), -0.5, 0.5) + sin(st.t * 9) * 0.1, k);
    st.pitch = lerp(
      st.pitch,
      clamp(Math.atan2(h.y - c.y, Math.hypot(dx, dz)), -0.6, 0.4) + sin(st.t * 7) * 0.07 - 0.05,
      k,
    );
    if (!st.calm) st.shake = max(st.shake, 0.32);
  },
  /** 明かりをすべて消す。呼び続けている間だけ暗い */
  black() {
    st.black = 1;
    st.blackAt = st.t;
  },
  bleed(p, n) {
    game.bits.add(p, n, [0x3a0505, 0x240303], { v: 0.25, s: 0.02, r: 0.03, life: 1.1 });
  },
  thud() {
    snd.play('burst', 0.6, { rate: 1.3 });
    if (!st.calm) st.shake = 0.5;
  },
};
