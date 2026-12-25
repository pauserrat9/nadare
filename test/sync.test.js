'use strict';
const test = require('node:test'), assert = require('node:assert');
const {routeId, sig, merge} = require('../js/sync.js');
const r = (name, t = 1, lat = 43) => ({name, g: '', zone: 'asahi', coords: [[142.8, lat], [142.9, lat]], meta: {name}, t});
const base = (...l) => Object.fromEntries(l.map(x => [routeId(x), sig(x)]));
const names = m => m.routes.map(x => x.name).sort();

test('first sign-in uploads device routes and downloads account routes', () => {
  const m = merge([r('a')], [r('b')], {});
  assert.deepStrictEqual(names(m), ['a', 'b']); assert.deepStrictEqual(m.put.map(x => x[1].name), ['a']); assert.deepStrictEqual(m.del, []);
});
test('delete on this device removes it from the account', () => {
  const a = r('a'), m = merge([], [a], base(a));
  assert.deepStrictEqual(names(m), []); assert.deepStrictEqual(m.del, [routeId(a)]);
});
test('delete on another device removes it here', () => {
  const a = r('a'), m = merge([a], [], base(a));
  assert.deepStrictEqual(names(m), []); assert.deepStrictEqual(m.put, []);
});
test('an edit on either side wins over the unchanged one', () => {
  const old = r('a'), neu = r('a', 2, 44);
  assert.strictEqual(merge([neu], [old], base(old)).put.length, 1);
  assert.strictEqual(merge([old], [neu], base(old)).routes[0].coords[0][1], 44);
});
test('both edited: newest wins; edit beats delete', () => {
  const o = r('a'), x = r('a', 2, 44), y = r('a', 3, 45);
  assert.strictEqual(merge([x], [y], base(o)).routes[0].coords[0][1], 45);
  assert.deepStrictEqual(names(merge([], [y], base(o))), ['a']);
  assert.deepStrictEqual(names(merge([y], [], base(o))), ['a']);
});
test('key order does not count as a change', () => {
  const a = r('a'); a.meta = {name: 'a', desc: 'x'}; const b = r('a'); b.meta = {desc: 'x', name: 'a'};
  const m = merge([a], [b], {}); assert.deepStrictEqual([m.put.length, m.del.length], [0, 0]);
});
