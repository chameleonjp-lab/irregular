// 怪物・ボス・自分の手。姿勢はすべて計算で作る（手だけは作り置きの動き）
import * as THREE from 'three';
import { clone as skClone } from '../vendor/utils/SkeletonUtils.js';
import { patch, setU, H } from './world.js';
import { Springs, CLIPS, clipAt, biped, step, pose, mixP } from './motion.js';
const V = THREE.Vector3, Q = THREE.Quaternion, { sin, cos, PI, min, max, abs, exp, sign } = Math;
export const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, lerp = (a, b, k) => a + (b - a) * k, rnd = (a, b) => a + Math.random() * (b - a);
const _a = new V(), _b = new V(), _c = new V(), _q = new Q(), _q2 = new Q(), _e = new THREE.Euler();

/** 骨を「体から見た向き」で動かすための計算 */
export class Rig {
  constructor(root) {
    this.root = root; this.b = {}; root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), m = new THREE.Matrix4();
    root.traverse(o => { if (!o.isBone) return; m.multiplyMatrices(inv, o.matrixWorld); const p = new V(), q = new Q(), s = new V(); m.decompose(p, q, s); this.b[o.name] = { o, p, q, l: o.quaternion.clone(), lp: o.position.clone(), R: new Q(), Q: new Q(), P: new V(), par: null }; });
    for (const k in this.b) { const p = this.b[k].o.parent; if (p?.isBone) this.b[k].par = this.b[p.name]; } this.order = []; const seen = new Set(), add = n => { if (seen.has(n)) return; if (n.par) add(n.par); seen.add(n); this.order.push(n); }; Object.values(this.b).forEach(add);
    this.len = (a, b) => this.b[a].p.distanceTo(this.b[b].p); this.off = new V();
  }
  reset() { for (const n of this.order) n.Q.identity(); this.off.set(0, 0, 0); this.solve(); }
  solve(from) { for (const n of this.order) { if (n.par) { n.R.copy(n.par.R).multiply(n.Q); n.P.copy(n.p).sub(n.par.p).applyQuaternion(n.par.R).add(n.par.P); } else { n.R.copy(n.Q); n.P.copy(n.p).add(this.off); } } }
  up(n) { if (n.par) { n.P.copy(n.p).sub(n.par.p).applyQuaternion(n.par.R).add(n.par.P); n.R.copy(n.par.R).multiply(n.Q); } else { n.P.copy(n.p).add(this.off); n.R.copy(n.Q); } }
  chain(n) { if (n.par) this.chain(n.par); this.up(n); }
  turn(k, x = 0, y = 0, z = 0) { const n = this.b[k]; n.Q.multiply(_q.setFromEuler(_e.set(x, y, z, 'YXZ'))); }
  aim(k, child, x, y, z) {                        // 骨の先が (x,y,z) を向くようにする
    const n = this.b[k]; if (n.par) this.chain(n.par); const pr = n.par ? n.par.R : _q2.identity(); _a.copy(this.b[child].p).sub(n.p).normalize().applyQuaternion(pr); _b.set(x, y, z).normalize();
    _q.setFromUnitVectors(_a, _b).multiply(pr); n.Q.copy(pr).invert().multiply(_q); this.up(n);
  }
  ik(a, b, c, t, pole) {                          // 2本の骨で手先・足先を t へ届かせる
    const A = this.b[a]; this.chain(A); const l1 = this.len(a, b), l2 = this.len(b, c), d = _c.copy(t).sub(A.P), D = clamp(d.length(), .05, (l1 + l2) * .998); d.normalize(); const p = pole.clone().sub(d.clone().multiplyScalar(pole.dot(d))).normalize(), k = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(max(0, l1 * l1 - k * k));
    const u = d.clone().multiplyScalar(k).add(p.multiplyScalar(h)), end = d.clone().multiplyScalar(D).sub(u); this.aim(a, b, u.x, u.y, u.z); this.aim(b, c, end.x, end.y, end.z);
  }
  apply() { this.solve(); for (const n of this.order) { n.o.quaternion.copy(n.q).invert().multiply(n.Q).multiply(n.q); n.o.quaternion.premultiply(n.l); if (!n.par) { n.o.position.copy(n.lp).add(this.off); } } }
  minY(...ks) { this.solve(); return min(...ks.map(k => this.b[k].P.y)); }
}
const FL = ['index', 'middle', 'ring', 'pinky'];
const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(.5, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);

function prep(gltf, edge) {                       // 材質を個体ごとに複製し、演出を足す
  const root = skClone(gltf.scene); root.traverse(o => { if (o.isMesh) { o.material = patch(o.material.clone(), { edge }); o.material.envMapIntensity = .5; o.frustumCulled = false; if (o.material.name === 'cloth' || o.material.name === 'skin' || o.material.name === 'sleeve') o.material.side = THREE.DoubleSide; } }); return root;
}
class Actor {
  constructor(w, gltf, edge) {
    this.w = w; this.g = new THREE.Group(); this.root = prep(gltf, edge); this.g.add(this.root); w.scene.add(this.g); this.rig = new Rig(this.root); let lo = 9; this.root.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); lo = min(lo, o.geometry.boundingBox.min.y); } }); this.lo = lo; this.foot = this.rig.b.ball_l.p.y - lo;
    this.blob = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })); this.blob.renderOrder = 1; w.scene.add(this.blob); (w.noRefl ||= []).push(this.blob); this.t = rnd(0, 9); this.flash = 0; this.dead = 0; this.gone = false;
  }
  worldP(k, off, out) { const n = this.rig.b[k]; out.copy(off).applyQuaternion(n.R).add(n.P); return this.g.localToWorld(out); }
  post(dt) { this.flash = max(0, this.flash - dt * 6); setU(this.root, 'uFlash', this.flash * .55); this.blob.position.set(this.g.position.x, .012, this.g.position.z); }
  remove() { this.gone = true; this.w.scene.remove(this.g, this.blob); this.w.noRefl = this.w.noRefl.filter(x => x !== this.blob); this.root.traverse(o => { if (o.isMesh) { o.material.dispose(); o.skeleton?.dispose(); } }); this.blob.material.dispose(); }
}
const sphereHit = (o, d, c, r) => { _a.copy(c).sub(o); const t = _a.dot(d); if (t < 0) return 0; const q = _a.lengthSq() - t * t; return q > r * r ? 0 : t - Math.sqrt(r * r - q) || .001; };

/** 怪物。kind: walk 歩く / run 横穴から飛び出す / drop 天井から / rise 床から。同じ種類でも、歩き方のくせを変える */
const GAIT = {
  limp: { S: .78, duty: .64, lift: .07, off: .43, w: .12, arm: .16, v: 1.05, bad: 1 }, shamble: { S: .66, duty: .66, lift: .05, off: .5, w: .15, arm: .10, v: 1.25 }, stalk: { S: 1.0, duty: .60, lift: .10, off: .5, w: .13, arm: .22, v: 1.55 },
  sprint: { S: 1.9, duty: .38, lift: .24, off: .5, w: .08, arm: .75, v: 3.5, run: 1 }, reach: { S: 1.7, duty: .40, lift: .20, off: .47, w: .10, arm: .22, v: 3.2, run: 1 },
};
const STY = {
  limp: t => ({ be: .22 + .05 * sin(t * .9), si: .16, tw: -.12, cr: .05, L: [.20, -.95, .05], R: [.28, -.62, .52], hr: .28, cl: .7 }), shamble: t => ({ be: .30, si: .07 * sin(t * 1.3), cr: .06, L: [.18, -.18, .82 + .05 * sin(t * 2.1)], R: [.22, -.34, .74 + .05 * sin(t * 1.7)], hr: -.22, hp: .08, cl: .3 }),
  stalk: t => ({ be: .62, cr: .17, tw: .08 * sin(t * .8), L: [.34, -.86, .34], R: [.34, -.86, .34], hp: -.10, hr: .12 * sin(t * .7), cl: .75 }), sprint: t => ({ be: .48, cr: .06, L: [.34, -.52, .30], R: [.34, -.52, .30], hp: -.12, cl: .4 }), reach: t => ({ be: .40, cr: .07, L: [.24, .04, .92], R: [.30, -.12, .86], hp: -.20, hr: .15 * sin(t * 6), cl: .05 }),
};
// 攻撃は、種類ごとに3つ。reach の距離から踏み込む
const ATK = { walk: ['combo', 'slam', 'grab'], run: ['tackle', 'slash', 'bite'], drop: ['pounce', 'swat', 'cling'], rise: ['strike', 'pound', 'sweep'] }, REACH = { walk: 2.5, run: 2.9, drop: 2.8, rise: 2.05 };
const CRE = { pounce: { hit: .66, end: 1.35, near: .95, mark: 'claw' }, swat: { hit: .36, hit2: .74, end: 1.12, near: 1.42, mark: 'claw' }, cling: { hit: 1.32, end: 1.85, near: .80, hold: [.64, 1.32], mark: 'bite' }, strike: { hit: .56, end: 1.20, mark: 'bite' }, pound: { hit: .62, end: 1.30, mark: 'blow' }, sweep: { hit: .52, end: 1.15, mark: 'claw' } };
const pick = l => l[Math.random() * l.length | 0], key = (t, ...k) => { for (let i = k.length - 1; i >= 0; i--) if (t >= k[i][0]) { const b = k[i + 1]; return b ? lerp(k[i][1], b[1], smooth(k[i][0], b[0], t)) : k[i][1]; } return k[0][1]; };
export class Mob extends Actor {
  constructor(w, kind, x, z, o = {}) {
    super(w, w.gltf[{ walk: 'worker', run: 'worker', drop: 'crawler', rise: 'riser' }[kind]], 0xff3b2a); this.kind = kind; this.x = x; this.z = z; this.st = 'wait'; this.tm = 0; this.sx = o.side || 0; this.cool = rnd(.05, .35); this.ph = rnd(0, 1); this.stun = 0; this.yaw = this.sx ? -this.sx * PI / 2 : 0; this.head = new V(); this.twitch = 0; this.pain = 0; this.tilt = rnd(-.25, .25);
    this.sty = o.sty || (kind === 'run' ? pick(['sprint', 'reach']) : pick(['limp', 'shamble', 'stalk'])); this.sp = new Springs(); this.v = 0; this.mood = 'go'; this.mt = rnd(1.2, 3); this.flip = Math.random() < .5; this.last = ''; this.limpT = 0; this.aimX = x; this.how = pick(['back', 'crumple', 'front']); this.hp = 3; this.rage = 0; this.bag = []; this.still = o.still;
    if (kind === 'run') this.g.position.set(this.sx * 1.95, 0, z); else if (kind === 'drop') this.g.position.set(x, H + .4, z); else this.g.position.set(x, 0, z);
    if (kind === 'rise') { this.hole = new THREE.Group(); const c = new THREE.Mesh(new THREE.CircleGeometry(.62, 24).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x010101 })); c.position.y = .008; this.hole.add(c); const dm = new THREE.MeshStandardMaterial({ color: 0x4a504c, roughness: .8 }); for (let i = 0; i < 26; i++) { const a = i / 26 * 2 * PI + rnd(-.1, .1), s = rnd(.06, .2), b = new THREE.Mesh(new THREE.TetrahedronGeometry(s), dm); b.scale.y = .5; b.position.set(cos(a) * rnd(.52, .74), .02, sin(a) * rnd(.52, .74)); b.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); this.hole.add(b); } this.hole.position.set(x, 0, z); this.hole.visible = false; w.scene.add(this.hole); this.g.position.y = -1.9; }
    this.g.visible = kind === 'walk'; this.blob.scale.setScalar(kind === 'drop' ? 1.7 : 1.1); this.update(0, { s: -999, t: 0 }, null);
  }
  trigger(snd) { if (this.st !== 'wait') return; this.st = 'enter'; this.tm = 0; this.g.visible = true; if (this.hole) this.hole.visible = true; const p = this.sx * .5; if (this.kind === 'drop') snd?.play('creak', .9); else if (this.kind !== 'walk') snd?.play('burst', .9, { pan: p }); if (this.kind !== 'walk') snd?.play('scream', .55, { rate: rnd(.85, 1.2), pan: p }); else snd?.play('growl0', .7); }
  get alive() { return !this.dead; } get active() { return this.st !== 'wait' && !this.dead; }
  hit(o, d, touch) {                              // 弾の線との当たり: 頭が先か、体が先か
    if (!this.active || this.st === 'wait') return null; const hr = touch ? .185 : .155, th = sphereHit(o, d, this.head, hr); let tb = 0, part = ''; const c = new V();
    for (const [k, y, r] of [['spine_03', .02, .2], ['spine_02', 0, .19], ['pelvis', 0, .19], ['calf_l', 0, .13], ['calf_r', 0, .13], ['thigh_l', -.2, .15], ['thigh_r', -.2, .15], ['lowerarm_l', 0, .1], ['lowerarm_r', 0, .1], ['neck_01', .05, .09]]) { if (this.kind === 'rise' && /calf|thigh/.test(k)) continue; const t = sphereHit(o, d, this.worldP(k, c.set(0, y, 0), c), r); if (t && (!tb || t < tb)) { tb = t; part = k; } }
    if (th && (!tb || th < tb + .14)) return { t: th, head: true }; return tb ? { t: tb, head: false, part } : null;
  }
  /** 当たった場所で、よろけ方を変える */
  hurt(head, part = '') {
    const s = this.sp, m = /_l$/.test(part) ? 1 : -1; this.flash = 1;
    if (head && --this.hp > 0) { this.stun = .36; this.pain = 1.4; this.broke = true; this.rage = 3 - this.hp; const d = Math.random() < .5 ? 1 : -1; s.kick('hp', -13); s.kick('hr', d * 9); s.kick('be', -5.5); s.kick('tw', d * 5); s.kick('nz', -7); s.kick('nx', d * 6); s.kick('nu', 5); s.kick('pz', -2.2); this.back = .34; this.rc = 1; this.rd = d; return; }
    if (head) { this.dead = .0001; this.st = 'dead'; this.y0 = this.g.position.y; s.kick('hp', -16); s.kick('be', -5); s.kick('cr', 1.2); for (const k of ['l', 'r']) { s.kick(k + 'y', rnd(3, 8)); s.kick(k + 'z', rnd(1, 5)); } return; }
    this.stun = max(this.stun, .14); this.pain = 1; if (/arm/.test(part)) { s.kick('tw', m * -7); s.kick((m > 0 ? 'l' : 'r') + 'z', -11); s.kick((m > 0 ? 'l' : 'r') + 'x', 4); } else if (/calf|thigh/.test(part)) { s.kick('cr', 2.2); s.kick('si', m * 4); this.limpT = 1.4; s.kick('be', 3); } else { s.kick('be', -6.5); s.kick('tw', rnd(-4, 4)); s.kick('hp', 7); s.kick('pz', -1.6); } s.kick('hr', rnd(-7, 7));
  }
  update(dt, pl, G) {
    const r = this.rig, S = r.b, P = this.g.position; this.t += dt; this.tm += dt; const t = this.t, D = abs(P.z + pl.s), kind = this.kind; this.cool -= dt; this.stun -= dt; this.limpT -= dt; this.pain = max(0, this.pain - dt * 3.2); this.rc = max(0, (this.rc || 0) - dt * 2.6); const rc = this.rc > 0 ? smooth(0, .75, this.rc) : 0, rd = this.rd || 1; if (Math.random() < dt * 1.6) this.twitch = rnd(.4, 1); this.twitch = max(0, this.twitch - dt * 5);
    const bi = kind === 'walk' || kind === 'run', g = bi ? { ...GAIT[this.sty] } : null; let want = 0, C = null, at = 0;
    if (this.st === 'enter') {
      if (kind === 'run') {                       // 飛び出す → 向かいの壁にぶつかる → 押し返して走り出す
        const a = .40, k = clamp(this.tm / a); P.x = lerp(this.sx * 1.95, -this.sx * .66, k * (1.6 - .6 * k)); this.yaw = -this.sx * PI / 2 * (1 - smooth(.30, .74, this.tm)); if (k >= 1 && !this.wall) { this.wall = 1; G?.thud(); this.sp.kick('si', this.sx * -7); this.sp.kick('be', 5); this.sp.kick('cr', 1.6); } if (k < 1) want = 4.2; else { want = .4; P.x = lerp(P.x, 0, dt * 1.5); } if (this.tm > .80) this.st = 'go';
      } else if (kind === 'drop') {               // 天井から上半身を垂らし、体を返して落ちる
        const f = this.tm - .42; P.y = f < 0 ? H + .4 - .30 * smooth(0, .35, this.tm) : max(0, H + .1 - 7.5 * f * f); if (P.y <= 0) { this.st = 'land'; this.tm = 0; G?.thud(); this.sp.kick('hy', -3); }
      } else if (kind === 'rise') {               // 両手で床のふちをつかみ、2回に分けて体を引き上げる
        P.y = key(this.tm, [0, -1.9], [.24, -.98], [.52, -1.0], [.76, -.42], [.92, -.50], [1.22, 0]); for (const [i, q] of [.22, .76].entries()) if (this.tm > q && (this.beat || 0) <= i) { this.beat = i + 1; i ? G?.snd.play('growl2', .7, { rate: 1.2 }) : G?.thud(); } if (this.tm > 1.25) this.st = 'go';
      } else this.st = 'go';
    } else if (this.st === 'land') { if (this.tm > .62) this.st = 'go'; }
    else if (this.st === 'go' && !this.still) {
      const reach = REACH[kind]; this.mt -= dt;
      if (D > reach) {
        if (bi) {
          want = g.v; if (this.mt < 0) { if (this.mood === 'go' && D > 3.4 && kind === 'walk') { this.mood = pick(['stop', 'dash', 'jerk']); this.mt = { stop: rnd(.5, .9), dash: rnd(.7, 1.2), jerk: rnd(.6, .9) }[this.mood]; if (this.mood === 'dash') G?.snd.play('growl' + (Math.random() * 3 | 0), .5, { rate: 1.1 }); } else { this.mood = 'go'; this.mt = rnd(1.4, 3.2); } }
          if (this.mood === 'stop') want = 0; if (this.mood === 'jerk') { want = 0; this.twitch = 1; } if (this.mood === 'dash') want = g.v * 1.9; if (D > 12 && kind === 'walk') want = max(want, 1.3); if (this.limpT > 0) want *= .55; P.x = lerp(P.x, sin(t * .7 + this.tilt * 9) * .30, dt * 1.2);
        } else if (kind === 'drop') {             // 止まる → 一気に走る、をくり返す
          if (this.mt < 0) { this.mood = this.mood === 'go' ? 'stop' : 'go'; this.mt = this.mood === 'go' ? rnd(.45, 1.0) : rnd(.12, .34); if (this.mood === 'go') { this.aimX = rnd(-.55, .55); G?.snd.play('skit' + (Math.random() * 2 | 0), .8, { pan: P.x }); } else this.twitch = 1; } want = this.mood === 'go' ? 3.9 : 0; const x0 = P.x; P.x = lerp(P.x, this.aimX, dt * (this.mood === 'go' ? 3 : .3)); this.yaw = lerp(this.yaw, clamp((P.x - x0) / (dt + 1e-6) * .35, -.5, .5), dt * 8);
        }
      } else if (this.cool <= 0 && this.stun <= 0 && (!pl.t || pl.t > (pl.atkAt || 0))) { if (pl.t) pl.atkAt = pl.t + .72; if (!this.bag.length) this.bag = [...ATK[kind]].sort(() => Math.random() - .5); this.act = this.bag.pop(); this.broke = false; this.st = 'atk'; this.tm = 0; this.done = this.done2 = this.sw = this.got = 0; this.flip = !this.flip; this.p0 = P.z; G?.snd.play('growl' + (Math.random() * 3 | 0), .9, { rate: rnd(1.05, 1.35) }); if (Math.random() < .6) G?.snd.play('scream', .5, { rate: rnd(1.1, 1.4), pan: P.x }); }
    }
    if (this.stun > 0) want = 0; else want *= 1 + this.rage * .18;
    if (this.back > 0) { const q = min(this.back, dt * 1.9); this.back -= q; if (kind !== 'rise') P.z -= q; }
    if (this.st === 'atk') {
      C = CLIPS[this.act] || CRE[this.act]; at = this.tm;
      if (this.broke) { this.st = 'go'; this.cool = rnd(.25, .5); this.broke = false; C = null; if (kind === 'drop' && P.y > 0) { this.st = 'land'; this.tm = .1; P.y = 0; } }   // 頭に当たると、攻撃が止まる
      else {
        if (C.near) { const h = C.hold ? C.hold[0] : C.hit, k = smooth(h - .30, h, at) * (1 - smooth(C.hit + .16, C.end, at)); P.z = -(pl.s + lerp(max(-this.p0 - pl.s, 1.45), C.near, k)); }
        if (!this.sw && at > (C.hold ? C.hold[0] : C.hit) - .14) { this.sw = 1; G?.snd.play('swipe' + (/slam|pound|tackle|pounce/.test(this.act) ? 1 : 0), .9); }
        if (C.hold && at > C.hold[0] && at < C.hold[1]) { if (!this.got) { this.got = 1; G?.caught?.(this); } G?.held?.(this, dt); }
        if (!this.done && at > C.hit) { this.done = 1; if (D < 3.1) G?.damage(1, P.x, C.mark, this.flip); if (/slam|pound/.test(this.act)) G?.thud(); }
        if (C.hit2) { if (this.sw === 1 && at > C.hit2 - .14) { this.sw = 2; G?.snd.play('swipe0', .9, { rate: 1.12 }); } if (!this.done2 && at > C.hit2) { this.done2 = 1; if (D < 3.1) G?.damage(1, P.x, C.mark, !this.flip); } }
        if (at > C.end) { this.st = 'go'; this.cool = rnd(.12, .45) / (1 + this.rage * .4); P.z = min(P.z, -(pl.s + 1.4)); }
      }
    }
    this.v = lerp(this.v, want, min(1, dt * (want > this.v ? 5 : 7))); if (this.st === 'go') P.z += min(this.v * dt, max(0, D - .9));
    const j = a => (Math.random() - .5) * a * (this.twitch + this.pain * .6), dead = this.dead ? this.dead + dt : 0;
    if (bi) {
      this.ph += this.v * dt / g.S; g.A = smooth(.02, .45, this.v); g.S *= lerp(.8, 1, g.A); if (this.limpT > 0) g.bad = 1; g.stag = .10; let p = pose(STY[this.sty](t)); p.hy = clamp(-P.x * .3, -.3, .3) + j(1.1); p.hp += j(.8); p.hr += j(1);
      if (this.mood === 'stop' && this.v < .3) { p.hr += .5; p.hp += .15 * sin(t * 9); p.tw += .2 * sin(t * 1.4); } if (this.mood === 'jerk' && this.v < .4) { p.si += .35 * sin(t * 23); p.tw += .4 * sin(t * 17); p.L[1] += .4 * sin(t * 19); p.R[1] += .4 * sin(t * 21); p.hr += .5 * sin(t * 27); }
      if (this.st === 'enter' && kind === 'run' && this.tm < .42) p = pose({ be: .55, L: [.5, .05, .8], R: [.5, .15, .8], hy: 0, cr: .10, cl: 0 }); if (C && at) p = clipAt(C, at, this.flip, p); this.stiff = C ? 1.7 : 1; this.limp = 0; this.lay = 0;
      if (rc && !dead) { p.hp -= 1.15 * rc; p.be -= .62 * rc; p.hr += rd * .55 * rc; p.tw += rd * .55 * rc; p.pz -= .16 * rc; p.L[1] += .5 * rc; p.R[1] += .4 * rc; p.L[0] += .3 * rc; p.R[0] += .3 * rc; }
      if (dead) {                                 // 倒れ方: 後ろへ / ひざから崩れる / 前へ
        const k = dead, a = this.how; this.limp = smooth(.05, .4, k); this.stiff = .8; g.A *= 1 - this.limp; p = pose({ be: a === 'back' ? -.15 : a === 'front' ? .55 : .75, cr: a === 'back' ? .05 : lerp(.05, .52, smooth(.0, .42, k)), si: a === 'crumple' ? .35 : 0, L: [.35, a === 'back' ? .3 : -.5, a === 'front' ? .5 : .1], R: [.45, a === 'back' ? .1 : -.7, .1], hp: a === 'back' ? -.7 : .8, cl: .5 });
        const f = a === 'back' ? clamp((k - .06) / .62) ** 2.3 : clamp((k - .30) / .48) ** 2.2, end = a === 'back' ? -1.42 : a === 'front' ? .95 : .55, b = k > (a === 'back' ? .68 : .78) ? sin((k - .68) * 22) * .05 * exp(-(k - .68) * 9) : 0; this.root.rotation.set(end * f - b * sign(end), 0, a === 'crumple' ? f * .75 : 0); if (f >= 1 && !this.thump) { this.thump = 1; G?.snd.play('fall', .9, { pan: P.x }); }
      }
      biped(this, p, g, dt); this.root.position.set(0, -this.lo, 0); if (dead) { _a.set(0, this.lo, 0).applyEuler(this.root.rotation); this.root.position.copy(_a).multiplyScalar(-1); this.root.position.y += (this.how === 'back' ? .13 : .05) * smooth(.3, .7, dead); }   // 足元を軸に倒す
    } else if (kind === 'drop') this.crawl(dt, C ? this.act : '', at, j, dead, D, G); else this.riser(dt, C ? this.act : '', at, j, dead, G);
    this.g.rotation.y = this.yaw + (bi ? clamp(P.x * -.25, -.3, .3) : 0); r.apply(); this.g.updateMatrixWorld(true); r.solve(); this.headAt(this.head);
    if (this.dead) { this.dead += dt; const k = this.dead; setU(this.root, 'uDis', clamp((k - .62) / .95) * 1.05); if (this.hole) this.hole.children.forEach(c => c.scale.setScalar(max(.001, 1 - max(0, k - .7) / .8))); if (k > 1.62) this.remove(); }
    this.post(dt); this.blob.material.opacity = (kind === 'rise' ? 0 : 1) * (this.dead ? max(0, 1 - max(0, this.dead - .7) * 1.4) : 1) * (P.y > .1 ? .4 : 1); if (this.st === 'wait' && kind !== 'walk') this.blob.material.opacity = 0;
  }
  /** 四つんばい */
  crawl(dt, act, at, j, dead, D, G) {
    const r = this.rig, S = r.b, P = this.g.position, t = this.t, sp = this.sp, Z = (k, x, f, z) => sp.to(k, x, f, z, dt), hang = this.st === 'enter' || this.st === 'wait', fall = hang && this.tm > .42, ld = this.st === 'land' ? 1 - smooth(.05, .55, this.tm) : 0, T = new V(), po = new V(), A = smooth(.05, .8, this.v), ps = act === 'pounce' ? at : 0, cg = act === 'cling' ? at : 0, sw = act === 'swat' ? key(at, [0, 0], [.22, 1], [.36, -1], [.46, -1], [.60, .9], [.74, -1], [.86, -.8], [1.12, 0]) : 0, s2 = act === 'swat' && at > .50; let fly = 0, squat = 0;
    this.ph += this.v * dt / .74; const ph = this.ph;
    if (ps || cg) {                             // ためて跳ぶ。cling は、顔の前にしがみつく
      const u = ps || cg, top = cg ? .17 : .33; squat = key(u, [0, 0], [.28, 1], [.36, 1], [.46, 0], [3, 0]); fly = smooth(.36, .54, u) * (1 - (cg ? smooth(1.40, 1.62, u) : smooth(.84, 1.04, u)));
      if (!dead) P.y = cg ? top * smooth(.36, .60, u) * (1 - smooth(1.42, 1.64, u) ** 2) + (u > .62 && u < 1.4 ? .025 * sin(t * 31) : 0) : top * 4 * clamp((u - .36) / .66) * (1 - clamp((u - .36) / .66)); if (u > (cg ? 1.62 : 1.0) && !this.lnd) { this.lnd = 1; G?.thud(); this.sp.kick('hy', -2); } if (u < .34) this.lnd = 0; }
    const cw = cg ? smooth(.58, .72, cg) * (1 - smooth(1.36, 1.5, cg)) : 0, gn = cw * sin(t * 13);
    if (dead && P.y > 0) { this.vy = (this.vy || 0) - 9.8 * dt; P.y = max(0, P.y + this.vy * dt); }
    const lay = dead ? smooth(.05, .38, dead) : 0, hy = Z('hy', hang ? 0 : -.36 - ld * .26 - squat * .20 - lay * .34 + fly * .06 + .02 * sin(ph * 4 * PI) * A, 3.4, .42), be = Z('be', (hang ? fall ? PI * .55 : PI * .92 : 1.30) - fly * .50 - max(0, sw) * .25 + lay * .12, 3.6, .5), rl = Z('rl', sin(ph * 2 * PI) * .12 * A + lay * .5 * sign(this.tilt), 3, .5), yw = Z('yw', cos(ph * 2 * PI) * .16 * A + sw * .3 * (this.flip ? -1 : 1), 3.5, .5);
    r.reset(); r.off.set(sin(ph * 2 * PI) * .03 * A, hy, -.15 - squat * .16 + ld * -.05); r.turn('pelvis', be, yw, rl); r.turn('spine_01', -.12 + squat * .15, -yw * .9, -rl * .7); r.turn('spine_03', -.18 - max(0, -sw) * .3 - fly * .35 + squat * .12, -yw * .7, 0);
    for (const [s, m, k] of [['l', 1, 0], ['r', -1, .5]]) {
      const me = sw && (m > 0) === (s2 ? !this.flip : this.flip) ? sw : 0, [lz, ly] = step(ph + k, .56, .74 * .56 * A, .13 * A), [az, ay] = step(ph + k + .5, .56, .74 * .56 * A, .17 * A), Q = (n, v, f = 7, z = .7) => sp.to(s + n, v, f, z, dt);
      if (hang) { r.aim('thigh_' + s, 'calf_' + s, m * .5, fall ? .3 : .9, -.8); r.aim('calf_' + s, 'foot_' + s, m * .3, .9, .2); const e = Q('e', fall ? 1 : 0); r.aim('upperarm_' + s, 'lowerarm_' + s, m * (.35 + .55 * e), lerp(-1, .1, e), .3 + .3 * e); r.aim('lowerarm_' + s, 'hand_' + s, m * .3 * e, lerp(-1, -.3, e) + .2 * sin(t * 6 + m), .2 + .7 * e); continue; }
      r.ik('thigh_' + s, 'calf_' + s, 'foot_' + s, T.set(m * (.38 + lay * .34 - fly * .1), this.lo + .09 + ly + fly * -.05, Q('tz', -.12 - fly * .55 - lay * .3 + lz, 12, .9)), po.set(m * 1, .55 - lay * .5, .5));
      const x = m * Q('ax', .46 + lay * .4 + fly * .05 - cw * .20 + (me > 0 ? me * .35 : me * .55)), y = this.lo + .10 + ay + Q('ay', max(0, me) * 1.15 + max(0, -me) * .75 + fly * .85, 6, .6), z = Q('az', 1.0 - squat * .28 + fly * .42 - cw * .10 + lay * .1 + max(0, me) * -.25 + max(0, -me) * .55, 6, .6) + az;
      r.ik('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, T.set(x, y, z), po.set(m * 1, .9 - lay, -.3)); const op = max(fly, abs(me)); r.aim('hand_' + s, 'middle_01_' + s, m * .25 * (1 - op), lerp(-.25, .35, op), 1); for (const f of FL) r.turn(`${f}_02_${s}`, 0, 0, -m * .3 * (1 - op));
    }
    const nu = Z('nu', .75 + (this.rc > 0 ? 1.1 * this.rc : 0) - squat * .35 - fly * .55 - lay * .9 + ld * -.3, 3.6, .45); r.aim('neck_01', 'head', sin(t * 2) * .1 + rl * .5, nu, .75 + fly * .3); r.chain(S.head); if (!hang) S.head.Q.copy(S.neck_01.R).invert().multiply(_q.setFromEuler(_e.set(Z('hp', -.05 - .9 * max(0, this.rc) - fly * .5 + gn * .35 - (cg > 1.24 && cg < 1.44 ? .5 : 0) + squat * .1 + lay * .7, 4, .45) + j(.6), j(.9), Z('hr', this.tilt * 2 + (this.mood === 'stop' ? .7 * sign(this.tilt) : 0) + sin(t * 1.7) * .2, 5, .4) + j(1), 'YXZ'))); 
    this.root.position.y = -this.lo - (hang ? .6 : 0); if (hang) this.root.rotation.y = fall ? smooth(.42, .8, this.tm) * PI * 2 : 0; else this.root.rotation.y = 0;
  }
  /** 床から上半身だけ出ているもの */
  riser(dt, act, at, j, dead, G) {
    const r = this.rig, S = r.b, P = this.g.position, t = this.t, sp = this.sp, Z = (k, x, f, z) => sp.to(k, x, f, z, dt), f = this.flip ? 1 : -1, em = this.st === 'enter' ? this.tm : this.st === 'wait' ? 0 : 9, y = this.lo; let P2 = 0, SW = 0, N = 0;
    if (act === 'strike') N = key(at, [0, 0], [.36, 1], [.44, 1], [.56, -1], [.74, -.9], [1.2, 0]); if (act === 'pound') P2 = key(at, [0, 0], [.42, 1], [.50, 1], [.62, -1], [.84, -1], [1.3, 0]); if (act === 'sweep') SW = key(at, [0, 0], [.34, 1], [.56, -1], [.74, -1], [1.15, 0]);
    const lay = dead ? smooth(.12, .55, dead) : 0; if (dead) { P.y = -.55 * smooth(.6, 1.5, dead) + (this.y0 || 0) * (1 - smooth(0, .4, dead)); if (dead > .5 && !this.thump) { this.thump = 1; G?.snd.play('fall', .9); } }
    const be = Z('be', .12 + sin(t * 1.1) * .08 - max(0, N) * .35 + max(0, -N) * .18 - max(0, P2) * .3 + max(0, -P2) * .45 + lay * .9 + (em < 1 ? .3 : 0), 2.8, .45), tw = Z('tw', sin(t * .8) * .15 + SW * -.7 * f, 3, .5), si = Z('si', sin(t * .9) * .14 + (em < 1.2 ? sin(em * 9) * .15 : 0), 2.4, .5);
    r.reset(); const ln = Z('ln', max(0, -N) + .62 * max(0, -P2) + .55 * Math.abs(SW), 5, .5), rk = max(0, this.rc || 0); r.off.set(0, ln * .62, ln * .95); r.turn('spine_01', be * .5, tw * .4, si); r.turn('spine_03', be * .5, tw * .6, sin(t * 1.3) * .1); r.chain(S.spine_03);
    for (const [s, m] of [['l', 1], ['r', -1]]) {
      const me = m === f ? SW : 0, up = max(0, P2), grip = [m * .62, y + .11 - (this.st === 'enter' ? P.y : 0), .42 + sin(t * 1.4 + m) * .05 + .10 * max(0, sin(t * .9 + m * 1.6))], gy = .06 * max(0, sin(t * 1.4 + m * 1.5)) ** 4, reach = em < .22 ? 1 - em / .22 : 0;
      const x = sp.to(s + 'x', grip[0] - m * up * .3 - m * max(0, -P2) * .35 + m * (me > 0 ? me * .45 : me * 1.05), 5, .6, dt), yy = sp.to(s + 'y', grip[1] + gy + up * 1.35 + abs(me) * .55 - reach * .3 + lay * -.02, 6, .6, dt), z = sp.to(s + 'z', grip[2] - up * .3 + max(0, -P2) * .55 + max(0, -me) * .65 + lay * .35, 5, .6, dt);
      r.ik('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, new V(x, yy, z), new V(m, .8, -.2)); if (!me && !P2) r.aim('hand_' + s, 'middle_01_' + s, m * .1, -.15, 1);
    }
    const hide = em < .8 ? 1 - smooth(.5, .8, em) : 0, lx = Z('nx', sin(t * 1.25) * .55 * (1 - abs(N)) * (1 - hide) + sin(t * 3.1) * .08, 2.6, .35), lz = Z('nz', .35 - rk * 1.7 + sin(t * 1.9) * .15 - max(0, N) * 1.25 + max(0, -N) * 1.1 + hide * 1.4 + lay * 2.2, 3.4, .42), ly = Z('ny', 1 - max(0, -N) * .42 - hide * 1.3 - lay * 1.35, 3.4, .5); r.aim('neck_01', 'head', lx, ly, lz); r.chain(S.head);
    S.head.Q.copy(S.neck_01.R).invert().multiply(_q.setFromEuler(_e.set(Z('hp', .10 - max(0, -N) * .45 + max(0, N) * .3 + lay * .9 - hide * .5, 4.4, .4) + j(.6), j(.8), Z('hr', lx * -.6 + this.tilt + max(0, -N) * .6 * f, 3, .35) + j(.8), 'YXZ'))); this.root.position.y = -this.lo - .08;
  }
  headAt(o) { const n = this.rig.b.head; o.set(0, .085, .045).applyQuaternion(n.R).add(n.P); this.root.localToWorld(o); return o; }
  worldP(k, off, out) { const n = this.rig.b[k]; out.copy(off).applyQuaternion(n.R).add(n.P); return this.root.localToWorld(out); }
  remove() { super.remove(); if (this.hole) { this.w.scene.remove(this.hole); } }
}

/** 話す時の身ぶり。数秒ごとに変える */
const TALK = [{ R: [.30, -.28, .62], L: [.22, -.92, .10], cl: 0 }, { R: [.05, .02, .96], tw: .22, be: .16, cl: .3 }, { R: [.55, -.30, .45], L: [.55, -.30, .45], be: .02, cl: 0 }, { R: [-.28, .12, .42], L: [-.10, -.50, .42], hr: .14, cl: .6 }, { L: [.34, -.18, .66], R: [.20, -.95, .02], tw: -.18, cl: 0 }];
export class Boss extends Actor {
  constructor(w) {
    super(w, w.gltf.boss, 0xff3a20); this.s = 1.22; this.g.scale.setScalar(this.s); this.blob.scale.setScalar(1.6); this.parts = {}; this.root.traverse(o => { if (o.isMesh) this.parts[o.name] = o; });
    this.cores = [0, 1, 2, 3].map(i => { const m = this.parts['core' + i], b = new V(), box = m.geometry.boundingBox.getCenter(b).clone(), k = ['upperarm_r', 'upperarm_l', 'spine_02', 'head'][i]; return { hp: 9, max: 9, bone: k, off: box.sub(this.rig.b[k].p), mesh: m, shard: this.parts['shard' + i], r: [.125, .125, .135, .105][i], p: new V() }; });
    this.sp = new Springs(); this.tm = 0; this.x = 0; this.ph = 0; this.talk = 0; this.cast = 0; this.rush = 0; this.stag = 0; this.walk = 0; this.bow = 0; this.parts.eye.visible = false; this.act = null; this.at = 0; this.side = 1; this.gi = 0; this.gt = 0; this.v = 0; this.z0 = null; this.stiff = 1;
  }
  get left() { return this.cores.filter(c => c.hp > 0).length; }
  play(n) { this.act = n; this.at = 0; this.flip = this.side < 0; }
  worldP(k, off, out) { const n = this.rig.b[k]; out.copy(off).applyQuaternion(n.R).add(n.P).add(this.root.position); return this.g.localToWorld(out); }
  hit(o, d, touch) { let best = null; for (const [i, c] of this.cores.entries()) if (c.hp > 0) { const t = sphereHit(o, d, c.p, c.r * this.s * (touch ? 1.3 : 1.05)); if (t && (!best || t < best.t)) best = { t, core: i }; } if (best) return best; const c = new V(); for (const [k, r] of [['head', .16], ['spine_03', .3], ['spine_02', .28], ['pelvis', .26], ['calf_l', .16], ['calf_r', .16], ['lowerarm_l', .13], ['lowerarm_r', .13]]) { const t = sphereHit(o, d, this.worldP(k, c.set(0, 0, 0), c), r); if (t && (!best || t < best.t)) best = { t, core: -1 }; } return best; }
  update(dt) {
    const r = this.rig, t = this.t += dt, c = this.cast, tk = this.talk, z = this.g.position.z; this.stag = max(0, this.stag - dt * 1.4); const sg = this.stag, rs = this.rush, run = rs > .4;
    let v = this.z0 === null || !(dt > 0) ? 0 : (z - this.z0) / dt / this.s; if (abs(v) > 9) v = 0; this.z0 = z; const side = this.g.position.x === this.x ? 0 : abs(this.x - this.g.position.x) / (dt || 1) / this.s; this.v = lerp(this.v, v + sign(v || 1) * min(.6, side), min(1, dt * 9)); const g = run ? { S: 1.9, duty: .40, lift: .20, off: .5, w: .10, arm: .5, run: 1 } : { S: 1.18, duty: .62, lift: .10, off: .5, w: .13, arm: .22 }; g.A = smooth(.03, .5, abs(this.v)); g.stag = .07; this.ph += this.v * dt / g.S;
    if ((this.gt -= dt) < 0) { this.gt = rnd(1.7, 3.0); this.gi = (this.gi + 1 + (Math.random() * (TALK.length - 1) | 0)) % TALK.length; }
    let p = pose({ be: .04 + .02 * sin(t * 1.6), tw: .05 * sin(t * .5), cr: .03, L: [.24, -.92, .10], R: [.24, -.92, .10], hp: .06, hy: sin(t * .5) * .08, hr: sin(t * .7) * .05, cl: .35 }); if (tk > .3) { const q = pose({ ...p, ...TALK[this.gi] }); q.R = [...q.R]; q.L = [...q.L]; q.R[1] += .06 * sin(t * 3.4); q.L[1] += .05 * sin(t * 2.9); q.hp += .07 * sin(t * 2.7); q.hy += .08 * sin(t * 1.1); p = q; }
    if (c > 0) { const q = pose({ be: -.06, tw: -.3 * this.side, cr: .06, R: [.42, .52, .55], L: [.36, -.45, .40], hp: .02, cl: 0 }); if (this.side < 0) [q.L, q.R] = [q.R, q.L]; p = mixP(p, q, clamp(c)); } if (this.bow > 0) p = mixP(p, pose({ be: .85, cr: .24, hp: .15, L: [.45, -.7, -.35], R: [.45, -.7, -.35], cl: 1 }), clamp(this.bow)); if (rs > 0) p = mixP(p, pose({ be: .55, cr: .10, hp: -.12, L: [.5, -.35, -.55], R: [.7, .25, -.35], tw: -.35, cl: 0 }), clamp(rs));
    if (this.act) { const C = CLIPS[this.act]; this.at += dt; p = clipAt(C, this.at, this.flip, p); if (this.at > C.end) this.act = null; } this.stiff = this.act ? 1.6 : 1; if (sg > 0) { p.be -= sg * .35; p.tw += sg * .3 * sin(t * 26); p.hr += sg * .35 * sin(t * 21); p.hp -= sg * .3; p.L[1] += sg * .5; p.R[1] += sg * .5; }
    biped(this, p, g, dt); this.root.position.y = -this.lo; this.g.position.x = this.x; r.apply(); this.g.updateMatrixWorld(true); r.solve();
    for (const [i, q] of this.cores.entries()) { this.worldP(q.bone, _a.copy(q.off), q.p); const e = q.mesh.material; q.f = max(0, (q.f || 0) - dt * 7); e.emissiveIntensity = 2.2 + sin(t * 4 + i) * .9 + q.f * 9; }
    this.parts.eyes_glow.material.emissiveIntensity = 5 + sin(t * 9) * .8 + tk * 3; this.post(dt);
  }
  breakCore(i) { const c = this.cores[i]; c.mesh.visible = c.shard.visible = false; this.stag = 1; const s = this.sp; [['tw', 9], ['tw', -9], ['be', 8], ['hp', -12]].forEach(([k, v], n) => n === i && s.kick(k, v)); }
  unmask() { this.parts.mask.visible = this.parts.eyes_glow.visible = false; this.parts.eye.visible = true; }
}

/** 自分の手と銃 */
export class Arms {
  constructor(w) {
    const g = w.gltf.arms; this.w = w; this.root = g.scene; this.hold = new THREE.Group(); this.root.traverse(o => { if (o.isMesh) { o.material = patch(o.material, { edge: 0x36e6ff, amp: .035 }); o.material.vertexColors = false; o.material.envMapIntensity = o.material.metalness > .5 ? 1.6 : .5; o.frustumCulled = false; } });
    const e = this.root.getObjectByName('eye').position; this.root.position.set(e.x, -e.y, e.z); this.root.rotation.y = PI; this.gun = this.root.getObjectByName('gun_frame'); this.slide = this.root.getObjectByName('gun_slide'); this.sl0 = this.slide.position.clone();
    const gm = this.gun.clone(true); this.pick = new THREE.Group(); gm.position.set(0, 0, 0); gm.quaternion.identity(); this.pickIn = gm; this.pick.add(gm); w.scene.add(this.pick); this.pick.visible = false; this.pick.traverse(o => { if (o.isMesh) o.material = patch(o.material.clone(), { edge: 0x36e6ff, amp: .06 }); });
    this.hold.add(this.root); w.cam.add(this.hold); this.mix = new THREE.AnimationMixer(this.root); this.act = {}; for (const c of g.animations) { const a = this.act[c.name] = this.mix.clipAction(c); a.clampWhenFinished = true; a.setLoop(THREE.LoopOnce); }
    this.rec = 0; this.rv = 0; this.kick = 0; this.sway = new THREE.Vector2(); this.bob = 0; this.gunOn = false; this.show(false); this.muz = new V();
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.translate(64, 64); const gr = x.createRadialGradient(0, 0, 0, 0, 0, 62); gr.addColorStop(0, '#fff'); gr.addColorStop(.2, '#ffe9b0'); gr.addColorStop(.5, 'rgba(255,140,40,.5)'); gr.addColorStop(1, 'rgba(255,80,0,0)'); x.fillStyle = gr; for (let i = 0; i < 9; i++) { x.rotate(.7); x.beginPath(); x.ellipse(0, 0, 62, i % 2 ? 9 : 16, 0, 0, 7); x.fill(); }
    this.fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, color: new THREE.Color(5, 4, 3) })); this.fl.visible = false; w.scene.add(this.fl);
  }
  show(v, gun = this.gunOn) { this.root.visible = v; this.gunOn = gun; this.gun.visible = gun; }
  play(n, f = .15) { for (const k in this.act) if (k !== n && this.act[k].isRunning()) this.act[k].fadeOut(f); const a = this.act[n]; this.mix.stopAllAction(); a.reset().setEffectiveWeight(1).play(); this.cur = n; return a.getClip().duration; }
  fire() { this.rv += 5.2; this.kick = 1; this.flT = .05; this.fl.material.rotation = rnd(0, 6); this.fl.scale.setScalar(rnd(.16, .26)); }
  update(dt, look, move) {
    this.mix.update(dt); this.rv += (-this.rec * 210 - this.rv * 19) * dt; this.rec += this.rv * dt; this.kick = max(0, this.kick - dt * 9); this.sway.x = lerp(this.sway.x, clamp(look.x * -.9, -.06, .06), min(1, dt * 9)); this.sway.y = lerp(this.sway.y, clamp(look.y * .9, -.05, .05), min(1, dt * 9)); this.bob += dt * move * 7.2;
    const h = this.hold, bx = sin(this.bob) * .006 * move, by = -abs(cos(this.bob)) * .008 * move; const pt = this.w.vw < this.w.vh, lk = this.cur === 'look' || this.cur === 'lose', sh = this.cur === 'lose' ? .0016 : 0, tt = this.tt = (this.tt || 0) + dt; h.position.set(this.sway.x * .35 + bx + sin(tt * 47) * sh + (pt && !lk ? .035 : 0), this.sway.y * .3 + by + sin(tt * 39) * sh + this.rec * .018 - (pt && !lk ? .045 : 0), this.rec * .085 - (pt ? lk ? .16 : .02 : 0)); h.rotation.set(this.rec * .26 + this.sway.y * .3, this.sway.x * .6, this.sway.x * .5);
    this.slide.position.copy(this.sl0); if (this.kick > 0) this.slide.position.z -= sin(this.kick * PI) * .03; this.flT = (this.flT || 0) - dt; this.fl.visible = this.flT > 0 && this.root.visible; if (this.gunOn) { this.gun.updateWorldMatrix(true, false); this.muz.set(0, .076, .175); this.gun.localToWorld(this.muz); this.fl.position.copy(this.muz); }
  }
}

/** 細かい破片・火花・煙 */
export class Bits {
  constructor(w, n = 420) { this.n = n; this.i = 0; this.m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), n); this.m.frustumCulled = false; this.d = Array.from({ length: n }, () => ({ l: 0, p: new V(), v: new V(), s: 0, g: 0 })); this.o = new THREE.Object3D(); const c = new THREE.Color(0, 0, 0); for (let i = 0; i < n; i++) { this.o.scale.setScalar(0); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); this.m.setColorAt(i, c); } w.scene.add(this.m); }
  add(p, k, col, o = {}) { const c = new THREE.Color(); for (let i = 0; i < k; i++) { const j = this.i = (this.i + 1) % this.n, d = this.d[j]; d.l = d.L = rnd(.3, 1) * (o.life ?? .8); d.p.copy(p).add(_a.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(o.r ?? .04)); d.v.set(rnd(-1, 1), rnd(-.3, 1.2), rnd(-1, 1)).multiplyScalar(o.v ?? 2); if (o.dir) d.v.addScaledVector(o.dir, o.v ?? 2); d.s = rnd(.4, 1) * (o.s ?? .025); d.g = o.g ?? 6; c.set(col[Math.random() * col.length | 0]); if (o.hot) c.multiplyScalar(o.hot); this.m.setColorAt(j, c); } this.m.instanceColor.needsUpdate = true; }
  update(dt) { for (let i = 0; i < this.n; i++) { const d = this.d[i]; if (d.l <= 0 && !d.z) continue; d.l -= dt; d.v.y -= d.g * dt; d.p.addScaledVector(d.v, dt); if (d.p.y < .01 && d.g > 0) { d.p.y = .01; d.v.y *= -.35; d.v.x *= .6; d.v.z *= .6; } const k = d.l > 0 ? d.s * min(1, d.l / d.L * 2) : 0; d.z = d.l > 0; this.o.position.copy(d.p); this.o.scale.setScalar(k); this.o.rotation.set(d.l * 7, d.l * 5, 0); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); } this.m.instanceMatrix.needsUpdate = true; }
}
