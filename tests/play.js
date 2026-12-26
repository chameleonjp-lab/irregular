async () => {
  const { $, KEY, snd, st, w, game } = await import('./src/core/state.js');
  const { toTitle, resumeButton } = await import('./src/story/start.js');
  const { record } = await import('./src/core/record.js');
  const { load } = await import('./src/core/save.js');
  const { showCard } = await import('./src/ui/share.js');
  const { screen } = await import('./src/ui/screen.js');
  const { coreHit, fire } = await import('./src/battle/gun.js');
  const { damage } = await import('./src/battle/damage.js');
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
  // 選んだボタンが光り終わるまで。待ち時間は飛ばす
  const lit = async () => {
    for (const a of document.getAnimations()) if (a.animationName === 'pick') a.finish();
    await wait(20);
  };
  const resume = async (loop, cp, stage = 'ten') => {
    toTitle();
    localStorage.setItem(KEY, JSON.stringify({ stage, loop, cp, said: { figure: 1 }, met: 1, mem: 1 }));
    resumeButton();
    $('#resume').click();
    await lit();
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
  check(!$('#title .keys .go').hidden, '続きから歩ける時の案内');
  localStorage.removeItem(KEY);
  dispatchEvent(new StorageEvent('storage', { key: KEY }));
  check($('#resume').hidden && !$('#resumeLost').hidden, '他のタブで記録削除');
  check($('#title .keys .go').hidden, '他のタブで削除した後の案内');

  // 後から完了した音声読み込みで、新規ゲームがボス戦に戻らないこと。
  count(1);
  const original = snd.rest;
  let finish;
  snd.rest = new Promise(resolve => (finish = resolve));
  await resume(2, 9, 'boss');
  $('#startHard').click();
  check($('.starts').classList.contains('picked') && $('.pick').id === 'startHard' && st.scr === 'title', '選んだボタンの点滅');
  $('#start').click(); // 光っている間は、選び直さない
  await lit();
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
  pointer('#go', 'pointerdown');
  pointer('#gl', 'pointerup');
  check(!st.auto && !__irregular.keys.has('go') && !$('#go').classList.contains('held'), '進むの外で離した');
  pointer('#menu', 'pointerdown'); // 合成イベントの isPrimary は false
  check(st.scr === 'pause', '見回している間の2本目の指で一時停止');
  key('KeyW');
  key('ArrowLeft');
  $('#back').click();
  check(st.scr === 'play' && !__irregular.keys.has('KeyW') && !__irregular.keys.has('ArrowLeft'), '停止中の入力が残った');
  key('KeyW', false);
  key('ArrowLeft', false);
  for (const button of [1, 2]) {
    const shots = record().shots;
    pointer('#gl', 'pointerdown', button);
    await advance(6);
    pointer('#gl', 'pointerup', button);
    check(record().shots === shots, '左クリック以外で発砲');
  }
  // 見回す指では撃たず、「撃つ」だけで撃つ。2本の指は同時に使える。
  const finger = (selector, type, pointerId, clientX) =>
    $(selector).dispatchEvent(new PointerEvent(type, {
      pointerType: 'touch', pointerId, button: 0, clientX, clientY: 200, bubbles: true, cancelable: true,
    }));
  await resume(2, 6);
  await advance(60, () => st.ready);
  let shots = record().shots;
  for (const cancel of ['pointercancel', 'lostpointercapture']) {
    finger('#fire', 'pointerdown', 7, 300);
    finger('#fire', cancel, 7, 300);
    await advance(6);
    check(record().shots === shots && !$('#fire').classList.contains('held'), '発砲の取り消し ' + cancel);
  }
  finger('#fire', 'pointerdown', 7, 300);
  finger('#fire', 'pointerup', 7, 300);
  finger('#fire', 'lostpointercapture', 7, 300);
  await advance(6);
  check(record().shots === shots + 1, '短いタップで1発だけ撃つ');
  shots = record().shots;
  pointer('#ammo', 'pointerdown', 2);
  check(!(st.reload > 0), '右クリックで装填');
  finger('#gl', 'pointerdown', 1, 200);
  await advance(30);
  check(st.ready && record().shots === shots, '見回す指で発砲');
  finger('#fire', 'pointerdown', 2, 300);
  const yaw = st.yaw;
  finger('#gl', 'pointermove', 1, 240);
  await advance(4);
  check(record().shots > shots && st.yaw < yaw, '見回しながらの発砲');
  finger('#fire', 'pointerup', 2, 300);
  finger('#gl', 'pointerup', 1, 240);
  await advance(10);
  shots = record().shots;
  await advance(10);
  check(record().shots === shots, '離した後の発砲');
  finger('#ammo', 'pointerdown', 3, 250);
  check(st.reload > 0, '弾を込めるボタン');

  // 胸は2発で頭1発と同じ。
  key('KeyW');
  await advance(300, () => game.mobs.some(m => m.active), 1 / 60);
  key('KeyW', false);
  const mob = game.mobs.find(m => m.active);
  const life = mob.hp;
  mob.hurt(mob.chest(), 'spine_03');
  check(mob.hp === life && mob.half, '胸の1発目');
  mob.hurt(mob.chest(), 'spine_03');
  check(mob.hp === life - 1 && !mob.half, '胸の2発目');
  mob.hurt(false, 'calf_l');
  check(mob.hp === life - 1, '足への命中');
  // 壊した弱点は、負けても引き継ぐ。999回目は3回目から、1000回目からは2回目から、負けるたびにもう1つ壊れる。
  const rows = [
    [1, 0, [], 2, [2]],
    [1, 2, [], null, [1]],
    [1, 2, [2, 1], null, [0, 1, 2]],
    [1, 5, [0, 1, 2], null, [0, 1, 2]],
    [2, 0, [], 3, [3]],
    [2, 1, [], null, [1]],
    [2, 1, [], 1, [0, 1]],
    [2, 1, [1, 1, 1], null, [0, 1]], // 重複を除いてから手助けを足す
    [2, 2, undefined, null, [0, 1]], // 弱点を書いていない、前の版の記録
  ];
  for (const [loop, lost, cores, hit, broken] of rows) {
    toTitle();
    localStorage.setItem(KEY, JSON.stringify({ stage: 'boss', loop, cp: 9, met: 1, mem: 1, lost, cores, said: {} }));
    resumeButton();
    $('#resume').click();
    await lit();
    await advance(600, () => st.fight);
    check(st.fight, 'ボス戦の始まり');
    if (hit !== null) {
      game.boss.cores[hit].hp = 1;
      coreHit(hit, game.boss.cores[hit].p);
      check(load().cores.includes(hit), '壊した弱点の記録');
    }
    st.inv = 0;
    st.hp = 1;
    damage(1, 0);
    await advance(300, () => st.scr === 'dead');
    check(st.scr === 'dead', '倒れた画面');
    await advance(60);
    const old = game.boss;
    $('#retry').click();
    await wait(20);
    await advance(60, () => game.boss && game.boss !== old);
    check(game.boss && game.boss !== old, '再挑戦のボス');
    const now = game.boss.cores.flatMap((c, i) => (c.hp <= 0 ? [i] : []));
    check(`${now}` === `${broken}`, `${loop + 998}回目に${lost + 1}回負けた後の弱点 ${now}`);
  }

  // 難易度。ハードは弱点を引き継がず、頭にしか効かない。イージーは自動で狙い、敵が現れて1秒後から撃てる
  const stored = more => JSON.stringify({ stage: 'boss', loop: 1, cp: 9, met: 1, mem: 1, lost: 4, cores: [0, 1], said: {}, ...more });
  localStorage.setItem(KEY, stored({ mode: 'invalid' }));
  check(!load(), '不明な難易度を別の難易度で再開');
  localStorage.setItem(KEY, stored({ stage: 'first', said: { tut: '0' } }));
  const old = load();
  check(old.mode === 'normal' && !old.said.tut && !old.cores.length && !old.lost, '旧版と不整合な記録の読み分け');
  const from = async more => {
    toTitle();
    localStorage.setItem(KEY, stored(more));
    resumeButton();
    $('#resume').click();
    await lit();
  };
  // ボスは戦闘開始から最初の投球まで。ノーマルでは移動中も弱点を撃てる。
  const firstOrb = async mode => {
    await from({ mode, lost: 0, cores: [] });
    await advance(600, () => st.fight);
    check(st.fight && st.mode === mode, mode + ' ボス開戦');
    const start = st.t;
    const path = [];
    await advance(240, () => {
      if (game.orbs.length) return true;
      if (st.ready) path.push(game.boss.g.position.clone());
    }, 1 / 32);
    check(game.orbs.length, mode + ' ボスの初球が出ない');
    if (mode === 'normal') {
      for (let i = 32; i < 128; i += 32)
        check(path[i + 31]?.distanceTo(path[i]) > 0.05, 'ボスが止まった、または撃てない ' + i / 32);
    }
    return st.t - start;
  };
  const hardOrb = await firstOrb('hard');
  check(Math.abs(await firstOrb('easy') - hardOrb) < 1e-6, 'イージーの初球');
  check(Math.abs(await firstOrb('normal') - hardOrb - 3) < 1e-6, 'ノーマルの初球');
  await from({ mode: 'normal', lost: 0, cores: [0, 1, 3] });
  await advance(600, () => st.fight);
  await advance(60);
  check(st.ready && !game.orbs.length && game.boss.left === 1, '初球前の最後の弱点');
  game.boss.cores[2].hp = 1;
  coreHit(2, game.boss.cores[2].p);
  await advance(5);
  check(!st.fight && !game.orbs.length, '初球を待たずにボスを倒せない');

  await from({ mode: 'hard' });
  await advance(600, () => st.fight);
  check(st.mode === 'hard' && game.boss.left === 4, 'ハードの弱点の引き継ぎ');
  game.boss.cores[2].hp = 1;
  coreHit(2, game.boss.cores[2].p);
  check(load().cores.length === 0 && load().mode === 'hard', 'ハードの記録');
  for (const [mode, chest] of [['easy', true], ['normal', true], ['hard', false]]) {
    await from({ mode, stage: 'first', lost: 0, cores: [], cp: 0, said: { tut: 1 } });
    await advance(400, () => game.mobs[0]?.active && game.mobs[0].target(st.s));
    const m = game.mobs[0];
    let held = 0;
    await advance(60, () => {
      st.hp = 3;
      st.maul = 0;
      held += st.hold ? 0.05 : 0;
      return st.ready;
    });
    check(mode === 'easy' ? held > 0.7 && held < 1.3 : held === 0, `${mode} 撃てるまで ${held}`);
    await advance(10, () => ((st.hp = 3), false));
    const c = w.cam.position,
      off = Math.abs(Math.atan2(c.x - m.head.x, c.z - m.head.z) - st.yaw);
    if (mode === 'easy') check(off < 0.12, `イージーの照準のずれ ${off}`);
    m.hp = 3;
    m.half = false;
    const p = m.worldP('spine_03', c.clone().set(0, 0.05, 0), c.clone());
    st.yaw = Math.atan2(c.x - p.x, c.z - p.z);
    st.pitch = Math.atan2(p.y - c.y, Math.hypot(p.x - c.x, p.z - c.z));
    w.cam.rotation.set(st.pitch, st.yaw, 0);
    w.cam.updateMatrixWorld();
    const body = st.body;
    fire();
    check(m.hp === 3 && !!m.half === chest && (chest || st.body === body + 1), `${mode} 胸の1発 ${m.hp} ${m.half}`);
  }
  // イージーは、撃てるようになる前から押していても、そのまま撃てる
  await from({ mode: 'easy', stage: 'first', lost: 0, cores: [], cp: 0, said: { tut: 1 } });
  await advance(400, () => st.hold && game.mobs[0]?.active && game.mobs[0].target(st.s));
  shots = record().shots;
  finger('#fire', 'pointerdown', 7, 300);
  await advance(40, () => ((st.hp = 3), record().shots > shots));
  finger('#fire', 'pointerup', 7, 300);
  check(record().shots > shots, 'イージーで、光る前から押した時の発砲');
  // 自動の狙いは、1001回目の振り返りをじゃましない
  await from({ mode: 'easy', stage: 'ten', loop: 3, lost: 0, cores: [], cp: 0, said: { tut: 1, figure: 1 } });
  await advance(20);
  key('KeyW');
  await advance(900, () => game.mobs.some(m => m.active && m.target(st.s)));
  key('KeyW', false);
  await advance(10);
  key('ArrowRight');
  await advance(60, () => ((st.hp = 3), (st.maul = 0), st.turns));
  key('ArrowRight', false);
  check(st.turns === 1, 'イージーの振り返り');
  // チュートリアルで、当てた直後に自分で弾を込めても、先へ進む
  await from({ mode: 'normal', stage: 'first', lost: 0, cores: [], cp: 0 });
  // タッチで初めて遊ぶ時は、練習の前に「撃つ」の左右を選ぶ。選ぶまで敵は襲わない
  st.touch = true;
  const asks = () => $('#side').classList.contains('on');
  check(!st.side, '「撃つ」の左右の初めの値');
  await advance(400, asks);
  check(asks(), '「撃つ」の左右を聞かない');
  finger('[data-side=left]', 'pointerdown', 8, 300);
  await advance(4);
  check(asks() && !st.side, '出た瞬間に触れて選ばれた');
  await advance(200);
  check(asks() && game.mobs[0].halt && st.lock && st.hp === 3, '左右を選ぶ間に敵が襲った');
  finger('[data-side=left]', 'pointerdown', 8, 300);
  await advance(4);
  const middle = q => $(q).getBoundingClientRect().left + $(q).getBoundingClientRect().width / 2;
  const saved = () => JSON.parse(localStorage.getItem(KEY + '.set'))?.side;
  document.documentElement.classList.remove('mouse');
  check(!asks() && st.side === 'left' && saved() === 'left' && $('#left').checked, '選んだ左右を覚える');
  check(middle('#fire') < innerWidth / 2 && middle('#go') > innerWidth / 2, '「撃つ」を左に置く');
  $('#left').click();
  check(st.side === 'right' && saved() === 'right' && middle('#fire') > innerWidth / 2 && middle('#go') < innerWidth / 2,
    '一時停止の画面で左右を変える');
  const step = n => $('#hint').textContent.includes(`${n} / 4`);
  const at = () => {
    const c = w.cam.position, h = game.mobs[0].head;
    st.yaw = Math.atan2(c.x - h.x, c.z - h.z);
    st.pitch = Math.atan2(h.y - c.y, Math.hypot(h.x - c.x, h.z - c.z));
  };
  const checkTutorialAim = async mode => {
    await advance(400, () => step(1));
    check(st.mode === mode && st.touch && step(1) && $('#cross').classList.contains('on') && !st.ready && !st.shots, mode + ' 練習1で照準だけを出す');
    st.yaw += 0.2;
    await advance(2);
    await advance(200, () => (at(), step(2)));
    finger('#fire', 'pointerdown', 8, 300);
    await advance(40, () => (at(), game.mobs[0].hp < 3));
    check(game.mobs[0].hp < 3, mode + ' 練習で頭に命中しなかった');
    finger('#ammo', 'pointerdown', 9, 300);
    await advance(160, () => step(4));
    check(step(4), 'チュートリアルで早く弾を込めた時');
    // 前の段階から押しっぱなしの指は、再び撃てるようになっても押し直すまで無効。
    await advance(80, () => !st.lock);
    at();
    st.yaw += 0.1;
    const heldYaw = st.yaw, heldPitch = st.pitch, heldShots = st.shots;
    await advance(1);
    check(st.ready && st.shots === heldShots && st.yaw === heldYaw && st.pitch === heldPitch,
      mode + ' 無効な引き金で照準が動いたか発砲した');
    finger('#fire', 'pointerup', 8, 300);
    finger('#fire', 'pointerdown', 8, 300);
    await advance(1);
    finger('#fire', 'pointerup', 8, 300);
    check(st.shots === heldShots + 1 && st.yaw < heldYaw, mode + ' 押し直しても発砲と照準補助が戻らない');
  };
  await checkTutorialAim('normal');
  await from({ mode: 'hard', stage: 'first', lost: 0, cores: [], cp: 0 });
  await checkTutorialAim('hard');
  localStorage.clear();
  st.mode = 'normal';

  // 「スキップ」は、初めての時から出る。飛ばした後は、会話を聞き終えた時と同じく戦いが始まる
  const scene = () => 'skip' in document.documentElement.dataset;
  toTitle();
  localStorage.clear();
  localStorage.setItem(KEY, JSON.stringify({ stage: 'boss', loop: 1, cp: 9, met: 0, mem: 1, lost: 0, cores: [], said: {} }));
  resumeButton();
  $('#resume').click();
  await lit();
  await advance(100, scene);
  check(scene(), '初めてのボスの会話で、スキップが出ない');
  $('#skip').click();
  await advance(120, () => st.fight);
  check(st.fight && !scene() && st.met === 1 && game.boss.left === 4, '会話を飛ばした後のボス戦');

  check(!asks(), '選んだ後に、もう一度聞いた');

  // 999回目の1体目は練習。敵は待っていて、飛ばすと襲ってくる。やられて続ける時は、くり返さない
  for (const jump of [false, true]) {
    toTitle();
    localStorage.setItem('irregular.rec', JSON.stringify({ shots: 2, hits: 1 }));
    localStorage.setItem(KEY, JSON.stringify({ stage: 'first', loop: 1, cp: 0, met: 0, mem: 1, lost: 0, cores: [], said: {} }));
    resumeButton();
    $('#resume').click();
    await lit();
    await advance(400, () => game.mobs[0]?.halt && scene());
    await advance(200);
    const m = game.mobs[0];
    check(m?.halt && st.lock && m.st === 'go' && st.hp === 3, '練習の間に敵が襲った');
    if (!jump) continue;
    key('Enter');
    key('Enter', false);
    await advance(10);
    check(!m.halt && !st.lock && !scene() && load().said.tut === 1, '練習を飛ばした後');
    check($('#hint').textContent.includes('撃つ') && !st.shots && record().shots > 0, '前回の発砲で次の案内が消えた');
    await advance(45);
    check(!m.blows && st.ready, '練習中にノーマルの猶予を使い切った');
    await advance(300, () => m.st === 'atk');
    check(m.st === 'atk', '練習の後に敵が襲わない');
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
