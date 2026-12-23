// 成績。やられた回数、攻撃を受けた回数、撃った数と当たった数。「開始」から脱出までを通して数える
const KEY = 'irregular.rec',
  ZERO = { deaths: 0, hurt: 0, shots: 0, hits: 0 };
let rec;
export function readRecord() {
  rec = { ...ZERO };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    for (const k in rec) if (Number.isSafeInteger(saved?.[k]) && saved[k] >= 0) rec[k] = saved[k];
    rec.hits = Math.min(rec.hits, rec.shots);
  } catch {}
}
readRecord();
const keep = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(rec));
  } catch {}
};
export function count(name) {
  rec[name]++;
  keep();
}
export function resetRecord() {
  rec = { ...ZERO };
  keep();
}
/** 命中率は、体や弱点、弾に当たった分も数える。1発も撃っていなければ null */
export const record = () => ({ ...rec, accuracy: rec.shots ? Math.round((rec.hits / rec.shots) * 100) : null });
