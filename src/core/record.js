// 成績。やられた回数、攻撃を受けた回数、撃った数と当たった数。「開始」から脱出までを通して数える
const KEY = 'irregular.rec',
  ZERO = { deaths: 0, hurt: 0, shots: 0, hits: 0 };
let rec = { ...ZERO };
try {
  rec = { ...ZERO, ...JSON.parse(localStorage.getItem(KEY)) };
} catch {}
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
