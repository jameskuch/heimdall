// Error whiskers and the error map's Section view, their pure halves
// (static/js/errorwhiskers.js, errorsection.js, and slice.js `loopSupported`).  Run with
//
//     node tests/js/test_errorwhiskers.mjs
//
// One line per case; exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const W = await load('errorwhiskers.js');
const S = await load('errorsection.js');
const V = await load('slice.js');
const L = await load('errorlook.js');

const cases = [];
const test = (name, fn) => cases.push([name, fn]);
const near = (a, b, what = '') => assert.ok(Math.abs(a - b) < 1e-5, `${what} ${a} vs ${b}`);

/** A ring of four rim points on a circle of radius 2 about (10, 5), at z 3, counter-clockwise from +x. */
const ringXyz = [12, 5, 3, 10, 7, 3, 8, 5, 3, 10, 3, 3];

test('rimNormals: square to the rim and away from the inside, whichever way the points run', () => {
  const ccw = W.rimNormals(ringXyz, [0, 0, 0, 0]);
  assert.deepEqual([...ccw].map((v) => Math.round(v) + 0), [1, 0, 0, 1, -1, 0, 0, -1]);
  const cwXyz = [12, 5, 3, 10, 3, 3, 8, 5, 3, 10, 7, 3];
  const cw = W.rimNormals(cwXyz, [0, 0, 0, 0]);
  assert.deepEqual([...cw].map((v) => Math.round(v) + 0), [1, 0, 0, -1, -1, 0, 0, 1]);
});

test('rimNormals: two points point away from each other, one has none, and rings do not mix', () => {
  const xyz = [0, 0, 0, 4, 0, 0, 9, 9, 0, ...ringXyz];
  const n = W.rimNormals(xyz, [0, 0, 1, 2, 2, 2, 2]);
  assert.deepEqual([...n.subarray(0, 6)].map((v) => Math.round(v) + 0), [-1, 0, 1, 0, 0, 0]);
  assert.deepEqual([...n.subarray(6)].map((v) => Math.round(v) + 0), [1, 0, 0, 1, -1, 0, 0, -1]);
});

test('rimWhiskers: outward where the render encloses the point, inward where it does not, gain times the error, in the section plane', () => {
  const w = W.rimWhiskers(ringXyz, [0.2, -0.1, 0.01, 0.3], [0, 0, 0, 0], { gain: 5, tolerance: 0.045 });
  assert.equal(w.n, 3);
  assert.deepEqual([...w.source], [0, 1, 3]);
  // +0.2 at (12, 5): 1 um outward along +x.
  [12, 5, 3, 13, 5, 3].forEach((v, i) => near(w.positions[i], v, `first ${i}`));
  // -0.1 at (10, 7): 0.5 um inward, toward the middle.
  [10, 7, 3, 10, 6.5, 3].forEach((v, i) => near(w.positions[6 + i], v, `second ${i}`));
  // +0.3 at (10, 3): 1.5 um outward along -y.
  [10, 3, 3, 10, 1.5, 3].forEach((v, i) => near(w.positions[12 + i], v, `third ${i}`));
});

test('rimWhiskers: Hide within leaves out what it hides, and a point with no number or no direction has none', () => {
  const w = W.rimWhiskers(ringXyz, [0.2, -0.1, NaN, 0.3], [0, 0, 0, 0], { tolerance: 0.045, threshold: 0.25 });
  assert.deepEqual([...w.source], [3]);
  assert.equal(W.rimWhiskers([1, 1, 1], [0.5], [0]).n, 0);
  assert.equal(W.rimWhiskers(null, null, null).n, 0);
});

test('whiskerColors: each whisker solid in its side\'s color', () => {
  const w = W.rimWhiskers(ringXyz, [0.2, -0.1, 0.01, 0.3], [0, 0, 0, 0], { tolerance: 0.045 });
  const colors = W.whiskerColors(w, [0.2, -0.1, 0.01, 0.3], { big: [1, 0.5, 0], small: [0, 0.5, 1] });
  assert.deepEqual([...colors], [1, 0.5, 0, 1, 0, 0.5, 1, 1, 1, 0.5, 0, 1]);
  assert.equal(W.whiskerColors(w, [0.2, -0.1, 0.01, 0.3], { big: [1, 1, 1], small: [0, 0, 0] }, colors), colors);
});

test('the look: whiskers are off to start, five times their error, kept in range', () => {
  const look = L.normalizeErrorDisplay({});
  assert.equal(look.whiskers, false);
  assert.equal(look.whiskerGain, 5);
  assert.equal(L.normalizeErrorDisplay({ whiskerGain: 50 }).whiskerGain, 20);
  assert.equal(L.normalizeErrorDisplay({ whiskers: true }).whiskers, true);
});

test('worstSection and worstPoint: the section whose farthest point is farthest, either side, and where', () => {
  const sections = { section: [10, 11, 14], worst: [0.2, -0.9, 0.5], worst_xyz: [1, 2, 3, 4, 5, 6, 7, 8, 9] };
  assert.equal(S.worstSection(sections), 11);
  assert.deepEqual(S.worstPoint(sections, 11), [4, 5, 6]);
  assert.equal(S.worstPoint(sections, 12), null);
  assert.equal(S.worstSection(null), null);
  assert.equal(S.worstSection({ section: [], worst: [] }), null);
});

test('stepSection: the annotated section before or after, held at the ends, and from a section with none', () => {
  const list = Int32Array.from([10, 11, 14, 20]);
  assert.equal(S.stepSection(list, 11, 1), 14);
  assert.equal(S.stepSection(list, 11, -1), 10);
  assert.equal(S.stepSection(list, 20, 1), 20);
  assert.equal(S.stepSection(list, 10, -1), 10);
  assert.equal(S.stepSection(list, 12, 1), 14);
  assert.equal(S.stepSection(list, 12, -1), 11);
  assert.equal(S.stepSection(list, 5, -1), 10);
  assert.equal(S.stepSection([], 7, 1), 7);
});

test('frameNear: the annotation nearest a point, by its rim, framed five diameters wide and never under 1.5 um', () => {
  const shapes = [{ x: 0, y: 0, r: 1 }, { x: 10, y: 0, r: 4 }, { x: 0, y: 30, r: 0.05 }];
  assert.deepEqual(S.frameNear(shapes, 4, 0), { x: 10, y: 0, r: 4, spanUm: 40 });   // 2 from the big rim, 3 from the small
  assert.deepEqual(S.frameNear(shapes, 1, 1), { x: 0, y: 0, r: 1, spanUm: 10 });
  assert.equal(S.frameNear(shapes, 0, 29).spanUm, S.FRAME_MIN_UM);
  assert.equal(S.frameNear([], 0, 0), null);
});

test('loopSupported: a loop around an annotation\'s middle, or starting inside one, is held; one elsewhere is not', () => {
  // A square of side 2 about (5, 5), three numbers a point.
  const loop = Float64Array.from([4, 4, 0, 6, 4, 0, 6, 6, 0, 4, 6, 0]);
  const disc = (x, y, r) => ({ kind: 'disc', x, y, r });
  assert.equal(V.loopSupported(loop, [disc(5, 5, 0.2)]), true, 'the middle is inside the loop');
  assert.equal(V.loopSupported(loop, [disc(0, 0, 6)]), true, 'the loop starts inside the disc');
  assert.equal(V.loopSupported(loop, [disc(20, 20, 1)]), false);
  const outline = { kind: 'outline', x: 2, y: 2, points: Float64Array.from([0, 0, 4.5, 0, 4.5, 4.5, 0, 4.5]) };
  assert.equal(V.loopSupported(loop, [outline]), true, 'the loop starts inside the outline');
  assert.equal(V.loopSupported(loop, []), false);
  assert.equal(V.loopSupported(Float64Array.from([0, 0, 0, 1, 1, 0]), [disc(0, 0, 9)]), false, 'not a loop');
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
