const test = require('node:test');
const assert = require('node:assert/strict');
const { wrap, showing } = require('./text.js');
const width = (s) => [...s].length;

test('wraps at words, keeps typed lines, breaks giant words', () => {
  assert.deepEqual(wrap('one two three', 7, width), ['one two', 'three']);
  assert.deepEqual(wrap('hi\n\nyou', 9, width), ['hi', '', 'you']);
  assert.deepEqual(wrap('abcdefghij', 4, width), ['abcd', 'efgh', 'ij']);
  assert.deepEqual(wrap('a abcdefgh', 4, width), ['a', 'abcd', 'efgh']);
});
test('shows between its times, and to the very end', () => {
  const t = { text: 'x', a: 2, b: 4 };
  assert.deepEqual([1.9, 2, 3.9, 4].map((s) => showing(t, s, 10)), [false, true, true, false]);
  assert.ok(showing({ ...t, b: 10 }, 10, 10));
});
