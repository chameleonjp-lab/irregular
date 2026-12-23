// ファイルを読み込みながら、届いた分だけ「読み込み中 %」を進める（数え方は index.html の loading）
export async function pull(url, priority = 'auto') {
  const r = await fetch(url, { priority });
  if (!r.ok) return null;
  const add = n => priority !== 'low' && window.loading?.add(n); // 後で使う物は数えない
  if (!r.body?.getReader) {
    const b = await r.arrayBuffer();
    add(b.byteLength);
    return b;
  }
  const rd = r.body.getReader(),
    list = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    list.push(value);
    n += value.length;
    add(value.length);
  }
  const out = new Uint8Array(n);
  let i = 0;
  for (const v of list) {
    out.set(v, i);
    i += v.length;
  }
  return out.buffer;
}
