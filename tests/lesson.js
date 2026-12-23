// 画面を切り替えずに、練習中の案内を全言語・両方の操作方法で計測する。
async () => {
  const { screen, on } = await import('./src/ui/screen.js');
  const { setLang, applyText, tx, LANGS } = await import('./src/i18n/text.js');
  const { hint, clear } = await import('./src/ui/caption.js');
  const rect = id => document.getElementById(id).getBoundingClientRect();
  document.querySelector('#load').hidden = true;
  screen('play');
  document.documentElement.dataset.skip = '';
  const cross = rect('cross');
  if (Math.abs(cross.left + cross.right - innerWidth) > 1 || Math.abs(cross.top + cross.bottom - innerHeight) > 1)
    throw new Error('照準が画面中央からずれた ' + innerWidth + 'x' + innerHeight);
  let total = 0;
  for (const [lang] of LANGS) {
    await setLang(lang);
    applyText();
    for (const mouse of [false, true]) {
      document.documentElement.classList.toggle('mouse', mouse);
      for (const [n, action] of [[1, 'aim'], [1, 'auto'], [2, 'shoot'], [2, 'head'], [3, 'reload'], [4, 'stop']]) {
        const fire = !mouse && (n === 2 || n === 4);
        on('#fire', fire);
        on('#ammo');
        on('#cross');
        const key = 'teach.' + action + (mouse && n !== 4 ? '.pc' : '');
        hint(tx('teach.title', { n, all: 4 }) + '\n' + tx(key));
        rect('hint');
        await document.fonts.ready;
        clear();
        const boxes = [];
        for (const id of ['skip', 'menu', 'ammo', 'hint', 'cross', ...(fire ? ['fire'] : [])]) {
          const r = rect(id);
          const name = [innerWidth, innerHeight, lang, key, id].join(' ');
          if (!r.width || r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)
            throw new Error('画面外 ' + name);
          for (const [other, b] of boxes) {
            if (Math.min(r.right, b.right) - Math.max(r.left, b.left) > 2 &&
                Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 2)
              throw new Error('重なり ' + name + ' ' + other);
          }
          boxes.push([id, r]);
        }
        total++;
      }
    }
  }
  return total;
}
