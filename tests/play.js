async () => {
  const { $, KEY, snd, st, w, game } = await import('./src/core/state.js');
  const { toTitle, resumeButton } = await import('./src/story/start.js');
  const { record } = await import('./src/core/record.js');
  const { load } = await import('./src/core/save.js');
  const { showCard } = await import('./src/ui/share.js');
  const { screen } = await import('./src/ui/screen.js');
  const { PLAN } = await import('./src/story/ten.js');
  const check = (ok, msg) => {
    if (!ok) throw new Error(msg);
  };
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const advance = async (steps, until = () => false, dt = 0.05) => {
    for (let i = 0; i < steps && !until(); i++) {
      __irregular.tick(dt);
      await Promise.resolve();
    }
  };
  const key = (code, down = true) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
  const pointer = (selector, type, button = 0) =>
    $(selector).dispatchEvent(new PointerEvent(type, {
      pointerType: selector === '#gl' ? 'mouse' : 'touch', pointerId: 1, button, bubbles: true, cancelable: true,
    }));
  const resume = async (loop, cp, stage = 'ten') => {
    toTitle();
    localStorage.setItem(KEY, JSON.stringify({ stage, loop, cp, said: { figure: 1 }, met: 1, mem: 1 }));
    resumeButton();
    $('#resume').click();
    await wait(20);
    await advance(4);
  };
  const count = n => {
    const events = window.starts;
    check(events.length === n && new Set(events.map(e => e.id)).size === n, '実験場の開始数 ' + n);
    check(events.every(e => e.slug === 'irregular' && Number.isSafeInteger(e.startedAt) &&
      Object.keys(e).sort().join() === 'id,slug,startedAt'), '開始報告の内容');
  };
  count(0);
  await resume(2, 10);
  count(0);
  check(st.scr === 'title' && $('#resume').hidden && !load(), '範囲外の記録');
  localStorage.setItem('irregular.rec', JSON.stringify({ shots: 4, hits: 2 }));
  await resume(2, 6);
  count(1);
  check(st.cp === 6 && record().accuracy === 50, '正常な記録');
  toTitle();
  localStorage.removeItem(KEY);
  dispatchEvent(new StorageEvent('storage', { key: KEY }));
  check($('#resume').hidden && !$('#resumeLost').hidden, '他のタブで記録削除');

  // 後から完了した音声読み込みで、新規ゲームがボス戦に戻らないこと。
  count(1);
  const original = snd.rest;
  let finish;
  snd.rest = new Promise(resolve => (finish = resolve));
  await resume(2, 9, 'boss');
  $('#start').click();
  await wait(20);
  finish();
  await wait(20);
  await advance(5);
  snd.rest = original;
  count(2);
  check(st.scr === 'video' && !load() && !record().shots, 'ボス戦再開と新規開始の競合');
  check(getComputedStyle($('#menu')).display !== 'none', '映像中の停止ボタン');
  key('Escape');
  key('Escape', false);
  check(st.scr === 'pause' && $('#vid').paused, '映像中の一時停止');

  $('#back').click();
  await advance(2);
  count(2);
  const { startAt } = await import('./src/story/start.js');
  startAt('wake');
  await advance(4);
  count(2);
  screen('over');
  $('#over').classList.add('ready');
  $('#cont').click();
  $('#cont').click();
  await advance(4);
  count(3);
  screen('dead');
  $('#retry').click();
  $('#retry').click();
  await advance(4);
  count(4);
  await resume(2, 6);
  await advance(55);
  pointer('#go', 'pointerdown');
  pointer('#go', 'pointercancel');
  check(!st.auto && !__irregular.keys.has('go'), '進むのキャンセル');
  for (const button of [1, 2]) {
    const shots = record().shots;
    pointer('#gl', 'pointerdown', button);
    await advance(6);
    pointer('#gl', 'pointerup', button);
    check(record().shots === shots, '左クリック以外で発砲');
  }
  check(PLAN.find(row => row[2] === 'rise')[3] === 0, '床から出る敵の横位置');

  // 完全停電の仕様。画面の色を実際に読み、照明と銃口の光を区別する。
  const measure = () => {
    w.render();
    const gl = w.r.getContext(), width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let lit = 0;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 60) lit++;
    return lit;
  };
  const measurements = [];
  for (const calm of [false, true]) {
    await resume(2, 6);
    st.calm = calm;
    key('KeyW');
    await advance(300, () => st.ev.blackout && w.fx.fade === 1 && game.mobs.some(m => m.active), 1 / 60);
    key('KeyW', false);
    check(st.s > 12 && st.canGo && st.ready && game.mobs.some(m => m.active), '停電中の移動と敵');
    const before = measure();
    pointer('#gl', 'pointerdown');
    await advance(2, undefined, 1 / 60);
    const during = measure();
    pointer('#gl', 'pointerup');
    await advance(10, undefined, 1 / 60);
    const after = measure();
    check(st.black === 1 && before === 0 && during > 0 && after === 0, '発砲時だけ照らす');
    measurements.push([before, during, after]);
  }

  await resume(3, 0);
  await advance(75);
  for (let n = 1; n <= 3; n++) {
    key('ArrowRight');
    await advance(n === 1 ? 160 : 50);
    key('ArrowRight', false);
    check(st.turns === n && !!st.out === (n === 3), '振り返り ' + n);
  }

  // 画像が応答しない時に、ホームや再挑戦を先に使えること。
  toTitle();
  screen('over');
  const { go } = await import('./src/core/flow.js');
  const { ending } = await import('./src/story/ending.js');
  const Image = window.Image;
  window.Image = class {};
  go(() => ending(1001));
  await advance(45);
  check(st.scr === 'end' && $('#end').classList.contains('ready') &&
    $('#shareX').classList.contains('wait') && getComputedStyle($('#again')).visibility === 'visible', '画像待ち');
  await wait(4600);
  window.Image = Image;
  check(!$('#saveCard').hidden && !$('#shareX').classList.contains('wait'), '背景なしの画像');
  HTMLCanvasElement.prototype.toBlob = done => done(null);
  await showCard({ deaths: 0, hurt: 0, accuracy: null, no: 1001 });
  check($('#saveCard').hidden && !$('#shareX').classList.contains('wait') && $('#shareNote').textContent,
    '画像生成失敗時のテキスト共有');
  const beforeAgain = window.starts.length;
  $('#again').click();
  $('#again').click();
  await advance(5);
  count(beforeAgain + 1);
  return { play: 'OK', blackouts: measurements, starts: window.starts.length };
}
