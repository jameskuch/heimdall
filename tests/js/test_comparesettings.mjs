// Render compare's settings kept between visits (static/js/comparesettings.js): what a
// layer keeps, how a kept copy is made safe on the way back in, and the store, one entry
// per signed-in user.  Run with
//
//     node tests/js/test_comparesettings.mjs
//
// One line per case; exits non-zero if any failed.  Dependency free, no DOM.
// (compare.js puts them back against a fake page: test_compare.mjs, "settings: ...".)

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const cs = await load('comparesettings.js');
const co = await load('compareoptions.js');
const ro = await load('renderoptions.js');

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

/** A Storage-like object (localStorage's getItem / setItem); `refuse` makes setItem throw. */
function memoryStore({ refuse = false } = {}) {
  const items = new Map();
  return {
    items,
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => {
      if (refuse) throw new Error('QuotaExceededError');
      items.set(key, String(value));
    },
  };
}

/** A layer config as compare.js makes one: Voxel remesh at its defaults, slot 0. */
const voxel = () => ({
  tech: 'voxel2',
  options: co.paneOptions(ro.presetOptions(co.presetById('voxel2'))),
  seededPixel: null, pixelChosen: false,
  color: '#ffd400', opacity: 1, visible: true, surface: true, wire: false,
  error: false, annotations: false, a: 0, b: 1, scale: null, registration: null,
});

/** Settings with one pane per layer list given. */
const kept = (panes, extra = {}) => ({
  v: cs.SETTINGS_VERSION,
  panes: panes.map((layers) => ({ layers, editing: 0, shift: false, zRange: null })),
  sync: true, focus: 0, errorScale: null, shift: null,
  ...extra,
});

test('a layer keeps what was set, nothing it built, and comes back the same', () => {
  const config = {
    ...voxel(), color: '#56b4e9', opacity: 0.45, wire: true, error: true, annotations: true,
    registration: { live: true, corrections: 'off' }, pixelChosen: true,
    // What a layer holds at run time is not part of its config, but a stray key must not travel either.
    mesh: { n_faces: 3 },
  };
  const out = cs.keptLayer(config);
  assert.deepEqual(Object.keys(out).sort(), ['a', 'aLayer', 'annotations', 'b', 'bLayer', 'cell', 'color', 'error', 'opacity', 'options',
    'over', 'pixelChosen', 'registration', 'scale', 'seededPixel', 'surface', 'tech', 'visible', 'wire']);
  assert.equal(out.cell, null, 'the compared cell');
  assert.equal(cs.restoredLayer({ ...out, cell: 'NeitzInferiorMonkey/1178' }).cell, 'NeitzInferiorMonkey/1178',
    'a layer on another loaded cell (2.89.0) keeps which');
  assert.equal(cs.restoredLayer({ ...out, cell: 42 }).cell, null);
  assert.notEqual(out.options, config.options, 'a copy of the options');
  const back = cs.restoredLayer(JSON.parse(JSON.stringify(out)), 1);
  for (const key of ['color', 'opacity', 'visible', 'surface', 'wire', 'error', 'annotations', 'pixelChosen']) {
    assert.deepEqual(back[key], config[key], key);
  }
  assert.deepEqual(back.registration, { live: true, corrections: 'off' });
  assert.deepEqual(back.options, config.options, 'every option');
});

test('a Difference of two layers of one pane keeps its layers and threshold (2.173.0)', () => {
  const diff = { ...voxel(), tech: 'diff', a: 0, aLayer: 1, b: 0, bLayer: 0, scale: null, over: 0.02 };
  const back = cs.restoredSettings(JSON.parse(JSON.stringify(kept([[voxel(), voxel()], [diff]]))));
  const layer = back.panes[1].layers[0];
  assert.deepEqual([layer.a, layer.aLayer, layer.b, layer.bLayer, layer.over], [0, 1, 0, 0, 0.02]);
  const bad = cs.restoredSettings(JSON.parse(JSON.stringify(kept([[voxel()], [{ ...diff, aLayer: 7, over: -1 }]]))));
  assert.deepEqual([bad.panes[1].layers[0].aLayer, bad.panes[1].layers[0].over], [0, null]);
});

test('kept settings round-trip through JSON', () => {
  const second = { ...voxel(), color: '#cc79a7', opacity: 0.3, annotations: true };
  const diff = { ...voxel(), tech: 'diff', a: 0, b: 2, scale: 0.4 };
  const raw = kept([[voxel(), second], [diff], [voxel()]], {
    sync: false, focus: 2, errorScale: 0.75, errorThreshold: 0.06,
    errorDisplay: { colors: 'size', agree: 0.3, solidAt: 0.75, ghost: 0, tolerance: 'off', rims: false, rimSize: 5 },
    shift: { display: { shiftPair: 'correction', shiftArrows: false } },
  });
  raw.panes[0].editing = 1;
  raw.panes[0].shift = true;
  raw.panes[0].spots = true;
  raw.panes[2].bySection = true;
  raw.panes[1].displayOpen = true;
  raw.panes[2].zRange = { min: 3, max: 8.5 };
  const back = cs.restoredSettings(JSON.parse(JSON.stringify(raw)));
  assert.equal(back.panes.length, 3);
  assert.equal(back.panes[0].layers.length, 2);
  assert.equal(back.panes[0].editing, 1);
  assert.equal(back.panes[0].shift, true);
  assert.deepEqual(back.panes.map((p) => p.spots), [true, false, false], 'the Worst spots list (2.73.0)');
  assert.deepEqual(back.panes.map((p) => p.bySection), [false, false, true], 'the By section strip (2.74.0)');
  assert.deepEqual(back.panes.map((p) => p.displayOpen), [false, true, false], 'the Display panel (2.81.0)');
  assert.deepEqual({ ...back.errorDisplay },
    { ...cs.ERROR_DISPLAY, colors: 'size', agree: 0.3, solidAt: 0.75, ghost: 0, tolerance: 'off', rims: false, rimSize: 5 });
  assert.deepEqual(back.panes[2].zRange, { min: 3, max: 8.5 });
  assert.equal(back.panes[0].layers[1].opacity, 0.3);
  assert.equal(back.panes[0].layers[1].annotations, true);
  assert.equal(back.panes[1].layers[0].tech, 'diff');
  assert.deepEqual([back.panes[1].layers[0].a, back.panes[1].layers[0].b, back.panes[1].layers[0].scale], [0, 2, 0.4]);
  assert.deepEqual([back.panes[1].layers[0].aLayer, back.panes[1].layers[0].bLayer, back.panes[1].layers[0].over], [0, 0, null],
    'a Difference kept without its layers measures each pane\'s first');
  assert.equal(back.sync, false);
  assert.equal(back.focus, 2);
  assert.equal(back.errorScale, 0.75);
  assert.equal(back.errorThreshold, 0.06, 'the error map\'s Hide within (2.72.0)');
  assert.equal(back.shift.display.shiftArrows, false);
  assert.equal(back.shift.display.showShift, true, 'the strip draws the arrows it is set for');
});

test('the Display settings (2.81.0) come back made safe: the defaults for what is not one, each number in range and on its step', () => {
  const plain = (look) => ({ ...look });
  assert.deepEqual(plain(cs.normalizeErrorDisplay(undefined)), { ...cs.ERROR_DISPLAY });
  assert.deepEqual({ ...cs.ERROR_DISPLAY }, {
    colors: 'side', agree: 0.125, solidAt: 0.5, ghost: 0.04, tolerance: 'auto', rims: true, rimSize: 3,
    rimStyle: 'dots', rimStroke: 0, rimStrokeColor: '#000000', rimPaint: 'error', rimColor: '#ffffff',
    smallColor: '#3b73eb', agreeColor: '#d9dee6', bigColor: '#db3838', opacity: 1, fill: 'solid', lighting: 'lit',
    ribbon: false, ribbonWidth: 5, ribbonStat: 'mean', quiet: false, whiskers: false, whiskerGain: 5,
    measure: 'um', spans: 'mark', spanColor: '#3fae7a',
  });
  assert.deepEqual(plain(cs.normalizeErrorDisplay({
    colors: 'rainbow', agree: 7, solidAt: 0, ghost: -1, tolerance: 'yes', rims: 'no', rimSize: 2.6,
    rimStyle: 'zigzag', rimStroke: 9, rimStrokeColor: 'black', rimPaint: 'plaid', rimColor: '#12345',
  })), {
    ...cs.ERROR_DISPLAY, agree: 1, solidAt: 0.05, ghost: 0, rimSize: 3, rimStroke: 4,
  });
  assert.deepEqual(plain(cs.normalizeErrorDisplay({ agree: '0.3', solidAt: Number.NaN, ghost: 0.0123, rimSize: 40 })),
    { ...cs.ERROR_DISPLAY, ghost: 0.01, rimSize: 10 });
  assert.deepEqual(plain(cs.normalizeErrorDisplay({ rimStyle: 'line', rimPaint: 'fixed', rimColor: '#FFAA00', rimStroke: 1.3 })),
    { ...cs.ERROR_DISPLAY, rimStyle: 'line', rimPaint: 'fixed', rimColor: '#ffaa00', rimStroke: 1.5 });
  // Kept to its step, not to the float a slider makes: 0.07 of 100 steps is 0.07.
  assert.equal(cs.displayNumber('agree', 0.07 * 100 / 100), 0.07);
  assert.equal(cs.displayNumber('solidAt', 0.333), 0.33);
  // An older copy, kept before the panel, comes back with the look as it was.
  const old = cs.restoredSettings(JSON.parse(JSON.stringify(kept([[voxel()], [voxel()]]))));
  assert.deepEqual({ ...old.errorDisplay }, { ...cs.ERROR_DISPLAY });
  assert.deepEqual(old.panes.map((p) => p.displayOpen), [false, false]);
  assert.deepEqual(old.panes.map((p) => p.legendStage), ['brief', 'brief'], 'older settings open brief (2.82.0)');
});

test('nothing usable is nothing to put back: null, junk, another version, no pane with a layer', () => {
  for (const raw of [null, undefined, 'text', 7, [], {}, { v: 99, panes: [[]] },
    kept([]), kept([[]]), kept([['junk', 3]]), { ...kept([[voxel()]]), panes: 'no' }]) {
    assert.equal(cs.restoredSettings(raw), null, JSON.stringify(raw));
  }
});

test('a knob out of range comes back clamped, and a retired technique as Voxel remesh', () => {
  const layer = { ...voxel(), options: { ...voxel().options, smooth_iterations: 999, reduce_fraction: -4 } };
  const back = cs.restoredLayer(layer, 0);
  assert.equal(back.options.smooth_iterations, 10, 'the clamp every layer goes through');
  assert.ok(back.options.reduce_fraction >= 0);
  const retired = cs.restoredLayer({ ...voxel(), options: { method: 'cylinder', pathway: 'convolution' } }, 0);
  assert.equal(ro.matchPreset(retired.options)?.id, 'voxel2');
  // Unknown keys (another version's) are dropped; the view fields are pinned.
  const stray = cs.restoredLayer({ ...voxel(), options: { ...voxel().options, gone_knob: 5, color_by_strata: true } }, 0);
  assert.equal('gone_knob' in stray.options, false);
  assert.equal(stray.options.color_by_strata, false);
  // No options at all: the defaults.
  assert.deepEqual(cs.restoredLayer({}, 0).options, co.paneOptions({}));
});

test('a layer\'s every value is made safe, with a slot\'s own color and opacity where it has none', () => {
  const back = cs.restoredLayer({
    color: 'red', opacity: 'x', visible: 'yes', surface: null, wire: 1, error: 'true', annotations: {},
    a: -1, b: 9, scale: -2, seededPixel: 'big', pixelChosen: 'no', registration: 'neighbor.1',
  }, 2);
  assert.equal(back.color, '#cc79a7', 'slot 3\'s palette color');
  assert.equal(back.opacity, 1, 'clampOpacity\'s answer to junk');
  assert.deepEqual([back.visible, back.surface, back.wire, back.error, back.annotations], [true, true, false, false, false]);
  assert.deepEqual([back.a, back.b, back.scale, back.seededPixel, back.pixelChosen, back.registration],
    [0, 1, null, null, false, null]);
  assert.equal(cs.restoredLayer({}, 1).opacity, 0.45, 'a later slot starts translucent');
  assert.equal(cs.restoredLayer({ opacity: 0 }, 0).opacity, 0.05, 'clamped to the least');
  assert.equal(cs.restoredLayer({ color: '#ABCDEF' }, 0).color, '#abcdef');
});

test('a Difference is a pane\'s only layer: nothing after it, and none after a technique layer', () => {
  const diff = { ...voxel(), tech: 'diff', error: true, annotations: true, registration: { live: true, corrections: 'off' } };
  const back = cs.restoredSettings(kept([[diff, voxel()], [voxel(), diff, voxel()]]));
  assert.equal(back.panes[0].layers.length, 1);
  assert.equal(back.panes[0].layers[0].tech, 'diff');
  assert.equal(back.panes[0].layers[0].error, false, 'a Difference is not measured against the annotations');
  assert.equal(back.panes[0].layers[0].annotations, false, 'and draws none');
  assert.equal(back.panes[0].layers[0].registration, null);
  assert.deepEqual(back.panes[1].layers.map((l) => l.tech), ['custom', 'custom'], 'the Difference dropped');
});

test('at most six panes and four layers each; editing and focus stay inside them', () => {
  const back = cs.restoredSettings(kept(Array.from({ length: 9 }, () => Array.from({ length: 7 }, voxel)), { focus: 8 }));
  assert.equal(back.panes.length, 6);
  assert.ok(back.panes.every((p) => p.layers.length === 4));
  assert.equal(back.focus, 0, 'a pane that is not there');
  const one = kept([[voxel(), voxel()]]);
  one.panes[0].editing = 5;
  assert.equal(cs.restoredSettings(one).panes[0].editing, 0);
  one.panes[0].editing = 1;
  assert.equal(cs.restoredSettings(one).panes[0].editing, 1);
});

test('a Z range is put in order, junk is none, and so is a shift strip that was not the person\'s', () => {
  const raw = kept([[voxel()], [voxel()], [voxel()]]);
  raw.panes[0].zRange = { min: 9, max: 2 };
  raw.panes[1].zRange = { min: 'a', max: null };
  raw.panes[2].zRange = 'all';
  const back = cs.restoredSettings(raw);
  assert.deepEqual(back.panes[0].zRange, { min: 2, max: 9 });
  assert.equal(back.panes[1].zRange, null);
  assert.equal(back.panes[2].zRange, null);
  assert.equal(back.shift, null);
  assert.equal(cs.restoredSettings({ ...raw, shift: { display: 'x' } }).shift, null);
  assert.equal(cs.restoredSettings({ ...raw, sync: 'no', errorScale: 0 }).sync, true);
  assert.equal(cs.restoredSettings({ ...raw, errorScale: 0 }).errorScale, null);
  // No threshold kept, or one that is not a positive number: nothing hidden.
  for (const bad of [undefined, 0, -1, '0.1', NaN, null]) {
    assert.equal(cs.restoredSettings({ ...raw, errorThreshold: bad }).errorThreshold, 0, String(bad));
  }
});

test('the store keeps one entry per signed-in user, under one name the Settings tab lists', () => {
  const store = memoryStore();
  assert.equal(cs.readSettings(store, 'ann'), null, 'nothing kept yet');
  assert.equal(cs.writeSettings(store, 'ann', { v: 1, who: 'ann' }), true);
  assert.equal(cs.writeSettings(store, 'bo', { v: 1, who: 'bo' }), true);
  assert.equal(cs.writeSettings(store, null, { v: 1, who: 'local' }), true);
  assert.deepEqual([...store.items.keys()], [cs.SETTINGS_KEY]);
  assert.equal(cs.SETTINGS_KEY, 'sbfsem:compare-settings');
  assert.equal(cs.readSettings(store, 'ann').who, 'ann');
  assert.equal(cs.readSettings(store, 'bo').who, 'bo');
  assert.equal(cs.readSettings(store, undefined).who, 'local', 'nobody signed in: one entry of its own');
  assert.equal(cs.readSettings(store, 'cy'), null, 'another user starts from the defaults');
  // The most recently kept last; past MAX_USERS the one kept longest ago goes.
  cs.writeSettings(store, 'ann', { v: 1, who: 'ann again' });
  assert.deepEqual(Object.keys(JSON.parse(store.getItem(cs.SETTINGS_KEY))), ['bo', '', 'ann']);
  for (let i = 0; i < cs.MAX_USERS; i += 1) cs.writeSettings(store, `u${i}`, { v: 1 });
  const names = Object.keys(JSON.parse(store.getItem(cs.SETTINGS_KEY)));
  assert.equal(names.length, cs.MAX_USERS);
  assert.ok(!names.includes('ann') && names.includes(`u${cs.MAX_USERS - 1}`));
});

test('a store that is unreadable or refuses is no settings, and says so', () => {
  const store = memoryStore();
  store.items.set(cs.SETTINGS_KEY, '{not json');
  assert.equal(cs.readSettings(store, 'ann'), null);
  assert.equal(cs.writeSettings(store, 'ann', { v: 1 }), true, 'a broken entry is written over');
  store.items.set(cs.SETTINGS_KEY, '[1, 2]');
  assert.equal(cs.readSettings(store, 'ann'), null);
  assert.equal(cs.writeSettings(memoryStore({ refuse: true }), 'ann', { v: 1 }), false);
  assert.equal(cs.readSettings(null, 'ann'), null, 'no store at all');
});

// -- run -------------------------------------------------------------------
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
