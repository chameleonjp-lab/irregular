// 成績の画像を作る。落ちた機械の画面のように見せる（1200×630）
import { tx, wide } from '../i18n/text.js';
import { mangle } from './glitch.js';
import { asset, PAGE } from '../config.js';

export const W = 1200,
  H = 630;
const RED = '#ff3b45',
  CYAN = '#35e4ff',
  INK = '#ffe9e6';
const rnd = (a, b) => a + Math.random() * (b - a);
const family = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || 'monospace';
/** 幅 w に収まる大きさで字を書く */
export function write(c, text, x, y, w, size, color, font = '--dot', align = 'left') {
  let s = size;
  const f = family(font);
  do c.font = `400 ${s}px ${f}`;
  while (c.measureText(text).width > w && (s -= 2) > 14);
  c.textAlign = align;
  c.fillStyle = color;
  c.fillText(text, x, y);
  return { s, w: c.measureText(text).width };
}
/** 赤と水色にずれ、細い帯がところどころ横へ飛んだ字 */
export function brokenText(c, text, x, y, w, size, o = {}) {
  const t = document.createElement('canvas');
  t.width = c.canvas.width;
  t.height = size * 2;
  const q = t.getContext('2d'),
    base = size * 1.35,
    d = size * (o.shift ?? 0.05);
  q.textBaseline = 'alphabetic';
  q.globalCompositeOperation = 'lighter';
  write(q, text, x - d, base, w, size, '#ff1f3c', o.font);
  write(q, text, x + d, base, w, size, '#00d8ff', o.font);
  q.globalCompositeOperation = 'source-over';
  const m = write(q, text, x, base, w, size, o.color || '#fff', o.font);
  for (let yy = 0; yy < t.height;) {
    const h = Math.max(3, rnd(0.02, 0.15) * size),
      dx = Math.random() < (o.tear ?? 0.34) ? rnd(-1, 1) * (o.jump ?? 0.3) * size : 0;
    c.drawImage(t, 0, yy, t.width, h, dx, y - base + yy, t.width, h);
    if (dx && Math.random() < 0.5) {
      c.globalAlpha = 0.55;
      c.drawImage(t, 0, yy, t.width, h, -dx * 1.8, y - base + yy, t.width, h);
      c.globalAlpha = 1;
    }
    yy += h;
  }
  return m;
}
/** 画面全体の乱れ: 走査線、色のかけら、横へ飛んだ帯。keep の高さは、読めるように残す */
export function damageScreen(c, n = 16, keep = []) {
  for (let i = 0; i < n; i++) {
    const h = rnd(3, 22),
      y = rnd(0, H - h);
    if (keep.some(([a, b]) => y + h > a && y < b)) continue;
    c.drawImage(c.canvas, 0, y, W, h, rnd(-70, 70), y, W, h);
  }
  for (let i = 0; i < n * 2; i++) {
    const y = rnd(0, H);
    if (keep.some(([a, b]) => y + 8 > a && y < b)) continue;
    c.fillStyle = Math.random() < 0.7 ? '#ff2f3fbb' : '#35e4ffaa';
    c.fillRect(rnd(-60, W), y, rnd(12, 190), rnd(2, 7));
  }
  c.fillStyle = 'rgba(0,0,0,.20)';
  for (let y = 0; y < H; y += 4) c.fillRect(0, y, W, 1.4);
}
const picture = src =>
  new Promise(ok => {
    const i = new Image();
    const finish = value => {
      clearTimeout(timer);
      i.onload = i.onerror = null;
      ok(value);
    };
    const timer = setTimeout(() => finish(null), 3500);
    i.onload = () => finish(i);
    i.onerror = () => finish(null);
    i.src = src;
  });
/** 背景と書体をそろえる。書体が届かない時は、待ち続けずに端末の書体で描く */
async function base(text, tone, alpha) {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d'),
    [bg] = await Promise.all([
      picture(asset('assets/images/card-bg.jpg')),
      Promise.race([
        document.fonts?.load(`40px ${family('--dot')}`, text).catch(() => {}),
        new Promise(ok => setTimeout(ok, 4000)),
      ]),
    ]);
  c.fillStyle = '#0a0203';
  c.fillRect(0, 0, W, H);
  if (bg) {
    c.globalAlpha = alpha;
    c.drawImage(bg, 0, 0, W, H);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = tone;
    c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
  }
  return [cv, c];
}
/** 開きすぎたエラーの窓 */
function windows(c, n, text, k) {
  for (let i = 0; i < n; i++) {
    const x = rnd(-90, 1050),
      y = rnd(-30, 560);
    c.fillStyle = '#120405e8';
    c.fillRect(x, y, 270, 92);
    c.fillStyle = '#7a1219';
    c.fillRect(x, y, 270, 24);
    c.strokeStyle = '#ff3b4577';
    c.strokeRect(x + 0.5, y + 0.5, 270, 92);
    write(c, mangle(text, k), x + 14, y + 66, 240, 26, '#ff6a6a');
  }
}
/** 「難易度　ハード」 */
export const level = d => `${tx('mode.title')}${wide() ? '　' : ': '}${tx('mode.' + (d.mode || 'normal'))}`;
/** 倒れた時の画像。エラーに埋もれて、死亡回数と難易度しか読めない。d: { deaths, mode } */
export async function drawDead(d) {
  const title = tx('ui.title'),
    last = tx('dead.card'),
    label = tx('end.deaths'),
    other = [tx('end.hurt'), tx('end.accuracy')],
    mode = level(d),
    [cv, c] = await base(title + last + label + mode + other.join(''), '#b01f28', 0.5);
  windows(c, 26, title, 0.75);
  // 読めなくなった、ほかの成績
  other.forEach((l, i) => {
    const y = 170 + i * 150;
    c.fillStyle = '#0b0204ee';
    c.fillRect(760, y, 386, 130);
    c.fillStyle = '#8c1820';
    c.fillRect(760, y, 386, 38);
    write(c, mangle(l, 0.85), 776, y + 29, 350, 26, '#190305');
    brokenText(c, mangle('0000', 1), 780, y + 112, 340, 70, { color: '#a5383d', tear: 0.7, jump: 0.7, shift: 0.09 });
  });
  damageScreen(c, 60);
  c.fillStyle = '#0b0204f2';
  c.fillRect(54, 150, 640, 320);
  c.fillStyle = RED;
  c.fillRect(54, 150, 640, 62);
  write(c, label, 76, 194, 290, 40, '#190305');
  write(c, mode, 676, 193, 290, 32, '#190305', '--dot', 'right');
  brokenText(c, String(d.deaths), 84, 436, 580, 230, { color: INK, tear: 0.14, shift: 0.03, jump: 0.07 });
  brokenText(c, title, 54, 116, 700, 84, { tear: 0.5, jump: 0.4 });
  // 数字と最後の言葉だけを残して、もう1度くずす
  damageScreen(c, 34, [
    [150, 474],
    [500, 610],
  ]);
  // いちばん下の左に、最後の言葉
  c.fillStyle = '#0b0204d9';
  c.fillRect(0, 506, W, 124);
  brokenText(c, last, 54, 590, 800, 66, { color: CYAN, tear: 0.14, shift: 0.035, jump: 0.14 });
  write(c, PAGE.replace(/^https:\/\/|\/$/g, ''), W - 36, 612, 280, 22, '#ffc9c4', '--dot', 'right');
  return cv;
}
/** クリアした時の成績。d: { deaths, hurt, accuracy, no, mode } */
export async function drawCard(d) {
  const title = tx('ui.title'),
    labels = [tx('end.deaths'), tx('end.hurt'), tx('end.accuracy')],
    values = [d.deaths, d.hurt, d.accuracy === null ? '--' : d.accuracy],
    mode = level(d),
    [cv, c] = await base(title + mode + labels.join('') + tx('end.real'), '#d8323a', 0.6);
  // 後ろに重なる、開きすぎたエラーの窓
  windows(c, 9, title, 0.5);
  brokenText(c, title, 54, 138, 800, wide() ? 104 : 112, { tear: 0.24, jump: 0.2 });
  write(c, `${tx('log.subject')} ${String(d.no).padStart(6, '0')}`, W - 54, 82, 260, 30, '#ff9b95', '--dot', 'right');
  write(c, tx('end.title'), W - 54, 126, 380, 30, RED, '--dot', 'right');
  write(c, mode, W - 54, 178, 560, 36, INK, '--dot', 'right');
  // 成績の3つ
  const bx = 54,
    bw = (W - 108 - 36) / 3,
    by = 206,
    bh = 246;
  labels.forEach((l, i) => {
    const x = bx + i * (bw + 18);
    c.fillStyle = '#0b0204ee';
    c.fillRect(x, by, bw, bh);
    c.fillStyle = RED;
    c.fillRect(x, by, bw, 52);
    write(c, l, x + 18, by + 37, bw - 36, 32, '#190305');
    const v = String(values[i]),
      unit = i === 2 && d.accuracy !== null ? '%' : '',
      m = brokenText(c, v, x + 22, by + 202, bw - (unit ? 110 : 44), 150, { color: INK, tear: 0.1, shift: 0.022 });
    if (unit) write(c, unit, x + 34 + m.w, by + 202, 90, 62, '#ff9b95');
  });
  brokenText(c, tx('end.real'), 54, 548, 760, 62, { color: CYAN, tear: 0.12, shift: 0.03, jump: 0.12 });
  write(c, PAGE.replace(/^https:\/\/|\/$/g, ''), 54, 600, 760, 27, '#ffc9c4');
  damageScreen(c, 18, [
    [by + 4, by + bh - 4],
    [30, 194],
    [494, 606],
  ]);
  return cv;
}
