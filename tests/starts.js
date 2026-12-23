async () => {
  const { setupStarts } = await import('./src/core/starts.js');
  const check = (ok, msg) => {
    if (!ok) throw new Error(msg);
  };
  const handlers = {}, sent = [];
  let timer, imports = 0, accept = false;
  const w = {
    location: { origin: 'https://chameleonjp.com', pathname: '/irregular/index.html' },
    localStorage, navigator: { onLine: false }, crypto,
    addEventListener: (type, fn) => (handlers[type] = fn),
    clearTimeout: () => (timer = null),
    setTimeout: fn => (timer = fn),
  };
  const load = async () => {
    if (++imports === 1) throw new Error('通信失敗');
    return { recordPlayStart(slug, row) {
      sent.push({ slug, ...row });
      return accept;
    } };
  };
  const tick = () => new Promise(done => setTimeout(done, 0));
  setupStarts(window, load)(); // game.test
  setupStarts({ ...w, location: { ...w.location, pathname: '/other/' } }, load)();
  check(!imports && !localStorage.length, '公開URL以外で記録');
  const first = setupStarts(w, load);
  first();
  first();
  check(!imports && localStorage.length === 2, 'オフライン保存');
  w.navigator.onLine = true;
  setupStarts(w, load); // 再訪
  await tick();
  check(timer && !sent.length, '通信失敗時の再試行');
  await timer();
  check(sent.length === 2 && localStorage.length === 2, '引き取り拒否時の保持');
  accept = true;
  handlers.online();
  await tick();
  check(JSON.stringify(sent.slice(0, 2)) === JSON.stringify(sent.slice(2)), '再送時のIDと開始時刻');
  check(sent[0].id !== sent[1].id && !localStorage.length, '引き取り後の削除');
  handlers.pageshow();
  await tick();
  check(sent.length === 4, '復帰だけで開始を追加');
  return '実験場への引き渡し OK';
}
