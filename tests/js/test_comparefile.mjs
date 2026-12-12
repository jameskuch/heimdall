// Tests for comparefile.js: a saved Render compare (2.84.0), the file Save writes and Open reads.
//
// Run: node tests/js/test_comparefile.mjs

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const F = await import(pathToFileURL(path.join(jsDir, 'comparefile.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

// A surface, an error map and a Difference as the page holds them: typed arrays from the binary
// mesh reply, Arrays of numbers from a JSON answer, and the Difference showing pane 1's surface.
function sample() {
  const vertices = Float32Array.from({ length: 300 }, (_, i) => Math.fround(i * 0.1 - 7.3));
  const faces = Uint32Array.from({ length: 600 }, (_, i) => (i * 7) % 100);
  const mesh = { mesh_id: 'abc', n_vertices: 100, n_faces: 200, vertices, faces, vertex_data: null };
  const deviation = {
    mesh_id: 'abc', n_vertices: 100,
    vertex_um: Array.from({ length: 100 }, (_, i) => i / 3),
    vertex_signed_um: Array.from({ length: 100 }, (_, i) => (i % 2 ? -1 : 1) * i / 7),
    rim_ring: Array.from({ length: 40 }, (_, i) => Math.floor(i / 4)),
    rim_um: [0.1, 0.2],             // short: kept as JSON
    signed: { tolerance_um: 0.045, too_big_share: 0.82, too_big_mean_um: null },
    with_nulls: Array.from({ length: 40 }, (_, i) => (i === 3 ? null : i)),
    zeros: Array.from({ length: 40 }, (_, i) => (i === 5 ? -0 : i * 0.5)),
  };
  const diff = { distance_um: Array.from({ length: 100 }, (_, i) => Math.sin(i)), scale_um: 0.26 };
  return {
    settings: { v: 3, panes: [{ layers: [{ tech: 'voxel2' }] }, { layers: [{ tech: 'diff', a: 0, b: 1 }] }] },
    cell: { source: 'Inferior', id: 943, mark: '2026-12-01T00:00:00|1200', copyTag: 'neighbor.1' },
    panes: [
      { camera: { position: [1, 2, 3], target: [0, 0, 0], up: [0, 0, 1], zoom: 1, orthographic: false },
        layers: [{ mesh, request: { method: 'voxel2' }, deviation, missed: '', registration: null, copy: null }] },
      { camera: null, layers: [{ mesh, diff, diffSources: { a: 1, b: 2 }, diffCurrent: true }] },
    ],
    maximized: null,
  };
}

test('a saved state reads back as it was: typed arrays in their types, Arrays as Arrays, every number to the bit', async () => {
  const state = sample();
  const doc = F.compareDocument(state, { savedAt: new Date('2026-12-12T14:05:00Z'), build: '2.84.0-x' });
  const bytes = await F.encodeCompareFile(doc);
  assert.equal(bytes[0], 0x1f, 'gzipped');
  const back = await F.decodeCompareFile(bytes);
  assert.equal(back.format, F.FILE_FORMAT);
  assert.equal(back.version, F.FILE_VERSION);
  assert.equal(back.saved_at, '2026-12-12T14:05:00.000Z');
  assert.equal(back.build, '2.84.0-x');
  const layer = back.state.panes[0].layers[0];
  assert.ok(layer.mesh.vertices instanceof Float32Array);
  assert.ok(layer.mesh.faces instanceof Uint32Array);
  assert.deepEqual(Array.from(layer.mesh.vertices), Array.from(state.panes[0].layers[0].mesh.vertices));
  assert.deepEqual(Array.from(layer.mesh.faces), Array.from(state.panes[0].layers[0].mesh.faces));
  assert.equal(layer.mesh.vertex_data, null);
  for (const key of ['vertex_um', 'vertex_signed_um', 'rim_ring', 'rim_um', 'with_nulls']) {
    assert.ok(Array.isArray(layer.deviation[key]), `${key} is an Array again`);
    assert.deepEqual(layer.deviation[key], state.panes[0].layers[0].deviation[key], key);
  }
  assert.ok(Object.is(layer.deviation.zeros[5], -0), '-0 stays -0');
  assert.deepEqual(layer.deviation.signed, state.panes[0].layers[0].deviation.signed);
  assert.deepEqual(back.state.panes[1].layers[0].diff, state.panes[1].layers[0].diff);
  assert.deepEqual(back.state.settings, state.settings);
  assert.deepEqual(back.state.panes[0].camera, state.panes[0].camera);
  assert.equal(back.state.panes[1].camera, null);
});

test('an array held twice (a Difference shows the surface of the pane it measures) is kept once and is one array again', async () => {
  const state = sample();
  const { arrays } = F.pack(state);
  // vertices, faces, vertex_um, vertex_signed_um, rim_ring, zeros, distance_um: the mesh once.
  assert.equal(arrays.length, 7);
  assert.equal(arrays.filter((a) => a === state.panes[0].layers[0].mesh.vertices).length, 1);
  const back = await F.decodeCompareFile(await F.encodeCompareFile(F.compareDocument(state)));
  assert.equal(back.state.panes[1].layers[0].mesh.vertices, back.state.panes[0].layers[0].mesh.vertices);
  assert.notEqual(back.state.panes[1].layers[0].mesh, back.state.panes[0].layers[0].mesh, 'the objects are two');
});

test('Arrays of whole numbers are kept as int32, the rest as float64; short ones stay in the header', () => {
  const { doc, arrays } = F.pack({ ints: Array.from({ length: 40 }, (_, i) => i - 20), floats: Array.from({ length: 40 }, (_, i) => i + 0.5), short: [1, 2, 3] });
  assert.ok(arrays[doc.ints.$array] instanceof Int32Array);
  assert.ok(arrays[doc.floats.$array] instanceof Float64Array);
  assert.deepEqual(doc.short, [1, 2, 3]);
});

test('what cannot be saved is refused by name, not saved wrong', () => {
  assert.throws(() => F.pack({ a: { b: Number.NaN } }), /document\.a\.b is NaN/);
  assert.throws(() => F.pack({ a: new Map() }), /document\.a is a Map/);
  assert.throws(() => F.pack({ a: () => 1 }), /document\.a is a function/);
  // undefined is left out, as JSON leaves it out; in an Array it is null.
  assert.deepEqual(F.pack({ a: undefined, b: [undefined, 1] }).doc, { b: [null, 1] });
});

test('a file that is not a saved Render compare is refused in words', async () => {
  await assert.rejects(F.decodeCompareFile(new TextEncoder().encode('{"cells": []}')), /not a saved Render compare/);
  const other = await F.encodeCompareFile({ format: 'something-else', version: 1, state: { settings: {} } });
  await assert.rejects(F.decodeCompareFile(other), /not a saved Render compare/);
  const newer = await F.encodeCompareFile({ format: F.FILE_FORMAT, version: F.FILE_VERSION + 1, state: { settings: {} } });
  await assert.rejects(F.decodeCompareFile(newer), /newer build/);
  const bytes = await F.encodeCompareFile(F.compareDocument(sample()));
  await assert.rejects(F.decodeCompareFile(bytes.subarray(0, bytes.length / 2)), /./, 'a file cut short');
});

test('the name Save suggests, and what the status line counts', () => {
  const when = new Date(2026, 11, 12, 14, 5);
  assert.equal(F.compareFileName({ source: 'Inferior', id: 943 }, 4, when, () => 'INF'), 'c943 INF compare 4 panes 2026-12-12 1405.sbfcompare');
  assert.equal(F.compareFileName(null, 1, when), 'compare 1 pane 2026-12-12 1405.sbfcompare');
  const counts = F.savedCounts(sample());
  assert.deepEqual(counts, { panes: 2, surfaces: 1, maps: 1, diffs: 1 });
  assert.equal(F.countsText(counts), '2 panes, 1 render, 1 error map, 1 Difference');
  assert.equal(F.sizeText(800), '1 kB');
  assert.equal(F.sizeText(4.34 * 1024 * 1024), '4.3 MB');
  assert.equal(F.sizeText(130 * 1024 * 1024), '130 MB');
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
