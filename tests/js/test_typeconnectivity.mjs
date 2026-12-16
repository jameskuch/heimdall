// Connectivity by type's pure parts (static/js/typeconnectivity.js, 2.107.0):
// the settings, the bodies, the matrix layout, a pair in words, the histogram.
// Run with
//
//     node tests/js/test_typeconnectivity.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const T = await import(pathToFileURL(path.join(jsDir, 'typeconnectivity.js')).href);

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

const pair = (pre, post, extra = {}) => ({
  pre_group: pre, post_group: post, connections: 0, synapses: 0, synapses_per_connection_mean: null,
  synapses_per_connection_sd: null, synapses_per_connection_median: null, synapses_per_connection_max: null,
  pairs_tested: 0, pairs_connected: 0, connection_probability: null, input_fraction_mean: null,
  input_fraction_sd: null, input_fraction_n: 0, convergence_mean: null, convergence_sd: null, convergence_n: 0,
  divergence_mean: null, divergence_sd: null, divergence_n: 0, ...extra,
});
const conn = (pre, post, synapses, extra = {}) => ({
  pre_id: pre, post_id: post, pre_group: extra.pre_group ?? 'BC', post_group: extra.post_group ?? 'GC',
  pre_label: '', post_label: '', pre_loaded: false, post_loaded: true, synapses, counted_on: 'post',
  types: '', post_inputs: 8, input_fraction: synapses / 8, ...extra,
});

test('the settings are checked against what the card offers', () => {
  const storage = memoryStorage();
  assert.deepEqual(T.readTypeSettings(storage), { ...T.DEFAULT_SETTINGS });
  storage.setItem(T.SETTINGS_KEY, JSON.stringify({ groupBy: 'type', metric: 'nope', threshold: -3, sharedSide: 'x' }));
  assert.deepEqual(T.readTypeSettings(storage), { ...T.DEFAULT_SETTINGS });
  T.writeTypeSettings(storage, { groupBy: 'label', metric: 'probability', threshold: 3, sharedSide: 'output',
    sharedGroup: 'BC', sharedMin: 1 });
  assert.deepEqual(T.readTypeSettings(storage), { groupBy: 'label', metric: 'probability', threshold: 3,
    sharedSide: 'output', sharedGroup: 'BC', sharedMin: 1 });
  storage.setItem(T.SETTINGS_KEY, '{not json');
  assert.equal(T.readTypeSettings(storage).threshold, 1);
});

test('the bodies: the first asks with the label map, the next sends back what it got', () => {
  const settings = { ...T.DEFAULT_SETTINGS, threshold: 2, sharedGroup: 'AC' };
  assert.deepEqual(T.typeBody(settings, { 'S-ON': 'BC' }), {
    group_by: 'class', label_map: { 'S-ON': 'BC' }, threshold: 2, shared_side: 'input', shared_group: 'AC',
    shared_min_cells: 2,
  });
  const report = { source: 'NeitzInferiorMonkey', group_by: 'class',
    cells: [{ neuron_id: 1, error: '' }, { neuron_id: 2, error: 'not loaded' }], connections: [conn(5, 1, 2)] };
  const body = T.tablesBody(report, settings, 'shared');
  assert.deepEqual(body.cells, [{ neuron_id: 1, error: '' }]);
  assert.equal(body.table, 'shared');
  assert.equal(body.threshold, 2);
  assert.equal(body.connections.length, 1);
  assert.equal(T.thresholdMax({ connections: [conn(5, 1, 1)] }), 2);
  assert.equal(T.thresholdMax({ connections: [conn(5, 1, 45)] }), 20);
  assert.equal(T.thresholdMax({ connections: [conn(5, 1, 7)] }), 7);
});

test('the matrix: rows presynaptic and columns postsynaptic, in the server\'s order', () => {
  const tables = { groups: ['GC', 'AC', 'BC'], pairs: [
    pair('BC', 'GC', { connections: 3, synapses: 6 }), pair('AC', 'GC', { connections: 4, synapses: 8 }),
    pair('GC', 'GC', { pairs_tested: 2, connection_probability: 0 }), pair('BC', 'AC', { connections: 1, synapses: 2 }),
  ] };
  const syn = T.matrixLayout(tables, 'synapses');
  assert.deepEqual(syn.rows, ['GC', 'AC', 'BC']);
  assert.deepEqual(syn.cols, ['GC', 'AC']);
  assert.equal(syn.cells[2][0].text, '6');
  assert.equal(syn.cells[0][0].text, '');   // no synapse: blank
  assert.equal(syn.cells[0][1].pair, null); // no such pair
  assert.equal(syn.max, 8);
  const prob = T.matrixLayout(tables, 'probability');
  assert.equal(prob.cells[0][0].text, '0 %'); // tested, none connected: shown
  assert.equal(prob.cells[2][0].text, '');      // no loaded pair: blank
  assert.equal(T.matrixLayout(tables, 'unknown').metric.key, 'synapses');
});

test('a pair in words', () => {
  const lines = T.pairText(pair('AC', 'GC', {
    connections: 4, synapses: 8, synapses_per_connection_mean: 2, synapses_per_connection_sd: 1.414,
    synapses_per_connection_median: 1.5, synapses_per_connection_max: 4, pairs_tested: 2, pairs_connected: 1,
    connection_probability: 0.5, input_fraction_mean: 0.54, input_fraction_sd: 0.24, input_fraction_n: 2,
    convergence_mean: 2, convergence_sd: 0, convergence_n: 2, divergence_mean: 2, divergence_n: 1,
  }), 2);
  assert.equal(lines[0], 'AC onto GC (connections of at least 2 synapses): 4 connections, 8 synapses.');
  assert.equal(lines[1], 'Synapses per connection 2.0 ± 1.4 (median 1.5, most 4).');
  assert.equal(lines[2], 'Connection probability 50 %: 1 of 2 ordered pairs of loaded cells.');
  assert.equal(lines[3], 'Input fraction 54 % ± 24 % of each loaded GC cell\'s input (n = 2).');
  assert.match(lines[4], /^Convergence 2\.0 ± 0\.0 AC cells onto each loaded GC cell/);
  assert.match(lines[5], /^Divergence 2\.0 GC cells from each loaded AC cell \(n = 1\)\.$/);
  const none = T.pairText(pair('BC', 'GC', { connections: 1, synapses: 1, synapses_per_connection_mean: 1 }), 1);
  assert.equal(none[0], 'BC onto GC: 1 connection, 1 synapse.');
  assert.equal(none[2], 'Connection probability: no pair of loaded cells to tell from.');
});

test('a pair\'s connections and their histogram, at the threshold', () => {
  const all = [conn(10, 100, 3), conn(11, 100, 1), conn(10, 200, 2), conn(20, 100, 1, { pre_group: 'AC' })];
  const bc = T.pairConnections(all, 'BC', 'GC', 1);
  assert.deepEqual(bc.map((c) => c.synapses), [3, 2, 1]);
  assert.deepEqual(T.histogram(bc, 1), [{ synapses: 1, label: '1', count: 1 }, { synapses: 2, label: '2', count: 1 },
    { synapses: 3, label: '3', count: 1 }]);
  const two = T.pairConnections(all, 'BC', 'GC', 2);
  assert.deepEqual(T.histogram(two, 2), [{ synapses: 2, label: '2', count: 1 }, { synapses: 3, label: '3', count: 1 }]);
  assert.deepEqual(T.histogram([], 1), []);
  // A long tail pools into the last row.
  const long = [conn(1, 100, 1), conn(2, 100, 4), conn(3, 100, 33), conn(4, 100, 3)];
  assert.deepEqual(T.histogram(long, 1, 3), [{ synapses: 1, label: '1', count: 1 }, { synapses: 2, label: '2', count: 0 },
    { synapses: 3, label: '3+', count: 3 }]);
  assert.equal(T.histogram(long, 1, 33).at(-1).label, '33');
});

test('every partner pooled, in a line (the number a paper pooling two cells gives)', () => {
  const tables = { threshold: 1, shared_side: 'input', shared_group: 'sON BC',
    partners: { n: 43, shared: 6, synapses_mean: 3.302, synapses_sd: 2.677, synapses_median: 3, synapses_max: 14 } };
  assert.equal(T.partnersText(tables), '43 sON BC cells presynaptic to the loaded cells, 6 of them to two or more. '
    + 'Synapses of each with the loaded cells together: 3.30 ± 2.68 (median 3.0, most 14).');
  assert.equal(T.partnersText({ ...tables, partners: { n: 0 } }), '');
  assert.match(T.partnersText({ ...tables, shared_group: '', shared_side: 'output', threshold: 2 }),
    /^43 partner cells postsynaptic to the loaded cells with at least 2 synapses, /);
});

test('the summary line and the color ramp', () => {
  const report = { cells: [{ error: '' }, { error: '' }, { error: 'gone' }],
    connections: [conn(10, 100, 3), conn(300, 100, 2, { pre_loaded: true })] };
  assert.equal(T.summaryText(report, 'Inferior Monkey'),
    '2 loaded cells of Inferior Monkey: 2 connections touch them (5 synapses), 1 between two loaded cells.');
  assert.deepEqual(T.rampColor(0), { background: 'rgb(222, 235, 247)', light: false });
  assert.deepEqual(T.rampColor(1), { background: 'rgb(8, 48, 107)', light: true });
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
