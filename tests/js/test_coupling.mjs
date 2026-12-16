// Gap-junction coupling's pure parts (static/js/coupling.js, 2.112.0): the
// settings, the body, the lines the card writes and the .csv it saves. Run with
//
//     node tests/js/test_coupling.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const C = await import(pathToFileURL(path.join(jsDir, 'coupling.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
    data,
  };
}

const REPORT = {
  source: 'NeitzInferiorMonkey',
  columns: {
    cells: ['CellID', 'Label', 'Group', 'Annotated', 'Linked', 'Partners', 'GapJunctions',
      'SameGroupPartners', 'SameGroupGapJunctions', 'Self', 'Cluster'],
    pairs: ['CellA', 'LabelA', 'GroupA', 'LoadedA', 'CellB', 'LabelB', 'GroupB', 'LoadedB', 'GapJunctions',
      'SameGroup', 'Structures'],
  },
  cells: [
    { CellID: 1, Label: 'AII', Group: 'AC', Annotated: 4, Linked: 3, Partners: 2, GapJunctions: 3,
      SameGroupPartners: 1, SameGroupGapJunctions: 2, Self: 0, Cluster: 1 },
    { CellID: 2, Label: 'AII, "big"', Group: 'AC', Annotated: 5, Linked: 5, Partners: 2, GapJunctions: 5,
      SameGroupPartners: 1, SameGroupGapJunctions: 2, Self: 0, Cluster: 1 },
  ],
  pairs: [
    { CellA: 1, LabelA: 'AII', GroupA: 'AC', LoadedA: true, CellB: 2, LabelB: 'AII', GroupB: 'AC', LoadedB: true,
      GapJunctions: 2, SameGroup: true, Structures: '10-20; 11-21' },
    { CellA: 1, LabelA: 'AII', GroupA: 'AC', LoadedA: true, CellB: 50, LabelB: 'ON CBC', GroupB: 'BC',
      LoadedB: false, GapJunctions: 1, SameGroup: false, Structures: '12-500' },
    { CellA: 2, LabelA: 'AII', GroupA: 'AC', LoadedA: true, CellB: 51, LabelB: 'ON CBC', GroupB: 'BC',
      LoadedB: false, GapJunctions: 3, SameGroup: false, Structures: '' },
  ],
  groups: [],
  clusters: [{ Cluster: 1, Cells: 4, Loaded: 2, GapJunctions: 6, LoadedIDs: 'c1; c2', Groups: 'AC 2; BC 2' }],
};

test('the grouping is kept in the browser, checked against what the card offers', () => {
  const storage = memoryStorage();
  assert.deepEqual(C.readCouplingSettings(storage), { groupBy: 'class' });
  assert.ok(C.writeCouplingSettings(storage, { groupBy: 'label' }));
  assert.deepEqual(C.readCouplingSettings(storage), { groupBy: 'label' });
  storage.setItem(C.SETTINGS_KEY, '{"groupBy":"partner"}');
  assert.deepEqual(C.readCouplingSettings(storage), { groupBy: 'class' });
  storage.setItem(C.SETTINGS_KEY, 'not json');
  assert.deepEqual(C.readCouplingSettings(storage), { groupBy: 'class' });
  assert.deepEqual(C.couplingBody({ groupBy: 'label' }, { AII: 'AC' }), { group_by: 'label', label_map: { AII: 'AC' } });
});

test('the summary counts gap junctions, pairs between loaded cells and clusters', () => {
  assert.equal(C.summaryText(REPORT, 'Inferior Monkey'),
    '2 loaded cells of Inferior Monkey: 9 gap junctions annotated, 8 linked to another cell; 3 coupled pairs '
    + '(1 between loaded cells), 6 gap junctions in all; 1 coupled cluster.');
  const none = { ...REPORT, cells: [{ ...REPORT.cells[0], Annotated: 0 }], pairs: [], clusters: [] };
  assert.equal(C.summaryText(none, 'RC1'), '1 loaded cell of RC1: no gap junction annotated.');
});

test('own group, loaded pairs and clusters read as lines', () => {
  assert.equal(C.sameGroupText(REPORT.cells[0]), '1 of 2 (2 of 3 GJ)');
  assert.equal(C.sameGroupText({ ...REPORT.cells[0], Partners: 0 }), '—');
  assert.equal(C.loadedPairsText({ PairsTested: 4, PairsCoupled: 1, CouplingProbability: 0.25 }), '1 of 4 (25 %)');
  assert.equal(C.loadedPairsText({ PairsTested: 0, PairsCoupled: 0, CouplingProbability: null }), '—');
  assert.equal(C.clusterText(REPORT.clusters[0]),
    'Cluster 1: 4 cells, 2 loaded (c1; c2); 6 gap junctions; AC 2; BC 2.');
});

test('a table\'s .csv has the volume first, the server\'s columns, and quotes what needs it', () => {
  const lines = C.tableCsv(REPORT, 'cells').trimEnd().split('\n');
  assert.equal(lines[0], 'Volume,CellID,Label,Group,Annotated,Linked,Partners,GapJunctions,SameGroupPartners,'
    + 'SameGroupGapJunctions,Self,Cluster');
  assert.equal(lines[1], 'NeitzInferiorMonkey,1,AII,AC,4,3,2,3,1,2,0,1');
  assert.equal(lines[2], 'NeitzInferiorMonkey,2,"AII, ""big""",AC,5,5,2,5,1,2,0,1');
  const pairs = C.tableCsv(REPORT, 'pairs').trimEnd().split('\n');
  assert.equal(pairs[1], 'NeitzInferiorMonkey,1,AII,AC,True,2,AII,AC,True,2,True,10-20; 11-21');
  assert.equal(pairs[3].split(',').at(-1), '');
  assert.equal(C.tableCsv({ ...REPORT, columns: {} }, 'groups'), 'Volume\n');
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
