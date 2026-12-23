import { clamp, lerp, rnd } from '../actors/math.js';
import { wait, anim, go } from '../core/flow.js';
import { count } from '../core/record.js';
import { save } from '../core/save.js';
import { $, sin, min, max, w, snd, fx, st, game } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { killLine } from '../story/quips.js';
import { label } from '../story/start.js';
import { hint } from '../ui/caption.js';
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
  killLine(m);
  if (!st.count) return;
  $('#mCount').textContent = `${min(10, st.kills)} / 10`;
  if (st.kills === 3 || st.kills === 7) {
    st.cp = st.kills;
    save('ten');
    const r = st.run;
    wait(0.7, r)
      .then(() => {
        on('#save');
        st.ev.save = st.t;
        snd.play('save', 0.7);
        heal(3);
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
export function die() {
  const stage = st.stage;
  count('deaths');
  if (stage === 'boss') {
    st.lost++;
    save('boss');
  }
  go(async () => {
    st.canFire = st.canMove = st.canLook = false;
    snd.play('off', 0.6);
    const y0 = st.eye;
    st.gun = false;
    await anim(1.1, k => {
      st.eye = lerp(y0, 0.28, k * k);
      st.roll = k * 1.1;
      fx.fade = k * 0.75;
      fx.mono = k;
    });
    snd.silence(0.5);
    game.bmusic = false;
    freeMouse();
    $('#retry small').textContent = label(stage, st.cp);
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
    if (st.kills < 3) hint(tx('hint.grab'));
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
