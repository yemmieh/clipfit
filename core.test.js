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
  for (const seconds of [0.5, 5, 30, 600, 7200]) for (const keepSpeed of [true, false]) for (const bytes of [5e6, 20e6]) {
    const p = C.planGif({ seconds, ratio: 16 / 9, bytes, cost: 0.4, keepSpeed });
    assert.ok(p.frames * p.w * p.h * 0.4 <= bytes && p.frames <= 500);
    const plays = (p.frames * p.delay * p.speed) / 100;
    assert.ok(Math.abs(plays - seconds) < Math.max(0.2, seconds * 0.02), `${seconds}: ${plays}`);
  }
});
