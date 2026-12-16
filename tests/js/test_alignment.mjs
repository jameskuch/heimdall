// Volume alignment's pure half (static/js/alignment.js, 2.113.0): quarter turns, Invert Z, a
// draft against what is saved, the anchor moved without moving the volume, the colors, and the
// bare-bones view's cells kept in the browser.  Run it with
//
//     node tests/js/test_alignment.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const {
  CELLS_KEY, MAX_CELLS, VOLUME_COLORS, volumeColor, wrapDegrees, quarterTurn, isInverted, withInvertZ,
  anchoredAt, draftChanged, alignableVolumes, alignmentSummary, parseIds, cleanCells, readCells, writeCells, addCells,
  removeCell, sourcesOf, FLATTEN_WAYS, flattenText, cleanFlatten,
} = await load('alignment.js');
const { applyPlacement, normalizePlacement } = await load('placement.js');

let failed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`ok    ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${name}\n      ${error.stack?.split('\n').slice(0, 3).join('\n      ')}`);
  }
}

const close = (a, b, eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) <= eps);

test('a quarter turn adds 90° about one axis, wrapped into (−180°, 180°]', () => {
  assert.deepEqual(quarterTurn(null, 2, 1).r, [0, 0, 90]);
  assert.deepEqual(quarterTurn({ r: [0, 0, 90] }, 2, 1).r, [0, 0, 180]);
  assert.deepEqual(quarterTurn({ r: [0, 0, 180] }, 2, 1).r, [0, 0, -90]);
  assert.deepEqual(quarterTurn({ r: [0, 0, -90] }, 2, -1).r, [0, 0, 180]);
  assert.deepEqual(quarterTurn({ r: [10, 20, 30], t: [1, 2, 3] }, 0, -1).r, [-80, 20, 30]);
  assert.deepEqual(quarterTurn({ r: [10, 20, 30], t: [1, 2, 3] }, 0, -1).t, [1, 2, 3], 'the rest kept');
  // Four quarter turns are none.
  let p = null;
  for (let i = 0; i < 4; i += 1) p = quarterTurn(p, 1, 1);
  assert.deepEqual(p.r, [0, 0, 0]);
  assert.deepEqual([wrapDegrees(-180), wrapDegrees(540), wrapDegrees(-0), wrapDegrees(359.5)], [180, 180, 0, -0.5]);
});

test('a quarter turn about Z takes X to Y about the anchor', () => {
  const p = normalizePlacement(quarterTurn({ anchor: [10, 0, 0] }, 2, 1));
  assert.ok(close(applyPlacement(p, [11, 0, 0]), [10, 1, 0]));
  assert.ok(close(applyPlacement(p, [10, 0, 5]), [10, 0, 5]), 'the anchor and Z stay');
});

test('Invert Z is the sign of Scale Z, its size kept', () => {
  assert.equal(isInverted(null), false);
  const on = withInvertZ({ s: [1, 2, 1.5] }, true);
  assert.deepEqual(on.s, [1, 2, -1.5]);
  assert.equal(isInverted(on), true);
  assert.deepEqual(withInvertZ(on, true).s, [1, 2, -1.5], 'twice on is still on');
  assert.deepEqual(withInvertZ(on, false).s, [1, 2, 1.5]);
  assert.ok(close(applyPlacement(normalizePlacement(withInvertZ({ anchor: [0, 0, 4] }, true)), [0, 0, 7]), [0, 0, 1]));
});

test('the anchor moves to the cells’ middle without moving the volume', () => {
  const before = normalizePlacement({ t: [5, -3, 2], r: [10, -20, 30], s: [1.2, 0.8, -1], anchor: [1, 2, 3] });
  const after = normalizePlacement(anchoredAt(before, [40, 50, 60]));
  assert.deepEqual(after.anchor, [40, 50, 60]);
  for (const x of [[0, 0, 0], [40, 50, 60], [-7, 12, 100], [123.4, -5, 0.5]]) {
    assert.ok(close(applyPlacement(before, x), applyPlacement(after, x), 2e-3), `${x}: within the 1 nm rounding`);
  }
  // A translation alone keeps its move: the anchor changes nothing it draws.
  assert.deepEqual(anchoredAt({ t: [3, 0, 0] }, [9, 9, 9]).t, [3, 0, 0]);
});

test('a draft differs from what is saved only where it draws differently', () => {
  assert.equal(draftChanged(null, null), false);
  assert.equal(draftChanged(null, { t: [0, 0, 0] }), false, 'the identity is its own frame');
  assert.equal(draftChanged({ t: [1, 0, 0] }, { t: [1, 0, 0], note: 'x' }), false, 'a note alone draws nothing');
  assert.equal(draftChanged({ t: [1, 0, 0] }, null), true);
  assert.equal(draftChanged(null, { r: [0, 0, 90] }), true);
});

test('the volumes to align are Viking’s and the other sources’, not the demo', () => {
  const list = [
    { name: 'RC1', is_odata: true, kind: 'viking' },
    { name: 'demo', is_odata: false, kind: 'viking' },
    { name: 'WkRetina', is_odata: false, kind: 'webknossos' },
  ];
  assert.deepEqual(alignableVolumes(list).map((v) => v.name), ['RC1', 'WkRetina']);
  assert.deepEqual(alignableVolumes(null), []);
});

test('typed IDs: commas, spaces, a leading c; anything else named', () => {
  assert.deepEqual(parseIds('943, 410 c1178;943'), { ids: [943, 410, 1178], bad: [] });
  assert.deepEqual(parseIds('12 x7 -3 0 4.5'), { ids: [12], bad: ['x7', '-3', '0', '4.5'] });
  assert.deepEqual(parseIds(''), { ids: [], bad: [] });
});

test('the view’s cells: added once, at most MAX_CELLS, removed, kept in the browser', () => {
  let { cells, added, already, full } = addCells([], 'RC1', [943, 410]);
  assert.deepEqual(cells, [{ source: 'RC1', id: 943 }, { source: 'RC1', id: 410 }]);
  assert.deepEqual([added, already, full], [[943, 410], [], []]);
  ({ cells, added, already } = addCells(cells, 'RC2', [943]));
  assert.deepEqual(added, [943], 'the same ID in another volume is another cell');
  ({ already } = addCells(cells, 'RC1', [410]));
  assert.deepEqual(already, [410]);
  const many = Array.from({ length: MAX_CELLS + 5 }, (_, i) => i + 1);
  const big = addCells([], 'RC1', many);
  assert.equal(big.cells.length, MAX_CELLS);
  assert.deepEqual(big.full, many.slice(MAX_CELLS));
  assert.deepEqual(removeCell(cells, 'RC1', 943), [{ source: 'RC1', id: 410 }, { source: 'RC2', id: 943 }]);
  assert.deepEqual(sourcesOf([{ source: 'B', id: 1 }, { source: 'A', id: 2 }, { source: 'B', id: 3 }]), ['B', 'A']);

  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  assert.equal(writeCells(storage, cells), true);
  assert.deepEqual(readCells(storage), cells);
  assert.equal(writeCells(storage, []), true);
  assert.equal(store.has(CELLS_KEY), false, 'an empty list is no entry');
  store.set(CELLS_KEY, '{not json');
  assert.deepEqual(readCells(storage), []);
  store.set(CELLS_KEY, JSON.stringify([{ source: 'RC1', id: '5' }, { source: '', id: 2 }, { id: 3 }, { source: 'RC1', id: 5 }]));
  assert.deepEqual(readCells(storage), [{ source: 'RC1', id: 5 }]);
  assert.deepEqual(cleanCells('nope'), []);
  const refusing = { setItem: () => { throw new Error('quota'); }, removeItem: () => {}, getItem: () => null };
  assert.equal(writeCells(refusing, cells), false);
});

test('the folded section says what is placed, what is not saved and what is on the view', () => {
  const list = [
    { name: 'RC1', is_odata: true, placement: { t: [5, 0, 0] } },
    { name: 'RC2', is_odata: true, placement: null },
    { name: 'NM', is_odata: true, placement: { t: [0, 0, 0] } },
  ];
  assert.equal(alignmentSummary(list, 1, 3), '1 of 3 volumes placed for everyone · 1 draft not saved · 3 cells on its view');
  assert.equal(alignmentSummary(list.slice(1)), 'no volumes placed for everyone');
  assert.equal(alignmentSummary([], 0, 1), 'no volume to place · 1 cell on its view');
  // 2.124.0: the volumes a site admin chose a Flatten for.
  const flat = [{ ...list[0], flatten: 'tilt' }, { ...list[1], flatten: 'warp' }, { ...list[2], flatten: 'bend' }];
  assert.equal(alignmentSummary(flat), '1 of 3 volumes placed for everyone · 2 volumes flattened');
});

test('Flatten in words, and what a volume keeps (2.124.0)', () => {
  assert.deepEqual(FLATTEN_WAYS, ['tilt', 'warp']);
  assert.equal(flattenText('tilt', 12.8234), 'Tilt 12.82°');
  assert.equal(flattenText('tilt'), 'Tilt');
  assert.equal(flattenText('warp', 3), 'Warp');
  assert.equal(flattenText(null), 'Off');
  assert.equal(cleanFlatten('tilt'), 'tilt');
  assert.equal(cleanFlatten(''), null);
  assert.equal(cleanFlatten('bend'), null);
});

test('each volume in view has its own color, in order, and the palette wraps', () => {
  assert.equal(volumeColor(0), VOLUME_COLORS[0]);
  assert.equal(volumeColor(1), VOLUME_COLORS[1]);
  assert.equal(volumeColor(VOLUME_COLORS.length), VOLUME_COLORS[0]);
  assert.equal(new Set(VOLUME_COLORS).size, VOLUME_COLORS.length);
});

if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
