// Settings → Volume Query (volumequery.js, 2.183.0): the query a form makes (an empty form is an
// open query), the quick queries, the saved queries, the cells' text and the table's sort.
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const {
  FORM_KEY, SAVED_KEY, PRESETS, CHOICES, emptyForm, applyPreset, parseIds, queryFromForm, filledCount, cleanForm,
  readSaved, saveNamed, deleteNamed, cellText, sortRows, foundText, builtText, defaultColumns,
  measureText, durationText, withMeasuredColumns, MEASURED_SHOWN,
} = await import(pathToFileURL(path.join(jsDir, 'volumequery.js')).href);

let failed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`ok    ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${name}\n${error.stack}`);
  }
}

const COLUMNS = [
  { key: 'ClosedCurve_pct', kind: 'num', shown: true }, { key: 'Score', kind: 'num', shown: true },
  { key: 'Annotations', kind: 'int', shown: true }, { key: 'LastEdit', kind: 'date' }, { key: 'Width_um', kind: 'num' },
  { key: 'Edge', kind: 'cat', shown: true },
];

function memoryStore() {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k), data };
}

test('an empty form is an open query: only the default sort is sent', () => {
  const q = queryFromForm(emptyForm(['RC1']), COLUMNS);
  assert.deepEqual(Object.keys(q), ['sort']);
  assert.equal(filledCount(emptyForm(), COLUMNS), 0);
});

test('95 % closed curve: a range with no top', () => {
  const form = emptyForm();
  form.conditions.push({ column: 'ClosedCurve_pct', way: 'range', min: '95', max: '' });
  assert.deepEqual(queryFromForm(form, COLUMNS).ranges, { ClosedCurve_pct: [95, null] });
  assert.equal(filledCount(form, COLUMNS), 1);
});

test('empty conditions, blank text and empty choices are left out; dates stay text', () => {
  const form = emptyForm();
  form.conditions.push({ column: 'Score', way: 'range', min: null, max: '' },
    { column: 'LastEdit', way: 'range', min: '2025-01-01', max: null },
    { column: 'Width_um', way: 'percentile', min: 90, max: null });
  form.label.text = '   ';
  form.choices = { Edge: [], SomaLayer: ['INL'] };
  const q = queryFromForm(form, COLUMNS);
  assert.deepEqual(q.ranges, { LastEdit: ['2025-01-01', null] });
  assert.deepEqual(q.percentiles, { Width_um: [90, null] });
  assert.equal(q.label, undefined);
  assert.deepEqual(q.choices, { SomaLayer: ['INL'] });
});

test('label modes: text trimmed, negation kept, unlabeled needs no text; every type is types []', () => {
  const form = emptyForm();
  form.label = { mode: 'words', text: ' ON BC, OFF BC ', negate: true };
  form.types = 'all';
  assert.deepEqual(queryFromForm(form, COLUMNS).label, { mode: 'words', text: 'ON BC, OFF BC', negate: true });
  assert.deepEqual(queryFromForm(form, COLUMNS).types, []);
  form.label = { mode: 'unlabeled', text: '', negate: false };
  assert.deepEqual(queryFromForm(form, COLUMNS).label, { mode: 'unlabeled', text: '', negate: false });
});

test('IDs typed any way, c-prefixed too, each once', () => {
  assert.deepEqual(parseIds('c476, 514 514;518\nx 0 -3'), [476, 514, 518]);
  const form = emptyForm();
  form.ids = 'c476 514';
  assert.deepEqual(queryFromForm(form, COLUMNS).ids, [476, 514]);
});

test('the edge margin is sent only when it is not the default', () => {
  const form = emptyForm();
  assert.equal(queryFromForm(form, COLUMNS).edge_margin_um, undefined);
  form.edge_margin_um = '5';
  assert.equal(queryFromForm(form, COLUMNS).edge_margin_um, 5);
});

test('a quick query replaces the fields, keeps the volumes, types and columns', () => {
  const form = emptyForm(['RC1', 'NeitzInferiorMonkey']);
  form.types = 'all';
  form.columns = ['ID'];
  form.annotator = 'someone';
  const out = applyPreset(form, PRESETS.find((p) => p.id === 'closed95'));
  assert.deepEqual(out.sources, ['RC1', 'NeitzInferiorMonkey']);
  assert.equal(out.types, 'all');
  assert.deepEqual(out.columns, ['ID']);
  assert.equal(out.annotator, '');
  assert.deepEqual(queryFromForm(out, COLUMNS).ranges, { ClosedCurve_pct: [95, null] });
  out.conditions[0].min = 90;
  assert.equal(PRESETS.find((p) => p.id === 'closed95').set.conditions[0].min, 95, 'the preset is not changed');
});

test('every quick query names only choices the panel offers', () => {
  for (const p of PRESETS) {
    for (const [key, values] of Object.entries(p.set.choices || {})) {
      assert.ok(CHOICES[key], `${p.id}: ${key}`);
      for (const v of values) assert.ok(CHOICES[key].includes(v), `${p.id}: ${key} ${v}`);
    }
  }
  assert.equal(new Set(PRESETS.map((p) => p.id)).size, PRESETS.length);
});

test('a kept form is cleaned: junk dropped, missing parts the empty form\'s', () => {
  assert.deepEqual(cleanForm(null, ['RC1']), emptyForm(['RC1']));
  const out = cleanForm({ sources: ['RC1', 7], conditions: [{ column: 'Score' }, null, { x: 1 }], label: { text: 'a' },
    sort: [] });
  assert.deepEqual(out.sources, ['RC1']);
  assert.equal(out.conditions.length, 1);
  assert.equal(out.label.mode, 'contains');
  assert.equal(out.label.text, 'a');
  assert.deepEqual(out.sort, emptyForm().sort);
});

test('saved queries: kept by name, replaced, deleted, sorted', () => {
  const store = memoryStore();
  assert.deepEqual(readSaved(store), []);
  const form = emptyForm(['RC1']);
  saveNamed(store, 'zeta', form);
  form.annotator = 'x';
  saveNamed(store, ' alpha ', form);
  saveNamed(store, 'zeta', form);
  const list = readSaved(store);
  assert.deepEqual(list.map((q) => q.name), ['alpha', 'zeta']);
  assert.equal(list[1].form.annotator, 'x', 'replaced');
  assert.deepEqual(deleteNamed(store, 'alpha').map((q) => q.name), ['zeta']);
  assert.ok(store.data.has(SAVED_KEY));
  store.setItem(SAVED_KEY, '{bad');
  assert.deepEqual(readSaved(store), []);
  assert.notEqual(FORM_KEY, SAVED_KEY);
});

test('cells: numbers to their size, dates to the minute, yes and no, blanks', () => {
  assert.equal(cellText(97.456, { kind: 'num' }), '97.5');
  assert.equal(cellText(123.4, { kind: 'num' }), '123');
  assert.equal(cellText(1.234, { kind: 'num' }), '1.23');
  assert.equal(cellText(5, { kind: 'int' }), '5');
  assert.equal(cellText(true, { kind: 'bool' }), 'yes');
  assert.equal(cellText('2026-12-16T17:46:40.82+00:00', { kind: 'date' }), '2026-12-16 17:46');
  assert.equal(cellText(null, { kind: 'num' }), '');
  assert.equal(cellText('ON BC', { kind: 'text' }), 'ON BC');
});

test('sorting: numbers and text, either way, blanks last both ways', () => {
  const keys = ['ID', 'Score', 'Label'];
  const rows = [[1, 50, 'b'], [2, null, 'a'], [3, 80, ''], [4, 10, 'c']];
  assert.deepEqual(sortRows(rows, keys, 'Score', true).map((r) => r[0]), [3, 1, 4, 2]);
  assert.deepEqual(sortRows(rows, keys, 'Score', false).map((r) => r[0]), [4, 1, 3, 2]);
  assert.deepEqual(sortRows(rows, keys, 'Label', false).map((r) => r[0]), [2, 1, 4, 3]);
  assert.deepEqual(sortRows(rows, keys, 'Nope').map((r) => r[0]), [1, 2, 3, 4]);
  assert.deepEqual(rows.map((r) => r[0]), [1, 2, 3, 4], 'a copy');
});

test('what was found and where the tables came from, in words', () => {
  const answer = { matched: 1234, total: 18062, shown: 1234,
    per_volume: [{ volume: 'RC1', cells: 18062, matched: 1234 }],
    volumes: [{ volume: 'RC1', reused: false, build_seconds: 28.6, built: '2026-12-17T03:10:00+00:00', has_boundaries: true },
      { volume: 'RPC1', reused: true, built: '2026-12-17T03:00:00+00:00', has_boundaries: false }] };
  assert.equal(foundText(answer), 'Found 1,234 of 18,062 (RC1 1,234 of 18,062).');
  assert.match(foundText({ ...answer, shown: 1000 }), /the first 1,000 shown/);
  assert.equal(builtText(answer), 'RC1: built in 28.6 s from Viking at 2026-12-17 03:10 UTC; '
    + 'RPC1: kept from Viking at 2026-12-17 03:00 UTC, no IPL boundary markers');
  assert.deepEqual(defaultColumns(COLUMNS), ['ClosedCurve_pct', 'Score', 'Annotations', 'Edge']);
});

// -- Measure exactly (2.184.0) -----------------------------------------------------------------
{
  test('a time in words', () => {
    assert.equal(durationText(42), '42 s');
    assert.equal(durationText(600), '10 min');
    assert.equal(durationText(3 * 3600), '3.0 h');
  });
  test('what Measure exactly would do, and what it did', () => {
    const base = { measure: { to_measure: 203, cap: 500, workers: 2, measured: 0, estimate_s: [102, 406] } };
    assert.equal(measureText(base), '203 cells found not measured yet. Measure exactly loads them, 2 at a time: about 2 min to 7 min.');
    const many = { measure: { ...base.measure, to_measure: 7506, estimate_s: [250, 1000] } };
    assert.match(measureText(many), /the first 500 \(at most 500 a run\)/);
    const done = { measure: { ...base.measure, to_measure: 0, measured: 203 },
      measure_run: { asked: 203, measured: 202, seconds: 300, failed: [{ ID: 9, Why: 'not a cell' }], left: 0 } };
    assert.equal(measureText(done), 'Measured 202 of 203 in 5 min; 1 could not be measured (c9: not a cell). Every cell found is measured.');
    assert.equal(measureText({}), '');
  });
  test('the measured columns come into view once, after Score', () => {
    assert.deepEqual(withMeasuredColumns(['Volume', 'ID', 'Score', 'Label']),
      ['Volume', 'ID', 'Score', ...MEASURED_SHOWN, 'Label']);
    assert.deepEqual(withMeasuredColumns(['ID', 'TipsOpen']), ['ID', 'TipsOpen'], 'a choice already made stays');
    assert.deepEqual(CHOICES.Measured, [true, false]);
  });
}

if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}

