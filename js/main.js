// 進行・操作・画面表示
import * as THREE from 'three';
import { World, U, setU, L, W, H } from './world.js';
import { Mob, Boss, Arms, Bits, clamp, smooth, lerp, rnd } from './actors.js';
import { Audio } from './audio.js';
const $ = s => document.querySelector(s), doc = document.documentElement, V = THREE.Vector3, { sin, cos, PI, abs, min, max, sign, exp } = Math;
const EYE = 1.62, FREE = .95, MAG = 12, KEY = 'irregular.v1', REST = .28;
const w = new World($('#gl')), snd = new Audio(), fx = w.fx;
const st = { t: 0, scr: 'title', run: 0, loop: 1, s: 2, yaw: 0, pitch: 0, roll: 0, eye: EYE, hp: 3, inv: 0, cp: 0, ammo: MAG, reload: 0, fireT: 0, gun: false, canMove: false, canLook: false, canFire: false, move: 0, auto: false, force: 0, forced: 0, bug: false, turns: 0, shake: 0, kills: 0, touch: matchMedia('(pointer:coarse)').matches, stage: 'wake', shots: 0, body: 0, calm: matchMedia('(prefers-reduced-motion:reduce)').matches, sens: 1, red: 0, dark: 0, title: true };
let arms, bits, mobs = [], boss = null, orbs = [], ready = false, bmusic = false;

// ---- 進行の土台: 一時停止中は進まない待ち時間。やり直すと古い進行は止まる ----
class Stop extends Error { }
const waits = new Set(), chk = r => { if (r !== st.run) throw new Stop(); };
const until = (fn, r = st.run) => new Promise((ok, ng) => waits.add({ fn, ok, ng, r })), wait = (s, r) => { const e = st.t + s; return until(() => st.t >= e, r); };
const anim = (d, fn) => { const a = st.t; return until(() => { const k = clamp((st.t - a) / d); fn(k); return k >= 1; }); };
function tickWaits() { for (const q of [...waits]) { if (q.r !== st.run) { waits.delete(q); q.ng(new Stop()); } else { let v; try { v = q.fn(); } catch (e) { waits.delete(q); q.ng(e); continue; } if (v) { waits.delete(q); q.ok(v); } } } }
const go = fn => { st.run++; fn().catch(e => { if (!(e instanceof Stop)) { console.error(e); } }); };
const screen = n => { st.scr = n; doc.dataset.screen = n; }, on = (q, v = true) => $(q).classList.toggle('on', v);
const save = s => { try { localStorage.setItem(KEY, JSON.stringify({ stage: s, loop: st.loop, cp: st.cp })); } catch { } }, load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };

// ---- 文字 ----
const capP = $('#cap p'); let capEnd = 0, tapped = 0;
function cap(text, d = 2.6, who = '') { capP.textContent = text; capP.className = 'on ' + who; capEnd = st.t + d; }
async function say(text, d) { cap(text, d ?? 1.1 + text.length * .11); const e = capEnd, a = st.t; await until(() => st.t >= e - .15 || (tapped > a + .35)); tapped = 0; }
async function bossSay(id, text) { const h = snd.play(id, 1, { key: 1 }), d = h ? h.dur - .55 : 1.4 + text.length * .13; cap(`「${text}」`, d + .5, 'boss'); if (boss) boss.talk = 1; const a = st.t; await until(() => st.t >= a + d || tapped > a + .5); if (st.t < a + d - .1) h?.stop(.12); tapped = 0; if (boss) boss.talk = .15; await wait(.25); }
const hint = t => { $('#hint').textContent = t || ''; on('#hint', !!t); };
async function mission(text, count) { $('#toast b').textContent = text; on('#toast'); snd.play('mission', .8); $('#mText').textContent = text; $('#mCount').textContent = count ?? ''; const r = st.run; wait(3.1, r).then(() => { on('#toast', false); on('#mission'); }, () => on('#toast', false)); await wait(1.2); }
const T = (touch, mouse) => st.touch ? touch : mouse;

// ---- 操作 ----
const ptr = new Map(), look = new THREE.Vector2(), frameLook = new THREE.Vector2(), keys = new Set(), cv = $('#gl'); let press = null;
cv.addEventListener('pointerdown', e => {
  if (st.scr !== 'play') return; e.preventDefault(); tapped = st.t; st.touch = e.pointerType !== 'mouse'; pickup();
  if (e.pointerType === 'mouse') { if (document.pointerLockElement !== cv) { try { cv.requestPointerLock?.()?.catch?.(() => { }); } catch { } } press = { id: e.pointerId, mouse: true, on: true, t: st.t }; return; }
  if (press) return; try { cv.setPointerCapture(e.pointerId); } catch { } press = { id: e.pointerId, x: e.clientX, y: e.clientY, still: st.t, ax: e.clientX, ay: e.clientY, on: false };
});
addEventListener('pointermove', e => {
  if (st.scr !== 'play') return;
  if (e.pointerType === 'mouse') { const k = .0021 * st.sens; look.x += e.movementX * k; look.y += e.movementY * k; return; }
  if (!press || press.id !== e.pointerId) return; const k = (press.on ? .0034 : .0052) * st.sens * (390 / clamp(min(innerWidth, innerHeight), 330, 520)); look.x += (e.clientX - press.x) * k; look.y += (e.clientY - press.y) * k; press.x = e.clientX; press.y = e.clientY;
  if (Math.hypot(e.clientX - press.ax, e.clientY - press.ay) > 7) { press.ax = e.clientX; press.ay = e.clientY; press.still = st.t; }
});
const release = e => { if (press && (!e || press.id === e.pointerId)) press = null; };
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(n, release);
const goB = $('#go'); let goDown = 0;
goB.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { goB.setPointerCapture(e.pointerId); } catch { } st.auto = st.auto ? null : false; goDown = performance.now(); goB.classList.add('held'); keys.add('go'); });
const goUp = () => { if (!keys.delete('go')) return; goB.classList.remove('held'); if (performance.now() - goDown < 230 && st.auto !== null) st.auto = true; else st.auto = false; goB.classList.toggle('lock', !!st.auto); };
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) goB.addEventListener(n, goUp);
goB.addEventListener('click', e => { if (e.detail === 0) { st.auto = !st.auto; goB.classList.toggle('lock', st.auto); } });
addEventListener('keydown', e => { if (e.repeat) return; keys.add(e.code); if (st.scr === 'play') { if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (e.code === 'KeyE') pickup(); if (e.code === 'KeyR') reload(); if (e.code === 'Enter') tapped = st.t; } if (e.code === 'Escape' || e.code === 'KeyP') st.scr === 'pause' ? unpause() : st.scr === 'play' && pause(); });
addEventListener('keyup', e => keys.delete(e.code));
const letGo = () => { press = null; keys.clear(); goB.classList.remove('held', 'lock'); st.auto = false; look.set(0, 0); };
addEventListener('blur', letGo); addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => { if (st.scr === 'play') e.preventDefault(); });

// ---- 一時停止 ----
let locked = false; const freeMouse = () => { locked = false; document.exitPointerLock?.(); };
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) locked = true; else if (locked) { locked = false; pause(); } }); // Escでマウスが外れたら止める
let before = null; const vid = $('#vid');
function pause() { if (st.scr !== 'play' && st.scr !== 'video') return; before = st.scr; letGo(); vid.pause(); snd.pause(true); freeMouse(); screen('pause'); }
function unpause() { if (st.scr !== 'pause') return; screen(before); snd.pause(false); if (before === 'video') vid.play().catch(() => { }); last = performance.now(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (st.scr === 'play' || st.scr === 'video') pause(); else { snd.pause(true); } } else if (st.scr !== 'pause') { snd.pause(false); last = performance.now(); } });
$('#menu').onclick = pause; $('#back').onclick = () => { snd.unlock(); unpause(); };
$('#vol').oninput = e => { snd.setVol(e.target.value / 100); keep(); }; $('#sens').oninput = e => { st.sens = e.target.value / 100; keep(); }; $('#calm').onchange = e => { st.calm = e.target.checked; keep(); };
const keep = () => { try { localStorage.setItem(KEY + '.set', JSON.stringify({ vol: $('#vol').value, sens: $('#sens').value, calm: st.calm })); } catch { } };
try { const q = JSON.parse(localStorage.getItem(KEY + '.set')); if (q) { $('#vol').value = q.vol; $('#sens').value = q.sens; st.calm = q.calm; } } catch { } snd.vol = $('#vol').value / 100; st.sens = $('#sens').value / 100; $('#calm').checked = st.calm;

// ---- 銃 ----
let near = false;
function pickup() { if (near && st.pickOk) { st.pickOk = false; st.picked = true; } }
$('#pick').onclick = pickup;
function reload() { if (!st.gun || st.reload > 0 || st.ammo === MAG) return; st.reload = 1.4; arms.play('reload'); snd.play('reload', .8); }
const ray = { o: new V(), d: new V() }, tmp = new V(), decals = [];
const decT = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 30); g.addColorStop(0, '#000'); g.addColorStop(.25, 'rgba(10,10,10,.95)'); g.addColorStop(.38, 'rgba(120,120,115,.7)'); g.addColorStop(1, 'rgba(90,90,85,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
function wallHit() {                              // 廊下の箱のどこへ当たったか
  const { o, d } = ray; let t = 60, n = new V(); const tr = (v, dv, p, nx, ny) => { if (abs(dv) < 1e-5) return; const q = (p - v) / dv; if (q > 0 && q < t) { t = q; n.set(nx, ny, 0); } };
  tr(o.x, d.x, -W / 2, 1, 0); tr(o.x, d.x, W / 2, -1, 0); tr(o.y, d.y, 0, 0, 1); tr(o.y, d.y, H, 0, -1); const p = o.clone().addScaledVector(d, t); if (t > 45) return null; const m = ((-p.z % L) + L) % L; if (n.x && p.y < 2.15 && ((n.x > 0 && m > 5.2 && m < 6.4) || (n.x < 0 && m > 1.6 && m < 2.8))) return null; return { t, p, n };
}
function decal(h) { let m = decals.length > 26 ? decals.shift() : new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: decT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.scale.setScalar(rnd(.045, .07)); m.position.copy(h.p).addScaledVector(h.n, .004); m.lookAt(tmp.copy(h.p).add(h.n)); w.scene.add(m); decals.push(m); }
function fire() {
  st.ammo--; st.fireT = .19; st.shots++; arms.fire(); snd.play('shot', .75, { rate: rnd(.96, 1.04) }); w.muzzle.intensity = 7; if (!st.calm) st.shake = max(st.shake, .12);
  w.cam.updateMatrixWorld(); w.cam.getWorldPosition(ray.o); w.cam.getWorldDirection(ray.d); const wl = wallHit(); let best = wl ? { t: wl.t, wall: wl } : { t: 99 };
  for (const m of mobs) { const h = m.hit(ray.o, ray.d, st.touch); if (h && h.t < best.t) best = { ...h, mob: m }; } for (const o of orbs) { tmp.copy(o.m.position).sub(ray.o); const t = tmp.dot(ray.d), q = tmp.lengthSq() - t * t, r = st.touch ? .30 : .23; if (t > 0 && q < r * r && t - .2 < best.t) best = { t, orb: o }; } if (boss && st.fight) { const h = boss.hit(ray.o, ray.d, st.touch); if (h && h.t < best.t) best = { ...h, boss: 1 }; }
  const p = ray.o.clone().addScaledVector(ray.d, best.t), back = ray.d.clone().multiplyScalar(-.6), X = $('#cross i'), mark = c => { X.className = ''; void X.offsetWidth; X.className = c; };
  if (best.mob) { const m = best.mob; m.hurt(best.head, best.part); if (best.head) { mark('kill'); snd.play('head', 1); bits.add(m.head, 60, [0x0a0a0c, 0xff3b2a, 0x36e6ff, 0x1a1012], { v: 3.4, s: .05, r: .1, hot: 1.6 }); killed(m); } else { st.body++; mark('hit'); snd.play('hit', .8); bits.add(p, 9, [0x120a0c, 0x2b1216], { v: 1.6, dir: back }); } }
  else if (best.orb) { best.orb.dead = true; mark('hit'); snd.play('orb', .6, { rate: 1.5 }); bits.add(best.orb.m.position, 26, [0xff3b2a, 0xffb070], { v: 2.6, hot: 3, g: 1 }); }
  else if (best.boss) { if (best.core >= 0) coreHit(best.core, p); else { mark('hit'); snd.play('clank', .22, { rate: 2.2 }); bits.add(p, 7, [0xffc27a], { v: 2, dir: back, hot: 3 }); } }
  else if (best.wall) { decal(best.wall); bits.add(p, 9, [0xa8aca4, 0x6e726c, 0xffc27a], { v: 1.4, dir: best.wall.n, s: .018 }); }
}
function coreHit(i, p) { const c = boss.cores[i]; c.hp--; c.f = 1; st.rushHits = (st.rushHits || 0) + 1; bits.add(p, 14, [0xff3b2a, 0xffb070, 0x14121a], { v: 2.4, hot: 2.4 }); const X = $('#cross i'); X.className = ''; void X.offsetWidth; X.className = 'hit'; snd.play('hit', .7, { rate: 1.6 }); if (c.hp <= 0) { boss.breakCore(i); X.className = 'kill'; snd.play('core', 1, { key: 1 }); snd.play('roar', .5); bits.add(c.p, 120, [0x14121a, 0xff3b2a, 0xffd0a0, 0x0a0a0c], { v: 4.4, s: .06, r: .1, hot: 2 }); w.red.intensity = 12; if (!st.calm) st.shake = .7; fx.glitch = max(fx.glitch, .5); st.fight.broke = true; heal(1); } coreUI(); }
const coreUI = () => { $('#cores').innerHTML = boss ? boss.cores.map(c => `<div class="${c.hp <= 0 ? 'x' : ''}"><i style="--v:${max(0, c.hp / c.max) * 100}%"></i>${c.name}</div>`).join('') : ''; };
// 体力はハート3つ。3体目と7体目で、記録と回復
const HEART = (() => { const g = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'], d = f => g.map((r, y) => [...r].map((c, x) => f(c, x, y) ? `M${x} ${y}h1v1h-1z` : '').join('')).join(''); return `<svg viewBox="-1 -1 9 8" shape-rendering="crispEdges" aria-hidden="true"><path class="o" d="${d(c => c === 'X')}"/><path class="f" d="${d(c => c === 'X')}"/><path class="s" d="${d((c, x, y) => c === 'X' && (y > 3 || (y > 1 && x > 4)))}"/><path class="h" d="M1 1h1v1h-1z"/></svg>`; })();
function hearts(ev) { const h = $('#hearts'); if (!h.children.length) h.innerHTML = `<i>${HEART}</i>`.repeat(3); [...h.children].forEach((e, i) => { const on = i < st.hp; if (ev === 'off' && i === st.hp) e.className = 'lost'; else if (ev === 'on' && on && !e.classList.contains('full')) e.className = 'full gain'; else if (ev !== 'off' || on) e.className = on ? 'full' : ''; }); h.setAttribute('aria-label', `体力 残り${max(0, st.hp)}`); h.classList.toggle('low', st.hp === 1); }
function heal(n) { if (st.hp <= 0 || st.hp >= 3) return; st.hp = min(3, st.hp + n); snd.play('hearton', .7); hearts('on'); }
function killed(m) { st.kills++; if (!st.count) return; $('#mCount').textContent = `${min(10, st.kills)} / 10`; if (st.kills === 3 || st.kills === 7) { st.cp = st.kills; save('ten'); const r = st.run; wait(.7, r).then(() => { on('#save'); snd.play('save', .7); heal(3); return wait(2.4, r); }).then(() => on('#save', false), () => on('#save', false)); } }
function damage(n = 1, px = 0) { if (st.hp <= 0 || st.safe || st.inv > 0) return; st.hp -= 1; st.inv = 1.3; fx.hurt = 1; snd.play('hurt', .9); snd.play('heartoff', .6); hearts('off'); if (!st.calm) st.shake = .8; look.x += rnd(-.10, .10); look.y += rnd(-.06, .04); if (st.hp <= 0) die(); }
function die() { const stage = st.stage; go(async () => { st.canFire = st.canMove = st.canLook = false; snd.play('off', .6); const y0 = st.eye; st.gun = false; await anim(1.1, k => { st.eye = lerp(y0, .28, k * k); st.roll = k * 1.1; fx.fade = k * .75; fx.mono = k; }); snd.silence(.5); bmusic = false; freeMouse(); $('#retry small').textContent = label(stage, st.cp); screen('dead'); st.stage = stage; }); }
const G = { damage, snd, thud() { snd.play('burst', .6, { rate: 1.3 }); if (!st.calm) st.shake = .5; } };

// ---- 振り返り ----
function shove(big) { st.force = 1; st.forced++; st.fy = st.yaw; st.fp = st.pitch; snd.play('force', 1, { key: 1 }); fx.glitch = big ? .9 : .6; if (!st.calm) st.shake = .5; }
// 1匹目を倒した後は、力が弱まる。大きく1回動かすたびに、1回ぶん振り返れる
const SPIN = 1.12;
function turning(dt) {
  frameLook.copy(look); look.set(0, 0); let dx = frameLook.x, dy = frameLook.y; if (keys.has('ArrowLeft')) dx -= dt * 1.9; if (keys.has('ArrowRight')) dx += dt * 1.9; if (!st.canLook) { dx = dy = 0; frameLook.set(0, 0); }
  if (st.spin) {
    const q = st.spin; q.t += dt; const k = min(1, q.t / .46); st.yaw = lerp(q.y, q.d * PI * .94, 1 - (1 - k) ** 3); st.pitch *= .9; fx.glitch = .22 + .3 * k; fx.warp = st.turns * .10 + .10 * sin(k * PI); frameLook.set(0, 0);
    if (q.t > .62) { st.spin = null; if (st.turns >= 3) st.out = true; else { fx.warp = st.turns * .08; shove(true); } } return;
  }
  if (st.force > 0) { st.force = max(0, st.force - dt / .6); const k = 1 - st.force, e = 1 - (1 - k) ** 4; st.yaw = st.fy * (1 - e) + sin(k * 40) * .02 * (1 - k); st.pitch = st.fp * (1 - e); if (st.force === 0) fx.glitch = 0; return; }
  const y0 = st.yaw, out = sign(-dx) === sign(y0); let over = max(0, abs(y0) - FREE);
  if (st.bug) {
    if (out && abs(y0) > .30 && st.touch) dx *= 1.45; st.yaw -= dx; st.pitch = clamp(st.pitch - dy, -1.15, 1.15); const a = abs(st.yaw); fx.glitch = max(fx.glitch * .86, .5 * smooth(.75, SPIN, a));
    if (a > SPIN && !st.out) { st.turns++; hint(''); st.spin = { t: 0, y: st.yaw, d: sign(st.yaw) }; snd.play('warp', .35, { rate: 1.5 + st.turns * .2 }); } return;
  }
  if (over && out) dx *= .42; st.yaw -= dx; st.pitch = clamp(st.pitch - dy, -1.15, 1.15); over = max(0, abs(st.yaw) - FREE);
  if (over) { fx.glitch = max(fx.glitch * .9, min(.7, over * 1.1)); if (!st.calm) st.shake = max(st.shake, over * .16); st.yaw -= sign(st.yaw) * min(over, dt * (.5 + over * 2.2)); if (over > .34 || (st.push = (st.push || 0) + dt) > .45) { st.push = 0; shove(false); } } else { st.push = 0; fx.glitch *= .86; }
}

// ---- 毎コマ ----
let last = performance.now(), slow = 0, fc = 0;
function lights(k) { let v = 1; const h = abs(sin(k * 127.1 + 3.7)) * 43758.5 % 1, t = st.t; if (h > .72) v = .55 + .45 * (sin(t * 31 + k) > -.3 ? 1 : 0) * (sin(t * 2.3 + k * 9) > .55 ? .5 : 1); else if (h < .16) v = .16; if (st.calm && h > .72) v = .8; if (k < 1) v = 1; const c = Math.floor(st.s / L); if (st.dark) v *= 1 - st.dark * smooth(-1, 5, k - c) * .96; return v * (1 - .35 * st.red); }
function step(dt) {
  st.t += dt; U.time.value = st.t % 1000; if (capEnd && st.t > capEnd) { capP.classList.remove('on'); capEnd = 0; }
  turning(dt); st.shake *= exp(-dt * 6);
  const wantGo = st.canMove && !st.force && abs(st.yaw) < FREE + .1 && !st.spin && (keys.has('go') || st.auto || keys.has('KeyW') || keys.has('ArrowUp')); st.move = lerp(st.move, wantGo ? 1 : 0, min(1, dt * 8)); let v = st.move * 1.95 * dt, stop = 1e9;
  for (const m of mobs) if (!m.dead) { const D = -m.g.position.z - st.s; if (D > -.5) stop = min(stop, st.s + max(0, D - (m.st === 'wait' ? 2 : 1.3))); } if (st.wall) stop = min(stop, st.wall); const s0 = st.s; st.s = max(st.s, min(st.s + v, stop)); const real = clamp((st.s - s0) / (1.95 * dt + 1e-6));
  st.walked = (st.walked || 0) + (st.s - s0); if (st.walked > .82) { st.walked = 0; snd.play('step' + (Math.random() * 3 | 0), .5, { rate: rnd(.92, 1.08) }); }
  st.inv -= dt; const low = st.hp === 1 && !st.safe; fx.hurt = max(low ? .34 + .08 * sin(st.t * 5.6) : 0, fx.hurt - dt * 1.6); if (low && st.canFire && st.t > (st.beatT || 0)) { st.beatT = st.t + 1.12; snd.play('heart', .55); }
  if (st.reload > 0) { st.reload -= dt; if (st.reload <= 0) { st.ammo = MAG; arms.play('hold'); } } st.fireT -= dt;
  if (press && !press.on && st.t - press.still > .17) press.on = true;
  if (st.canFire && st.gun && (press?.on || keys.has('Space')) && st.fireT <= 0 && st.reload <= 0 && !st.force && !st.spin) { if (st.ammo > 0) fire(); else reload(); } if (st.gun && st.ammo <= 0 && st.reload <= 0 && st.fireT < -.05) reload();
  const c = w.cam, sh = st.shake * (st.calm ? .2 : 1), t = st.t; c.position.set(sin(arms.bob * .5) * .02 * st.move, st.eye + abs(sin(arms.bob * .5)) * .03 * st.move + sin(t * 1.3) * .004 + sh * .02 * sin(t * 57), -st.s); c.rotation.set(st.pitch + arms.rec * .018 + sh * .02 * sin(t * 71), st.yaw + sh * .02 * sin(t * 63), st.roll + sh * .025 * sin(t * 49));
  w.behind = !(st.bug && abs(st.yaw) > SPIN); w.place(st.s); w.setLights(lights); U.tint.value.setRGB(1, 1 - .62 * st.red, 1 - .70 * st.red); w.muzzle.position.copy(arms.muz); w.muzzle.intensity *= exp(-dt * 26); w.red.intensity = lerp(w.red.intensity, boss ? st.red * 2.4 : 0, dt * 3); if (boss) w.red.position.set(boss.x, 1.6, boss.g.position.z + .9);
  arms.update(dt, frameLook, real); c.updateMatrixWorld(); for (const m of mobs) m.update(dt, st, G); mobs = mobs.filter(m => !m.gone); if (boss) boss.update(dt); orbStep(dt); bits.update(dt);
  $('#ammo b').textContent = st.reload > 0 ? '…' : st.ammo; on('#cross', st.gun && st.canFire); on('#hearts', st.gun && !st.safe); on('#ammo', st.gun && st.canFire); on('#go', st.canMove); on('#pick', near && !!st.pickOk); tickWaits();
}
function tick(dt) {                              // 映像や文字だけの画面では、廊下を動かさない
  if (st.scr === 'play' || st.scr === 'title') return step(dt);
  if (st.scr === 'pause' || st.scr === 'dead') return;
  st.t += dt; if (capEnd && st.t > capEnd) { capP.classList.remove('on'); capEnd = 0; } tickWaits();
}
function frame(now) {
  requestAnimationFrame(frame); let dt = min(.05, (now - last) / 1000); last = now; if (!ready || dt <= 0) return; if (st.scr === 'pause' || st.scr === 'dead' || document.hidden) return;
  if (st.manual) return; tick(dt); if (st.scr === 'play' || st.scr === 'title') w.render(); else return;
  // 重い時は描く細かさを下げる
  if (++fc > 40) { slow = slow * .95 + dt * .05; if (fc % 90 === 0) { const q = w.scale; if (slow > .026 && q > .55) w.scale = max(.55, q - .12); else if (slow < .0175 && q < 1) w.scale = min(1, q + .05); if (q !== w.scale) size(); } } else slow = dt;
}
const size = () => w.resize(innerWidth, innerHeight, devicePixelRatio || 1); addEventListener('resize', size);

// ---- ボスの弾 ----
const orbG = new THREE.IcosahedronGeometry(.13, 1);
function orb(x, y) { const m = new THREE.Mesh(orbG, new THREE.MeshBasicMaterial({ color: new THREE.Color(7, .9, .4) })); m.position.set(x, y, boss.g.position.z + .7); w.scene.add(m); orbs.push({ m, t: 0 }); snd.play('orb', .7, { pan: x }); }
function orbStep(dt) { for (const o of orbs) { o.t += dt; const p = o.m.position; p.z += dt * (boss?.left <= 2 ? 4.9 : 4); p.x = lerp(p.x, 0, dt * 1.1); p.y = lerp(p.y, st.eye - .08, dt * 1.1); o.m.rotation.x += dt * 9; o.m.rotation.y += dt * 7; o.m.scale.setScalar(1 + sin(o.t * 30) * .12); if (Math.random() < dt * 30) bits.add(p, 1, [0xff3b2a], { v: .5, g: -.4, hot: 3, s: .02 }); if (p.z > -st.s - .35) { if (!o.dead) damage(1); o.dead = true; } if (o.dead) w.scene.remove(o.m); } orbs = orbs.filter(o => !o.dead); }

// ---- 場面 ----
function reset(s) {
  st.title = false; for (const m of mobs) if (!m.gone) m.remove(); mobs = []; if (boss) { boss.remove(); boss = null; } for (const o of orbs) w.scene.remove(o.m); orbs = []; for (const d of decals) w.scene.remove(d); decals.length = 0; for (const k in fx) fx[k] = 0; snd.silence(.1); bmusic = false; letGo();
  $('#cap').classList.remove('up'); Object.assign(st, { s, yaw: 0, pitch: 0, roll: 0, eye: EYE, hp: 3, inv: 0, spin: null, ammo: MAG, reload: 0, gun: false, canMove: false, canLook: false, canFire: false, move: 0, auto: false, force: 0, forced: 0, bug: false, turns: 0, out: false, kills: 0, count: false, wall: 0, red: 0, dark: 0, fight: null, pickOk: false, picked: false, safe: false, body: 0, shake: 0 }); near = false; arms.show(false, false); arms.pick.visible = false; setU(arms.root, 'uDis', 0); setU(arms.root, 'uGame', REST); on('#mission', false); on('#toast', false); on('#cores', false); $('#cores').innerHTML = ''; hint(''); capP.classList.remove('on'); $('#over').classList.remove('ready'); delete doc.dataset.skip; w.muzzle.intensity = 0;
}
function giveGun() { st.gun = true; hearts(); st.canFire = true; arms.show(true, true); arms.play('hold'); }
let skipF = false; const skippable = v => { skipF = false; if (v) doc.dataset.skip = ''; else delete doc.dataset.skip; }; $('#skip').onclick = () => { skipF = true; };

async function film(src, sound, len, caps) {     // 寝室の映像。再生できない端末でも、時間が来れば先へ進む
  screen('video'); freeMouse(); skipF = false; vid.muted = true; if (!vid.src.endsWith(src)) vid.src = src; try { vid.currentTime = 0; } catch { } vid.classList.add('on'); vid.play().catch(() => { }); const h = snd.play(sound, .9, { key: 1 }), a = st.t; let i = 0;
  await until(() => { const d = vid.duration, L = d > 1 && d < 120 ? d - .1 : len, t = vid.readyState > 1 && vid.currentTime > 0 ? vid.currentTime : st.t - a; while (i < caps.length && t >= caps[i][0]) { cap(caps[i][1], caps[i][2]); i++; } return skipF || vid.ended || st.t - a > L + 4 || t >= L; }); if (skipF) h?.stop(.2); capP.classList.remove('on'); vid.pause();
}
const openSrc = () => innerWidth < innerHeight ? 'media/opening_tall.mp4' : 'media/opening.mp4'; // 縦の画面には縦長の映像
const sysSay = async () => { const h = snd.play('sys1', 1, { key: 1 }); await wait(.7); cap('ログインしました。', 2.2, 'sys'); await wait(h ? h.dur - 1.5 : 2.4); };   // 機械の案内音声
async function opening() { st.loop = 1; st.cp = 0; await film(openSrc(), 'open', 14.2, []); reset(2); fx.lid = 1; screen('play'); vid.classList.remove('on'); await wait(.5); await sysSay(); await wake(); }

async function wake() {
  st.cp = 0; st.stage = 'wake'; save('wake'); const again = st.loop > 1; reset(2); st.stage = 'wake'; screen('play'); snd.loop('hum', .5, 2); fx.lid = 1; fx.blur = 1; st.eye = .2; st.pitch = 1.25; st.roll = .12; skippable(true); let quit = false;
  const body = async () => {
    await wait(.9); await anim(.9, k => fx.lid = 1 - smooth(0, 1, k) * .45); await anim(.35, k => fx.lid = .55 + k * .45); await wait(.3); await anim(.8, k => { fx.lid = 1 - smooth(0, 1, k); }); await anim(1.2, k => fx.blur = 1 - k);
    await say(again ? '……また、この天井だ。' : '……天井が、ちがう。', 2.2); snd.play('step0', .3); await anim(2.4, k => { const e = smooth(0, 1, k); st.eye = lerp(.2, EYE, e); st.pitch = lerp(1.25, 0, smooth(.05, .8, k)); st.roll = lerp(.12, 0, e) + sin(k * PI) * .06; fx.blur = max(0, sin(k * PI) * .4); });
    if (!again) { await say('……どこだ、ここ。', 2.2); await hands(); } else { await say('覚えてる。……ぜんぶ、覚えてる。', 2.8); }
  };
  let done = false; body().then(() => done = true, e => { if (!(e instanceof Stop)) console.error(e); }); await until(() => done || skipF); if (!done) { st.run++; const id = st.run; await Promise.resolve(); chk(id); capP.classList.remove('on'); arms.show(false, false); setU(arms.root, 'uGame', REST); setU(arms.root, 'uScan', -9); fx.lid = fx.blur = fx.gamey = fx.glitch = 0; st.eye = EYE; st.pitch = st.roll = 0; }
  skippable(false); again ? await loopStart() : await lookBack();
}
async function hands() {                          // 自分の手を見る。字幕は手に重ならないよう上へ
  $('#cap').classList.add('up');
  arms.show(true, false); setU(arms.root, 'uGame', 0); st.pitch = -.12; const D = arms.play('look'), a = st.t; let n = 0; const line = [[.9, '手……自分の、手だよな。', 1.7], [2.5, '……え？', 1.0], [3.7, '肌が、角ばってる……。', 1.8], [5.6, 'なんだこれ……ゲームの絵みたいだ！', 2.4]];
  await until(() => { const t = st.t - a; while (n < line.length && t > line[n][0]) { cap(line[n][1], line[n][2]); if (n === 1) { snd.play('glitch', .8); snd.play('gasp', .7); if (!st.calm) st.shake = .35; } if (n === 3) snd.play('heart', 1); n++; } const g = smooth(2.4, 4.6, t); setU(arms.root, 'uGame', t > 6.6 ? lerp(1, REST, smooth(6.6, 7.6, t)) : g); setU(arms.root, 'uScan', lerp(.75, -.45, clamp((t - 2.3) / 2.6))); fx.glitch = (t > 2.4 && t < 2.75) || (t > 4.4 && t < 4.6) ? .5 : 0; fx.gamey = t > 2.45 && t < 2.6 ? .8 : 0; st.pitch = -.12 - .06 * smooth(5, 5.6, t); return t > D - .1; });
  $('#cap').classList.remove('up'); arms.show(false, false); st.pitch = 0; fx.gamey = fx.glitch = 0;
}
async function lookBack() {
  st.canLook = true; hint(T('ドラッグで見回す', 'マウスで見回す')); await wait(2.6); cap('後ろは、どうなってる……？', 3); hint(T('後ろへドラッグして、振り返る', 'マウスを横へ動かして、振り返る')); const n = st.forced, a = st.t; await until(() => st.forced > n || st.t - a > 16); if (st.forced === n) { shove(false); } hint(''); await wait(.8); await say('っ……！　体が、勝手に前を向く……。', 3);
  await gunFalls(false); await takeGun(); await first();
}
async function gunFalls(lying) {                  // 何もない空間に銃が現れて、落ちる
  const g = arms.pick, z = -(st.s + (lying ? 2.4 : 2.7)); g.visible = true; g.position.set(.06, 1.35, z); g.rotation.set(0, PI * .75, 0); setU(g, 'uGame', .4);
  if (lying) { g.position.y = .025; g.rotation.set(0, 2.3, PI / 2); setU(g, 'uDis', 0); return; }
  setU(g, 'uDis', 1); snd.play('spawn', .9); let q = 0; await anim(1.5, k => { setU(g, 'uDis', 1 - k); g.rotation.y += .02; g.position.y = 1.35 + sin(k * 5) * .02; if (st.t > q) { q = st.t + .03; bits.add(g.position, 4, [0x36e6ff, 0xffffff], { v: .5, r: .35, g: -.3, s: .02, hot: 2.4, life: .5 }); } fx.glitch = k > .1 && k < .2 ? .4 : 0; });
  await wait(.35); let vy = 0, hits = 0, y = g.position.y, lt = st.t; const ry = g.rotation.y; await until(() => { const d = st.t - lt; lt = st.t; vy -= 9.8 * d; y += vy * d; if (y < .025) { y = .025; if (vy < -.6) { snd.play(hits ? 'pick' : 'clank', hits ? .3 : .9); bits.add(g.position, 6, [0xffc27a], { hot: 2, v: 1 }); } vy *= -.3; hits++; } g.position.y = y; const k = clamp((1.35 - y) / 1.3); g.rotation.set((1 - min(1, hits)) * k * 2.2, ry + k * .8, hits ? PI / 2 : k * PI / 2); return hits > 3; }); g.position.y = .025;
}
async function takeGun() {
  cap(st.loop > 1 ? '銃だ。……あいつ、ほんとに置いてってくれたのか。' : '銃……？　何もないところから……。', 3); st.canMove = true; st.wall = -arms.pick.position.z - .95; st.pickOk = true; hint(T('「進む」を押して、銃に近づく', 'W か ↑ で、銃に近づく')); let ok = false; await until(() => { near = -arms.pick.position.z - st.s < 1.5; if (near && !ok) { ok = true; hint(''); $('#pick').textContent = T('手に取る', '手に取る［E］'); } if (near && st.pitch > -.35) st.pitch = lerp(st.pitch, -.42, .04); return st.picked; });
  near = false; hint(''); st.canMove = st.canLook = false; const p0 = st.pitch, y0 = st.yaw; arms.show(true, false); const D = arms.play('grab'); let got = false; const e0 = st.eye; await anim(D, k => { const t = k * D; st.eye = e0 - .55 * (smooth(0, .5, t) - smooth(.75, 1.35, t)); st.pitch = lerp(p0, -.75, smooth(0, .45, t)) * (1 - smooth(.8, 1.5, t)); st.yaw = y0 * (1 - k); if (t > .68 && !got) { got = true; arms.pick.visible = false; arms.show(true, true); snd.play('pick', .9); } });
  st.eye = EYE; st.pitch = 0; st.canLook = true; giveGun(); st.wall = st.s + 1.5; st.canMove = true; await wait(.5);
}
async function first() {
  const again = st.loop > 1, redo = st.redo; st.redo = false; st.stage = 'first'; save('first'); st.canLook = st.canMove = true; await mission('目の前の敵を倒せ'); await wait(1.6);
  if (!again && !redo) { await say('なんだか見覚えがある気がするが……思い出せない。', 3.6); await say('まるで、ゲームの世界に迷い込んだみたいだ……。', 3.2); }
  const m = new Mob(w, 'walk', 0, -(st.s + 16), { spd: 1 }); mobs.push(m); m.trigger(snd); st.wall = 0; st.body = 0; cap(again ? '来た。頭だ。' : '……何か、来る。', 2.4); hint(T('長押しで撃つ', 'ボタンを押したままで撃つ')); let h = 0; await until(() => { if (!h && st.body > 2) { h = 1; hint('頭をねらえ'); cap('体に当てても、止まらない……！', 2.4); } if (m.dead && st.shots) return true; return m.dead; });
  hint(''); snd.play('clear', .6); on('#mission', false); await wait(1.4); st.cp = 0; await ten();
}

const PLAN = [[1, 2.2, 'run', 1], [1, 5.8, 'run', -1], [2, 4, 'drop', 0], [2, 7.6, 'rise', .1], [3, 2.2, 'run', 1], [3, 7, 'walk', 0], [3, 4, 'drop', 0], [4, 3.4, 'rise', -.25], [4, 5.8, 'run', -1], [5, 4, 'drop', 0]];
function spawnTen() { const b = Math.floor((st.s + 1) / L); const from = st.cp; st.kills = from; st.count = true; const l = PLAN.slice(from), m0 = l[0][0] - 1; return l.map(([m, y, k, x]) => ({ s: (b + m - m0) * L + y, k, x, m: null })); }
function runTen(list) { for (const q of list) { const d = q.s - st.s; if (!q.m && d < 30) { q.m = new Mob(w, q.k, q.k === 'run' ? 0 : q.x, -q.s, { side: q.k === 'run' ? q.x : 0 }); mobs.push(q.m); } if (q.m && q.m.st === 'wait' && d < { run: 4.6, drop: 5.2, rise: 5.4, walk: 15 }[q.k] && mobs.filter(m => m.active).length < 3) { q.m.trigger(snd); if (q.k !== 'walk' && !st.calm) { st.shake = .45; } } } return st.kills >= 10; }
async function ten() {
  const again = st.loop > 1; st.stage = 'ten'; save('ten'); st.canMove = st.canLook = true; if (!st.gun) giveGun(); st.bug = true; st.turns = 0; const list = spawnTen(); await mission('モンスターを10体倒せ', `${st.cp} / 10`);
  const how = () => hint(T(`後ろへ大きくスワイプ　${st.turns} / 3`, `マウスを横へ大きく動かす　${st.turns} / 3`)); if (again) { cap('……後ろに向かって、三回振り返る。', 3.4); how(); } else { hint(T('「進む」を押して、奥へ', 'W か ↑ で、奥へ')); const s0 = st.s; until(() => st.s > s0 + 2).then(() => hint(''), () => { }); }
  let n = 0, gr = st.t + 5; const lines = again ? ['……一回。', '……二回。'] : ['……今、後ろが見えた？', '力が、弱くなってる……。もう一度。'];
  await until(() => { if (st.turns > n && !st.spin) { n = st.turns; if (n < 3) { cap(lines[n - 1], 2.2); if (again) how(); } } if (st.t > gr) { gr = st.t + rnd(6, 11); snd.play('growl' + (Math.random() * 3 | 0), .16, { rate: .8, pan: rnd(-.8, .8) }); } return st.out || runTen(list); });
  if (st.out) return logout(); // 何周目でも、三回振り返れば抜け出せる
  st.bug = false; fx.warp = 0; snd.play('clear', .7); on('#mission', false); hint(''); await wait(2); if (!again) return bossIn();
  st.canFire = st.canMove = st.canLook = false; await anim(1.4, k => fx.fade = k); await bossSay('e1', '忘れたのか。三回、振り返れ。'); st.cp = 0; await anim(1, k => fx.fade = 1 - k); st.canFire = true; return ten();   // 2周目に振り返らず倒しきった時
}

async function bossIn() {
  st.stage = 'boss'; save('boss'); st.canMove = false; st.canLook = true; if (!st.gun) giveGun(); st.canFire = false; st.pitch *= .3; for (let i = 0; i < 4; i++) { snd.play('off', .35, { rate: .6 + i * .1 }); const a = i / 4; await anim(.35, k => st.dark = a + k / 4); await wait(.28); }
  boss = new Boss(w); const D = { v: 24 }; boss.g.position.z = -(st.s + D.v); snd.play('roar', .5, { rate: .8 }); st.red = 0; let q = st.t; boss.walk = 1; const a = st.t; await until(() => { const k = clamp((st.t - a) / 8.5); D.v = lerp(24, 3.9, k); st.dark = 1 - smooth(.35, .95, k) * .8; boss.g.position.z = -(st.s + D.v); if (st.t > q) { q = st.t + .95; snd.play('step1', .35 + k * .55, { rate: .55 }); } st.yaw *= .97; st.pitch = lerp(st.pitch, .06, .02); return k >= 1; }); boss.walk = 0; await wait(.5);
  await bossSay('b1', 'お前、この世界の存在じゃないな？何者だ'); await say('「私もよく分かってない。目が覚めたら、こんなゲームの世界にいた」', 4.6); await bossSay('b2', 'ゲーム……そういうことか。つまり貴様は、本来存在しないバグだな。'); await bossSay('b3', 'この世界の安定のため、消し去ってやる'); await fight();
}
async function fight() {
  boss.talk = 0; hearts(); coreUI(); snd.play('roar', 1, { key: 1 }); if (!st.calm) st.shake = .8; anim(1.2, k => { st.red = k; st.dark = .2 * (1 - k); }).catch(() => { }); snd.loop('boss', .55, .8, .5 + 14.5454545); bmusic = true; await mission('4つの弱点を壊せ'); await wait(1.6); on('#cores'); on('#mission', false); const F = st.fight = { broke: false }; st.canFire = true; let D = 3.9, i = 0; const place = () => { boss.g.position.z = -(st.s + D); }, B = boss;
  const roam = async (to, x, d) => { const d0 = D, x0 = B.x; B.walk = .8; await anim(d, k => { const e = smooth(0, 1, k); D = lerp(d0, to, e); B.x = lerp(x0, x, e); place(); }); B.walk = 0; };
  while (B.left > 0) {
    const hard = 4 - B.left; await roam(rnd(5.2, 6.6), rnd(-.65, .65), 1.1 - hard * .12); if (B.left <= 0) break;
    const kind = i++ % 4; B.side = -B.side;
    if (kind === 3) { B.play('fan'); await wait(.56); snd.play('swipe1', .8); const n = 3 + (hard > 1 ? 1 : 0); for (let j = 0; j < n && B.left > 0; j++) { orb(B.x + (j / (n - 1) - .5) * 1.9 * B.side, 1.55 + .12 * (j % 2)); await wait(.16); } await wait(1.3 - hard * .12); }
    else if (kind !== 2) { const n = min(4, 1 + (i > 1 ? 1 : 0) + (hard >> 1)); await anim(.7, k => B.cast = smooth(0, 1, k)); for (let j = 0; j < n && B.left > 0; j++) { orb(B.x + (j % 2 ? .75 : -.75) * (.5 + j * .15) * B.side, 2.0 - j * .12); await wait(.42 - hard * .05); } await anim(.35, k => B.cast = 1 - k); await wait(.7 - hard * .12); }
    else { snd.play('roar', .8, { rate: 1.25 }); await anim(.75, k => { B.bow = smooth(0, 1, k); }); st.rushHits = 0; const d0 = D; let back = false; const T0 = 1.75 - hard * .1, a = st.t; let sl = false; await until(() => { const k = clamp((st.t - a) / T0); B.rush = smooth(0, .15, k); B.bow = 1 - B.rush; D = lerp(d0, 1.55, k * k * .5 + k * .5); B.x = lerp(B.x, 0, .06); place(); if (!sl && st.t - a > T0 - .42) { sl = true; B.play('bslash'); snd.play('swipe1', .9, { rate: .8 }); } if (st.rushHits >= 3 || B.left <= 0) { back = true; return true; } return k >= 1; }); B.rush = 0; B.bow = 0; if (!back) { await wait(.09); damage(1); } else { B.act = null; B.stag = 1; } fx.glitch = .5; snd.play('glitch', .7); if (B.left > 0) { await wait(back ? .5 : .25); D = rnd(5.8, 6.8); place(); bits.add(new V(B.x, 1.4, -(st.s + D)), 50, [0xff3b2a, 0x14121a], { r: .6, v: 1.6, hot: 2 }); } await wait(.45); }
  }
  await defeat(D);
}
async function defeat(D) {
  st.canFire = false; st.safe = true; st.fight = null; for (const o of orbs) o.dead = true; on('#cores', false); on('#mission', false); snd.unloop('boss', 1.6); bmusic = false; boss.stag = 1; const d0 = D, x0 = boss.x; boss.walk = .6; await anim(1.6, k => { boss.g.position.z = -(st.s + lerp(d0, 3.6, k)); boss.x = lerp(x0, 0, k); boss.bow = sin(k * PI / 2); st.red = 1 - k * .55; }); boss.walk = 0; boss.unmask(); snd.play('core', .7, { rate: 1.4 }); boss.rig.solve(); bits.add(boss.worldP('head', new V(0, .1, .1), new V()), 90, [0xe8e6de, 0xcfcdc4], { v: 1.8, s: .05, r: .08 });
  await wait(1.2); anim(1.4, k => boss.bow = 1 - k).catch(() => { });
  let vis = 0; const er = (to, d) => { const a = vis; vis = to; anim(d, k => setU(arms.root, 'uDis', lerp(a, to, k))).catch(() => { }); };
  $('#cap').classList.add('up'); snd.play('erase', .8); fx.glitch = .5; er(.30, 3.6); if (!st.calm) st.shake = .4; await wait(.5); fx.glitch = 0; await say('……っ、手が……消えていく……！', 2.8); st.red = .3;
  await bossSay('c1', '私を倒せばゲームクリアでエンディングとなるが、貴様はイレギュラーな存在。'); await bossSay('c2', 'ゲームのルールも適用されず、このまま消えてしまうだろう。'); er(.42, 5); await bossSay('c3', 'ただ、ゲームとは本来人間に楽しく遊んでもらうもの。その人間を消すというのもな……。'); await wait(.5);
  await bossSay('c4', '私の権限でコンテニューとバグを使わせてやる。'); await bossSay('c5', '貴様の存在は一旦消えゲームも始めからになる。記憶が保持されるかは賭けだがな。'); er(.48, 5); await bossSay('c6', 'お前が脱出するためのバグは、1匹目の敵を倒したら“後ろに向かって三回振り返る”んだ。'); await bossSay('c7', '今見つけたバグだから保証はしないが、強制ログアウトのバグになっている。');
  const c8 = bossSay('c8', 'おっと、その持ってる銃だけはゲーム産だな。開始時点に飛ばしておいてやる、手ぶらじゃ何もできんだろう'); boss.cast = .0; anim(1.1, k => boss.cast = sin(k * PI) * .8).catch(() => { }); await wait(1.4).then(() => anim(1.2, k => { setU(arms.gun, 'uDis', lerp(vis, 1.05, k)); if (Math.random() < .5) bits.add(arms.muz, 3, [0x36e6ff, 0xffffff], { v: .7, r: .1, g: -1, hot: 2, s: .015 }); })); snd.play('spawn', .5, { rate: 1.3 }); arms.show(true, false); arms.play('lose'); await c8;
  st.gun = false; er(.84, 6); cap('', .1); await bossSay('c9', 'これはゲームなんだ、楽しめよ。'); await bossSay('c10', 'さぁ体ももうほとんど消えてるな。コンテニューの時間だ。');
  snd.play('erase', .5, { rate: 1.8 }); await anim(1.5, k => { fx.fade = k; fx.glitch = k * .8; }); fx.glitch = 0; $('#cap').classList.remove('up'); st.stage = 'over'; st.loop = 2; save('wake'); snd.silence(.3); await gameOver();
}
async function gameOver() {
  freeMouse(); await wait(.8); screen('over'); snd.play('over', .9); await wait(3.6); $('#over h2').style.opacity = 0; await wait(.9); $('#cap').style.display = 'block'; await bossSay('d1', 'なるほど、お前と私が会ったのは今ので999回目、そこでシステムに破綻が生まれたってわけか。'); await bossSay('d2', '面白い'); await wait(.8); $('#cap').style.display = ''; $('#over').classList.add('ready'); $('#cont').focus({ preventScroll: true });
}
async function loopStart() { st.canLook = true; await gunFalls(true); await takeGun(); await first(); }
async function logout() {                         // 世界がゆがみ、電源が落ちる
  st.canFire = st.canMove = st.canLook = false; st.bug = true; st.safe = true; hint(''); on('#mission', false); snd.silence(.4); snd.play('warp', 1, { key: 1 }); const y0 = st.yaw, m = st.calm ? .35 : 1; await anim(3.0, k => { st.yaw = lerp(y0, sign(y0) * PI, min(1, k * 2)); fx.warp = k * k * 1.1 * m; fx.glitch = (.25 + k * .75) * m; fx.gamey = smooth(.45, 1, k) * .97; setU(arms.root, 'uGame', 1); setU(arms.root, 'uDis', k * .7); fx.white = smooth(.9, 1, k) * .12; if (!st.calm) st.shake = k; });
  snd.silence(.05); snd.play('off', 1, { key: 1 }); await anim(.75, k => fx.off = k); fx.off = 0; fx.fade = 1; await wait(1.6); await film('media/ending.mp4', 'end', 19.3, [[4.4, '夢か……', 2.6], [12.2, '……いや……', 2.4], [16.4, 'まじかよ……', 2.2]]); vid.classList.remove('on'); await wait(.9); await sysSay(); st.loop = 1; st.cp = 0; try { localStorage.removeItem(KEY); } catch { } screen('fin'); $('#again').focus({ preventScroll: true });
}

// ---- 画面の切り替え ----
function toTitle() { st.run++; tickWaits(); reset(2); st.title = true; vid.classList.remove('on'); vid.pause(); snd.pause(false); screen('title'); const q = load(); $('#resume').hidden = !(q && (q.stage !== 'wake' || q.loop > 1)); if (q) $('#resume small').textContent = label(q.stage === 'escape' ? 'ten' : q.stage, q.cp); titleScene(); }
function titleScene() { st.s = 3.2; st.eye = 1.35; st.title = true; st.dark = .72; }
const label = (g, cp) => ({ wake: '目が覚めた所から', first: '最初の敵から', ten: `${(cp || 0) + 1}体目から`, boss: 'ボスの前から' })[g] || 'はじめから';
const STAGE = { wake, first, ten, boss: bossIn };
function startAt(stage) { snd.unlock(); go(async () => { const lp = st.loop, cp = st.cp; reset(2); st.loop = lp; st.cp = cp; st.redo = stage === 'first'; screen('play'); $('#over h2').style.opacity = ''; if (stage === 'wake') return wake(); st.s = 10; fx.fade = 1; snd.loop('hum', .5, 1.5); anim(1, k => fx.fade = 1 - k).catch(() => { }); giveGun(); await STAGE[stage](); }); }
$('#start').onclick = () => { snd.unlock(); vid.src = openSrc(); vid.play().catch(() => { }); go(opening); };
$('#resume').onclick = () => { const q = load(); if (!q) return; st.loop = q.loop; st.cp = q.cp || 0; startAt(q.stage === 'escape' ? 'ten' : STAGE[q.stage] ? q.stage : 'wake'); };
$('#cont').onclick = () => { st.loop = 2; startAt('wake'); }; $('#retry').onclick = () => startAt(STAGE[st.stage] ? st.stage : 'wake'); $('#again').onclick = toTitle; $('#toTitle1').onclick = $('#toTitle2').onclick = toTitle;

cv.addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); }); cv.addEventListener('webglcontextrestored', () => location.reload()); // 描画が止まったら読み直す（進み具合は残る）
size(); requestAnimationFrame(frame);
(async () => {
  const p = $('#load'), s = p.querySelector('span'), sp = snd.prefetch();
  try { await w.load(k => s.textContent = Math.round(k * 95)); await Promise.race([sp, new Promise(r => setTimeout(r, 12000))]); arms = new Arms(w); bits = new Bits(w); size(); for (const n of ['worker', 'crawler', 'riser']) { const m = new Mob(w, { worker: 'walk', crawler: 'drop', riser: 'rise' }[n], 0, -9); m.g.visible = true; mobs.push(m); } boss = new Boss(w); boss.g.position.z = -8; arms.show(true, true); arms.pick.visible = true; w.place(2); w.setLights(() => 1); w.r.compile(w.scene, w.cam); w.render(); ready = true; toTitle(); p.hidden = true; $('#start').disabled = false; }
  catch (e) { console.error(e); p.textContent = '読み込めませんでした。通信を確かめて、ページを開き直してください。'; }
})();
window.__irregular = { st, w, snd, get mobs() { return mobs; }, get boss() { return boss; }, get arms() { return arms; }, startAt, tick, damage, ray, look, keys, get orbs() { return orbs; } };
