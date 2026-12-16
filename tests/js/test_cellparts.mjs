// A cell's parts (static/js/cellparts.js, 2.129.0): the threshold a display asks for,
// each annotation's color by its part, the legend and the note under it.
//
//     node tests/js/test_cellparts.mjs
//
// Dependency free, no DOM.  tests/unit/test_js.py runs it with the other suites.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(here, '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const cp = await import(pathToFileURL(path.join(jsDir, 'cellparts.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

const PARTS = {
  neuron_id: 1178, soma: [1, 2, 3], thick: [4, 10], thin: [5, 11, 12],
  thick_um: 1.1, auto_thick_um: 1.1, soma_radius_um: 10.9, counts: { soma: 3, thick: 2, thin: 3 },
};

test('the threshold asked for: null for the automatic one, else in range to the hundredth', () => {
  for (const v of [null, undefined, '', true, 'x', NaN]) assert.equal(cp.thickAsked({ partsThickUm: v }), null, String(v));
  assert.equal(cp.thickAsked({}), null);
  assert.equal(cp.thickAsked(null), null);
  assert.equal(cp.thickAsked({ partsThickUm: 0.734 }), 0.73);
  assert.equal(cp.thickAsked({ partsThickUm: '1.2' }), 1.2);
  assert.equal(cp.thickAsked({ partsThickUm: 0 }), cp.THICK_MIN_UM);
  assert.equal(cp.thickAsked({ partsThickUm: 99 }), cp.THICK_MAX_UM);
});

test('each annotation takes its part color, by Location ID', () => {
  const colors = cp.partColors(PARTS);
  assert.equal(colors.size, 8);
  assert.equal(colors.get(1), cp.PART_COLORS.soma);
  assert.equal(colors.get(10), cp.PART_COLORS.thick);
  assert.equal(colors.get(12), cp.PART_COLORS.thin);
  assert.equal(colors.get(99), undefined, 'not of the cell: its own color');
  assert.equal(cp.partColors(null).size, 0);
});

test('the colors are none of the markers\' or the error map\'s, and differ', () => {
  const used = Object.values(cp.PART_COLORS).map((c) => c.toLowerCase());
  assert.equal(new Set(used).size, 3);
  for (const c of ['#ffff00', '#ff0000', '#0000ff', '#ffd700']) assert.ok(!used.includes(c), c);
});

test('the legend lists the three parts with their counts, in order', () => {
  assert.deepEqual(cp.partsLegend(PARTS).map((r) => [r.label, r.count]), [['Soma', 3], ['Thick', 2], ['Thin', 3]]);
  assert.deepEqual(cp.partsLegend(null).map((r) => r.count), [0, 0, 0]);
});

test('the note says where thick begins, and whether it is the cell\'s own', () => {
  assert.equal(cp.thickNote(PARTS, null),
    'Soma: the stack of its widest annotation, 10.9 µm in radius. '
    + 'Thick from 1.10 µm in radius, twice the median of the rest (automatic).');
  assert.equal(cp.thickNote({ ...PARTS, thick_um: 0.6, soma_radius_um: null }, 0.6),
    'No soma: no annotation is 1.5 µm or more in radius. '
    + 'Thick from 0.60 µm in radius (the cell\'s automatic is 1.10 µm).');
  assert.equal(cp.thickNote(null, null), '');
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n     ${error.message.split('\n').join('\n     ')}`);
  }
}
console.log(`${cases.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
