// Offline regression tests for the input module. Only capture listeners see a stopped event.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/core/input.js', import.meta.url), 'utf8')
  .replace(/^import .*;$/gm, '').replace(/^export /gm, '');
function target() {
  const handlers = [], classes = new Set();
  return {
    style: {}, firstElementChild: { style: {} },
    classList: {
      add: k => classes.add(k), remove: (...names) => names.forEach(k => classes.delete(k)),
      toggle: (k, on) => on ? classes.add(k) : classes.delete(k), contains: k => classes.has(k),
    },
    setPointerCapture() { throw Error('no capture'); },
    addEventListener(type, fn, opts) { handlers.push([type, fn, opts === true || opts?.capture]); },
    send(type, id, x = 10, captureOnly = false, inside = true) {
      const event = { type, pointerId: id, clientX: x, clientY: 30, pointerType: 'touch', button: 0,
        preventDefault() {}, stopPropagation() {}, composedPath: () => inside ? [pad] : [] };
      for (const [kind, fn, capture] of handlers) if (type === kind && (!captureOnly || capture)) fn(event);
    },
  };
}
const pad = target();

test('manual walk, tap to toggle auto, fire and look have separate lifetimes', () => {
  const win = target(), fire = target(), gl = target();
  const $ = id => ({ '#go': pad, '#fire': fire, '#gl': gl })[id] || target();
  let now = 0;
  const st = { scr: 'play', t: 1, ready: true, sens: 1 };
  const api = runInNewContext(source + '\n({keys, letGo, tapped, shooting:()=>!!press, looking:()=>!!drag})', {
    $, st, innerWidth: 402, innerHeight: 874, window: win, addEventListener: win.addEventListener, game: {}, pickup() {},
    THREE: { Vector2: class { set() {} } }, performance: { now: () => now },
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'orientationchange', 'pagehide']) {
    pad.send('pointerdown', 1);
    win.send('pointerup', 2, 10, true);
    now += 12000;
    assert.ok(api.keys.has('go'));
    win.send(type, 1, 10, type.startsWith('pointer') || type.startsWith('lost'));
    assert.ok(!api.keys.has('go') && !st.auto && !pad.classList.contains('held'));
  }
  pad.send('pointerdown', 3); now += 80;
  win.send('pointerup', 3, 10, true);
  win.send('lostpointercapture', 3, 10, true);
  win.send('orientationchange');
  assert.ok(st.auto && !api.keys.has('go') && pad.classList.contains('lock'));
  pad.send('pointerdown', 4); win.send('pointerup', 4, 10, true);
  assert.ok(!st.auto);
  fire.send('pointerdown', 5); gl.send('pointerdown', 6);
  assert.ok(api.shooting() && api.looking());
  win.send('pointercancel', 5, 10, true);
  assert.ok(!api.shooting() && !api.tapped() && api.looking());
  win.send('lostpointercapture', 6, 10, true);
  assert.ok(!api.looking());
  fire.send('pointerdown', 7); win.send('pointerup', 7, 10, true);
  assert.ok(!api.shooting() && api.tapped());
  api.letGo();
  assert.ok(!api.tapped());
});
