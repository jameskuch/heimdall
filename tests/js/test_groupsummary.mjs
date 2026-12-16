// Per-type summaries across cells (static/js/comparegroups.js, 2.117.0; the analysis plan's C2):
// the class grouping, composition shares as measures, a row per group and the summary's body.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  GROUP_BY, ROWS_BY, SETTINGS_KEY, SHARE_MEASURE, assignGroups, classesBody, describe, groupCellText,
  groupCellTitle, groupName, groupTable, groupsText, loadShares, readCompareSettings, resolveClasses,
  shareMeasures, sharesBody, summaryBody, writeCompareSettings,
} from '../../src/sbfsem_web/static/js/comparegroups.js';

const store = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), data };
};

const rows = () => [
  { source: 'RC1', volume: 'RC1', id: 476, label: 'GAC Aii', length: 100 },
  { source: 'RC1', volume: 'RC1', id: 514, label: 'GAC Aii', length: 140 },
  { source: 'RC1', volume: 'RC1', id: 518, label: 'CBb5', length: 30 },
  { source: 'NeitzInferiorMonkey', volume: 'Inferior', id: 476, label: 'Mystery', length: 7 },
];

test('class is a grouping, and the rows choice and shares are kept', () => {
  assert.deepEqual(GROUP_BY.map(([k]) => k), ['mine', 'label', 'volume', 'class']);
  assert.deepEqual(ROWS_BY.map(([k]) => k), ['cells', 'groups']);
  const s = store();
  const known = (m) => ['n_tips'].includes(m) || SHARE_MEASURE.test(m);
  assert.equal(readCompareSettings(s).rows, 'cells');
  assert.equal(readCompareSettings(s).shares, false);
  writeCompareSettings(s, { ...readCompareSettings(s, known), groupBy: 'class', rows: 'groups', shares: true,
    measures: ['n_tips', 'in:BC', 'out:', 'gone'] });
  const read = readCompareSettings(s, known);
  assert.equal(read.groupBy, 'class');
  assert.equal(read.rows, 'groups');
  assert.equal(read.shares, true);
  // A share the page has not loaded yet is kept; an empty class and an unknown measure are not.
  assert.deepEqual(read.measures, ['n_tips', 'in:BC']);
  s.setItem(SETTINGS_KEY, JSON.stringify({ rows: 'sideways', shares: 'yes' }));
  assert.equal(readCompareSettings(s).rows, 'cells');
  assert.equal(readCompareSettings(s).shares, false);
});

test('a cell\'s class comes from the server, through its volume\'s label map', async () => {
  const r = rows();
  const body = classesBody(r, (src) => (src === 'RC1' ? { 'gac aii': 'AII' } : {}));
  assert.deepEqual(body, {
    labels: { RC1: ['GAC Aii', 'CBb5'], NeitzInferiorMonkey: ['Mystery'] },
    label_maps: { RC1: { 'gac aii': 'AII' } },
  });
  let asked = 0;
  const api = { labelClasses: async (b) => {
    asked += 1;
    assert.deepEqual(b, body);
    return { classes: { RC1: { 'GAC Aii': 'AII', CBb5: 'BC' }, NeitzInferiorMonkey: { Mystery: '(unclassified)' } } };
  } };
  const labelMapFor = (src) => (src === 'RC1' ? { 'gac aii': 'AII' } : {});
  await resolveClasses(r, { api, labelMapFor });
  await resolveClasses(r, { api, labelMapFor });
  assert.equal(asked, 1, 'asked once per set of labels and maps');
  assert.deepEqual(r.map((x) => x.cell_class), ['AII', 'AII', 'BC', '(unclassified)']);
  assert.equal(groupName(r[0], 'class'), 'AII');
  assert.equal(groupName(r[3], 'class'), '', '"(unclassified)" is no class');
  const assigned = assignGroups(r, 'class');
  assert.deepEqual(assigned.groups.map((g) => [g.name, g.rows.length]), [['AII', 2], ['BC', 1]]);
  assert.match(groupsText(assigned, 'class'), /left out \(no class\): c476 \(Inferior\)$/);
});

const REPORTS = {
  input: {
    cells: [{ source: 'RC1', neuron_id: 476 }, { source: 'RC1', neuron_id: 514 }, { source: 'RC1', neuron_id: 518 }],
    rows: [
      { group: 'BC', identified: true, values: [60, 40, null] },
      { group: 'AC', identified: true, values: [40, 60, 100] },
      { group: '(unclassified)', identified: false, values: [null, null, null] },
      { group: 'GC', identified: true, values: [null, null, null] },
    ],
  },
  output: {
    cells: [{ source: 'RC1', neuron_id: 518 }],
    rows: [{ group: 'GC', identified: true, values: [100] }],
  },
};

test('the shares of inputs and outputs by partner class are measures, each cell with its volume', () => {
  const m = shareMeasures(REPORTS);
  assert.deepEqual(m.map((x) => [x.name, x.label, x.family]), [
    ['in:BC', 'Inputs from BC (%)', 'Composition'],
    ['in:AC', 'Inputs from AC (%)', 'Composition'],
    ['out:GC', 'Outputs onto GC (%)', 'Composition'],
  ]);
  const r = rows();
  assert.deepEqual(r.map((x) => m[0].get(x)), [60, 40, null, null], 'c476 of Inferior is not RC1\'s c476');
  assert.deepEqual(r.map((x) => m[2].get(x)), [null, null, 100, null]);
  const body = sharesBody(r.slice(0, 2), 'output', (src) => (src === 'RC1' ? { aii: 'AII' } : {}));
  assert.deepEqual(body, { cells: [{ source: 'RC1', id: 476 }, { source: 'RC1', id: 514 }], side: 'output',
    group_by: 'class', ipl_method: 'column', share: 'ShareOfIdentified_pct', label_maps: { RC1: { aii: 'AII' } },
    colors: {} });
});

test('both sides are asked once per set of cells and maps', async () => {
  let asked = [];
  const api = { compositionCells: async (b) => { asked.push(b.side); return REPORTS[b.side]; } };
  const r = rows().slice(0, 3);
  const one = await loadShares(r, { api });
  const two = await loadShares(r, { api });
  assert.equal(one, two);
  assert.deepEqual(asked, ['input', 'output']);
  asked = [];
  await loadShares(r.slice(0, 2), { api });
  assert.deepEqual(asked, ['input', 'output']);
});

test('a group\'s numbers match the workbook: SD with n − 1, CV over |mean|', () => {
  assert.deepEqual(describe([]), { n: 0, mean: null, sd: null, cv: null });
  assert.deepEqual(describe([2, null, NaN, 'x']), { n: 1, mean: 2, sd: null, cv: null });
  const d = describe([100, 140, 120]);
  assert.equal(d.n, 3);
  assert.equal(d.mean, 120);
  assert.equal(d.sd, 20);
  assert.ok(Math.abs(d.cv - 100 * 20 / 120) < 1e-12);
  assert.equal(describe([-1, 1]).cv, null, 'no CV for a mean of 0');
  assert.equal(groupCellText(d), '120 ± 20');
  assert.equal(groupCellText(describe([1.5, 2.25])), '1.88 ± 0.53');
  assert.equal(groupCellText({ n: 2, mean: 205.08, sd: 32.75 }), '205.1 ± 32.8');
  assert.equal(groupCellText({ n: 2, mean: 2932.4, sd: 900.7 }), '2932 ± 901');
  assert.equal(groupCellText({ n: 2, mean: 0.0123, sd: 0.00456 }), '0.012 ± 0.005');
  assert.equal(groupCellText(describe([7])), '7');
  assert.equal(groupCellText(describe([])), '—');
  assert.equal(groupCellTitle(d, 4), 'n = 3 of 4 cells · CV 16.7 %');
  assert.equal(groupCellTitle(describe([7]), 1), 'n = 1 of 1 cell');
});

test('the Loaded cells table a row per group', () => {
  const r = rows();
  const assigned = assignGroups(r, 'mine', { 'RC1:476': 'AII', 'RC1:514': 'AII', 'NeitzInferiorMonkey:476': 'AII' });
  const t = groupTable(assigned, [{ key: 'length' }, { key: 'double', get: (x) => 2 * x.length }]);
  assert.equal(t.length, 1);
  assert.deepEqual([t[0].name, t[0].cells, t[0].volumes], ['AII', 3, 'RC1, Inferior']);
  assert.equal(t[0].stats.length.n, 3);
  assert.equal(t[0].stats.double.mean, 2 * (100 + 140 + 7) / 3);
});

test('the summary\'s body: every cell with its volume and group, every measure\'s number', () => {
  const r = rows();
  const measures = [{ name: 'length', label: 'Length (µm)', get: (x) => x.length },
    { name: 'in:BC', label: 'Inputs from BC (%)', family: 'Composition', get: shareMeasures(REPORTS)[0].get }];
  const body = summaryBody(r, measures, 'mine', { 'RC1:476': 'AII' });
  assert.equal(body.group_by, 'mine');
  assert.deepEqual(body.measures, [{ name: 'length', label: 'Length (µm)', family: 'Morphology' },
    { name: 'in:BC', label: 'Inputs from BC (%)', family: 'Composition' }]);
  assert.deepEqual(body.cells[0], { volume: 'RC1', id: 476, label: 'GAC Aii', group: 'AII',
    values: { length: 100, 'in:BC': 60 } });
  assert.deepEqual(body.cells[3], { volume: 'NeitzInferiorMonkey', id: 476, label: 'Mystery', group: '',
    values: { length: 7, 'in:BC': null } });
});
