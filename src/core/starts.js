// 実験場の共通キューが引き取るまで、同じ開始IDを保管する。
const slug = 'irregular';
const prefix = slug + ':pending-start:1:';
const sender = '/chameleonjp_lab/play-start.js?v=b6915d96a876';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function setupStarts(w, load = url => import(url)) {
  if (w.location.origin !== 'https://chameleonjp.com' ||
      !['/' + slug + '/', '/' + slug + '/index.html'].includes(w.location.pathname)) return () => {};

  const pending = new Map();
  let record, busy = false, timer, attempt = 0;

  async function deliver() {
    if (busy || w.navigator.onLine === false) return;
    busy = true;
    w.clearTimeout(timer);
    try {
      // 再訪時も共通キューを起動し、前回送れなかったプレイの送信を再開する。
      if (!record) {
        const module = await load(attempt ? sender + '&retry=' + attempt : sender);
        record = module.recordPlayStart;
      }
      for (const [id, startedAt] of pending) {
        if (await record(slug, { id, startedAt }) !== true) continue;
        pending.delete(id);
        try { w.localStorage.removeItem(prefix + id); } catch {}
      }
    } catch {} finally {
      busy = false;
      if (pending.size) timer = w.setTimeout(deliver, 5000 * 2 ** Math.min(attempt++, 5));
      else attempt = 0;
    }
  }

  function recover() {
    try {
      for (const key of Object.keys(w.localStorage)) {
        if (!key.startsWith(prefix)) continue;
        const id = key.slice(prefix.length), time = Number(w.localStorage.getItem(key));
        if (uuid.test(id) && Number.isSafeInteger(time) && time > 0) pending.set(id, time);
      }
    } catch {}
    void deliver();
  }

  w.addEventListener('online', recover);
  w.addEventListener('pageshow', recover);
  recover();
  return () => {
    try {
      const id = w.crypto.randomUUID(), time = Date.now();
      pending.set(id, time);
      try { w.localStorage.setItem(prefix + id, String(time)); } catch {}
      void deliver();
    } catch {} // 集計できない環境でもゲームを続ける。
  };
}
