// The error map's worst spots as numbered pins (static/js/errorpins.js).  Run with
//
//     node tests/js/test_errorpins.mjs
//
// One line per case; exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const P = await import(pathToFileURL(path.join(jsDir, 'errorpins.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

const vertices = [0, 0, 0, 5, 0, 0, 5, 5, 0, 0, 5, 2];
const spot = (side, xyz, max, extra = {}) => ({
  side, xyz, section: 10, annotation_id: 77, excess_um3: 1, share: 0.2, mean: max / 2, max, ...extra,
});
const dev = { signed_spots: [spot(1, [5.01, 4.99, 0], 0.8), spot(-1, [0, 0, 0], 0.5), spot(1, [0, 5, 2], 0.3), spot(1, [5, 0, 0], 0.05)] };

test('nearestVertex: the vertex nearest a point, -1 with none', () => {
  assert.equal(P.nearestVertex(vertices, [5.01, 4.99, 0]), 2);
  assert.equal(P.nearestVertex(vertices, [0, 4, 3]), 3);
  assert.equal(P.nearestVertex([], [0, 0, 0]), -1);
  assert.equal(P.nearestVertex(null, [0, 0, 0]), -1);
});

test('classifySpots: a too-big spot on a vertex between annotations is between; a too-small one never is', () => {
  const spots = P.classifySpots(dev, vertices, new Uint8Array([1, 0, 1, 0]));
  assert.deepEqual(spots.map((s) => [s.rank, s.side, s.between]), [[1, 1, true], [2, -1, false], [3, 1, false], [4, 1, false]]);
  // No mask, or one of another mesh: nothing is between.
  assert.ok(P.classifySpots(dev, vertices, null).every((s) => !s.between));
  assert.ok(P.classifySpots(dev, vertices, new Uint8Array(3).fill(1)).every((s) => !s.between));
  assert.deepEqual(P.classifySpots({}, vertices, null), []);
  // More than Render compare's ten are all kept: the count is the pins' to apply.
  const many = { signed_spots: Array.from({ length: 24 }, (_, i) => spot(1, [i, 0, 0], 1)) };
  assert.equal(P.classifySpots(many, vertices, null).length, 24);
});

test('errorPins: numbered in order; Hide within and Agreeing leave some out and say how many; at most the count', () => {
  const spots = P.classifySpots(dev, vertices, new Uint8Array([1, 0, 1, 0]));
  const all = P.errorPins(spots);
  assert.deepEqual(all.pins.map((p) => [p.n, p.rank]), [[1, 1], [2, 2], [3, 3], [4, 4]]);
  assert.deepEqual([all.hidden, all.between], [0, 0]);
  // Own color: the spots on annotated sections first, then those between annotations.
  const marked = P.errorPins(spots, { spans: 'mark' });
  assert.deepEqual(marked.pins.map((p) => [p.n, p.rank, p.between]), [[1, 2, false], [2, 3, false], [3, 4, false], [4, 1, true]]);
  assert.equal(marked.between, 0);
  const cut = P.errorPins(spots, { spans: 'mark', count: 3 });
  assert.deepEqual([cut.pins.length, cut.between], [3, 1], 'one between annotations did not fit');
  const plain = P.errorPins(spots, { spans: 'plain', threshold: 0.1 });
  assert.deepEqual(plain.pins.map((p) => [p.n, p.rank]), [[1, 2], [2, 3]]);
  assert.deepEqual([plain.hidden, plain.between], [1, 1]);
  assert.equal(P.errorPins(spots, { count: 2 }).pins.length, 2);
  assert.deepEqual(P.errorPins(null).pins, []);
});

test('pinColor, pinText and pinHelp: the side\'s color or the between surface\'s; the annotation with its volume', () => {
  const look = { bigColor: '#ff0000', smallColor: '#0000ff', spanColor: '#00ff00', spans: 'mark' };
  const [between, small] = P.errorPins(P.classifySpots(dev, vertices, new Uint8Array([1, 0, 1, 0]))).pins;
  assert.equal(P.pinColor(between, look), '#00ff00');
  assert.equal(P.pinColor(between, look, 'error'), '#ff0000');
  assert.equal(P.pinColor(small, look), '#0000ff');
  assert.equal(P.pinText(between), '1. too big · to 0.80 µm · section 10 · between annotations');
  assert.equal(P.pinText({ ...small, section: null }), '2. too small · to 0.50 µm');
  const help = P.pinHelp(between, { volume: 'NeitzInferiorMonkey', tolerance: 0.045 });
  assert.match(help, /between annotated sections/);
  assert.match(help, /Annotation NeitzInferiorMonkey 77, section 10,/);
  assert.match(help, /past ±0\.045 µm/);
  assert.ok(!/between annotated/.test(P.pinHelp(small, { volume: 'v' })));
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n${error.stack}`);
  }
}
console.log(failed ? `${failed} of ${cases.length} failed` : `${cases.length} passed`);
process.exit(failed ? 1 : 0);
