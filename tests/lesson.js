// 画面を切り替えずに、練習中の案内を全言語・両方の操作方法・「撃つ」の左右両方で計測する。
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
  const root = document.documentElement;
  let total = 0;
  const measure = (key, ids) => {
    const boxes = [];
    for (const [id, r] of ids.map(id => [id, (document.getElementById(id) || document.querySelector(id)).getBoundingClientRect()])) {
      const name = [innerWidth, innerHeight, root.lang, root.dataset.fire, key, id].join(' ');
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
  };
  const middle = id => (rect(id).left + rect(id).right) / 2;
  for (const [lang] of LANGS) {
    await setLang(lang);
    applyText();
    for (const [mouse, side] of [[false, 'right'], [false, 'left'], [true, 'left']]) {
      root.classList.toggle('mouse', mouse);
      root.dataset.fire = side;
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
        measure(key, ['skip', 'menu', 'ammo', 'hint', 'cross', ...(fire ? ['fire'] : [])]);
        if (fire && (middle('fire') < innerWidth / 2) !== (side === 'left')) throw new Error('「撃つ」の左右 ' + side);
      }
      if (mouse) {
        // マウスでは、弾の数はいつも右下
        if (middle('ammo') < innerWidth / 2) throw new Error('PCの弾の数の位置');
        continue;
      }
      // 自分で歩ける時の「進む」は、「撃つ」の反対側
      delete root.dataset.skip;
      root.dataset.low = ''; // 1000回目からは下に字幕の場所を空ける
      on('#go');
      on('#fire');
      hint(tx('hint.go'));
      clear();
      hint('');
      on('#mission');
      for (const [key, count] of [['mission.first', ''], ['mission.ten', '10 / 10']]) {
        document.querySelector('#mText').textContent = tx(key, { n: 10 });
        document.querySelector('#mCount').textContent = count;
        measure(key, ['menu', 'mission', 'ammo', 'cross', 'fire', 'go']);
      }
      on('#mission', false);
      hint(tx('hint.go'));
      clear();
      measure('hint.go', ['menu', 'ammo', 'hint', 'cross', 'fire', 'go']);
      if ((middle('go') < innerWidth / 2) !== (side === 'right')) throw new Error('「進む」の左右 ' + side);
      on('#go', false);
      on('#fire', false);
      delete root.dataset.low;
      root.dataset.skip = '';
    }
    // 左右を選ぶ所
    root.classList.remove('mouse');
    hint('');
    on('#side');
    measure('side', ['skip', 'menu', 'cross', '#side p', '[data-side=left]', '[data-side=right]']);
    for (const b of document.querySelectorAll('#side button')) {
      if (b.scrollWidth > b.clientWidth + 1) throw new Error('文字のはみ出し ' + [innerWidth, lang, b.dataset.side].join(' '));
      const r = b.getBoundingClientRect();
      if (!b.contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)))
        throw new Error('操作不可 ' + b.dataset.side);
    }
    on('#side', false);
  }
  return total;
}
