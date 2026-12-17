// The Mosaic card's decisions (mosaic.js, 2.128.0; the analysis plan's C1).
// Run: node tests/js/test_mosaic.mjs

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const M = await import(pathToFileURL(path.join(jsDir, 'mosaic.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

function memory(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    map,
  };
}

test('settings: the defaults, a saved choice kept, anything else refused', () => {
  assert.deepEqual(M.readMosaicSettings(memory()), {
    from: 'loaded', window: 'somata', corners: '', binUm: '', bins: '', samples: 1000, labels: {}, sent: {},
  });
  const store = memory();
  const chosen = { from: 'label', window: 'polygon', corners: '0,0\n1,0\n1,1', binUm: '4', bins: '12',
    samples: 100, labels: { RC1: { label: 'GAC Aii', exact: true } }, sent: {} };
  assert.equal(M.writeMosaicSettings(store, chosen), true);
  assert.deepEqual(M.readMosaicSettings(store), chosen);
  const odd = memory({ [M.SETTINGS_KEY]: JSON.stringify({ from: 'all', window: 'circle', samples: 1e6,
    labels: { RC1: { label: 5 }, RC2: 'x', RPC1: { label: 'CBb', exact: 'yes' } } }) });
  const read = M.readMosaicSettings(odd);
  assert.equal(read.from, 'loaded');
  assert.equal(read.window, 'somata');
  assert.equal(read.samples, 1000);
  assert.deepEqual(read.labels, { RPC1: { label: 'CBb', exact: false } });
  assert.equal(M.readMosaicSettings(memory({ [M.SETTINGS_KEY]: '[1,2]' })).from, 'loaded');
  assert.equal(M.readMosaicSettings(memory({ [M.SETTINGS_KEY]: '{oops' })).window, 'somata');
});

test('corners: a corner per line or semicolon, x and y by comma or space; anything else said why', () => {
  assert.deepEqual(M.parseCorners('0, 0\n250 0\n(250, 250); [0,250]'), [[0, 0], [250, 0], [250, 250], [0, 250]]);
  assert.throws(() => M.parseCorners('0,0\n1,1'), /at least three corners/);
  assert.throws(() => M.parseCorners('0,0\n1,x\n2,2'), /Corner 2 \("1,x"\) is not x and y in µm/);
  assert.throws(() => M.parseCorners('0,0,0\n1,1\n2,2'), /Corner 1/);
  const many = Array.from({ length: M.MAX_CORNERS + 1 }, (_, i) => `${i},${i % 2}`).join('\n');
  assert.throws(() => M.parseCorners(many), /at most 500 corners/);
});

test('the request: the loaded cells with their axon starts, or the label search', () => {
  const base = M.readMosaicSettings(memory());
  const loaded = M.mosaicBody(base, { source: 'RC1', ids: [476, 514, 518], axonOf: (id) => (id === 514 ? [9, 10] : []) });
  assert.deepEqual(loaded, { source: 'RC1', window: 'somata', samples: 1000, cells: [476, 514, 518],
    axon: { 514: [9, 10] } });
  assert.throws(() => M.mosaicBody(base, { source: 'RC1', ids: [476, 514] }), /at least three cells; 2 cells loaded/);
  const byLabel = { ...base, from: 'label', window: 'polygon', corners: '0,0\n10,0\n10,10', binUm: '2.5', bins: '8' };
  assert.deepEqual(M.mosaicBody(byLabel, { source: 'RC1', ids: [], label: '  GAC Aii ', exact: true }), {
    source: 'RC1', window: 'polygon', samples: 1000, label: 'GAC Aii', exact: true,
    corners: [[0, 0], [10, 0], [10, 10]], bin_width_um: 2.5, num_bins: 8,
  });
  assert.throws(() => M.mosaicBody(byLabel, { source: 'RC1', label: ' ' }), /Type the label/);
  assert.throws(() => M.mosaicBody({ ...byLabel, bins: '2.5' }, { source: 'RC1', label: 'a' }), /whole number/);
  assert.throws(() => M.mosaicBody({ ...byLabel, binUm: '-1' }, { source: 'RC1', label: 'a' }), /above 0/);
  assert.throws(() => M.mosaicBody({ ...byLabel, corners: '' }, { source: 'RC1', label: 'a' }), /three corners/);
});

test('progress, numbers and the answer in words', () => {
  assert.equal(M.progressText({ status: 'queued' }), 'Waiting for the server…');
  assert.equal(M.progressText({ status: 'running', progress: { stage: 'loading cells', done: 12, total: 74 } }),
    'Loading cells: 12 of 74');
  assert.equal(M.progressText({ status: 'running', progress: { stage: 'random patterns', done: 300, total: 1000 } }),
    'Random patterns: 300 of 1000');
  assert.equal(M.progressText({ status: 'running', progress: { stage: 'measuring the mosaic', done: 0, total: 1 } }),
    'Measuring the mosaic…');
  assert.deepEqual([M.num(23.24), M.num(1140.4), M.num(0.000123456), M.num(null), M.num(Number.NaN), M.num(1.5)],
    ['23.2', '1140', '0.000123', '—', '—', '1.5']);
  const report = {
    label: 'GAC Aii', exact: true,
    summary: { cells: 38, density_per_mm2: 790.8, nnd_mean_um: 23.24, nnd_sd_um: 3.85, nnri: 6.03, nnri_p: 0.001 },
    left_out: [
      { CellID: 17527, Why: 'no soma here: its largest annotation is 1.8 µm across' },
      { CellID: 22634, Why: 'no soma here: its largest annotation is 3.1 µm across' },
      { CellID: 9, Why: 'its soma is outside the window' },
    ],
    missing: [{ CellID: 5, Why: 'Viking query failed' }],
    skipped_types: 8,
  };
  assert.equal(M.summaryText(report, 'RC1'), '38 cells labeled "GAC Aii" exactly in RC1: 790.8 per mm², nearest '
    + 'neighbor 23.2 ± 3.85 µm, regularity index 6.03 (more regular than random).');
  assert.deepEqual(M.leftOutLines(report, 'RC1'), [
    '2 cells left out, no soma in the volume (its largest annotation under 5 µm across): c17527, c22634',
    '1 cell left out, its soma is outside the window: c9',
    'c5 (RC1) could not be read: Viking query failed',
    '8 structures of another type than Cell matched the label and were left out.',
  ]);
  assert.match(M.summaryText({ summary: { ...report.summary, nnri_p: 0.4 } }, 'RC1'), /38 cells loaded in RC1.*not more regular/);
  assert.deepEqual(M.FILES.map(([name]) => name), ['cells.csv', 'profile.csv', 'xlsx', 'map.svg', 'profile.svg']);
});

test('Advanced Find\'s Send to Mosaic: the cells kept per volume, and the card set to them', () => {
  const store = memory();
  const kept = M.sendToMosaic(store, 'Inferior', [5, 6, 6, 7, -1, 2.5], 'near c1178');
  assert.equal(kept.from, 'sent');
  const read = M.readMosaicSettings(store);
  assert.deepEqual(read.sent, { Inferior: { ids: [5, 6, 7], note: 'near c1178' } });
  assert.equal(read.from, 'sent');
  M.sendToMosaic(store, 'RC1', Array.from({ length: 600 }, (_, i) => i + 1));
  const both = M.readMosaicSettings(store);
  assert.equal(both.sent.RC1.ids.length, M.MAX_SENT);
  assert.deepEqual(both.sent.Inferior.ids, [5, 6, 7], 'another volume\'s list stays');
  assert.deepEqual(M.mosaicBody(both, { source: 'RC1', ids: both.sent.RC1.ids.slice(0, 3) }).cells, [1, 2, 3]);
  assert.throws(() => M.mosaicBody(both, { source: 'RC1', ids: [1] }), /1 cell sent/);
  const odd = memory({ [M.SETTINGS_KEY]: JSON.stringify({ sent: { RC1: { ids: ['x', 0] }, RC2: 'y' } }) });
  assert.deepEqual(M.readMosaicSettings(odd).sent, {});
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
