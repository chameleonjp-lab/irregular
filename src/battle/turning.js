import { clamp, smooth, lerp } from '../actors/math.js';
import { look, frameLook, keys } from '../core/input.js';
import { sin, PI, abs, min, max, sign, FREE, snd, fx, st } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { talking } from '../story/quips.js';
import { cap, hint } from '../ui/caption.js';

export function shove(big) {
  st.force = 1;
  st.forced++;
  st.fy = st.yaw;
  st.fp = st.pitch;
  snd.play('force', 1, { key: 1 });
  fx.glitch = big ? 0.9 : 0.6;
  if (!st.calm) st.shake = 0.5;
}
// 1体目を倒した後は、力が弱まる。大きく1回動かすたびに、1回ぶん振り返れる
export const SPIN = 1.12;
/** 抜け出せる間が過ぎた後に振り返ろうとした時の一言。ほかの台詞は切らず、終わるのを待つ */
function barred() {
  if (!st.noTurn || talking()) return;
  if (st.t - st.noTurn < 3) {
    cap(tx('me.noturn'), 1.8);
    st.noAt = st.t;
  }
  st.noTurn = 0;
}
export function turning(dt) {
  barred();
  frameLook.copy(look);
  look.set(0, 0);
  let dx = frameLook.x,
    dy = frameLook.y;
  const grip = st.grip || 1; // 指で狙う時、頭の近くではゆっくり動く
  dx *= grip;
  dy *= grip;
  if (keys.has('ArrowLeft')) dx -= dt * 1.9;
  if (keys.has('ArrowRight')) dx += dt * 1.9;
  if (abs(dx) > 0.003) st.lookT = st.t; // イージーの自動の狙いを、動かしている間は止める
  if (!st.canLook) {
    dx = dy = 0;
    frameLook.set(0, 0);
  }
  if (st.spin) {
    const q = st.spin;
    q.t += dt;
    const k = min(1, q.t / 0.46);
    st.yaw = lerp(q.y, q.d * PI * 0.94, 1 - (1 - k) ** 3);
    st.pitch *= 0.9;
    fx.glitch = 0.22 + 0.3 * k;
    fx.warp = st.turns * 0.1 + 0.1 * sin(k * PI);
    frameLook.set(0, 0);
    if (q.t > 0.62) {
      st.spin = null;
      if (st.turns >= 3) st.out = true;
      else {
        fx.warp = st.turns * 0.08;
        shove(true);
      }
    }
    return;
  }
  if (st.force > 0) {
    st.force = max(0, st.force - dt / 0.6);
    const k = 1 - st.force,
      e = 1 - (1 - k) ** 4;
    st.yaw = st.fy * (1 - e) + sin(k * 40) * 0.02 * (1 - k);
    st.pitch = st.fp * (1 - e);
    if (st.force === 0) fx.glitch = 0;
    return;
  }
  const y0 = st.yaw,
    out = sign(-dx) === sign(y0);
  let over = max(0, abs(y0) - FREE);
  if (st.bug) {
    if (out && abs(y0) > 0.3 && st.touch) dx *= 1.45;
    st.yaw -= dx;
    st.pitch = clamp(st.pitch - dy, -1.15, 1.15);
    const a = abs(st.yaw);
    fx.glitch = max(fx.glitch * 0.86, 0.5 * smooth(0.75, SPIN, a));
    if (a > SPIN && !st.out) {
      // キーリピートは入力側で無視する。次に振り返るには改めて押す。
      keys.delete('ArrowLeft');
      keys.delete('ArrowRight');
      st.turns++;
      hint('');
      st.spin = { t: 0, y: st.yaw, d: sign(st.yaw) };
      snd.play('warp', 0.35, { rate: 1.5 + st.turns * 0.2 });
    }
    return;
  }
  if (over && out) dx *= 0.42;
  st.yaw -= dx;
  st.pitch = clamp(st.pitch - dy, -1.15, 1.15);
  over = max(0, abs(st.yaw) - FREE);
  if (over && (st.stage === 'ten' || st.downed || st.fight)) {
    // 抜け出せない間は、横を見る所で動かなくなる。回りかけて戻される動きも見せない（振り返れたと思わせない）
    st.yaw = sign(st.yaw) * FREE;
    st.push = out ? (st.push || 0) + abs(dx) : st.push;
    if (st.push > 0.5) {
      st.push = 0;
      if (st.t > st.noAt + 4) {
        snd.play('force', 0.5, { key: 1 });
        st.noTurn = st.t;
      }
    }
    return;
  }
  if (over) {
    fx.glitch = max(fx.glitch * 0.9, min(0.7, over * 1.1));
    if (!st.calm) st.shake = max(st.shake, over * 0.16);
    st.yaw -= sign(st.yaw) * min(over, dt * (0.5 + over * 2.2));
    if (over > 0.34 || (st.push = (st.push || 0) + dt) > 0.45) {
      st.push = 0;
      shove(false);
    }
  } else {
    st.push = 0;
    fx.glitch *= 0.86;
  }
}
