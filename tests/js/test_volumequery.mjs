// Advanced Find (volumequery.js; Settings → Volume Query 2.183.0): the query a form makes (an empty form
// is an open query), Near a cell (2.190.0), the quick queries, the saved queries, the cells' text, the
// table's sort, and what Add to 3D render, Load nearest and Send to Mosaic take.
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const {
  FORM_KEY, SAVED_KEY, PRESETS, CHOICES, emptyForm, applyPreset, parseIds, queryFromForm, filledCount, cleanForm,
  readSaved, saveNamed, deleteNamed, cellText, sortRows, foundText, builtText, defaultColumns,
  measureText, durationText, withMeasuredColumns, MEASURED_SHOWN,
  emptyNear, nearFromForm, withNearColumns, NEAR_SHOWN, CLOSEST_SHOWN, CLOSEST_DEFAULT_UM, CLOSEST_MAX_UM, nearText, rowCells, nearestRows, mosaicPick, groupCount, FILES,
  isSegmentation, segmentationText, segmentationConflicts, segmentationNear, SEGMENTATION_NEAR_SHOWN, jobText,
  COMPLETE_SORT, COMPLETE_SHOWN, COMPLETE_SEGMENTATION_SHOWN, withCompleteColumns, surveyText,
  MARKS, markOf, confidenceText, calibrationText, mergeRescore,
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

{
  const nearForm = (near) => ({ ...emptyForm(['RC1']), near: { ...emptyNear(), ...near } });

  test('Near a cell: nothing without a cell and its volume; an ID typed as c1178', () => {
    assert.equal(nearFromForm(emptyForm(['RC1'])), null);
    assert.equal(nearFromForm(nearForm({ source: 'Inferior', id: '' })), null);
    assert.equal(nearFromForm(nearForm({ source: '', id: '1178' })), null);
    assert.deepEqual(nearFromForm(nearForm({ source: 'Inferior', id: 'c1178' })),
      { source: 'Inferior', id: 1178, in: 'xy', soma: true, field: false });
    assert.deepEqual(nearFromForm(nearForm({ source: 'Inferior', id: '1178', within_um: '60', in: '3d', field: true,
      field_margin_um: '-2' })),
    { source: 'Inferior', id: 1178, in: '3d', soma: true, field: true, within_um: 60, field_margin_um: -2 });
    assert.deepEqual(nearFromForm(nearForm({ source: 'Inferior', id: '1178', soma: false, within_um: '60' })),
      { source: 'Inferior', id: 1178, in: 'xy', soma: false, field: false }, 'a distance only with the soma ticked');
  });

  test('a Near a cell query sorts nearest first unless another order was chosen', () => {
    const q = queryFromForm(nearForm({ source: 'Inferior', id: '1178', within_um: '60' }), COLUMNS);
    assert.deepEqual(q.near, { source: 'Inferior', id: 1178, in: 'xy', soma: true, field: false, within_um: 60 });
    assert.deepEqual(q.sort, [{ column: 'Distance_um', desc: false }]);
    const mine = { ...nearForm({ source: 'Inferior', id: '1178' }), sort: [{ column: 'Annotations', desc: true }] };
    assert.deepEqual(queryFromForm(mine, COLUMNS).sort, [{ column: 'Annotations', desc: true }]);
    assert.equal(filledCount(nearForm({ source: 'Inferior', id: '1178' }), COLUMNS), 1);
    assert.equal(groupCount(nearForm({ source: 'Inferior', id: '1178' }), 'near', COLUMNS), '1 set');
    assert.equal(groupCount(emptyForm(['RC1']), 'near', COLUMNS), '');
    assert.equal(groupCount({ ...emptyForm(['RC1']), ids: '5', annotator: 'ann' }, 'who', COLUMNS), '2 set');
  });

  test('a form kept before Near a cell reads back with it empty, and a quick query keeps it', () => {
    const old = cleanForm({ sources: ['RC1'], label: { mode: 'contains', text: 'x' } });
    assert.deepEqual(old.near, emptyNear());
    const kept = applyPreset(nearForm({ source: 'Inferior', id: '1178' }), PRESETS[0]);
    assert.equal(kept.near.id, '1178');
  });

  test('the Near cell columns come into view after the label, once', () => {
    assert.deepEqual(withNearColumns(['Volume', 'ID', 'Label', 'Score']), ['Volume', 'ID', 'Label', ...NEAR_SHOWN, 'Score']);
    assert.deepEqual(withNearColumns(['Volume', 'ID']), ['Volume', 'ID', ...NEAR_SHOWN]);
    assert.deepEqual(withNearColumns(['ID', 'WithRef']), ['ID', 'WithRef']);
  });

  const answer = {
    keys: ['Volume', 'Source', 'ID', 'Distance_um'],
    rows: [['Inferior Monkey', 'Inferior', 5, 12.5], ['Inferior Monkey', 'Inferior', 6, null],
      ['Inferior Monkey', 'Inferior', 7, 3.25], ['Inferior Monkey', 'Inferior', 8, 7]],
    volumes: [{ volume: 'Inferior Monkey', near: { id: 1178, frame: 'at Viking\'s stored positions', has_soma: true,
      no_soma: 6244 } }],
  };

  test('what a Near a cell search placed and left out, in words', () => {
    assert.equal(nearText(answer), 'Placed against c1178 of Inferior Monkey; somata placed at Viking\'s stored positions. '
      + '6,244 cells of Inferior Monkey have no soma (no annotation 5 µm across): the soma distances and the field '
      + 'leave them out; closest approach does not.');
    assert.equal(nearText({ volumes: [{ volume: 'RC1' }] }), '');
  });

  test('the nearest rows, nearest first, none without a distance', () => {
    assert.deepEqual(rowCells(answer, nearestRows(answer, 2)).map((c) => c.id), [7, 8]);
    assert.deepEqual(rowCells(answer, nearestRows(answer, 10)).map((c) => c.id), [7, 8, 5]);
    assert.deepEqual(nearestRows({ keys: ['ID'], rows: [[1]] }, 3), []);
    assert.deepEqual(rowCells(answer)[0], { source: 'Inferior', id: 5, volume: 'Inferior Monkey' });
  });

  test('Send to Mosaic takes three cells or more of one volume, at most its limit', () => {
    const cells = (source, ids) => ids.map((id) => ({ source, id }));
    assert.deepEqual(mosaicPick(cells('RC1', [3, 4, 5, 4])), { source: 'RC1', ids: [3, 4, 5] });
    assert.match(mosaicPick(cells('RC1', [3, 4])).error, /at least three/);
    assert.match(mosaicPick([...cells('RC1', [3, 4]), ...cells('RC2', [5])]).error, /one volume/);
    assert.match(mosaicPick(cells('RC1', [1, 2, 3, 4]), 3).error, /at most 3/);
    assert.match(mosaicPick([]).error, /run a search/);
  });

  test('the files offered: CSV, Excel, averages, JSON and IDs', () => {
    assert.deepEqual(FILES.map(([name]) => name), ['cells.csv', 'xlsx', 'labels.csv', 'json', 'ids.txt']);
  });
}

{
  const nearForm = (near) => ({ ...emptyForm(['RC1']), near: { ...emptyNear(), source: 'Inferior', id: '1178', ...near } });

  test('closest approach: a distance, the default when blank, at most the server\'s most', () => {
    assert.equal(nearFromForm(nearForm({})).closest, undefined, 'not asked: not sent');
    assert.deepEqual(nearFromForm(nearForm({ closest: true, closest_um: '4.5' })),
      { source: 'Inferior', id: 1178, in: 'xy', soma: true, field: false, closest: true, closest_um: 4.5 });
    assert.equal(nearFromForm(nearForm({ closest: true, closest_um: '' })).closest_um, CLOSEST_DEFAULT_UM);
    assert.equal(nearFromForm(nearForm({ closest: true, closest_um: '900' })).closest_um, CLOSEST_MAX_UM);
    assert.equal(nearFromForm(nearForm({ closest: true, closest_um: '-3' })).closest_um, 0);
  });

  test('a closest approach search sorts by it, then by the somata\'s distance', () => {
    const q = queryFromForm(nearForm({ closest: true, closest_um: '10', soma: false }), COLUMNS);
    assert.deepEqual(q.sort, [{ column: 'Closest_um', desc: false }, { column: 'Distance_um', desc: false }]);
    assert.deepEqual(q.near, { source: 'Inferior', id: 1178, in: 'xy', soma: false, field: false, closest: true, closest_um: 10 });
  });

  test('its column comes into view after the label, once', () => {
    assert.deepEqual(withNearColumns(['Volume', 'ID', 'Label'], { closest: true }),
      ['Volume', 'ID', 'Label', ...CLOSEST_SHOWN, ...NEAR_SHOWN]);
    assert.deepEqual(withNearColumns(['Volume', 'ID', 'Label', ...NEAR_SHOWN], { closest: true }),
      ['Volume', 'ID', 'Label', ...CLOSEST_SHOWN, ...NEAR_SHOWN], 'added beside the soma columns already shown');
    assert.deepEqual(withNearColumns(['ID', 'Closest_um', 'WithRef'], { closest: true }), ['ID', 'Closest_um', 'WithRef']);
  });

  test('Load nearest goes by closest approach when the answer has it, else by the somata', () => {
    const answer = { keys: ['Volume', 'Source', 'ID', 'Distance_um', 'Closest_um'],
      rows: [['I', 'Inferior', 5, 2, 9], ['I', 'Inferior', 6, null, 0.5], ['I', 'Inferior', 7, 30, null], ['I', 'Inferior', 8, 1, 4]] };
    assert.deepEqual(rowCells(answer, nearestRows(answer, 3)).map((c) => c.id), [6, 8, 5]);
    const somaOnly = { ...answer, rows: answer.rows.map((r) => [...r.slice(0, 4), null]) };
    assert.deepEqual(rowCells(somaOnly, nearestRows(somaOnly, 2)).map((c) => c.id), [8, 5]);
  });

  test('what closest approach asked of Viking, in words', () => {
    const text = nearText({ volumes: [{ volume: 'Inferior Monkey', near: { id: 1178, frame: 'at stored positions', has_soma: true,
      no_soma: 0, closest: { structures: 828, within_um: 10, in_3d: true, annotations: 412345, seconds: 21.4, kept: false } } }] });
    assert.match(text, /Closest approach: 828 structures within 10 µm in 3-D, from 412,345 annotations around it \(21.4 s\)/);
    assert.match(text, /cells without a soma are found too/);
  });
}

{
  // A webKnossos volume (2.206.0): the cells traced on the server and the IDs a search names.
  const SEG = { unavailable: { Synapses: 'The dataset has no synapses', SomaLayer: 'No markers', Score: 'No marks' },
    text_fields: { label: 'No names', notes: 'No names', annotator: 'No history' }, near: 'Not built', measure: 'Viking only',
    list: 'The cells traced here', ids_max: 200 };
  const COLS = [...COLUMNS, { key: 'Synapses', label: 'Synapses', kind: 'int' }, { key: 'SomaLayer', label: 'Soma layer', kind: 'cat' }];

  test('a webKnossos volume is told from a Viking one by its kind', () => {
    assert.equal(isSegmentation({ kind: 'webknossos' }), true);
    assert.equal(isSegmentation({ kind: 'viking' }), false);
    assert.equal(isSegmentation({}), false, 'a volume list from before kinds is Viking\'s');
  });

  test('what a webKnossos volume cannot answer is named, each with its reason', () => {
    const form = { ...emptyForm(['WkRetina']), label: { mode: 'contains', text: 'ON', negate: false }, annotator: 'ann',
      conditions: [{ column: 'Synapses', way: 'range', min: 1, max: null }, { column: 'Width_um', way: 'range', min: 5, max: null }],
      choices: { SomaLayer: ['IPL'], Edge: ['whole'] } };
    assert.deepEqual(segmentationConflicts(form, COLS, SEG), ['Label: No names', 'Annotator: No history',
      'Synapses: The dataset has no synapses', 'Soma layer: No markers']);
    assert.deepEqual(segmentationConflicts(emptyForm(['WkRetina']), COLS, SEG), [], 'an open search asks nothing it cannot answer');
    assert.deepEqual(segmentationConflicts(form, COLS, null), [], 'before the columns are read');
  });

  test('where a webKnossos table came from, beside a Viking one, in words', () => {
    const answer = { volumes: [
      { volume: 'RC1', reused: true, built: '2026-12-17T03:10:00+00:00', has_boundaries: true },
      { volume: 'Retina (webKnossos)', build_seconds: 5.8, segmentation: { traced: 3, named: 1, asked: 3, missing: [16138739] },
        left_out: ['Synapses: The dataset has no synapses'] }] };
    assert.equal(builtText(answer), 'RC1: kept from Viking at 2026-12-17 03:10 UTC; Retina (webKnossos): the 3 cells traced on '
      + 'this server and 1 named, from webKnossos in 5.8 s; not in its segmentation: c16138739. Its rows are left out by: '
      + 'Synapses: The dataset has no synapses');
    assert.match(segmentationText({ volume: 'W', build_seconds: 0.7, segmentation: { traced: 1, named: 0, missing: [] } }),
      /^W: the 1 cell traced on this server, from webKnossos in 0.7 s$/);
  });

  test('Near a cell in a segmentation: closest approach in 3-D, no soma or field, within its most', () => {
    const near = { ...emptyNear(), source: 'WkRetina', id: 'c1311001', within_um: '20', field: true, closest_um: '40', min_um3: '2' };
    segmentationNear(near, { maxUm: 5 });
    assert.deepEqual(nearFromForm({ near }), { source: 'WkRetina', id: 1311001, in: '3d', soma: true, field: false,
      closest: true, closest_um: 2, min_um3: 2 });
    near.closest_um = '4.5';
    assert.equal(segmentationNear(near).closest_um, '4.5', 'a distance within its most is kept');
    assert.deepEqual(withNearColumns(['ID', 'Label', 'Width_um'], { closest: true, segmentation: true }),
      ['ID', 'Label', ...SEGMENTATION_NEAR_SHOWN, 'Width_um']);
  });

  test('what a segmentation\'s Near a cell read and left out, in words', () => {
    const answer = { volumes: [{ volume: 'Retina (webKnossos)', near: { id: 1311001, segmentation: {
      within_um: 2, within: 8083, small: 7802, cut: 0, listed: 281, min_um3: 0.5, blocks: 377, voxel_nm: [80, 80, 100],
      seconds: 15, kept: false } } }] };
    assert.equal(nearText(answer), 'Within 2 µm of c1311001 of Retina (webKnossos) in 3-D: 8,083 segments, read from the '
      + 'segmentation around it (377 blocks of 80 × 80 × 100 nm voxels, 15 s); 7,802 with under 0.5 µm³ of them within reach '
      + 'left out as fragments. Closest approach is from voxel to voxel, 0 where they touch.');
  });

  test('a search\'s poll in words: waiting for server memory as a build does, else its stage', () => {
    assert.equal(jobText({ status: 'queued', waiting: 'memory' }), 'Waiting for server memory: other builds or searches are using it…');
    assert.equal(jobText({ status: 'queued', waiting: 'worker' }), 'Queued on the server…');
    assert.equal(jobText({ status: 'running', progress: { stage: 'reading the segmentation around it: tile 1 of 9' } }),
      'Reading the segmentation around it: tile 1 of 9…');
    assert.equal(jobText({ status: 'running' }), 'Working…');
    assert.equal(jobText('Measuring…'), 'Measuring…');
  });
}

test('Mostly complete cells: one tick, most likely first, never with Near a cell', () => {
  const form = emptyForm(['RC1', 'WkPrimateRetina']);
  assert.equal(form.complete, false);
  assert.equal(queryFromForm(form, COLUMNS).complete, undefined, 'off: not sent');
  const preset = PRESETS[0];
  assert.equal(preset.id, 'complete', 'the first quick query');
  const out = applyPreset(form, preset);
  assert.deepEqual(out.sources, ['RC1', 'WkPrimateRetina']);
  const q = queryFromForm(out, COLUMNS);
  assert.equal(q.complete, true);
  assert.deepEqual(q.sort, COMPLETE_SORT.map((s) => ({ ...s })));
  assert.equal(filledCount(out), 1);
  // A sort the person chose is kept; the default Score is replaced by Likely complete.
  out.sort = [{ column: 'Annotations', desc: false }];
  assert.deepEqual(queryFromForm(out, COLUMNS).sort, [{ column: 'Annotations', desc: false }]);
  out.sort = [{ column: 'Score', desc: true }];
  assert.equal(queryFromForm(out, COLUMNS).sort[0].column, 'Likely_pct');
  assert.equal(cleanForm({ ...out, complete: true }).complete, true, 'kept with the form');
  assert.equal(cleanForm({ complete: 'yes' }).complete, false);
  // Near a cell searches around one cell: Mostly complete cells is not sent with it.
  const near = { ...out, near: { ...emptyNear(), source: 'RC1', id: '476' } };
  assert.equal(queryFromForm(near, COLUMNS).complete, undefined);
});

test('Mostly complete cells shows its columns after Volume and ID, the person\'s own kept once', () => {
  assert.deepEqual(withCompleteColumns(['Volume', 'ID', 'Score', 'HasSoma']),
    ['Volume', 'ID', ...COMPLETE_SHOWN, 'Score']);
  assert.deepEqual(withCompleteColumns(['Volume', 'ID'], { segmentation: true }),
    ['Volume', 'ID', ...COMPLETE_SHOWN, ...COMPLETE_SEGMENTATION_SHOWN]);
  assert.deepEqual(withCompleteColumns([]), [...COMPLETE_SHOWN]);
});

test('a cell survey in words, or the want of one', () => {
  assert.match(surveyText('Primate retina', null), /^Primate retina: no cell survey yet/);
  const text = surveyText('Primate retina', { made: '2026-12-21T10:04:33+00:00', mag: [64, 64, 8], voxel_nm: [320, 320, 400],
    segments: 5710880, rows: 7232, soma: 1492, seconds: 144.8 });
  assert.match(text, /2026-12-21 10:04 UTC/);
  assert.match(text, /64-64-8 \(320 × 320 × 400 nm\)/);
  assert.match(text, /5,710,880 segments, 7,232 of them large enough to list, 1,492 with one soma/);
});

test('a row\'s Confidence: the probability and its interval, Uncalibrated, or blank with no score', () => {
  assert.equal(confidenceText(62.4, 48.2, 75.6, 'RC1: 12 complete / 11 incomplete'), '62 (48–76)');
  assert.equal(confidenceText(62.4, null, null, 'RC1'), '62');
  assert.equal(confidenceText(null, null, null, 'Uncalibrated: 3 complete / 1 incomplete marked (10 of each needed)'),
    'Uncalibrated');
  assert.equal(confidenceText(null, null, null, ''), '');
  assert.ok(COMPLETE_SHOWN.includes('Confidence_pct') && COMPLETE_SHOWN.includes('Mark'));
  assert.deepEqual(CHOICES.Mark, ['Complete', 'Incomplete', 'Not one cell']);
});

test('the marks: their words, and the word a row\'s Mark column holds', () => {
  assert.deepEqual(MARKS.map(([m]) => m), ['complete', 'incomplete', 'not_one_cell']);
  assert.equal(markOf('Not one cell'), 'not_one_cell');
  assert.equal(markOf('Complete'), 'complete');
  assert.equal(markOf('Incomplete'), 'incomplete');
  assert.equal(markOf(''), null);
});

test('what each volume\'s Confidence is worth, and a volume still uncalibrated', () => {
  const text = calibrationText({ volumes: [
    { source: 'RC1', volume: 'RC1', calibration: { calibrated: true, scope: 'volume', kind: 'viking',
      worth: 'Calibrated on RC1, 12 complete / 11 incomplete (isotonic): held-out Brier score 0.150 against 0.250.',
      interval: '90 % bootstrap interval, 200 refits',
      reliability: [{ predicted_pct: 10.2, observed_pct: 8, n: 5 }, { predicted_pct: 80, observed_pct: 83.3, n: 6 }] } },
    { source: 'WkRetina', volume: 'Retina', calibration: { calibrated: false, scope: 'volume', kind: 'webknossos',
      text: 'Uncalibrated: 2 complete / 0 incomplete marked (10 of each needed)' } },
    { source: 'inferior', volume: 'Inferior', calibration: null }] });
  const [rc1, wk, ...rest] = text.split('\n');
  assert.equal(rest.length, 0);
  assert.match(rc1, /^RC1: Calibrated on RC1/);
  assert.match(rc1, /said → marked complete: 10 % → 8 % \(5\), 80 % → 83 % \(6\)/);
  assert.match(wk, /^Retina: Confidence uncalibrated: 2 complete \/ 0 incomplete marked .* in webKnossos volumes together/);
  assert.equal(calibrationText(null), '');
});

test('a rescore puts its columns into the rows by volume and ID and keeps their order', () => {
  const answer = { keys: ['Volume', 'Source', 'ID', 'Mark', 'Confidence_pct'],
    rows: [['RC1', 'RC1', 5, '', 40], ['Inferior', 'inferior', 5, '', 20], ['RC1', 'RC1', 9, '', 70]],
    volumes: [{ source: 'RC1', calibration: { n_complete: 0 } }, { source: 'inferior', calibration: null }] };
  const update = { keys: ['Source', 'ID', 'Mark', 'Confidence_pct', 'MarkedBy'],
    rows: [['RC1', 5, 'Complete', 55, 'jk'], ['RC1', 9, '', 80, '']],
    volumes: [{ source: 'RC1', calibration: { n_complete: 1 } }] };
  const out = mergeRescore(answer, update);
  assert.deepEqual(out.rows, [['RC1', 'RC1', 5, 'Complete', 55], ['Inferior', 'inferior', 5, '', 20], ['RC1', 'RC1', 9, '', 80]]);
  assert.equal(out.volumes[0].calibration.n_complete, 1);
  assert.equal(out.volumes[1].calibration, null);
  assert.equal(answer.rows[0][3], '', 'a copy');
});

if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
