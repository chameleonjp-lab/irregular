// 999回目の1体目。敵を待たせたまま、撃ち方を1つずつ試してもらう。右上の「スキップ」で、すぐ戦いになる
import { until, wait } from '../core/flow.js';
import { easy, hard, save } from '../core/save.js';
import { $, abs, MAG, w, snd, st } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { hint } from '../ui/caption.js';
import { keep, setSide } from '../ui/pause.js';
import { on, T } from '../ui/screen.js';
import { passable } from './scene.js';

const READ = 1.8, // 早く終わっても、文を読めるだけ待つ
  LAST = 4;
const mark = q => {
  for (const k of ['#fire', '#ammo']) $(k).classList.toggle('teach', k === q);
};
/** 照準が、頭か胸のあたりに合っているか */
function aimed(m) {
  const c = w.cam.position,
    x = m.head.x - c.x,
    z = m.head.z - c.z,
    far = Math.hypot(x, z),
    side = abs(Math.atan2(-x, -z) - st.yaw) * far,
    up = m.head.y - c.y - Math.tan(st.pitch) * far; // 照準から頭までの高さ
  return z < 0 && side < 0.2 && up > -0.15 && up < 0.45;
}
/** 1つの操作を見せ、できるまで待つ */
async function part(n, text, ok, sel) {
  const a = st.t;
  hint(`${tx('teach.title', { n, all: LAST })}\n${text}`);
  mark(sel);
  await until(() => ok() && st.t - a > READ);
  snd.play('pick', 0.5, { rate: 1.5 });
  mark();
}
/** タッチで初めて遊ぶ時だけ、「撃つ」を左右のどちらに置くか選んでもらう。後からは、一時停止の画面で変えられる */
async function askSide() {
  if (!st.touch || st.side) return;
  const a = st.t;
  // 見回している指が残っている時は click が届かないので、押した時に受ける。出た瞬間に、たまたま触れた分は受けない
  const choose = e => {
    const b = e.target.closest('[data-side]');
    if (!b || e.button !== 0 || !st.touch || st.side || st.scr !== 'play' || st.t - a < 0.5) return;
    // 次の描画より先に一時停止しても、そこで選び直した側を上書きしない。
    setSide(b.dataset.side);
    keep();
    snd.play('pick', 0.5, { rate: 1.5 });
  };
  const box = $('#side');
  box.onpointerdown = choose;
  box.onclick = e => e.detail === 0 && choose(e); // キーや支援機能のみ。指を離した時の click では決めない
  on('#side');
  try {
    await until(() => !st.touch || st.side); // 途中でマウスに替えた時や、一時停止の画面で選んだ時も進む
  } finally {
    on('#side', false);
    box.onpointerdown = box.onclick = null;
  }
}
export async function teach(m) {
  const over = () => {
    m.halt = false;
    st.lock = false;
    mark();
    hint('');
    st.said.tut = 1; // やられて続ける時は、くり返さない
    save('first');
  };
  const aim = () => {
    let on = 0,
      moved = 0, // 初めから合っていても、1度は視点を動かしてもらう
      y = st.yaw,
      q = st.pitch;
    return part(1, tx(T('teach.aim', 'teach.aim.pc')), () => {
      moved += abs(st.yaw - y) + abs(st.pitch - q);
      y = st.yaw;
      q = st.pitch;
      if (!aimed(m) || moved < 0.08) on = st.t;
      return st.t - on > 0.3;
    });
  };
  m.halt = true; // にらんだまま、襲わずに待つ
  st.lock = true;
  await passable(async () => {
    try {
      await until(() => m.target(st.s));
      await wait(0.6);
      await askSide();
      const a0 = st.t;
      if (easy()) await part(1, tx(T('teach.auto', 'teach.auto.pc')), () => st.t - a0 > 4);
      else await aim();
      st.lock = false;
      await part(
        2,
        tx(T('teach.shoot', 'teach.shoot.pc').replace('shoot', hard() ? 'head' : 'shoot')),
        () => {
          const hit = m.hp < 3 || m.half;
          if (hit) st.lock = true; // 当てたら、次の解説まで引き金を止める
          return hit;
        },
        '#fire',
      );
      let loaded = st.reload > 0 || st.ammo === MAG; // 当てた後に、もう自分で込めていた時も先へ進む
      await part(
        3,
        tx(T('teach.reload', 'teach.reload.pc')),
        () => {
          loaded ||= st.reload > 0;
          return loaded && st.reload <= 0;
        },
        '#ammo',
      );
      const a = st.t,
        n = m.blows;
      hint(`${tx('teach.title', { n: 4, all: LAST })}\n${tx('teach.stop')}`);
      await wait(2.6);
      st.lock = false;
      m.halt = false; // ここで襲いかかってくる
      await until(() => m.dead || (m.blows > n && m.st !== 'atk') || st.t - a > 12);
    } finally {
      mark();
    }
  });
  over();
}
