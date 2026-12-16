// The error ribbon (static/js/errorribbon.js): the skeleton's links, each link's worst error on
// each side from the points nearest it, the order the links are drawn in, and the one value a
// link the page's paint colors.  Run with
//
//     node tests/js/test_errorribbon.mjs
//
// One line per case; exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const R = await load('errorribbon.js');
const L = await load('errorlook.js');

const cases = [];
const test = (name, fn) => cases.push([name, fn]);
const near = (a, b, what = '') => assert.ok(Math.abs(a - b) < 1e-6, `${what} ${a} vs ${b}`);

/** Three links in a row along x, 10 um each, in two segments; a NaN point is dropped. */
const skeleton = {
  segments: [
    { points_um: [[0, 0, 0], [10, 0, 0], [20, 0, 0]] },
    { points_um: [[20, 0, 0], [30, 0, 0], [NaN, 0, 0]] },
  ],
};

test('skeletonLinks: one link between each pair of points of a segment, none across segments or through a NaN', () => {
  const links = R.skeletonLinks(skeleton);
  assert.deepEqual([...links], [0, 0, 0, 10, 0, 0, 10, 0, 0, 20, 0, 0, 20, 0, 0, 30, 0, 0]);
  assert.equal(R.skeletonLinks(null).length, 0);
});

test('linkErrors: a point goes to the link nearest it, and each link keeps its worst on each side', () => {
  const links = R.skeletonLinks(skeleton);
  const surface = {
    xyz: [2, 0.5, 0, 5, -0.5, 0, 8, 0, 0.5, 15, 1, 0, 25, 0, 1, 25, 0, -1],
    values: [0.1, 0.4, -0.2, 0.05, -0.6, -0.1],
  };
  const { big, small, count } = R.linkErrors(links, [surface]);
  assert.deepEqual([...count], [3, 1, 2]);
  near(big[0], 0.4); near(small[0], -0.2);
  near(big[1], 0.05); near(small[1], 0);
  near(big[2], 0); near(small[2], -0.6);
  // The means are over every point of the link, the other side counting 0.
  const { meanBig, meanSmall } = R.linkErrors(links, [surface]);
  near(meanBig[0], 0.5 / 3); near(meanSmall[0], -0.2 / 3);
  near(meanBig[2], 0); near(meanSmall[2], -0.35);
  near(meanBig[1], 0.05);
});

test('linkErrors: the middle of a long link is that link\'s, not its neighbors\'', () => {
  // One link of 40 um between two short ones: a point beside its middle is 20 um from either end.
  const links = Float32Array.from([-1, 0, 0, 0, 0, 0, 0, 0, 0, 40, 0, 0, 40, 0, 0, 41, 0, 0]);
  const { big, count } = R.linkErrors(links, [{ xyz: [20, 1, 0], values: [0.7] }]);
  assert.deepEqual([...count], [0, 1, 0]);
  near(big[1], 0.7);
});

test('linkErrors: several sets add up, a point far from every link or without a number is left out', () => {
  const links = R.skeletonLinks(skeleton);
  const { big, small, count } = R.linkErrors(links, [
    { xyz: [5, 0, 0, 5, 50, 0, 5, 1, 0], values: [0.2, 9, NaN] },
    { xyz: [5, 0.2, 0], values: [-0.3] },
  ]);
  assert.deepEqual([...count], [2, 0, 0]);
  near(big[0], 0.2); near(small[0], -0.3);
});

test('linkErrors: more points than the limit are read evenly, and nothing to read answers zeros', () => {
  const links = R.skeletonLinks(skeleton);
  const xyz = []; const values = [];
  for (let i = 0; i < 100; i += 1) { xyz.push(5, 0, 0); values.push(i === 0 ? 0.5 : 0.1); }
  const { count } = R.linkErrors(links, [{ xyz, values }], { maxPoints: 10 });
  assert.equal(count[0], 10);
  const none = R.linkErrors(new Float32Array(0), [{ xyz, values }]);
  assert.equal(none.big.length, 0);
});

test('ribbonOf: the links in the order drawn, the one farthest off last; ribbonValues takes the farther side', () => {
  const links = R.skeletonLinks(skeleton);
  const ribbon = R.ribbonOf(links, [{
    xyz: [5, 0, 0, 5, 0.1, 0, 15, 0, 0, 25, 0, 0],
    values: [0.9, -0.1, 0.05, -0.6],
  }]);
  assert.equal(ribbon.n, 3);
  // Worst: link 0 (0.9), then link 2 (0.6 too small), then link 1 (0.05).
  assert.deepEqual([...ribbon.positions.subarray(0, 6)], [10, 0, 0, 20, 0, 0]);
  assert.deepEqual([...ribbon.positions.subarray(12, 18)], [0, 0, 0, 10, 0, 0]);
  const values = R.ribbonValues(ribbon, null, 'worst');
  near(values[0], 0.05); near(values[1], -0.6); near(values[2], 0.9);
  assert.equal(R.ribbonValues(ribbon, values, 'worst'), values, 'written into the array given when it fits');
  // By the mean (the default): link 0's two points are 0.9 and -0.1, so 0.45 too big.
  const mean = R.ribbonValues(ribbon);
  near(mean[0], 0.05); near(mean[1], -0.6); near(mean[2], 0.45);
});

test('ribbonAlpha: a link that agrees keeps the ribbon\'s least opacity; a solid one is left', () => {
  const rgba = R.ribbonAlpha(Float32Array.from([1, 1, 1, 0.05, 1, 0, 0, 1]));
  near(rgba[3], R.RIBBON_FLOOR); near(rgba[7], 1);
});

test('the look: ribbon and quiet are off to start, kept safe, and the overview look is a look', () => {
  const look = L.normalizeErrorDisplay({});
  assert.equal(look.ribbon, false);
  assert.equal(look.quiet, false);
  assert.equal(look.ribbonWidth, 5);
  assert.equal(look.ribbonStat, 'mean');
  assert.equal(L.normalizeErrorDisplay({ ribbonStat: 'worst' }).ribbonStat, 'worst');
  assert.equal(L.normalizeErrorDisplay({ ribbonWidth: 99 }).ribbonWidth, 12);
  assert.equal(L.normalizeErrorDisplay({ ribbon: 'yes' }).ribbon, false);
  const overview = L.normalizeErrorDisplay({ ...L.OVERVIEW_LOOK });
  for (const [key, value] of Object.entries(L.OVERVIEW_LOOK)) assert.equal(overview[key], value, key);
  assert.ok(overview.ribbon && overview.quiet && !overview.rims);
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
