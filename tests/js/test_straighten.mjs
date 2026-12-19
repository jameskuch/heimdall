// Straighten (static/js/straighten.js): the same moves as the server's twin
// (sbfsem/core/straighten.py, its cases in tests/fixtures/straighten_cases.json, written by
// tests/unit/test_straighten.py), the store a straightening makes, and its words.  Run with
//
//     node tests/js/test_straighten.mjs
//
// One line per case; exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jsDir = process.env.SBFSEM_JS_DIR || path.join(here, '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const S = await load('straighten.js');
const M = await load('manualmoves.js');
const CASES = JSON.parse(fs.readFileSync(path.join(here, '..', 'fixtures', 'straighten_cases.json'), 'utf8'));

const cases = [];
const test = (name, fn) => cases.push([name, fn]);
const xyzOf = (c) => new Map(Object.entries(c.xyz).map(([id, p]) => [Number(id), p]));

for (const c of CASES) {
  test(`the server's case "${c.name}": the same moves, runs and held`, () => {
    let r;
    if (c.kind === 'guide') {
      const path = S.guidePath(c.points, c.curved);
      assert.equal(path.length, c.path.length, 'the same guide path');
      path.forEach((p, i) => p.forEach((v, k) => assert.ok(Math.abs(v - c.path[i][k]) < 1e-9, `path ${i}`)));
      const radii = new Map(Object.entries(c.radii).map(([id, v]) => [Number(id), v]));
      r = S.ontoGuide(xyzOf(c), radii, c.picked, path, c.right, c.up, c.align, c.intensity);
    } else {
      r = S.straighten(xyzOf(c), c.links, c.picked, c.intensity, { target: c.target });
    }
    assert.deepEqual(Object.fromEntries([...r.held].sort((a, b) => a[0] - b[0]).map(([i, w]) => [String(i), w])), c.held);
    assert.deepEqual(r.runs, c.runs);
    assert.deepEqual([...r.moves.keys()].sort((a, b) => a - b).map(String), Object.keys(c.moves).sort((a, b) => a - b));
    for (const [id, [dx, dy]] of r.moves) {
      const [wx, wy] = c.moves[String(id)];
      assert.ok(Math.abs(dx - wx) < 1e-9 && Math.abs(dy - wy) < 1e-9, `${id}: ${dx},${dy} vs ${wx},${wy}`);
    }
  });
}

test('links as { a, b } rows, both ways, do as pairs once', () => {
  const c = CASES.find((x) => x.name === 'zigzag');
  const rows = c.links.flatMap(([a, b]) => [{ a, b }, { a: b, b: a }]);
  const one = S.straighten(xyzOf(c), c.links, c.picked, 1);
  const two = S.straighten(xyzOf(c), rows, c.picked, 1);
  for (const [id, m] of one.moves) assert.deepEqual(two.moves.get(id), m);
});

test('straightenSet adds to each annotation\'s own earlier move, keeps its Z, and leaves the rest', () => {
  const c = CASES.find((x) => x.name === 'zigzag');
  const tag = 'neighbor.1';
  const base = M.setMoves({}, tag, [[5, { dx: 0.2, dy: 0, dz: 1 }], [1, { dx: 0.5, dy: 0.5, dz: 0 }]], 7);
  const positions = xyzOf(c);
  const { store, result, over } = S.straightenSet(base, tag, positions, c.links, c.picked, 1, { setMoves: M.setMoves });
  assert.deepEqual(over, []);
  const set = M.movesOf(store, tag);
  const [dx, dy] = result.moves.get(5);
  assert.ok(Math.abs(set['5'].dx - M.movesOf(base, tag)['5'].dx - dx) < 2e-4);
  assert.ok(Math.abs(set['5'].dy - dy) < 2e-4);
  assert.equal(set['5'].dz, 1, 'Z kept');
  assert.deepEqual(set['1'], M.movesOf(base, tag)['1'], 'an unpicked one as it was');
  assert.equal(M.movesOf(base, tag)['3'], undefined, 'the base is not changed');
});

test('straightenSet refuses a move past the limit and returns the base', () => {
  const c = CASES.find((x) => x.name === 'zigzag');
  const tag = 'neighbor.1';
  const base = M.setMoves({}, tag, c.picked.map((id) => [id, { dx: 99.99, dy: 0, dz: 0 }]), 7);
  const { store, over } = S.straightenSet(base, tag, xyzOf(c), c.links, c.picked, 1, { setMoves: M.setMoves, maxUm: 100 });
  assert.equal(store, base);
  assert.ok(over.length > 0 && over.length < c.picked.length, `${over.length} over`);
});

test('the words name how many moved, in how many runs, and what was held', () => {
  const c = CASES.find((x) => x.name === 'branch');
  const r = S.straighten(xyzOf(c), c.links, c.picked, 1);
  const words = S.straightenWords(r);
  assert.match(words, /^Straightened 7 annotations in 3 runs: 0\.\d{3} µm on average, 0\.\d{3} µm at most · held: 1 branch point$/);
  const none = S.straightenWords(S.straighten(xyzOf(c), c.links, [4], 1));
  assert.match(none, /^Nothing to straighten \(held: 1 branch point\)/);
});

test('intensity 0 moves nothing; anchors never appear among the moves', () => {
  const c = CASES.find((x) => x.name === 'zigzag');
  const r = S.straighten(xyzOf(c), c.links, c.picked, 0);
  for (const m of r.moves.values()) assert.deepEqual(m, [0, 0]);
  for (const id of [1, 2, 12, 13]) assert.equal(r.moves.has(id), false);
});

test('movedStore makes a guide\'s moves on top of the earlier ones; the words say "on the guide"', () => {
  const c = CASES.find((x) => x.name === 'guide-center');
  const tag = 'neighbor.1';
  const base = M.setMoves({}, tag, [[5, { dx: 0.1, dy: 0, dz: 2 }]], 7);
  const radii = new Map(Object.entries(c.radii).map(([id, v]) => [Number(id), v]));
  const r = S.ontoGuide(xyzOf(c), radii, c.picked, S.guidePath(c.points, c.curved), c.right, c.up, 'center', 1);
  const { store, over } = S.movedStore(base, tag, r, { setMoves: M.setMoves });
  assert.deepEqual(over, []);
  assert.equal(M.movesOf(store, tag)['5'].dz, 2);
  assert.match(S.straightenWords(r, { guide: true }), /^Put 11 annotations on the guide: /);
  const none = S.ontoGuide(xyzOf(c), radii, [999], S.guidePath(c.points, false), c.right, c.up);
  assert.match(S.straightenWords(none, { guide: true }), /^Nothing to put on the guide \(held: 1 not in the cell\)/);
  assert.throws(() => S.straighten(xyzOf(c), [], [3], 1, { target: 'spline' }), RangeError);
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n${error.stack || error}`);
  }
}
console.log(failed ? `${failed} of ${cases.length} failed` : `${cases.length} passed`);
process.exit(failed ? 1 : 0);
