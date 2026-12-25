const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('./core.js');

test('cuts leave the parts around them', () => {
  assert.deepEqual(C.keptParts(0, 10, [{ a: 3, b: 5 }]), [[0, 3], [5, 10]]);
  assert.deepEqual(C.keptParts(0, 10, [{ a: 3, b: 5 }, { a: 4, b: 7 }]), [[0, 3], [7, 10]]);
  assert.deepEqual(C.keptParts(2, 10, [{ a: 0, b: 4 }]), [[4, 10]]);
  assert.deepEqual(C.keptParts(2, 5, [{ a: 0, b: 9 }]), []);
});
test('frames move up to fill the gap', () => {
  const parts = [[1, 3], [5, 8]];
  assert.deepEqual(C.place(parts, 3.5, 1), []);
  assert.equal(C.place(parts, 6, 0.5)[0].at, 3);
  const long = C.place(parts, 2, 4); // one long frame across the whole cut
  assert.deepEqual(long.map((p) => [p.at, p.off, p.len]), [[1, 0, 1], [2, 3, 1]]);
  assert.equal(C.sourceTime(parts, 2.5), 5.5);
});
test('a locked crop keeps its shape and stays inside', () => {
  let b = C.fitBox(1920, 1080, 9 / 16);
  assert.equal(b.h, 1080);
  for (const [h, dx, dy] of [['se', 900, 900], ['nw', -900, 50], ['nw', 300, 300], ['move', 5000, -5000], ['se', -5000, -5000]]) {
    b = C.dragBox(b, h, dx, dy, 1920, 1080, 9 / 16, 100);
    assert.ok(Math.abs(b.w / b.h - 9 / 16) < 1e-9 && b.x >= -1e-6 && b.y >= -1e-6 && b.x + b.w <= 1920.001 && b.y + b.h <= 1080.001 && b.w > 0, JSON.stringify(b));
  }
});
test('a free edge moves one side only', () => assert.deepEqual(C.dragBox({ x: 100, y: 100, w: 200, h: 200 }, 'w', 50, 99, 800, 600, null, 40), { x: 150, y: 100, w: 150, h: 200 }));
test('any length plans a GIF inside the budget', () => {
  for (const seconds of [0.5, 5, 30, 600, 7200]) for (const keepSpeed of [true, false]) for (const bytes of [5e6, 20e6]) for (const [W, H] of [[1920, 1080], [1080, 1920], [150, 90]]) {
    const p = C.planGif({ seconds, W, H, bytes, cost: 0.4, keepSpeed, maxFrames: 350 });
    assert.ok(p.frames * p.w * p.h * 0.4 <= bytes && p.frames <= 350 && p.w <= Math.min(1280, W) && p.h <= Math.min(1080, H));
    const plays = (p.frames * p.delay * p.speed) / 100;
    assert.ok(Math.abs(plays - seconds) < Math.max(0.2, seconds * 0.02), `${seconds}: ${plays}`);
  }
});
test('a short GIF gets most of the room', () => {
  const p = C.planGif({ seconds: 4, W: 1920, H: 1080, bytes: 15e6, cost: 0.4 });
  assert.ok(p.frames * p.w * p.h * 0.4 > 15e6 * 0.85);
});
test('changing speed keeps the pitch and scales the length', () => {
  const rate = 48000;
  for (const speed of [0.25, 0.5, 1.5, 4]) {
    const st = C.stretcher(2, rate, speed);
    const out = [];
    const take = (p) => out.push(...p[1]);
    for (let at = 0; at < rate * 2; at += 1024) take(st.push([0, 1].map(() => Float32Array.from({ length: 1024 }, (_, i) => Math.sin(((at + i) / rate) * 2 * Math.PI * 440)))));
    take(st.flush());
    const input = Math.ceil((rate * 2) / 1024) * 1024;
    assert.ok(Math.abs(out.length - input / speed) < 3, `${speed}: ${out.length}`);
    let up = 0;
    const mid = out.slice(4000, out.length - 6000);
    for (let i = 1; i < mid.length; i++) if (mid[i - 1] < 0 && mid[i] >= 0) up++;
    assert.ok(Math.abs(up / (mid.length / rate) - 440) < 6, `${speed}: ${up / (mid.length / rate)} Hz`);
  }
});
test('light and color settings', () => {
  const run = (o, rgb) => C.colorMatrix(o).map((m) => m[0] * rgb[0] + m[1] * rgb[1] + m[2] * rgb[2] + m[3]);
  const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-6, `${a} ${b}`));
  near(run({}, [0.2, 0.5, 0.9]), [0.2, 0.5, 0.9]);
  const gray = run({ color: -100 }, [0.2, 0.5, 0.9]);
  near(gray, [gray[0], gray[0], gray[0]]);
  near(run({ contrast: 60 }, [0.5, 0.5, 0.5]), [0.5, 0.5, 0.5]);
  assert.ok(run({ brightness: 50 }, [0.4, 0.4, 0.4])[0] > 0.5);
  const warm = run({ warmth: 100 }, [0.5, 0.5, 0.5]);
  assert.ok(warm[0] > 0.5 && warm[2] < 0.5);
});
test('splitting shares everything out in order', () => {
  assert.deepEqual(C.splitParts([[0, 200]], 90), [[[0, 90]], [[90, 180]], [[180, 200]]]);
  assert.deepEqual(C.splitParts([[0, 50], [60, 120]], 60), [[[0, 50], [60, 70]], [[70, 120]]]);
  assert.deepEqual(C.splitParts([[5, 50]], 90), [[[5, 50]]]);
  const even = C.splitParts([[0, 91]], 90); // not 90 and then 1
  assert.deepEqual(even.map(C.total), [45.5, 45.5]);
});
