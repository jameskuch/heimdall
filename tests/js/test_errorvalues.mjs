// What the 3D render's error map paints: the error over the local radius, and the surface between
// annotated sections told apart (static/js/errorvalues.js).  Run with
//
//     node tests/js/test_errorvalues.mjs
//
// One line per case; exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const V = await load('errorvalues.js');
const L = await load('errorlook.js');

const cases = [];
const test = (name, fn) => cases.push([name, fn]);
const round = (values, d = 4) => [...values].map((v) => Math.round(v * 10 ** d) / 10 ** d + 0);

/** Five vertices: agreeing, too big on its own section, too big between sections (twice), too small. */
const dev = () => ({
  vertex_signed_um: [0.01, 0.3, 0.3, 0.6, -0.2],
  axial_um: [0, 0.02, 0.3, 0.55, 0],
  vertex_radius_um: [1, 1, 0.25, 0.25, 4],
  signed: { tolerance_um: 0.045 }, signed_scale_um: 0.6,
  rim_signed_um: [0.1, -0.1, 0.02], rim_ring: [0, 0, 1], annotations: { radius: [0.5, 0.001] },
});

test('relativeValues: each distance over its own radius, 0 within the tolerance, a tiny radius held to the floor', () => {
  assert.deepEqual(round(V.relativeValues([0.01, 0.3, -0.2], [1, 0.25, 4], 0.045)), [0, 1.2, -0.05]);
  assert.deepEqual(round(V.relativeValues([0.1], [0.001])), [0.1 / V.MIN_RADIUS_UM]);
  assert.ok(Number.isNaN(V.relativeValues([NaN], [1])[0]));
  const out = new Float32Array(2);
  assert.equal(V.relativeValues([1, 2], [1, 1], 0, out), out);
});

test('vertexRadii and rimRadii: the result\'s own, or null where it cannot say', () => {
  const d = dev();
  assert.equal(V.vertexRadii(d), d.vertex_radius_um);
  assert.equal(V.vertexRadii({ ...d, vertex_radius_um: [1] }), null);
  assert.equal(V.vertexRadii({ ...d, vertex_radius_um: undefined }), null);
  assert.deepEqual(round(V.rimRadii(d)), [0.5, 0.5, 0.001]);
  assert.equal(V.rimRadii({ ...d, rim_ring: [0, 0] }), null);
  assert.equal(V.rimRadii({ ...d, rim_ring: [0, 0, 7] }), null, 'an annotation the table does not have');
  assert.equal(V.rimRadii({ ...d, annotations: null }), null);
});

test('ownScale: the 98th percentile of the sizes pooled, the infinite left out', () => {
  const values = Array.from({ length: 101 }, (_, i) => (i % 2 ? -i : i));
  assert.equal(V.ownScale([values]), 98);
  assert.equal(V.ownScale([values.slice(0, 50), values.slice(50), [Infinity, NaN]]), 98);
  assert.equal(V.ownScale([[]]), 1);
  assert.equal(V.ownScale([[0, 0]]), 1e-6);
});

test('betweenMask: too big past the tolerance and off its nearest annotation\'s slab along Z', () => {
  const d = dev();
  assert.deepEqual([...V.betweenMask(d, 0.045)], [0, 0, 1, 1, 0]);
  assert.equal(V.betweenMask({ ...d, axial_um: [] }, 0.045), null);
  assert.equal(V.betweenMask(d, 0), null);
  assert.equal(V.betweenMask(d, NaN), null);
});

test('betweenShares: of the surface, and of the area that reads too big', () => {
  const d = dev();
  const mask = V.betweenMask(d, 0.045);
  const shares = V.betweenShares(mask, d.vertex_signed_um, [1, 1, 2, 2, 4], 0.045);
  assert.equal(shares.share, 0.4);
  assert.equal(shares.ofBig, 0.8);
  assert.equal(V.betweenShares(null, d.vertex_signed_um, [1], 0.045), null);
  assert.equal(V.betweenShares(mask, d.vertex_signed_um, [1, 1], 0.045), null);
  assert.equal(L.betweenText(shares), 'between annotations 40 % of the surface · 80 % of too big');
});

test('paintBetween: the masked vertices in one color, as opaque as their own value', () => {
  const rgba = new Float32Array(12).fill(0.5);
  const opts = { tolerance: 0.045, agree: 0.125, solidAt: 0.5 };
  V.paintBetween(rgba, [0.1, 0.6, 0.1], [0, 1, 1], 0.6, opts, '#3fae7a', 0.5);
  assert.deepEqual(round(rgba.slice(0, 4)), [0.5, 0.5, 0.5, 0.5]);
  assert.deepEqual(round(rgba.slice(4, 7), 3), round([0x3f / 255, 0xae / 255, 0x7a / 255], 3));
  assert.equal(rgba[7], 0.5, 'solid at the scale, times the opacity');
  assert.ok(rgba[11] > 0.0625 && rgba[11] < 0.5, 'faint just past the slab');
  V.paintBetween(rgba, [0.6], [1], 0.6, opts, 'nonsense');
  assert.ok(rgba[1] > rgba[0] && rgba[1] > rgba[2], 'a color that is not one is the default green');
});

test('mapValues: µm as the result has them; shares on request; the spans taken out of the paint', () => {
  const d = dev();
  const um = V.mapValues(d, { tolerance: 0.045 });
  assert.equal(um.unit, 'um');
  assert.equal(um.surface, d.vertex_signed_um);
  assert.equal(um.rims, d.rim_signed_um);
  assert.equal(um.scale, 0.6);
  assert.equal(um.tolerance, 0.045);
  assert.equal(um.spans, 'error');
  assert.deepEqual([...um.mask], [0, 0, 1, 1, 0]);
  const plain = V.mapValues(d, { spans: 'plain', tolerance: 0.045 });
  assert.deepEqual(round(plain.surface), [0.01, 0.3, 0, 0, -0.2]);
  assert.deepEqual(round(plain.raw), [0.01, 0.3, 0.3, 0.6, -0.2]);
  const rel = V.mapValues(d, { relative: true, spans: 'mark', tolerance: 0.045 });
  assert.equal(rel.unit, 'r');
  assert.equal(rel.tolerance, 0, 'the shares are 0 within the tolerance already');
  assert.deepEqual(round(rel.raw), [0, 0.3, 1.2, 2.4, -0.05]);
  assert.deepEqual(round(rel.surface), [0, 0.3, 0, 0, -0.05]);
  assert.deepEqual(round(rel.rims), [0.2, -0.2, 0]);
  assert.ok(rel.scale > 0.2 && rel.scale <= 0.3, `the map's own scale, in shares: ${rel.scale}`);
  // No radii, or rims the table cannot place: µm.  No gap along Z: nothing to tell apart.
  assert.equal(V.mapValues({ ...d, vertex_radius_um: [] }, { relative: true }).unit, 'um');
  assert.equal(V.mapValues({ ...d, rim_ring: [] }, { relative: true }).unit, 'um');
  const bare = V.mapValues({ ...d, axial_um: [] }, { spans: 'mark' });
  assert.equal(bare.spans, 'error');
  assert.equal(bare.mask, null);
});

test('the look keeps the two choices and the span\'s color, and makes a bad one the default', () => {
  assert.equal(L.ERROR_DISPLAY.measure, 'um');
  assert.equal(L.ERROR_DISPLAY.spans, 'mark');
  const kept = L.normalizeErrorDisplay({ measure: 'radius', spans: 'error', spanColor: '#112233' });
  assert.deepEqual([kept.measure, kept.spans, kept.spanColor], ['radius', 'error', '#112233']);
  // A look kept before there was a choice has none: it takes the default.
  assert.equal(L.normalizeErrorDisplay({ colors: 'side' }).spans, 'mark');
  const bad = L.normalizeErrorDisplay({ measure: 'x', spans: 'y', spanColor: 'green' });
  assert.deepEqual([bad.measure, bad.spans, bad.spanColor], ['um', 'mark', '#3fae7a']);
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
