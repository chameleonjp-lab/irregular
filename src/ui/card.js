// 成績の画像を作る。落ちた機械の画面のように見せる（1200×630）
import { tx, wide } from '../i18n/text.js';
import { mangle } from './glitch.js';
import { PAGE } from '../config.js';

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
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    i.src = src;
  });
/** d: { deaths, hurt, accuracy, no } */
export async function drawCard(d) {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d'),
    title = tx('ui.title'),
    labels = [tx('end.deaths'), tx('end.hurt'), tx('end.accuracy')],
    values = [d.deaths, d.hurt, d.accuracy === null ? '--' : d.accuracy];
  const [bg] = await Promise.all([
    picture('assets/images/card-bg.jpg'),
    document.fonts?.load(`40px ${family('--dot')}`, title + labels.join('') + tx('end.real')).catch(() => {}),
  ]);
  c.fillStyle = '#0a0203';
  c.fillRect(0, 0, W, H);
  if (bg) {
    c.globalAlpha = 0.6;
    c.drawImage(bg, 0, 0, W, H);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = '#d8323a';
    c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
  }
  // 後ろに重なる、開きすぎたエラーの窓
  for (let i = 0; i < 9; i++) {
    const x = rnd(-90, 1050),
      y = rnd(-30, 560);
    c.fillStyle = '#120405e8';
    c.fillRect(x, y, 270, 92);
    c.fillStyle = '#7a1219';
    c.fillRect(x, y, 270, 24);
    c.strokeStyle = '#ff3b4577';
    c.strokeRect(x + 0.5, y + 0.5, 270, 92);
    write(c, mangle(title, 0.5), x + 14, y + 66, 240, 26, '#ff6a6a');
  }
  brokenText(c, title, 54, 138, 800, wide() ? 104 : 112, { tear: 0.24, jump: 0.2 });
  write(c, `${tx('log.subject')} ${String(d.no).padStart(6, '0')}`, W - 54, 82, 260, 30, '#ff9b95', '--dot', 'right');
  write(c, tx('end.title'), W - 54, 126, 380, 30, RED, '--dot', 'right');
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
    [30, 150],
    [494, 606],
  ]);
  return cv;
}
