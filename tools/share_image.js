// リンクを貼った時に出る画像 assets/images/share.jpg を作る（題名の画面の廊下に、壊れた文字を重ねる）
// 使い方: ゲームのフォルダで python3 -m http.server 8123 を動かし、node tools/share_image.js
// 成績の画像の背景 assets/images/card-bg.jpg も、同じ廊下から作り直す
const { chromium } = require('playwright');
const { writeFileSync } = require('fs');
const DIR = __dirname + '/../assets/images/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }),
    p = await b.newPage({ viewport: { width: 1200, height: 630 }, locale: 'ja' });
  await p.goto('http://127.0.0.1:8123/');
  await p.waitForFunction(() => !document.querySelector('#start').disabled, null, { timeout: 90000 });
  await p.addStyleTag({ content: 'body>*:not(#gl){display:none!important}' });
  await p.evaluate(() => {
    const G = __irregular;
    G.st.manual = true;
    for (let i = 0; i < 30; i++) G.tick(1 / 30);
    G.st.dark = 0.35;
    G.tick(1 / 30);
    G.w.render();
  });
  const bg = await p.screenshot({ type: 'jpeg', quality: 84, path: DIR + 'card-bg.jpg' });
  const url = await p.evaluate(async src => {
    const { brokenText, damageScreen, write, W, H } = await import('/src/ui/card.js'),
      { mangle } = await import('/src/ui/glitch.js'),
      R = (a, b) => a + Math.random() * (b - a);
    const img = new Image();
    img.src = src;
    await img.decode();
    await document.fonts.load('100px DotGothic16', 'イレギュラー');
    const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }),
      c = cv.getContext('2d');
    c.drawImage(img, 0, 0);
    // 奥から赤い警報の光
    const g = c.createRadialGradient(600, 250, 20, 600, 280, 620);
    g.addColorStop(0, 'rgba(255,46,58,.38)');
    g.addColorStop(0.45, 'rgba(120,8,18,.34)');
    g.addColorStop(1, 'rgba(6,0,2,.80)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    // 増えていく写し
    for (let i = 0; i < 15; i++) {
      c.globalAlpha = R(0.1, 0.34);
      write(c, mangle('イレギュラー', R(0.1, 0.6)), R(-160, 900), R(40, 640), 900, R(30, 120), Math.random() < 0.7 ? '#ff2f3f' : '#35e4ff');
    }
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(6,0,2,.46)';
    c.fillRect(0, 196, W, 268);
    c.textAlign = 'center';
    const mid = (t, y, w, size, o) => {
      c.font = `400 ${size}px ${getComputedStyle(document.documentElement).getPropertyValue('--dot')}`;
      const n = Math.min(w, c.measureText(t).width);
      brokenText(c, t, (W - n) / 2, y, w, size, o);
    };
    mid('イレギュラー', 366, 1080, 176, { shift: 0.045, tear: 0.24, jump: 0.2 });
    mid('Irregular', 446, 700, 72, { color: '#ffe3e0', shift: 0.05, tear: 0.12, jump: 0.2 });
    damageScreen(c, 24, [[226, 452]]);
    return cv.toDataURL('image/jpeg', 0.88);
  }, 'data:image/jpeg;base64,' + bg.toString('base64'));
  writeFileSync(DIR + 'share.jpg', Buffer.from(url.split(',')[1], 'base64'));
  await b.close();
})();
