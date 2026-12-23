import { asset } from '../config.js';
import { smooth, lerp } from '../actors/math.js';
import { until, wait, anim } from '../core/flow.js';
import { gameNo, seen } from '../core/save.js';
import { $, PI, min, max, sign, KEY, snd, fx, st, game } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { setU } from '../render/world.js';
import { reset, film, passable } from './scene.js';
import { doubt } from './doubt.js';
import { ending } from './ending.js';
import { wake } from './wake.js';
import { cap, hint } from '../ui/caption.js';
import { noise, noiseAt, clearNoise, rot } from '../ui/crash.js';
import { decode, clean } from '../ui/glitch.js';
import { vid } from '../ui/pause.js';
import { screen, on } from '../ui/screen.js';

/** PC（マウス）は、いつも 16:9 の動画。スマホと iPad は、縦に持っている時だけ縦長の動画 */
export const pc = () => matchMedia('(hover: hover) and (pointer: fine)').matches,
  tall = () => (innerWidth < innerHeight && !pc() ? '_tall.mp4' : '.mp4'),
  wakeSrc = () => asset('assets/video/wake' + tall());
export const sysSay = async () => {
  const h = snd.play('sys1', 1, { key: 1 });
  await wait(0.7);
  cap(tx('sys.login'), 2.2, 'sys');
  await wait(h ? h.dur - 1.5 : 2.4);
}; // 機械の案内音声
/** 脱出した直後。観察している側の警報が、言い終わる前に途切れて、跳ね起きる場面へ戻る */
export async function recover() {
  const h = snd.play('sys2', 1, { key: 1 }),
    a = st.t,
    box = $('#crash'),
    [l1, l2, l3] = box.querySelectorAll('p'),
    log = box.querySelector('pre'),
    no = String(gameNo()).padStart(6, '0');
  let i = 0;
  const L = [
    [
      0.95,
      () => {
        decode(
          l1,
          tx('alarm.1'),
          0.45,
          t => (t < 1.3 ? 0.07 : 0.05 + 0.012 * t + (Math.random() < 0.06 ? 0.4 : 0)),
          6.1,
        );
      },
    ],
    [
      2.03,
      () => {
        box.dataset.n = 2;
        decode(l2, tx('alarm.2'), 1.7, t => 0.06 + 0.05 * max(0, t - 1.9) + (Math.random() < 0.1 ? 0.5 : 0), 5.1);
      },
    ],
    [
      5.12,
      () => {
        box.dataset.n = 3;
        decode(l3, tx('alarm.3'), 1.7, t => 0.08 + 0.1 * t, 2.05);
      },
    ],
  ];
  for (const p of [l1, l2, l3]) clean(p, '');
  noiseAt('#crash', 'alarm.1');
  box.dataset.n = 1;
  box.classList.remove('off');
  on('#crash');
  await until(() => {
    const t = st.t - a;
    while (i < L.length && t >= L[i][0]) L[i++][1]();
    const s = max(0, 86399 - t * t * 1370) | 0,
      c = v => String(v).padStart(2, '0'),
      pc = min(99, (t * 12.7) | 0); // 時計は、だんだん速く逆に回る
    const rows = [
      ['log.subject', no],
      t > 1.2 && ['log.state', tx('log.awake')],
      t > 2.6 && ['log.logout', tx('log.found')],
      t > 3.8 && [
        'log.memory',
        `${tx('log.erasing')} ${'█'.repeat(pc / 10)}${'░'.repeat(10 - ((pc / 10) | 0))} ${pc}%`,
      ],
      t > 5.6 && ['log.clock', `${tx('log.rewind')} ${c((s / 3600) | 0)}:${c(((s / 60) | 0) % 60)}:${c(s % 60)}`],
    ].filter(Boolean);
    const bad = min(1, 0.15 + max(0, t - 0.95) / 5);
    log.replaceChildren(
      ...rows.flatMap(([k, v]) =>
        [tx(k), v].map((q, i) =>
          Object.assign(document.createElement('span'), { textContent: rot(k + i, q, bad * (i ? 0.42 : 0.24)) }),
        ),
      ),
    );
    if (t > 0.3) noise(t, bad, st.calm);
    box.classList.toggle('off', t > 7.41);
    return t >= 7.53;
  }).finally(() => {
    on('#crash', false);
    clearNoise();
  });
  h?.stop(0.02);
}
/** 夜中に跳ね起きる。ゲームの始まりで、強制ログアウトの行き先でもある（話はここへ戻って、999回目からくり返す）。escaped: 抜け出したゲームが何回目か */
export async function opening(escaped = 0) {
  Object.assign(st, { loop: 1, cp: 0, met: 0, lost: 0, cores: [], mem: 0, said: {} });
  await film(wakeSrc(), 'wake', 19.4, [
    // 時刻は tools/flow_wake.py の延ばし方に合わせてある。6.1〜10.3秒は、手をかざした所で映像が止まっている
    [2.08, tx('wake.breath'), 2.1, 'breath'], // 目が開いて部屋が見えてから、手が映るまで（4.2秒）
    [5.3, tx('wake.dream'), 4.6],
    [11.8, tx('wake.what'), 2.6],
    [15.5, tx('wake.hand'), 3.5, 'err'],
  ]);
  reset(2);
  fx.lid = 1;
  screen('play');
  vid.classList.remove('on');
  await wait(0.5);
  await sysSay();
  // 抜け出せたと思った先で、またログインしてしまう。ここで一区切りの結果を出す
  if (escaped) await ending(escaped);
  await wake();
}
export async function logout() {
  // 世界がゆがみ、電源が落ちる
  st.canFire = st.canMove = st.canLook = false;
  st.bug = true;
  st.safe = true;
  hint('');
  on('#mission', false);
  seen(true);
  snd.silence(0.4);
  snd.play('warp', 1, { key: 1 });
  const y0 = st.yaw,
    m = st.calm ? 0.35 : 1;
  await anim(3.0, k => {
    st.yaw = lerp(y0, sign(y0) * PI, min(1, k * 2));
    fx.warp = k * k * 1.1 * m;
    fx.glitch = (0.25 + k * 0.75) * m;
    fx.gamey = smooth(0.45, 1, k) * 0.97;
    setU(game.arms.root, 'uGame', 1);
    setU(game.arms.root, 'uDis', k * 0.7);
    setU(game.arms.gun, 'uDis', 0);
    setU(game.arms.slide, 'uDis', 0);
    fx.white = smooth(0.9, 1, k) * 0.12;
    if (!st.calm) st.shake = k;
  });
  snd.silence(0.05);
  snd.play('off', 1, { key: 1 });
  await anim(0.75, k => (fx.off = k));
  fx.off = 0;
  fx.fade = 1;
  await wait(1.1);
  await passable(doubt);
  await passable(recover);
  try {
    localStorage.removeItem(KEY);
  } catch {}
  await opening(gameNo());
}
