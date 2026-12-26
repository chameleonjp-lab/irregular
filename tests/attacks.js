async () => {
  const { w } = await import('./src/core/state.js');
  const { Mob, IN } = await import('./src/actors/mob.js');
  const { PLAN } = await import('./src/story/ten.js');
  const check = (ok, msg) => {
    if (!ok) throw new Error(msg);
  };
  // 出現から攻撃・命中まで。同じ歩き方、同じ技で比較し、床の敵は穴の届く位置から測る。
  const dt = 0.05;
  function fight(mode, k, x, worse) {
    const side = Math.abs(x) === 1 ? x : 0;
    const d = k === 'far' ? 4.4 : k === 'rise' ? 2 : IN[k].near;
    const m = new Mob(w, IN[k].kind, side ? 0 : x, -d, { in: k, side, near: true, worse, easy: !worse && k === 'far' });
    const pl = { s: 0, t: 0, mode };
    const path = [];
    let first, hit;
    try {
      m.trigger();
      for (let i = 1; i <= 400; i++) {
        pl.t = i * dt;
        m.update(dt, pl, null);
        if (!m.blows) {
          check(!pl.atkAt && m.target(0), k + ' 攻撃前にほかの敵を止めた、または撃てない');
          path.push((k === 'rise' ? m.head : m.g.position).clone());
        } else {
          first ??= i;
          if (m.done) hit ??= i;
          if (m.blows === 2) return { first, hit, next: i - first, path };
        }
      }
      throw new Error(mode + ' ' + k + ' が2度攻撃しない');
    } finally {
      m.remove();
    }
  }
  const random = Math.random;
  try {
    Math.random = () => 0.5;
    for (const worse of [false, true]) {
      for (const [, , k, x] of [[0, 0, 'far', 0], ...PLAN]) {
        const hard = fight('hard', k, x, worse);
        const normal = fight('normal', k, x, worse);
        const easy = fight('easy', k, x, worse);
        const tag = k + (worse ? ' 強化後' : '');
        check(easy.first === hard.first && easy.hit === hard.hit, tag + ' イージーの初撃');
        check(normal.first - hard.first === 60 && normal.hit - hard.hit === 60,
          tag + ' 初撃の差 ' + (normal.first - hard.first) * dt + '秒');
        check(normal.next === hard.next, tag + ' 2撃目の間隔');
        const path = normal.path.slice(-60);
        for (let i = 0; i < 60; i += 20) {
          check(path.slice(i, i + 20).some(p => p.distanceTo(path[i]) > 0.04), tag + ' 猶予中の停止 ' + i * dt);
        }
      }
    }
  } finally {
    Math.random = random;
  }
  return '初撃と命中 +3秒、猶予中の動き、2撃目の間隔（11体 × 2周回条件 × 3難易度）';
}
