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
  removeCell, sourcesOf, FLATTEN_WAYS, flattenText, cleanFlatten, volumeColorOf, DEFAULT_CELLS, defaultCells,
  cubeFrame, rotateOut, rotateIn, ownAxesLength, ownAxesSegments, DEFAULT_CELL_NOTES, defaultCellNote, defaultIdsText,
  extentSegments, FADED, volumeOpacity, spreadOffsets, VIEW_KEY, VIEW_DEFAULTS, cleanView, readView, writeView,
  CUBE_SIZE, cubeRail, PRIVATE_TAG, isPrivate, publishedOf, privateChipText,
} = await load('alignment.js');
const { applyPlacement, linearMatrix, normalizePlacement } = await load('placement.js');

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

test('a volume keeps its color by its place in the list, in view or not', () => {
  const names = ['A', 'B', 'C'];
  assert.equal(volumeColorOf(names, 'A'), VOLUME_COLORS[0]);
  assert.equal(volumeColorOf(names, 'C'), VOLUME_COLORS[2]);
  assert.equal(volumeColorOf(names, 'Z'), null);
  assert.equal(volumeColorOf(null, 'A'), null);
  assert.ok(VOLUME_COLORS.length >= 12, 'twelve before one comes round again');
});

test('default cells: three a volume, the first only, only where none is in view, never past the limit', () => {
  for (const [source, ids] of Object.entries(DEFAULT_CELLS)) {
    assert.ok(ids.length === 3 && ids.every((id) => Number.isInteger(id) && id > 0), source);
    // Each has its label and count, the most complete first or within a few of it.
    assert.deepEqual(Object.keys(DEFAULT_CELL_NOTES[source]).map(Number).sort(), [...ids].sort(), source);
    for (const id of ids) assert.ok(DEFAULT_CELL_NOTES[source][id][1] >= 1000, `${source} c${id}`);
  }
  // Eight volumes of three fill the view exactly.
  assert.equal(Object.values(DEFAULT_CELLS).flat().length, MAX_CELLS);
  const both = defaultCells([], ['RC1', 'WkPrimateRetina']);
  assert.deepEqual(both, DEFAULT_CELLS.RC1.map((id) => ({ source: 'RC1', id })));
  assert.deepEqual(defaultCells([], ['RC1', 'RC2'], { first: true }),
    [{ source: 'RC1', id: DEFAULT_CELLS.RC1[0] }, { source: 'RC2', id: DEFAULT_CELLS.RC2[0] }]);
  // One already in view is not added again; with `empty`, a volume with any cell in view is skipped.
  const have = [{ source: 'RC1', id: DEFAULT_CELLS.RC1[0] }];
  assert.deepEqual(defaultCells(have, ['RC1']), DEFAULT_CELLS.RC1.slice(1).map((id) => ({ source: 'RC1', id })));
  assert.deepEqual(defaultCells([{ source: 'RC1', id: 1 }], ['RC1', 'RC2'], { empty: true }),
    DEFAULT_CELLS.RC2.map((id) => ({ source: 'RC2', id })));
  const full = Array.from({ length: MAX_CELLS - 1 }, (_, i) => ({ source: 'X', id: i + 1 }));
  assert.equal(defaultCells(full, Object.keys(DEFAULT_CELLS)).length, 1);
});

test('the cube frame is the placement\'s turn, a mirror shown as Z mirrored', () => {
  const close = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-12);
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2]
    - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const plain = cubeFrame(null);
  assert.equal(plain.flip, false);
  assert.ok(close(rotateOut(plain, [1, 2, 3]), [1, 2, 3]));
  for (const p of [{ r: [10, -20, 35] }, { r: [0, 0, 90], s: [1, 1, -1] }, { r: [5, 6, 7], s: [-2, 1, 0.5] },
    { r: [0, 90, 0], s: [-1, -1, 1] }]) {
    const f = cubeFrame(p);
    assert.ok(Math.abs(det(f.rotation) - 1) < 1e-12, 'a rotation');
    const placement = normalizePlacement(p);
    const m = linearMatrix(placement);
    // The cube's axis named k (the volume's, mirrored in Z when flipped) points as the volume's does.
    for (let k = 0; k < 3; k += 1) {
      const own = [0, 1, 2].map((i) => m[i][k]);
      const n = Math.hypot(...own);
      const cube = [0, 0, 0];
      cube[k] = k === 2 && f.flip ? -1 : 1;
      assert.ok(close(rotateOut(f, cube), own.map((v) => v / n)), `${JSON.stringify(p)} axis ${k}`);
    }
    assert.equal(f.flip, placement.s.filter((v) => v < 0).length % 2 === 1);
    assert.ok(close(rotateIn(f, rotateOut(f, [0.3, -0.4, 0.5])), [0.3, -0.4, 0.5]));
  }
});

test('a volume\'s own axes: three arrows from the middle, a third of its extent, at least 5 µm', () => {
  assert.equal(ownAxesLength({ min: [0, 0, 0], max: [100, 20, 10] }), 35);
  assert.equal(ownAxesLength({ min: [0, 0, 0], max: [1, 2, 3] }), 5);
  const { segments, tips } = ownAxesSegments([1, 2, 3], 10);
  assert.equal(segments.length, 3 * 3 * 6, 'a shaft and two head strokes an axis');
  assert.deepEqual(segments.slice(0, 6), [1, 2, 3, 11, 2, 3]);
  assert.equal(tips.length, 3);
  assert.ok(tips[2][2] > 13 && tips[2][0] === 1 && tips[2][1] === 2, 'the Z letter past the Z arrow');
});

test('a default cell says its label and count; the add row is filled with those not in view', () => {
  assert.equal(defaultCellNote('RC1', 606), 'GC ON, 8,273 annotations');
  assert.equal(defaultCellNote('RC1', 1), '');
  assert.equal(defaultCellNote('WkPrimateRetina', 1), '');
  assert.equal(defaultIdsText([], 'RC1'), DEFAULT_CELLS.RC1.join(', '));
  assert.equal(defaultIdsText([{ source: 'RC1', id: DEFAULT_CELLS.RC1[0] }, { source: 'RC2', id: DEFAULT_CELLS.RC1[1] }], 'RC1'),
    DEFAULT_CELLS.RC1.slice(1).join(', '));
  assert.equal(defaultIdsText(DEFAULT_CELLS.RC1.map((id) => ({ source: 'RC1', id })), 'RC1'), '');
  assert.equal(defaultIdsText([], 'WkPrimateRetina'), '');
});

test('a volume\'s extent as a wire box: twelve edges, each along one axis, every corner three times', () => {
  const box = { min: [-1, 2, 0], max: [4, 7, 3] };
  const flat = extentSegments(box);
  assert.equal(flat.length, 12 * 6);
  const corners = new Map();
  for (let k = 0; k < flat.length; k += 6) {
    const a = flat.slice(k, k + 3);
    const b = flat.slice(k + 3, k + 6);
    assert.equal(a.filter((v, i) => v !== b[i]).length, 1, 'one axis');
    for (const p of [a, b]) corners.set(p.join(), (corners.get(p.join()) ?? 0) + 1);
  }
  assert.equal(corners.size, 8);
  assert.ok([...corners.values()].every((n) => n === 3));
  for (const bad of [null, {}, { min: [0, 0, 0] }, { min: [0, 0, NaN], max: [1, 1, 1] }]) assert.deepEqual(extentSegments(bad), []);
});

test('opacity: a volume\'s own, faded while another is edited, held to 0.05 to 1', () => {
  const view = { opacity: { RC1: 0.5, RC2: 0 }, fade: false };
  assert.equal(volumeOpacity(view, 'RC1', 'RC2'), 0.5);
  assert.equal(volumeOpacity(view, 'RC2', 'RC2'), 0.05);
  assert.equal(volumeOpacity(view, 'RPC1', 'RC2'), 1);
  view.fade = true;
  assert.equal(volumeOpacity(view, 'RC1', 'RC2'), 0.5 * FADED);
  assert.equal(volumeOpacity(view, 'RPC1', 'RC2'), FADED);
  assert.equal(volumeOpacity(view, 'RC2', 'RC2'), 0.05);
  assert.equal(volumeOpacity(view, 'RPC1', null), 1, 'nothing edited: nothing faded');
});

test('side by side: a row along X in the order given, the first in place, a gap between, Y and Z untouched', () => {
  const boxes = [
    { source: 'A', min: [100, 0, 0], max: [300, 50, 20] },
    { source: 'B', min: [150, 10, 5], max: [250, 90, 70] },
    { source: 'C', min: [-40, 0, 0], max: [0, 1, 1] },
  ];
  const off = spreadOffsets(boxes);
  assert.deepEqual(Object.keys(off), ['A', 'B', 'C']);
  assert.equal(off.A, 0);
  const gap = 20; // a tenth of the widest (200 µm)
  assert.equal(boxes[1].min[0] + off.B, 300 + gap);
  assert.equal(boxes[2].min[0] + off.C, 300 + gap + 100 + gap);
  // A narrow row has a gap of at least 10 µm; nothing to place is nothing.
  const narrow = spreadOffsets([{ source: 'A', min: [0, 0, 0], max: [5, 1, 1] }, { source: 'B', min: [0, 0, 0], max: [5, 1, 1] }]);
  assert.equal(narrow.B, 15);
  assert.deepEqual(spreadOffsets([]), {});
  assert.deepEqual(spreadOffsets([{ source: 'A', min: [NaN, 0, 0], max: [1, 1, 1] }]), {});
});

test('the cubes\' column: one column as large as it holds, two or more at 0.4 past that, all of them fitting', () => {
  assert.deepEqual(cubeRail(0, 440), { scale: 0, cols: 0, rows: 0 });
  assert.deepEqual(cubeRail(1, 440), { scale: 0.5, cols: 1, rows: 1 });
  assert.deepEqual(cubeRail(4, 440), { scale: 0.5, cols: 1, rows: 4 });
  assert.equal(cubeRail(5, 440).cols, 1);
  // Viking's eight in the 440 px view: two columns of four at 0.4.
  assert.deepEqual(cubeRail(8, 440), { scale: 0.4, cols: 2, rows: 5 });
  for (const n of [1, 2, 3, 5, 8, 10, 12]) {
    for (const h of [300, 440, 700]) {
      const { scale, cols, rows } = cubeRail(n, h);
      assert.ok(cols * rows >= n, `${n} in ${h}`);
      assert.ok(rows * (CUBE_SIZE.height * scale + 24 + 4) <= h || rows === 1, `${n} cubes fit ${h} px`);
      assert.ok(scale >= 0.34 && scale <= 0.5);
    }
  }
  assert.deepEqual(cubeRail(3, NaN), cubeRail(3, 440), 'no height: the view\'s');
});

test('the view\'s switches are kept cleaned: bad values dropped, opacity 1 not kept, defaults for the rest', () => {
  assert.deepEqual(cleanView(null), { ...VIEW_DEFAULTS, hidden: [], opacity: {} });
  const v = cleanView({ axes: false, cubes: 'each', ortho: true, bounds: 'yes', fade: true, spread: true,
    hidden: ['RC1', 'RC1', 3, ''], opacity: { RC1: 0.333, RC2: 1, RPC1: 'x', RPC2: -2 }, extra: 1 });
  assert.deepEqual(v, { axes: false, cubes: 'each', ortho: true, bounds: true, fade: true, spread: true,
    hidden: ['RC1'], opacity: { RC1: 0.33, RPC2: 0.05 } });
  assert.equal(cleanView({ cubes: 'many' }).cubes, 'each', 'unknown: the default, a cube for each volume');
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, val) => store.set(k, val) };
  assert.deepEqual(readView(storage), cleanView(null));
  writeView(storage, v);
  assert.deepEqual(readView(storage), v);
  store.set(VIEW_KEY, '{not json');
  assert.deepEqual(readView(storage), cleanView(null));
  writeView({ setItem: () => { throw new Error('full'); } }, v); // a full store is no error
});

test('a private placement: told apart by private_at, everyone\'s read from published, the chip names it', () => {
  const mine = { name: 'RC1', display_name: 'RC1', placement: { t: [1, 0, 0] }, flatten: 'tilt', flatten_grid: null,
    private_at: '2026-12-17T08:00:00Z', published: { placement: null, flatten: 'warp', flatten_grid: null } };
  const plain = { name: 'RC2', display_name: 'RC2', placement: { t: [5, 0, 0] }, flatten: null };
  assert.equal(PRIVATE_TAG, 'Only you see this');
  assert.equal(isPrivate(mine), true);
  assert.equal(isPrivate(plain), false);
  assert.equal(isPrivate({ private_at: null }), false);
  assert.deepEqual(publishedOf(mine), { placement: null, flatten: 'warp', flatten_grid: null });
  assert.deepEqual(publishedOf(plain), { placement: { t: [5, 0, 0] }, flatten: null, flatten_grid: null });
  assert.deepEqual(publishedOf(null), { placement: null, flatten: null, flatten_grid: null });
  assert.equal(privateChipText([mine, plain], ['RC2']), '');
  assert.equal(privateChipText([mine, plain], ['RC1', 'RC2', 'RC1']),
    'Only you see RC1’s placement (Settings → Volume alignment)');
  const two = { ...mine, name: 'X', display_name: 'Nasal' };
  assert.equal(privateChipText([mine, two], ['RC1', 'X']),
    'Only you see the placement of RC1, Nasal (Settings → Volume alignment)');
  assert.equal(privateChipText(null, ['RC1']), '');
});

if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
