// The Input composition card's decisions (static/js/composition.js) and the
// Reciprocal synapses and network cards' (static/js/connections.js): the
// label map kept per volume, the request bodies, the bars and the words.
// There is no JS runner in this repo: run it with
//
//     node tests/js/test_composition.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const {
  GROUPINGS, SHARES, SIDES, UNKNOWN, LABEL_MAP_KEY, SETTINGS_KEY, DEFAULT_SETTINGS, labelKey, loadSettings,
  storeSettings, loadLabelMap, storeLabelMap, labelMapText, parseLabelMap, compositionBody, countText,
  barSegments, sideSummary, byTypeText, compareBody, compareRows, countTestText,
} = await import(pathToFileURL(path.join(jsDir, 'composition.js')).href);
const {
  DEFAULT_RADIUS_UM, radiusFrom, reciprocalCsv, reciprocalSummary, cellsOfVolume, networkSummary, degreeRows,
} = await import(pathToFileURL(path.join(jsDir, 'connections.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); },
    data,
  };
}

test('the menus name what the server takes', () => {
  assert.deepEqual(GROUPINGS.map((g) => g[0]), ['class', 'label', 'partner', 'type', 'stratum', 'group']);
  for (const [, , help] of GROUPINGS) assert.ok(help.length > 40);
  assert.deepEqual(SHARES.map((s) => s[0]), ['share_pct', 'share_of_identified_pct']);
  assert.deepEqual(Object.keys(SIDES), ['input', 'output', 'other', 'glial']);
  // The server's unknown groups (sbfsem.analysis.composition.UNIDENTIFIED).
  assert.deepEqual([...UNKNOWN].sort(), ['(in no group)', '(no depth)', '(no label)', '(not linked)',
    '(outside the IPL)', '(unclassified)']);
  assert.equal(LABEL_MAP_KEY, 'sbfsem:partner-classes');
  assert.equal(SETTINGS_KEY, 'sbfsem:composition');
});

test('the choices: kept, and checked on the way back', () => {
  const store = memoryStorage();
  assert.deepEqual(loadSettings(store), DEFAULT_SETTINGS);
  storeSettings(store, { groupBy: 'stratum', share: 'share_of_identified_pct', extra: 1 });
  assert.deepEqual(loadSettings(store), { groupBy: 'stratum', share: 'share_of_identified_pct' });
  store.setItem(SETTINGS_KEY, JSON.stringify({ groupBy: 'sideways', share: 3 }));
  assert.deepEqual(loadSettings(store), DEFAULT_SETTINGS);
  store.setItem(SETTINGS_KEY, '{oops');
  assert.deepEqual(loadSettings(store), DEFAULT_SETTINGS);
  assert.deepEqual(loadSettings(null), DEFAULT_SETTINGS);
});

test('a label map per volume: case and spacing match, null forgets, empty means no class', () => {
  const store = memoryStorage();
  assert.equal(labelKey('  S-ON   bc '), 's-on bc');
  storeLabelMap(store, 'i', { 'S-ON': 'BC', DB4: ' ON  BC ', 'wf AC': '' });
  storeLabelMap(store, 'r', { DB4: 'BC' });
  assert.deepEqual(loadLabelMap(store, 'i'), { 'S-ON': 'BC', DB4: 'ON BC', 'wf AC': '' });
  // The same label in another case replaces the one kept.
  storeLabelMap(store, 'i', { 's-on': 'AC', db4: null });
  assert.deepEqual(loadLabelMap(store, 'i'), { 'wf AC': '', 's-on': 'AC' });
  assert.deepEqual(loadLabelMap(store, 'r'), { DB4: 'BC' });
  storeLabelMap(store, 'r', { DB4: null });
  assert.deepEqual(JSON.parse(store.getItem(LABEL_MAP_KEY)), { i: { 'wf AC': '', 's-on': 'AC' } });
  store.setItem(LABEL_MAP_KEY, '[1,2]');
  assert.deepEqual(loadLabelMap(store, 'i'), {});
  assert.equal(storeLabelMap(null, 'i', { a: 'b' }), false);
});

test('a label map as text, and pasted back', () => {
  assert.equal(labelMapText({ b: 'BC', a: 'AC' }), 'a\tAC\nb\tBC');
  const { map, problems } = parseLabelMap('Label\tClass\nS-ON\tBC\r\nDB4: ON BC\nwf AC=AC\n\n  \nlonely\n\tX\nx\t(unclassified)');
  assert.deepEqual(map, { 'S-ON': 'BC', DB4: 'ON BC', 'wf AC': 'AC' });
  assert.equal(problems.length, 3);
  assert.match(problems[0], /Line 7: no class after "lonely"/);
  assert.match(problems[1], /Line 8: no label/);
  assert.match(problems[2], /kept for partners with no class/);
  // A header only on the first line.
  assert.deepEqual(parseLabelMap('S-ON\tBC\nLabel\tClass').map, { 'S-ON': 'BC', Label: 'Class' });
});

test('the body: the share in the server\'s words, groups only when grouping by them', () => {
  const groups = [{ name: 'SAC', ids: [1, 2], color: '#ff0000' }];
  const body = compositionBody({ groupBy: 'class', share: 'share_pct' },
    { labelMap: { 'S-ON': 'BC' }, groups, colors: { BC: '#00f' }, iplMethod: 'normal', side: 'output' });
  assert.deepEqual(body, {
    group_by: 'class', ipl_method: 'normal', label_map: { 'S-ON': 'BC' }, groups: [], colors: { BC: '#00f' },
    side: 'output', share: 'Share_pct',
  });
  const mine = compositionBody({ groupBy: 'group', share: 'share_of_identified_pct' }, { groups });
  assert.deepEqual([mine.groups, mine.share, mine.ipl_method, mine.side],
    [[{ name: 'SAC', ids: [1, 2] }], 'ShareOfIdentified_pct', 'column', 'input']);
});

const SIDE = {
  side: 'input', unit: 'contact', n_contacts: 12, n_synapses: 10, n_unlinked: 1, n_partners: 4,
  n_identified: 9, n_total: 12,
  groups: [
    { group: 'BC', contacts: 6, synapses: 5, share_pct: 50, share_of_identified_pct: 66.67, color: '#1f77b4' },
    { group: 'AC', contacts: 3, synapses: 3, share_pct: 25, share_of_identified_pct: 33.33, color: '' },
    { group: '(unclassified)', contacts: 2, synapses: 2, share_pct: 16.67, share_of_identified_pct: null },
    { group: '(not linked)', contacts: 1, synapses: 1, share_pct: 8.33, share_of_identified_pct: null },
  ],
};

test('the bar: a segment per group with a share, gray where none is given', () => {
  const all = barSegments(SIDE, 'share_pct');
  assert.deepEqual(all.map((s) => [s.group, s.n]), [['BC', 6], ['AC', 3], ['(unclassified)', 2], ['(not linked)', 1]]);
  assert.equal(all[1].color, '#7f7f7f');
  const known = barSegments(SIDE, 'share_of_identified_pct');
  assert.deepEqual(known.map((s) => s.group), ['BC', 'AC']);
  // Counted by synapse, the segment's n is synapses.
  assert.deepEqual(barSegments({ ...SIDE, unit: 'synapse' }, 'share_pct').map((s) => s.n), [5, 3, 2, 1]);
});

test('a side in words', () => {
  assert.equal(sideSummary(SIDE), '10 synapses (12 contacts: a synapse once per partner) · 4 partner cells · '
    + '9 of 12 contacts identified (75 %) · 1 synapse linked to nothing in Viking.');
  assert.equal(sideSummary({ ...SIDE, unit: 'synapse', n_contacts: 1, n_synapses: 1, n_partners: 1,
    n_identified: 1, n_total: 1, n_unlinked: 0 }), '1 synapse · 1 partner cell · 1 of 1 synapses identified (100 %).');
  assert.equal(countText(3, 12.345), '3 (12.3 %)');
  assert.equal(countText(3, null), '3');
  assert.equal(byTypeText({ ConvPost: 2, RibbonPost: 5, Gap: 2 }), 'RibbonPost 5 · ConvPost 2 · Gap 2');
  assert.equal(byTypeText(undefined), '');
});

test('the comparison: each volume\'s own map, the groupings it can compare', () => {
  const cells = [{ source: 'i', id: 1 }, { source: 'r', id: 2 }, { source: 'i', id: 3 }];
  const body = compareBody(cells, { groupBy: 'group', share: 'share_pct' },
    { side: 'output', labelMaps: { i: { a: 'BC' }, r: {} } });
  assert.deepEqual(body, {
    cells: [{ source: 'i', id: 1 }, { source: 'r', id: 2 }, { source: 'i', id: 3 }], side: 'output',
    group_by: 'class', ipl_method: 'column', share: 'Share_pct', label_maps: { i: { a: 'BC' } }, colors: {},
  });
  assert.equal(compareBody(cells, { groupBy: 'stratum', share: 'x' }).group_by, 'stratum');
  assert.equal(compareBody(cells, { groupBy: 'stratum', share: 'x' }).share, 'ShareOfIdentified_pct');
  const rows = compareRows({ rows: [
    { group: 'BC', values: [50, null], mean_pct: 50, sd_pct: null, median_pct: 50, pooled_pct: 40.04 },
    { group: 'AC', values: [25, 75], mean_pct: 50, sd_pct: 35.355, median_pct: 50, pooled_pct: 60 },
    { group: '(unclassified)', values: [null, null], mean_pct: null, sd_pct: null, median_pct: null, pooled_pct: null },
  ] });
  assert.deepEqual(rows, [['BC', '50.0', '—', '50.0', '50.0', '40.0'], ['AC', '25.0', '75.0', '50.0 ± 35.4', '50.0', '60.0']]);
});

test('reciprocal synapses: the radius, the words and the CSV with the volume on each row', () => {
  assert.equal(DEFAULT_RADIUS_UM, 0.5);
  assert.deepEqual(['1.5', '0', '-2', 'x', '99'].map(radiusFrom), [1.5, 0.5, 0.5, 0.5, 10]);
  const report = {
    neuron_id: 943, source: 'NeitzInferiorMonkey', search_radius_um: 0.5, partners_both_ways: [5, 6],
    n_reciprocal_partners: 1,
    pairs: [{ partner_id: 5, partner_label: 'AC, "wide"', output_synapse_id: 10, output_type: 'ConvPre',
      output_location_id: 100, input_synapse_id: 11, input_type: 'ConvPost', input_location_id: null,
      distance_um: 0.25 }],
  };
  assert.equal(reciprocalSummary(report), '2 partner cells both receive synapses from c943 and give it '
    + 'synapses; 1 of them within 0.5 µm (1 pair of an output and an input).');
  assert.equal(reciprocalSummary({ ...report, partners_both_ways: [] }),
    'c943 gives synapses to no partner it also takes synapses from.');
  const csv = reciprocalCsv(report).split('\n');
  assert.equal(csv[0], 'Volume,CellID,PartnerID,PartnerLabel,OutputSynapseID,OutputType,OutputLocationID,'
    + 'InputSynapseID,InputType,InputLocationID,Distance_um');
  assert.equal(csv[1], 'NeitzInferiorMonkey,943,5,"AC, ""wide""",10,ConvPre,100,11,ConvPost,,0.25');
});

test('the network: the volume\'s loaded cells, the selected first; loaded rows before partners', () => {
  const cells = [{ source: 'i', id: 7 }, { source: 'r', id: 8 }, { source: 'i', id: 943 }, { source: 'i', id: 7 }];
  assert.deepEqual(cellsOfVolume(cells, 'i', 943), [943, 7]);
  const report = {
    loaded: [943, 7],
    summary: { n_nodes: 30, n_edges: 41, n_components: 1, density: 0.0471, mean_degree: 2.733 },
    degrees: [{ NeuronID: 5, Loaded: false }, { NeuronID: 943, Loaded: true }, { NeuronID: 6, Loaded: false },
      { NeuronID: 7, Loaded: true }],
  };
  assert.equal(networkSummary(report), '2 loaded cells and their partners: 30 cells, 41 directed connections '
    + 'between cells, 1 piece; density 0.047, mean degree 2.7.');
  const { rows, hidden } = degreeRows(report, { limit: 1 });
  assert.deepEqual(rows.map((r) => r.NeuronID), [943, 7, 5]);
  assert.equal(hidden, 1);
});

test('the cells compared: the test on the counts in words (2.104.0)', () => {
  assert.equal(countTestText(null), '');
  assert.match(countTestText({ test: '', note: 'needs at least two rows and two columns with counts' }),
    /^No test on the counts: it needs at least two rows/);
  const fisher = countTestText({ test: "Fisher's exact", statistic_name: 'odds ratio', statistic: 18, df: null,
    p: 0.0043, effect_size: 0.613, n: 26, unit: 'contact', identified_only: true, note: '' });
  assert.match(fisher, /^Fisher's exact on the cells' contacts \(identified groups only\): odds ratio 18\.00, p = 0\.004, Cramér's V 0\.61, n = 26\./);
  assert.match(fisher, /not that their types do/);
  const chi = countTestText({ test: 'χ² (Monte Carlo p)', statistic_name: 'χ²', statistic: 61.2, df: 6, p: 0.00002,
    effect_size: 0.4, n: 163, unit: 'synapse', identified_only: false, note: '3 of 12 expected counts under 5' });
  assert.match(chi, /^χ² \(Monte Carlo p\) on the cells' synapses: χ² = 61\.20, df 6, p < 0\.0001, .*; 3 of 12 expected/);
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
if (failed) {
  console.log(`${failed} of ${cases.length} failed`);
  process.exit(1);
}
console.log(`${cases.length} passed`);
