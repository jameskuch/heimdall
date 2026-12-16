// How a selection ring looks as it is chosen and as it settles (static/js/highlight.js).
// There is no JS runner in this repo: run it with
//
//     node tests/js/test_highlight.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const {
  HOLD_MS, SETTLE_MS, settleProgress, highlightLook, pulses,
  splitsAtSurface, sideLiftUm, SIDE_LIFT_MAX_UM, dashCount, DASH_PERIOD_PX, DASH_WIDTHS, DASH_ON, BEHIND_RADIUS,
  ringRadius,
} = await import(
  pathToFileURL(path.join(jsDir, 'highlight.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test('a ring is chosen at the strength it always had: the tube, a glow three times as wide, 30 % opacity', () => {
  const look = highlightLook(0);
  assert.deepEqual([look.core, look.glow, look.alpha], [1, 3, 0.3]);
});

test('it settles to a calmer one: a thinner tube, a narrower and fainter glow', () => {
  const chosen = highlightLook(0);
  const settled = highlightLook(1);
  assert.ok(settled.core < chosen.core && settled.glow < chosen.glow && settled.alpha < chosen.alpha);
  assert.ok(Math.abs(settled.core - 0.8) < 1e-12);
  assert.ok(Math.abs(settled.glow - 2) < 1e-12);
  assert.ok(Math.abs(settled.alpha - 0.2) < 1e-12);
  // "just a bit": not a third of the strength, and still wider than the tube.
  assert.ok(settled.glow > 1.5 && settled.core > 0.7 && settled.alpha > 0.15);
});

test('it is held at full strength for a moment, then settles smoothly and stops', () => {
  assert.equal(settleProgress(0), 0);
  assert.equal(settleProgress(HOLD_MS), 0);
  assert.equal(settleProgress(HOLD_MS + SETTLE_MS), 1);
  assert.equal(settleProgress(HOLD_MS + SETTLE_MS * 5), 1, 'and stays settled');
  let last = 0;
  for (let t = HOLD_MS; t <= HOLD_MS + SETTLE_MS; t += 25) {
    const p = settleProgress(t);
    assert.ok(p >= last, `no step back at ${t} ms`);
    last = p;
  }
  // An ease-out: the first half of the time does more than half of the settling.
  assert.ok(settleProgress(HOLD_MS + SETTLE_MS / 2) > 0.5);
  assert.equal(settleProgress(-5), 0);
  assert.equal(settleProgress(Number.NaN), 0);
});

test('between the two, every part is between them and none grows back', () => {
  let was = highlightLook(0);
  for (let p = 0.05; p <= 1.0001; p += 0.05) {
    const look = highlightLook(p);
    assert.ok(look.core <= was.core + 1e-12 && look.glow <= was.glow + 1e-12 && look.alpha <= was.alpha + 1e-12);
    was = look;
  }
  assert.deepEqual(highlightLook(2), highlightLook(1), 'past the end is the end');
  assert.deepEqual(highlightLook(-1), highlightLook(0), 'before the start is the start');
  assert.deepEqual(highlightLook(Number.NaN), highlightLook(1), 'no number means settled, never the pulse');
});

test('the skeleton check\'s rings, dozens at a time, keep their fainter glow and do not pulse', () => {
  const look = highlightLook(0, 'nodes');
  assert.ok(Math.abs(look.alpha - 0.12) < 1e-12, `the old 0.12, got ${look.alpha}`);
  assert.ok(highlightLook(1, 'nodes').alpha < look.alpha);
  assert.equal(pulses('nodes'), false);
  for (const kind of ['annotation', 'outline', 'skeleton', 'wireframe', 'synapse']) {
    assert.equal(pulses(kind), true, kind);
  }
});

test("over an opaque surface an annotation's ring splits, a skeleton branch and the skeleton check do not", () => {
  for (const kind of ['annotation', 'outline']) assert.equal(splitsAtSurface(kind), true, kind);
  for (const kind of ['skeleton', 'nodes']) assert.equal(splitsAtSurface(kind), false, kind);
});

test("the lift is half the ring's radius, at least twice the tube's, at most 1 µm", () => {
  assert.equal(sideLiftUm(0.6, 0.01), 0.3);
  assert.equal(sideLiftUm(0.05, 0.04), 0.08, 'a thin ring: twice the tube');
  assert.equal(sideLiftUm(5, 0.02), SIDE_LIFT_MAX_UM, 'a soma: capped');
  assert.equal(sideLiftUm(Number.NaN, 0.03), 0.06);
  assert.equal(sideLiftUm(-1, -1), 0);
});

test("dashes at least 16 px apart, and 4 times the tube's width, never fewer than 4", () => {
  assert.equal(dashCount(12, 0.01), 75, '12 µm at 0.01 µm a pixel is 1,200 px: 16 px each');
  assert.equal(dashCount(12, 0.01, 10), 30, 'a tube 10 px wide: 40 px each');
  assert.equal(dashCount(12, 0.01, 2), 75, 'a thin tube keeps the 16 px');
  assert.equal(dashCount(0.3, 0.01), 4, 'a small ring: 4');
  for (const bad of [[0, 0.01], [12, 0], [Number.NaN, 0.01], [12, -1]]) assert.equal(dashCount(...bad), 0, String(bad));
  assert.ok(DASH_ON > 0 && DASH_ON < 1);
  assert.equal(DASH_PERIOD_PX, 16);
  assert.equal(DASH_WIDTHS, 4);
  assert.ok(BEHIND_RADIUS > 0 && BEHIND_RADIUS < 1);
});

test("a ring's radius is its points' mean distance from their centroid", () => {
  const circle = Array.from({ length: 48 }, (_, k) => ({
    x: 3 + 2 * Math.cos((k / 48) * 2 * Math.PI), y: -1 + 2 * Math.sin((k / 48) * 2 * Math.PI), z: 7,
  }));
  assert.ok(Math.abs(ringRadius(circle) - 2) < 1e-12);
  assert.equal(ringRadius([{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }]), 0, 'fewer than 3 points');
  assert.equal(ringRadius(null), 0);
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
