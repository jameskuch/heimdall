// A flattened IPL's grid (static/js/flatgrid.js, the volume-alignment plan's stage 3): the same
// numbers as the server's (tests/fixtures/flatgrid_cases.json, written by
// tests/unit/test_flatgrid.py), the lattice drawn on the sheets, a point's offset typed or
// dragged, a lattice resized, the setting per way and the token a request names.  Run it with
//
//     node tests/js/test_flatgrid.mjs
//
// One line per case; exits non-zero if any failed.  Dependency free.
// tests/unit/test_js.py runs it with the other suites.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jsDir = process.env.SBFSEM_JS_DIR || path.join(here, '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const G = await import(pathToFileURL(path.join(jsDir, 'flatgrid.js')).href);
const CASES = JSON.parse(fs.readFileSync(path.join(here, '..', 'fixtures', 'flatgrid_cases.json'), 'utf8'));

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

const close = (a, b, tol, what) => {
  assert.equal(a.length, b.length, what);
  a.forEach((v, i) => {
    if (Number.isNaN(b[i])) assert.ok(Number.isNaN(v), `${what}[${i}]: ${v} vs NaN`);
    else assert.ok(Math.abs(v - b[i]) <= tol, `${what}[${i}]: ${v} vs ${b[i]}`);
  });
};

for (const c of CASES) {
  test(`the server's case "${c.name}": the same grid, moved points and gap`, () => {
    const grid = G.normalizeGrid(c.grid);
    assert.deepEqual(grid, c.grid);
    const flat = c.points.flat();
    const moved = G.applyGrid(grid, flat, c.gcl_z_um, 0, new Float64Array(flat.length));
    close([...moved], c.moved.flat(), 1e-9, 'moved');
    assert.equal(G.closedGap(grid, c.gcl_z_um) === null, c.gap_ok);
  });
}

const base = () => G.blankGrid(3, 2, [0, 20], [0, 10]);

test('a blank grid moves nothing, and a Float32Array comes back by default', () => {
  const grid = base();
  assert.ok(G.isZeroGrid(grid));
  const out = G.applyGrid(grid, [1, 2, 3, 4, 5, 6], 30);
  assert.ok(out instanceof Float32Array);
  assert.deepEqual([...out], [1, 2, 3, 4, 5, 6]);
  assert.deepEqual([...G.applyGrid(null, [1, 2, 3], 30)], [1, 2, 3]);
});

test('applyGrid writes in place when asked, and a NaN Z stays NaN', () => {
  const grid = G.withOffset(base(), 1, 1, 'inl', 2);
  const xyz = new Float32Array([10, 10, 0, 10, 10, NaN]);
  const out = G.applyGrid(grid, xyz, 30, 0, xyz);
  assert.equal(out, xyz);
  assert.equal(xyz[2], 2);
  assert.ok(Number.isNaN(xyz[5]));
});

test('bad grids are not grids', () => {
  const ok = base();
  assert.equal(G.normalizeGrid({ ...ok, nx: 1 }), null);
  assert.equal(G.normalizeGrid({ ...ok, nx: 21 }), null);
  assert.equal(G.normalizeGrid({ ...ok, nx: 2.5 }), null);
  assert.equal(G.normalizeGrid({ ...ok, x_um: [5, 5] }), null);
  assert.equal(G.normalizeGrid({ ...ok, inl_um: [[0, 0, 0]] }), null);
  assert.equal(G.normalizeGrid({ ...ok, gcl_um: [[0, 0, 101], [0, 0, 0]] }), null);
  assert.equal(G.normalizeGrid({ ...ok, gcl_um: [[0, 0, '1'], [0, 0, 0]] }), null);
  assert.equal(G.normalizeGrid([1, 2]), null);
  assert.equal(G.normalizeGrid(null), null);
});

test('a typed offset is kept to 0.01 µm and clamped to ±100 µm; the others are untouched', () => {
  let grid = G.withOffset(base(), 2, 0, 'gcl', 3.14159);
  assert.equal(grid.gcl_um[0][2], 3.14);
  grid = G.withOffset(grid, 0, 1, 'inl', -250);
  assert.equal(grid.inl_um[1][0], -100);
  assert.equal(grid.gcl_um[1][0], 0);
  assert.equal(base().gcl_um[0][2], 0);
});

test('the lattice is drawn on each sheet, moved by its offsets', () => {
  const grid = G.withOffset(base(), 1, 0, 'gcl', 4);
  assert.deepEqual(G.latticeXY(grid, 2, 1), [20, 10]);
  const gcl = G.sheetPoints(grid, 'gcl', 30);
  assert.equal(gcl.length, 3 * 2 * 3);
  assert.deepEqual(gcl.slice(3, 6), [10, 0, 34]);
  assert.deepEqual(G.sheetPoints(grid, 'inl', 0).slice(3, 6), [10, 0, 0]);
  // Rows: 2 × 2 segments; columns: 3 × 1; six numbers each.
  assert.equal(G.sheetSegments(grid, 'inl', 0).length, (2 * 2 + 3 * 1) * 6);
});

test('a closed gap names its worst point, on the side the GCL lies', () => {
  const grid = G.withOffset(G.withOffset(base(), 1, 1, 'inl', 27.5), 2, 1, 'inl', 29);
  assert.deepEqual(G.closedGap(grid, 30).i, 2);
  assert.equal(G.closedGap(grid, -30), null);
  assert.equal(G.closedGap(G.withOffset(base(), 0, 0, 'inl', 27), 30), null);
});

test('a lattice resized keeps the shape it gave the sheets', () => {
  let grid = G.blankGrid(2, 2, [0, 10], [0, 10]);
  grid = G.withOffset(grid, 1, 0, 'inl', 4);
  grid = G.withOffset(grid, 1, 1, 'inl', 4);
  const finer = G.resampleGrid(grid, 3, 3);
  assert.deepEqual(finer.inl_um, [[0, 2, 4], [0, 2, 4], [0, 2, 4]]);
  assert.deepEqual(finer.x_um, [0, 10]);
  assert.equal(G.resampleGrid(grid, 1, 3), null);
});

test('the setting keeps a grid per way, and Save sends null when none is left', () => {
  const grid = base();
  assert.deepEqual(G.readGrids(null), {});
  assert.deepEqual(G.readGrids({ tilt: grid, column: grid, warp: { nx: 1 } }), { tilt: grid });
  const both = G.withGrid({ tilt: grid }, 'warp', grid);
  assert.deepEqual(Object.keys(both).sort(), ['tilt', 'warp']);
  assert.equal(G.withGrid({ tilt: grid }, 'tilt', null), null);
  assert.ok(G.sameGrids(null, {}));
  assert.ok(G.sameGrids({ tilt: grid }, { tilt: JSON.parse(JSON.stringify(grid)) }));
  assert.ok(!G.sameGrids({ tilt: grid }, { warp: grid }));
  assert.ok(!G.sameGrids({ tilt: grid }, { tilt: G.withOffset(grid, 0, 0, 'inl', 0.01) }));
});

test('the token names one grid as it stands, and the server pattern takes it', () => {
  const grid = base();
  const token = G.gridToken(grid);
  assert.match(token, /^g[0-9a-f]{8}$/);
  assert.equal(G.gridToken(JSON.parse(JSON.stringify(grid))), token);
  assert.notEqual(G.gridToken(G.withOffset(grid, 0, 0, 'gcl', 0.01)), token);
  assert.equal(G.gridToken(null), '');
});

test('a grid is in force only while its volume is flattened the way the admin chose', () => {
  const grid = base();
  const volume = { name: 'RC1', flatten: 'tilt', flatten_grid: { tilt: grid, warp: grid } };
  assert.deepEqual(G.gridInForce(volume, 'tilt'), grid);
  assert.equal(G.gridInForce(volume, 'warp'), null);
  assert.equal(G.gridInForce({ ...volume, flatten: null }, 'warp'), null);
  assert.equal(G.gridInForce(null, 'tilt'), null);
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n     ${error.message}`);
  }
}
console.log(`${cases.length - failed} of ${cases.length} passed`);
process.exit(failed ? 1 : 0);
