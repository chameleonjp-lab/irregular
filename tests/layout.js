async () => {
  const { screen } = await import('./src/ui/screen.js');
  const { setLang, applyText, tx, LANGS } = await import('./src/i18n/text.js');
  const $ = selector => document.querySelector(selector);
  $('#load').hidden = true;
  for (const selector of ['#resume', '#sendDead', '#sendCard', '.title-links']) $(selector).hidden = false;
  for (const selector of ['#startEasy', '#start', '#startHard', '#resume']) $(selector).disabled = false;
  for (const selector of ['#end', '#over']) $(selector).classList.add('ready');
  const targets = {
    title: '#startEasy,#start,#startHard,#resume,#moreGames,#shareTitle,.credit,.note:not(.credit),.lang,h1,.keys',
    over: '#cont,#shareOver,#toTitle4',
    dead: '#retry,#shareDead,#toTitle1,#saveDead,#sendDead',
    end: '#shareX,#again,#toTitle3,#saveCard,#sendCard',
    pause: '#back,#sens,#vol,#calm,#left,#fix,#toTitle2,.keys',
  };
  let total = 0;
  for (const [lang] of LANGS) {
    await setLang(lang);
    applyText();
    $('#retry small').textContent = tx('from.ten', { n: 10 });
    $('#resume small').textContent = `${tx('from.ten', { n: 10 })} / ${tx('mode.hard')}`;
    for (const [id, selector] of Object.entries(targets)) {
      screen(id);
      const panel = document.getElementById(id);
      panel.scrollTop = 0;
      panel.getBoundingClientRect();
      await document.fonts.ready;
      const rects = [];
      for (const element of panel.querySelectorAll(selector)) {
        if (element.hidden) continue;
        const { left, top, right, bottom } = element.getBoundingClientRect();
        const name = [innerWidth, innerHeight, lang, id, element.id || element.className].join(' ');
        if (left < -0.5 || top < -0.5 || right > innerWidth + 0.5 || bottom > innerHeight + 0.5 ||
            element.scrollWidth > element.clientWidth + 2) throw new Error('画面外 ' + name);
        if (element.matches('button,input,a') &&
            !element.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2)))
          throw new Error('操作不可 ' + name);
        for (const r of rects) {
          if (Math.min(right, r.right) - Math.max(left, r.left) > 2 &&
              Math.min(bottom, r.bottom) - Math.max(top, r.top) > 2)
            throw new Error('重なり ' + name);
        }
        rects.push({ left, top, right, bottom });
      }
      total++;
    }
  }
  return total;
}
