// The Completeness and Synapse check cards' decisions (completeness.js, 2.136.0; the
// analysis plan's D4 and D2) and the data snapshot's cells (D6).
// Run: node tests/js/test_completeness.mjs

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const M = await import(pathToFileURL(path.join(jsDir, 'completeness.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

function memory(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    map,
  };
}

test('thresholds: the defaults, a saved choice kept, one out of range or damaged refused', () => {
  assert.deepEqual(M.readCheckSettings(memory()), { minSections: 2, maxGapUm: 1, duplicateUm: 0.1 });
  const store = memory();
  assert.equal(M.writeCheckSettings(store, { minSections: 3, maxGapUm: 2.5, duplicateUm: 0.2 }), true);
  assert.deepEqual(M.readCheckSettings(store), { minSections: 3, maxGapUm: 2.5, duplicateUm: 0.2 });
  const odd = memory({ [M.SETTINGS_KEY]: JSON.stringify({ minSections: 1.5, maxGapUm: -1, duplicateUm: 'x' }) });
  assert.deepEqual(M.readCheckSettings(odd), M.CHECK_DEFAULTS);
  assert.deepEqual(M.readCheckSettings(memory({ [M.SETTINGS_KEY]: '{' })), M.CHECK_DEFAULTS);
  assert.deepEqual(M.readCheckSettings(memory({ [M.SETTINGS_KEY]: '[1]' })), M.CHECK_DEFAULTS);
  assert.deepEqual(M.checkQuery({ minSections: 3, maxGapUm: 2.5, duplicateUm: 0.2 }),
    { min_sections: 3, max_gap_um: 2.5, duplicate_um: 0.2 });
});

test('the check\'s summary names each problem found, or that there are none', () => {
  assert.equal(M.checkSummary({ synapses: 1, flagged: 0, counts: {} }),
    '1 synapse; none to look at again with these thresholds.');
  assert.equal(M.checkSummary({ synapses: 374, flagged: 7, counts: { 'one-section': 5, far: 0, duplicate: 2, unlinked: 1 } }),
    '374 synapses; 7 to look at again: 5 in too few sections, 2 duplicated, 1 unlinked.');
});

test('attachment rows: a side with no synapses is left out, All always kept', () => {
  const rows = [
    { Side: 'input', Synapses: 2 }, { Side: 'output', Synapses: 0 },
    { Side: 'other', Synapses: 1 }, { Side: 'all', Synapses: 3 },
  ];
  assert.deepEqual(M.attachmentRows(rows).map(([label]) => label), ['Inputs', 'Other contacts', 'All']);
  assert.deepEqual(M.attachmentRows([{ Side: 'all', Synapses: 0 }]).map(([label]) => label), ['All']);
  assert.deepEqual(M.attachmentRows(undefined), []);
});

test('numbers: shares whole, values to three figures, none as a dash', () => {
  assert.equal(M.pct(71.43), '71 %');
  assert.equal(M.pct(null), '—');
  assert.equal(M.num(0.012345), '0.0123');
  assert.equal(M.num(1234.5), '1235');
  assert.equal(M.num(Number.NaN), '—');
});

test('the snapshot\'s cells: the focused cell first, each once, its volume with it', () => {
  const cells = [
    { source: 'RC1', id: 476, settings: { render: { technique: 'voxel2' } } },
    { source: 'RC2', id: 476 },
    { source: 'RC1', id: 514 },
  ];
  const focused = { source: 'RC1', id: 514 };
  assert.deepEqual(M.snapshotCells(cells, focused), [
    { source: 'RC1', id: 514 },
    { source: 'RC1', id: 476, settings: { render: { technique: 'voxel2' } } },
    { source: 'RC2', id: 476 },
  ]);
  assert.deepEqual(M.snapshotCells([], { source: 'RC1', id: '476' }), [{ source: 'RC1', id: 476 }]);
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
if (failed) process.exit(1);
