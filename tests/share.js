async mobile => {
  const { screen } = await import('./src/ui/screen.js');
  const { showCard, showDead, shareOver } = await import('./src/ui/share.js');
  const { applyText, tx } = await import('./src/i18n/text.js');
  applyText();
  const check = (ok, msg) => {
    if (!ok) throw new Error(msg);
  };
  for (const difficulty of ['easy', 'normal', 'hard']) {
    shareOver(difficulty);
    const text = new URL(document.querySelector('#shareOver').href).searchParams.get('text');
    check(text.includes(tx('ui.over')) && text.includes(tx('mode.' + difficulty)), 'コンティニューの難易度');
  }
  const prop = (object, name, value) => Object.defineProperty(object, name, { value, configurable: true });
  const events = [];
  let mode;
  const inspect = async (kind, file) => {
    const img = await createImageBitmap(file);
    check(file.type === 'image/png' && img.width === 1200 && img.height === 630, '結果画像');
    img.close();
    events.push(kind);
  };
  prop(navigator, 'canShare', () => true);
  prop(navigator, 'share', async data => {
    if (mode === 'cancel') throw new DOMException('cancel', 'AbortError');
    if (mode === 'reject') throw new DOMException('reject', 'NotAllowedError');
    check(data.text.includes('死亡回数 3'), '投稿文');
    await inspect('native', data.files[0]);
  });
  window.open = url => {
    check(url.startsWith('https://x.com/intent/tweet?'), 'Xリンク');
    events.push('open');
    return mode === 'block' ? null : { opener: null };
  };
  const cases = mobile
    ? { normal: 'native', cancel: '', reject: '', twitter: 'copy,open', xios: 'copy,open', referrer: 'copy,open' }
    : { normal: 'copy,open', block: 'copy,open' };
  for (const [name, expected] of Object.entries(cases)) {
    mode = name;
    prop(navigator, 'userAgent', { twitter: 'Android TwitterAndroid', xios: 'iPhone Mobile XiOS' }[mode] || 'Safari');
    prop(document, 'referrer', mode === 'referrer' ? 'https://t.co/game/' : '');
    prop(navigator, 'clipboard', mode === 'reject' ? null : {
      write: async items => inspect('copy', await items[0].getType('image/png')),
    });
    for (const end of [false, true]) {
      screen(end ? 'end' : 'dead');
      const a = document.querySelector(end ? '#shareX' : '#shareDead');
      const note = document.querySelector(end ? '#shareNote' : '#deadNote');
      let direct = 0;
      const intercept = event => {
        if (!event.defaultPrevented) direct++;
        event.preventDefault();
      };
      a.addEventListener('click', intercept);
      events.length = 0;
      const difficulty = end ? 'hard' : 'easy';
      const image = (end ? showCard : showDead)({ deaths: 3, hurt: 5, accuracy: 87, no: 1001, mode: difficulty });
      a.click();
      check(a.classList.contains('wait') && !events.length && !direct, '生成前に投稿');
      await image;
      const text = new URL(a.href).searchParams.get('text');
      check(text.includes(tx('mode.' + difficulty)), '成績の難易度');
      check(text.includes('https://chameleonjp.com/irregular/') && (!end || text.includes('87%')), '投稿URL');
      a.click();
      // 画像デコードが終わり、共有処理の finally が実行されるまで待つ。
      for (let i = 0; expected && events.join() !== expected && i < 150; i++)
        await new Promise(resolve => setTimeout(resolve, 20));
      await new Promise(resolve => setTimeout(resolve, 0));
      if (mode === 'block' || mode === 'reject') {
        check(note.textContent.replaceAll('\u200b', '').includes('もう一度'), mode);
        a.click();
        check(direct === 1 && !document.querySelector(end ? '#saveCard' : '#saveDead').hidden, '再タップと保存');
      } else check(!direct, '意図しない画面遷移');
      check(events.join() === expected, mode + ' ' + events);
      a.removeEventListener('click', intercept);
    }
  }
  return (mobile ? 'モバイル' : 'PC') + ' 画像共有 OK';
}
