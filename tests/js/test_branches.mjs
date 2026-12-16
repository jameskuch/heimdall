// The Branches and field shape card's decisions (static/js/branches.js): where
// each cell's axon starts, kept per volume and cell; the Sholl settings; the
// request; and the words and rows the card shows.  There is no JS runner in this
// repo: run it with
//
//     node tests/js/test_branches.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const {
  AXON_KEY, SETTINGS_KEY, DEFAULT_STEP_UM, MAX_AXON_STARTS, SHOLL_MODES, SEGMENT_ROWS, parseAxonIds,
  readAxon, writeAxon, axonParam, stepFrom, readSettings, writeSettings, branchesQuery, summaryRows,
  segmentRows, morphologyNumbers,
} = await import(pathToFileURL(path.join(jsDir, 'branches.js')).href);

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

/** An answer like the server's (sbfsem.service.dto.BranchesDTO). */
function answer(overrides = {}) {
  return {
    neuron_id: 943, source: 'i', label: 'ON mBC', sholl_mode: 'plane', sholl_step_um: 5,
    axon: [], axon_not_found: [], n_axon_annotations: 0,
    summary: {
      n_segments: 27, n_primary_dendrites: 5, n_primary_stubs: 1, primary_diameter_um: 0.507,
      max_branch_order: 5, max_strahler: 3, n_branch_ends: 10, n_tips_terminal: 0, n_tips_off_edge: 0,
      n_tips_open: 17, n_loop_ends: 0, mean_tortuosity: 1.14, n_not_reached: 0, not_reached_um: 0,
      n_loops: 0, n_axon_segments: 0, sholl_peak: 5, sholl_critical_radius_um: 5,
      sholl_enclosing_radius_um: 5, sholl_sum: 5, sholl_ramification_index: 1,
      soma_major_um: 1.71, soma_minor_um: 1.71, soma_area_um2: 2.3, soma_volume_um3: 1.8,
      soma_height_um: 0.99, field_area_um2: 59.4, field_diameter_um: 8.7, field_elongation: 2.66,
    },
    soma: {
      location_id: 31428, n_annotations: 11, n_sections: 11, center_um: [1, 2, 3], radius_um: 0.85,
      traced: false, major_um: 1.71, minor_um: 1.71, area_um2: 2.3, perimeter_um: 5.3, elongation: 1,
      orientation_deg: null, height_um: 0.99, volume_um3: 1.8,
    },
    field: { points_um: [], area_um2: 59.4, perimeter_um: 30, equivalent_diameter_um: 8.7, major_um: 14.6,
      minor_um: 5.5, elongation: 2.66, orientation_deg: 12, axon: [], n_left_out: 0, axon_not_found: [] },
    synapse_fields: [], segments: [], primaries: [], by_order: [], sholl: [],
    sholl_png: '', topdown_png: '', lengths_png: '',
    ...overrides,
  };
}

test('axon starts are whole positive numbers, each once, and no more than the server takes', () => {
  assert.deepEqual(parseAxonIds('31490, 31546 31490;x 0 -4 12.5'), [31490, 31546, 4, 12, 5]);
  assert.deepEqual(parseAxonIds(''), []);
  assert.deepEqual(parseAxonIds(null), []);
  const many = Array.from({ length: 80 }, (_, k) => k + 1).join(',');
  assert.equal(parseAxonIds(many).length, MAX_AXON_STARTS);
  assert.equal(MAX_AXON_STARTS, 50);   // routes.py _MAX_AXON_STARTS
  assert.equal(axonParam([31490, 31546]), '31490,31546');
  assert.equal(axonParam([]), '');
});

test('an axon start is kept per volume and cell, and forgotten when cleared', () => {
  const storage = memoryStorage();
  assert.equal(AXON_KEY, 'sbfsem:axon-starts');
  assert.deepEqual(writeAxon(storage, 'i', 943, [31490, 31490, 7]), [31490, 7]);
  writeAxon(storage, 'rc2', 943, [12]);
  // The same number in another volume is another cell (ground rule 11).
  assert.deepEqual(readAxon(storage, 'i', 943), [31490, 7]);
  assert.deepEqual(readAxon(storage, 'rc2', 943), [12]);
  assert.deepEqual(readAxon(storage, 'i', 944), []);
  writeAxon(storage, 'i', 943, []);
  assert.deepEqual(readAxon(storage, 'i', 943), []);
  writeAxon(storage, 'rc2', 943, []);
  assert.equal(storage.getItem(AXON_KEY), null);   // nothing left: no key
});

test('a broken or missing store reads as nothing set', () => {
  const storage = memoryStorage();
  storage.setItem(AXON_KEY, '{not json');
  assert.deepEqual(readAxon(storage, 'i', 943), []);
  storage.setItem(AXON_KEY, '[1,2]');
  assert.deepEqual(readAxon(storage, 'i', 943), []);
  storage.setItem(AXON_KEY, JSON.stringify({ 'i:943': 'oops' }));
  assert.deepEqual(readAxon(storage, 'i', 943), []);
  assert.deepEqual(readAxon(null, 'i', 943), []);
  assert.deepEqual(writeAxon(null, 'i', 943, [5]), [5]);
});

test('the Sholl step is kept within what the server takes, and the settings round-trip', () => {
  assert.equal(stepFrom('2.5'), 2.5);
  assert.equal(stepFrom('0.1'), 0.5);
  assert.equal(stepFrom('500'), 100);
  assert.equal(stepFrom('nope'), DEFAULT_STEP_UM);
  assert.equal(stepFrom('-3'), DEFAULT_STEP_UM);
  const storage = memoryStorage();
  assert.equal(SETTINGS_KEY, 'sbfsem:branches');
  assert.deepEqual(readSettings(storage), { step: 5, mode: 'plane' });
  writeSettings(storage, { step: 2, mode: 'sphere' });
  assert.deepEqual(readSettings(storage), { step: 2, mode: 'sphere' });
  writeSettings(storage, { step: 5, mode: 'plane' });
  assert.equal(storage.getItem(SETTINGS_KEY), null);
  storage.setItem(SETTINGS_KEY, JSON.stringify({ step: 'x', mode: 'cube' }));
  assert.deepEqual(readSettings(storage), { step: 5, mode: 'plane' });
  assert.deepEqual(SHOLL_MODES.map((m) => m[0]), ['plane', 'sphere']);   // routes.py's pattern
});

test('the request names only what differs from the server\'s defaults', () => {
  assert.deepEqual(branchesQuery(), {});
  assert.deepEqual(branchesQuery({ axon: [3, 4], step: 2, mode: 'sphere', figures: false, tables: false }),
    { axon: '3,4', sholl_step_um: 2, sholl_mode: 'sphere', figures: false, tables: false });
});

test('the summary names the soma, primaries, branching, Sholl and field, each with a definition', () => {
  const rows = summaryRows(answer());
  const byLabel = Object.fromEntries(rows.map(([label, value, help]) => [label, { value, help }]));
  assert.equal(byLabel.Soma.value, '1.7 × 1.7 µm, 2.3 µm²');
  assert.match(byLabel.Soma.help, /a circle/);
  assert.equal(byLabel['Primary dendrites'].value, '5 (+1 stub)');
  assert.equal(byLabel['Branch order (max)'].value, '5 from the soma · Strahler 3');
  assert.equal(byLabel['Sholl peak'].value, '5 at 5 µm · reaches 5 µm');
  assert.match(byLabel['Sholl peak'].help, /circles in the section plane 5 µm apart/);
  assert.equal(byLabel['Not reached'].value, 'none');
  for (const [, , help] of rows) assert.ok(help.length > 30, help);
  assert.doesNotMatch(byLabel['Dendritic field'].help, /axon left out/);
  const withAxon = summaryRows(answer({ axon: [31490], sholl_mode: 'sphere',
    soma: { ...answer().soma, traced: true } }));
  const again = Object.fromEntries(withAxon.map(([label, value, help]) => [label, { value, help }]));
  assert.match(again['Dendritic field'].help, /the axon left out/);
  assert.match(again['Sholl peak'].help, /spheres/);
  assert.match(again.Soma.help, /traced outline/);
});

test('no Sholl crossing and missing numbers show as a dash, not NaN', () => {
  const body = answer();
  body.summary = { ...body.summary, sholl_peak: 0, primary_diameter_um: null, mean_tortuosity: null };
  const rows = Object.fromEntries(summaryRows(body).map(([label, value]) => [label, value]));
  assert.equal(rows['Sholl peak'], '—');
  assert.equal(rows['Primary dendrite diameter'], '— µm (median)');
  assert.equal(rows['Mean tortuosity'], '—');
  for (const value of Object.values(rows)) assert.doesNotMatch(value, /NaN|undefined|null/);
});

test('the segment table lists the first rows, marks the axon, and counts the rest', () => {
  const segment = (k, axon = false) => ({
    segment_id: k, parent_segment_id: k > 1 ? 1 : 0, primary_id: 1, order: k > 1 ? 2 : 1, strahler: 1,
    start_location_id: 10 + k, end_location_id: 20 + k, end_kind: k > 1 ? 'Terminal' : 'branch',
    annotations: 3, length_um: 4.25, length_xy_um: 4, chord_um: 4, chord_xy_um: 4, tortuosity: 1,
    tortuosity_3d: 1.06, mean_diameter_um: null, start_path_um: 0, axon,
  });
  const body = answer({ segments: [segment(1), segment(2, true), ...Array.from({ length: 400 }, (_, k) => segment(k + 3))] });
  const { rows, hidden } = segmentRows(body);
  assert.equal(rows.length, SEGMENT_ROWS);
  assert.equal(hidden, 402 - SEGMENT_ROWS);
  assert.deepEqual(rows[0], ['1', '—', '1', '1', '11', '21', 'branch', '4.25', '4.00', '1.00', '—']);
  assert.equal(rows[1][6], 'Terminal · axon');
  assert.equal(segmentRows(body, { limit: 5 }).rows.length, 5);
});

test('the Morphology card takes its numbers from a summary-only answer, or none', () => {
  const numbers = morphologyNumbers(answer({ axon: [31490] }));
  assert.equal(numbers.n_segments, 27);
  assert.equal(numbers.max_strahler, 3);
  assert.equal(numbers.field_elongation, 2.66);
  assert.deepEqual(numbers.axon, [31490]);
  const none = morphologyNumbers(null);
  assert.equal(none.n_segments, null);
  assert.deepEqual(none.axon, []);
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
