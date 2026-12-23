// 3回振り返って抜け出した直後。暗闇の真ん中に、主人公の言葉だけが大きく出る。前の言葉は消えずに残り、疑いが深まるほど全部が壊れていく
import { until } from '../core/flow.js';
import { $, min, snd, st } from '../core/state.js';
import { tx } from '../i18n/text.js';
import { capOff } from '../ui/caption.js';
import { clean, decode } from '../ui/glitch.js';
import { on } from '../ui/screen.js';

// 1行ずつ [出る秒, 右へずらす幅, 上のすき間]。言葉は doubt.1（2行）、doubt.2、doubt.3、doubt.4
const ROWS = [
    [0, 0, 0],
    [0.75, 1, 0],
    [2.9, 0, 0.35],
    [4.6, 1.6, 0.35],
    [6.5, 0, 0.35],
  ],
  ROT = 8.2, // 全部がくずれ始める
  END = 8.8;
export async function doubt() {
  const box = $('#doubt'),
    P = [...box.querySelectorAll('p')],
    line = [1, 2, 3, 4].flatMap(i => tx('doubt.' + i).split('\n'));
  let n = 0,
    next = 0,
    jolt = [];
  capOff();
  on('#doubt');
  try {
    // 字の大きさは、文の長さと画面に合わせて決める。化けて幅が変わっても位置が動かないよう、幅は固定する
    box.style.fontSize = '100px';
    P.forEach((p, i) => {
      p.style.width = p.style.transform = '';
      p.style.margin = `${ROWS[i][2]}em 0 0 ${ROWS[i][1]}em`;
      p.style.visibility = 'hidden';
      clean(p, line[i]);
    });
    const wide = Math.max(...P.map((p, i) => p.offsetWidth / 100 + ROWS[i][1])),
      tall = P.reduce((h, p, i) => h + p.offsetHeight / 100 + ROWS[i][2], 0),
      px = P[0].parentElement.querySelector('i').offsetWidth / 100;
    P.forEach(p => (p.style.width = p.offsetWidth / 100 + 'em'));
    const a = st.t;
    await until(() => {
      const t = st.t - a;
      box.style.fontSize = min((innerWidth * 0.84) / wide, (innerHeight * 0.8) / tall, 110 * px).toFixed(1) + 'px';
      while (n < P.length && t >= ROWS[n][0]) {
        const born = ROWS[n][0];
        P[n].style.visibility = '';
        decode(
          P[n],
          line[n],
          0.22,
          () => (st.calm ? 0.02 * n : Math.random() < 0.04 + n * 0.03 ? 0.5 : 0.02 + n * 0.02),
          ROT - born,
        );
        snd.play('glitch', 0.35 + n * 0.1, { rate: 1.1 - n * 0.1 });
        if (n > 1) snd.play('heart', 0.9);
        n++;
      }
      if (t > next) {
        next = t + 0.08;
        jolt = P.map(() =>
          !st.calm && Math.random() < 0.04 + n * 0.04
            ? `translateX(${((Math.random() - 0.5) * 0.3).toFixed(2)}em) skewX(${((Math.random() - 0.5) * 24).toFixed(0)}deg)`
            : '',
        );
      }
      // 幅の広い字に化けて画面からはみ出す時は、その行だけ横に縮める
      const right = box.clientWidth - 10;
      P.forEach((p, i) => {
        const k = min(1, (right - p.offsetLeft) / p.scrollWidth);
        p.style.transform = jolt[i] + (k < 1 ? ` scaleX(${k.toFixed(3)})` : '');
      });
      return t >= END;
    });
  } finally {
    for (const p of P) clean(p, '');
    on('#doubt', false);
  }
}
