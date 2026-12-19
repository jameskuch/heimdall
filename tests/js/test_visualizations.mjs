// Visualizations (static/js/visualizations.js): a cell's whole look under a name --
// the built-in ones, what saving a cell keeps, what applying sets, telling which one a
// cell shows, the browser's store, and the file a look is shared in.  Run with
//
//     node tests/js/test_visualizations.mjs
//
// One line per case; exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const V = await load('visualizations.js');
const { DEFAULT_DISPLAY, FIRST_LOAD_OPACITY, firstLoadDisplay, normalizeDisplay } = await load('state.js');
const { DEFAULT_RENDER, normalizeRender, RENDER_FIELDS } = await load('renderoptions.js');

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

/** A stand-in for localStorage. */
class Store {
  constructor() { this.items = new Map(); }
  getItem(k) { return this.items.has(k) ? this.items.get(k) : null; }
  setItem(k, v) { this.items.set(k, String(v)); }
}

const cell = (over = {}) => ({
  key: 'NeitzInferiorMonkey/1178', id: 1178, source: 'NeitzInferiorMonkey', color: '#2f6fed',
  render: normalizeRender({}), display: normalizeDisplay({}), opacity: 0.92, ...over,
});

test('the built-in list: the lab\'s and the emphasis looks, ids unique, every one complete when normalized', () => {
  const ids = V.BUILT_IN.map((v) => v.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('crystal-skeleton-rings') && ids.includes('becca-skeleton-check'));
  assert.ok(ids.filter((id) => id.startsWith('jk-')).length >= 3, 'James\'s');
  assert.ok(ids.includes('emphasis-skeleton') && ids.includes('emphasis-annotations') && ids.includes('emphasis-corrections'));
  for (const vis of V.BUILT_IN) {
    const n = V.normalizeVisualization(vis);
    assert.ok(n, vis.id);
    assert.deepEqual(Object.keys(n.render).sort(), Object.keys(DEFAULT_RENDER).sort(), `${vis.id}: every render option`);
    for (const key of Object.keys(DEFAULT_DISPLAY)) {
      if (V.CELL_ONLY_DISPLAY.includes(key)) assert.ok(!(key in n.display), `${vis.id}: no ${key}`);
      else assert.ok(key in n.display, `${vis.id}: ${key}`);
    }
    assert.ok(vis.note.length > 20, `${vis.id} says what it is`);
    // Every key a built-in names is a real one: a typo would be a setting that does nothing.
    const renderKeys = new Set(RENDER_FIELDS.map((f) => f.key));
    for (const key of Object.keys(vis.render)) assert.ok(renderKeys.has(key), `${vis.id}: render key ${key}`);
    for (const key of Object.keys(vis.display)) assert.ok(key in DEFAULT_DISPLAY, `${vis.id}: display key ${key}`);
  }
  // Since 2.9.0 nothing moves annotations by default: no built-in look turns Smooth discs or outlines on.
  for (const vis of V.BUILT_IN) {
    assert.ok(!vis.render.curve_avg_discs && !vis.render.curve_avg_paths, `${vis.id} moves no annotation`);
  }
});

test('a cell\'s look is saved whole, without its Z range, color, registration or moves', () => {
  const record = cell({
    display: normalizeDisplay({ showSkeleton: true, skeletonWidth: 0.2, zMin: 3, zMax: 9, material: 'Clay' }),
    render: normalizeRender({ method: 'closedcurve', pixel_size_um: 0.1 }), opacity: 0.4,
    registration: true, corrections: 'curvefit', manualMoves: { 'curvefit.1': { 1: { dx: 1, dy: 0, dz: 0 } } },
  });
  const vis = V.fromCell(record, '  My look ');
  assert.equal(vis.name, 'My look');
  assert.equal(vis.render.method, 'closedcurve');
  assert.equal(vis.render.pixel_size_um, 0.1);
  assert.equal(vis.display.skeletonWidth, 0.2);
  assert.equal(vis.display.material, 'Clay');
  assert.equal(vis.opacity, 0.4);
  assert.ok(!('zMin' in vis.display) && !('zMax' in vis.display));
  assert.deepEqual(Object.keys(vis).sort(), ['by', 'display', 'id', 'name', 'note', 'opacity', 'render']);
});

test('applying sets the whole look: what it leaves out is the default, the cell keeps its Z range', () => {
  const record = cell({ display: normalizeDisplay({ showWireframe: true, showSynapses: true, zMin: 2, zMax: 5 }) });
  const crystal = V.BUILT_IN.find((v) => v.id === 'crystal-skeleton-rings');
  const look = V.applied(crystal, record);
  assert.equal(look.display.showSurface, false);
  assert.equal(look.display.showSkeleton, true);
  assert.equal(look.display.discColor, '#edec4f');
  assert.equal(look.display.showWireframe, false, 'not what the cell had: the default');
  assert.equal(look.display.showSynapses, false);
  assert.equal(look.display.zMin, 2);
  assert.equal(look.display.zMax, 5);
  assert.equal(look.render.method, 'hybrid');
  assert.equal(look.opacity, 0.92);
  // Coloring by depth needs the volume's boundary markers.
  const glass = V.BUILT_IN.find((v) => v.id === 'jk-hybrid-glass-depth');
  assert.equal(V.applied(glass, record).render.color_by_strata, true);
  assert.equal(V.applied(glass, record, { hasBoundary: () => false }).render.color_by_strata, false);
});

test('which visualization a cell shows: exactly, by name; a changed knob is a custom look', () => {
  const list = [...V.BUILT_IN];
  // A cell loaded for the first time (2.103.0): opaque, its annotations on in the opposite hue.
  const fresh = cell({ display: normalizeDisplay(firstLoadDisplay(undefined)), opacity: FIRST_LOAD_OPACITY });
  assert.equal(V.matching(fresh, list)?.id, 'default', 'a new cell has the app\'s defaults');
  assert.equal(V.matching(cell(), list), null, 'the defaults before 2.103.0 (0.92, no annotations) are a look of their own');
  const crystal = V.BUILT_IN.find((v) => v.id === 'crystal-skeleton-rings');
  const look = V.applied(crystal, fresh);
  const shown = cell({ ...look, display: normalizeDisplay(look.display) });
  assert.equal(V.matching(shown, list)?.id, 'crystal-skeleton-rings');
  shown.display = normalizeDisplay({ ...shown.display, discOpacity: 0.5 });
  assert.equal(V.matching(shown, list), null);
  // Its own Z range does not make a look custom.
  const cut = cell({ display: normalizeDisplay({ ...firstLoadDisplay(undefined), zMin: 1, zMax: 2 }), opacity: 1 });
  assert.equal(V.matching(cut, list)?.id, 'default');
});

test('saved in the browser: replaced by name, deleted, made safe, ids apart from the built-in ones', () => {
  const store = new Store();
  assert.deepEqual(V.loadSaved(store), []);
  let list = V.withSaved([], V.fromCell(cell({ opacity: 0.5 }), 'Mine'));
  list = V.withSaved(list, V.fromCell(cell({ opacity: 0.3 }), 'Other'));
  list = V.withSaved(list, V.fromCell(cell({ opacity: 0.2 }), 'mine'));
  assert.deepEqual(list.map((v) => [v.name, v.opacity]), [['Other', 0.3], ['mine', 0.2]]);
  assert.ok(list.every((v) => v.id.startsWith('mine-')));
  assert.ok(V.storeSaved(list, store));
  const back = V.loadSaved(store);
  assert.deepEqual(back.map((v) => v.name), ['Other', 'mine']);
  assert.deepEqual(V.withoutSaved(back, [back[0].id]).map((v) => v.name), ['mine']);
  // A saved one named like a built-in keeps its own id.
  const clash = V.normalizeSaved([{ name: 'App default', opacity: 1 }]);
  assert.ok(clash[0].id !== 'default' && clash[0].id.startsWith('mine-'));
  // Garbage: dropped, never thrown.
  store.setItem(V.STORE_KEY, '{nope');
  assert.deepEqual(V.loadSaved(store), []);
  assert.deepEqual(V.normalizeSaved([null, 3, { name: '' }, { name: 'ok', opacity: 7 }]).map((v) => [v.name, v.opacity]),
    [['ok', 1]]);
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.deepEqual(V.loadSaved(blocked), []);
  assert.equal(V.storeSaved(list, blocked), false);
});

test('a file to share: only what differs from the defaults, read back the same; other files refused', () => {
  const list = [V.BUILT_IN.find((v) => v.id === 'crystal-skeleton-rings'), V.fromCell(cell({ opacity: 0.4 }), 'Plain 0.4')];
  const text = V.toFile(list, new Date('2026-10-19T12:00:00Z'));
  const doc = JSON.parse(text);
  assert.equal(doc.kind, V.FILE_KIND);
  assert.equal(doc.version, 3);
  assert.equal(doc.saved_at, '2026-10-19T12:00:00.000Z');
  assert.deepEqual(doc.visualizations[0].display, {
    showSurface: false, showSkeleton: true, showDiscs: true, discColor: '#edec4f', discOpacity: 1,
    discStroke: 0.1, discThrough: true,
  }, 'only the keys that differ (width 0 is the default; stroke 0.1 and Through were until version 2)');
  // Tube depth is named even at the default (version 3), so the look does not move when the default does.
  assert.deepEqual(doc.visualizations[1].render, { tube_depth_um: 0.25 });
  const { items, skipped } = V.fromFile(text);
  assert.equal(skipped, 0);
  assert.equal(items.length, 2);
  for (const [i, vis] of items.entries()) {
    const original = V.normalizeVisualization(list[i]);
    assert.equal(V.lookSignature(vis), V.lookSignature(original), `${vis.name} reads back the same look`);
  }
  // One look alone, or a plain list, is read too.
  assert.equal(V.fromFile(JSON.stringify({ name: 'One', display: { showSkeleton: true } })).items.length, 1);
  assert.equal(V.fromFile(JSON.stringify([{ name: 'A', render: {} }, { bad: 1 }])).skipped, 1);
  assert.throws(() => V.fromFile('not json'), /not JSON/);
  assert.throws(() => V.fromFile('{"kind":"other"}'), /names no visualization/);
  assert.throws(() => V.fromFile(JSON.stringify({ kind: V.FILE_KIND, version: 9, visualizations: [] })), /newer/);
  assert.throws(() => V.fromFile(JSON.stringify({ kind: V.FILE_KIND, version: 1, visualizations: [{}] })), /holds no/);
  assert.equal(V.fileName(list), '2-visualizations.sbfsem-vis.json');
  assert.equal(V.fileName([list[1]]), 'plain-0-4.sbfsem-vis.json');
  // A render knob out of range in a file is clamped, never sent to the server as it is.
  const wild = V.fromFile(JSON.stringify({ name: 'Wild', render: { voxel2_faces: -5 } })).items[0];
  assert.ok(wild.render.voxel2_faces >= 0);
});

test('a file of version 1 keeps its annotations: 0.1 um and through the surface, the defaults it was written against', () => {
  const v1 = JSON.stringify({
    kind: V.FILE_KIND, version: 1, visualizations: [
      { name: 'Rings', display: { showDiscs: true, discColor: '#edec4f' } },
      { name: 'Own', display: { showDiscs: true, discStroke: 0.3, discThrough: false } },
    ],
  });
  const [rings, own] = V.fromFile(v1).items;
  assert.equal(rings.display.discStroke, 0.1);
  assert.equal(rings.display.discThrough, true);
  assert.equal(own.display.discStroke, 0.3, 'what the file names is kept');
  assert.equal(own.display.discThrough, false);
  // A look alone (no version) was written before version 2 too.
  const alone = V.fromFile(JSON.stringify({ name: 'One', display: { showDiscs: true } })).items[0];
  assert.equal(alone.display.discStroke, 0.1);
  assert.equal(alone.display.discThrough, true);
  // Version 2 leaves them to today's defaults.
  const v2 = JSON.stringify({ kind: V.FILE_KIND, version: 2, visualizations: [{ name: 'New', display: { showDiscs: true } }] });
  const fresh = V.fromFile(v2).items[0];
  assert.equal(fresh.display.discStroke, DEFAULT_DISPLAY.discStroke);
  assert.equal(fresh.display.discThrough, false);
});

test('a file from before version 3 opens with Tube depth 0, the default it was written against; one from now on names its own', () => {
  const old = (version) => JSON.stringify({
    kind: V.FILE_KIND, version, visualizations: [
      { name: 'Plain', render: {} },
      { name: 'No render', display: { showSkeleton: true } },
      { name: 'Deep', render: { tube_depth_um: 0.8 } },
    ],
  });
  for (const version of [1, 2]) {
    const [plain, none, deep] = V.fromFile(old(version)).items;
    assert.equal(plain.render.tube_depth_um, 0, `version ${version}: a render naming no Tube depth meant 0`);
    assert.equal(none.render.tube_depth_um, 0, `version ${version}: so did a look with no render`);
    assert.equal(deep.render.tube_depth_um, 0.8, `version ${version}: what the file names is kept`);
  }
  // A look alone or a plain list carries no version: it was written before version 3 too.
  assert.equal(V.fromFile(JSON.stringify({ name: 'One', render: {} })).items[0].render.tube_depth_um, 0);
  assert.equal(V.fromFile(JSON.stringify([{ name: 'A', render: {} }])).items[0].render.tube_depth_um, 0);
  // Version 3 leaves it to today's default when it names none, and names it when it saves.
  const v3 = JSON.stringify({ kind: V.FILE_KIND, version: 3, visualizations: [{ name: 'New', render: {} }] });
  assert.equal(V.fromFile(v3).items[0].render.tube_depth_um, 0.25);
  // One saved at 2.197.0's 0.33 keeps it now the default is 0.25.
  for (const depth of [0, 0.25, 0.33, 1.2]) {
    const mine = V.normalizeVisualization({ name: 'Mine', render: { tube_depth_um: depth } });
    const doc = JSON.parse(V.toFile([mine]));
    assert.equal(doc.visualizations[0].render.tube_depth_um, depth, 'the file names its own Tube depth');
    assert.equal(V.fromFile(V.toFile([mine])).items[0].render.tube_depth_um, depth, 'and reads it back');
  }
});

test('Golgi: MATLAB\'s golgi.m as a look -- the surface alone, solid and unlit, and the view it is seen in', () => {
  const golgi = V.BUILT_IN.find((v) => v.id === 'golgi');
  assert.ok(golgi);
  const n = V.normalizeVisualization(golgi);
  assert.equal(n.display.material, 'Unlit');
  assert.equal(n.display.showSurface, true);
  assert.ok(!n.display.showDiscs && !n.display.showSkeleton && !n.display.showWireframe && !n.display.showSynapses);
  assert.equal(n.opacity, 1);
  assert.deepEqual(n.scene, { invert: true, two_d: true }, 'a light background, straight down Z');
  // The cell keeps its own color: a look never carries one.
  assert.ok(!('color' in n) && !('color' in n.display));
});

test('a look\'s scene: only Display\'s Light background and 2D, as booleans; none is none', () => {
  assert.equal(V.normalizeScene(null), null);
  assert.equal(V.normalizeScene({}), null);
  assert.equal(V.normalizeScene({ flip_z: true, invert: 'yes' }), null, 'nothing else, and no strings');
  assert.deepEqual(V.normalizeScene({ invert: false, two_d: true, extra: 1 }), { invert: false, two_d: true });
  assert.ok(!('scene' in V.normalizeVisualization({ name: 'Plain' })), 'a look without one has none');
  assert.ok(!('scene' in V.fromCell(cell(), 'Mine')), 'saving a cell keeps no scene: the cell has none');
});

test('a scene travels in a file, and is not part of telling which look a cell shows', () => {
  const golgi = V.BUILT_IN.find((v) => v.id === 'golgi');
  const back = V.fromFile(V.toFile([golgi])).items[0];
  assert.deepEqual(back.scene, { invert: true, two_d: true });
  const record = cell();
  const look = V.applied(golgi, record);
  assert.ok(!('scene' in look), 'applying sets the cell; the app sets the page\'s view');
  const shown = { ...record, ...look };
  assert.equal(V.matching(shown, V.BUILT_IN)?.id, 'golgi');
  const { scene, ...cellOnly } = golgi;
  assert.ok(scene);
  assert.equal(V.lookSignature(V.applied(cellOnly, record)), V.lookSignature(look));
});

test('a look\'s placement (2.89.0): kept when the volume is placed, read and checked, travels in a file and the store, and is not part of matching', () => {
  const placed = { t: [10, 0, 0], r: [0, 0, 30], s: [1, 1, 1.4], anchor: [5, 5, 0], method: 'typed', note: '' };
  assert.ok(!('placement' in V.fromCell(cell(), 'Mine')), 'no placement given: none kept');
  const own = { t: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1], anchor: [9, 9, 9] };
  assert.ok(!('placement' in V.fromCell(cell(), 'Mine', { placement: own })), 'its own frame is none');
  const mine = V.fromCell(cell(), 'Mine', { placement: placed });
  assert.deepEqual(mine.placement, placed);
  assert.deepEqual(V.fromFile(V.toFile([mine])).items[0].placement, placed, 'through a file');
  const store = new Store();
  assert.ok(V.storeSaved([mine], store));
  assert.deepEqual(V.loadSaved(store)[0].placement, placed, 'through the browser');
  assert.equal(V.lookPlacement({ t: [1, 2] }), null, 'one that does not read is none');
  assert.equal(V.lookPlacement({ ...placed, s: [0, 1, 1] }), null, 'nor one scaled to nothing');
  assert.equal(V.lookPlacement(null), null);
  assert.ok(!('placement' in V.normalizeVisualization({ name: 'Odd', placement: 'far' })));
  // Applying sets the cell; the app places the volume.  Matching is about the cell.
  const record = cell();
  const look = V.applied(mine, record);
  assert.ok(!('placement' in look));
  assert.equal(V.lookSignature(look), V.lookSignature(V.applied(V.fromCell(cell(), 'Mine'), record)));
});

test('every material a built-in look names is a built-in finish (materials.js)', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(path.join(jsDir, 'materials.js'), 'utf8');
  const presets = source.match(/export const PRESETS = \{\n([\s\S]*?)\n\};/)[1];
  const names = new Set([...presets.matchAll(/^ {2}(\w+): \{/gm)].map((m) => m[1]));
  assert.ok(names.has('Standard') && names.has('Unlit'), [...names].join(' '));
  assert.match(presets, /Unlit: \{[\s\S]*?unlit: true,/);
  for (const vis of V.BUILT_IN) {
    if (vis.display.material) assert.ok(names.has(vis.display.material), `${vis.id}: ${vis.display.material}`);
  }
});

// -- applying a look to more cells (2.167.0): the user's four choices and the override question --
const KEYS = ['V/1', 'V/2', 'V/3', 'V/4'];
const byId = (choices) => Object.fromEntries(choices.map((c) => [c.id, c]));

test('one cell loaded: no choice to apply to more cells', () => {
  assert.deepEqual(V.lookChoices({ total: 1, selected: ['V/1'], key: 'V/1' }), []);
});

test('Apply changes to…: all, selected and visible cells, each whole or appearance only (2.198.0)', () => {
  const choices = V.lookChoices({ total: 4, selected: ['V/1', 'V/3'], visible: KEYS, key: 'V/1' });
  assert.deepEqual(choices.map((c) => c.id), ['all-render', 'selected-render', 'visible-render',
    'all-appearance', 'selected-appearance', 'visible-appearance']);
  assert.deepEqual(choices.map((c) => c.label), ['Apply all appearance+render', 'Apply selected appearance+render',
    'Apply visible appearance+render', 'Apply all appearance only', 'Apply selected appearance only',
    'Apply visible appearance only']);
  assert.deepEqual(choices.map((c) => c.text), ['all cells (4)', 'selected cells (2)', 'visible cells (4)',
    'all cells (4)', 'selected cells (2)', 'visible cells (4)']);
  const c = byId(choices);
  assert.equal(c['visible-appearance'].scope, 'visible');
  assert.equal(c['all-render'].appearanceOnly, false);
  assert.equal(c['all-appearance'].appearanceOnly, true);
  assert.equal(c['selected-render'].scope, 'selected');
  assert.equal(c['all-render'].n, 4);
  assert.equal(c['selected-appearance'].n, 2);
  assert.ok(choices.every((x) => !x.disabled));
});

test('selected is greyed until a cell other than this one is ticked', () => {
  for (const selected of [[], ['V/2']]) {
    const c = byId(V.lookChoices({ total: 4, selected, key: 'V/2' }));
    assert.equal(c['selected-render'].disabled, true, String(selected));
    assert.equal(c['selected-appearance'].disabled, true);
    assert.match(c['selected-render'].title, /sel boxes/);
    assert.equal(c['all-render'].disabled, false);
    assert.equal(c['visible-render'].disabled, true);
  }
});

test('visible: the shown cells with the cell the look was chosen for', () => {
  const c = byId(V.lookChoices({ total: 4, selected: [], visible: ['V/4', 'V/2'], key: 'V/3' }));
  assert.equal(c['visible-render'].n, 3);
  assert.deepEqual(V.choiceTargets(c['visible-render'], { keys: KEYS, visible: ['V/4', 'V/2'], key: 'V/3' }),
    ['V/2', 'V/3', 'V/4']);
});

test("the cell panel's Apply this cell's visualization to…: the other cells of all, selected and visible", () => {
  const out = V.copyChoices({ key: 'V/2', keys: KEYS, selected: ['V/2', 'V/4'], visible: ['V/1', 'V/3', 'V/4'] });
  assert.deepEqual(out.map((c) => [c.scope, c.text, c.keys, c.disabled]), [
    ['all', 'all cells (3)', ['V/1', 'V/3', 'V/4'], false],
    ['selected', 'selected cells', ['V/4'], false],
    ['visible', 'visible cells (3)', ['V/1', 'V/3', 'V/4'], false],
  ]);
  const alone = V.copyChoices({ key: 'V/1', keys: ['V/1'], selected: ['V/1'], visible: ['V/1'] });
  assert.ok(alone.every((c) => c.disabled && c.none));
});

test('targets: all the loaded cells, or the selected ones with the cell the look was chosen for, in list order', () => {
  const [all, sel] = V.lookChoices({ total: 4, selected: ['V/4', 'V/2'], key: 'V/3' });
  assert.deepEqual(V.choiceTargets(all, { keys: KEYS, selected: ['V/4'], key: 'V/3' }), KEYS);
  assert.deepEqual(V.choiceTargets(sel, { keys: KEYS, selected: ['V/4', 'V/2'], key: 'V/3' }), ['V/2', 'V/3', 'V/4']);
  // A selected key no longer loaded is left out.
  assert.deepEqual(V.choiceTargets(sel, { keys: KEYS, selected: ['V/9'], key: 'V/1' }), ['V/1']);
});

test('the question: cells with a render of their own that the look would change, never the chosen cell', () => {
  const c = byId(V.lookChoices({ total: 4, selected: KEYS, key: 'V/1' }));
  const own = (k) => k !== 'V/2';               // V/2 has its default render
  const changes = (k) => k !== 'V/4';           // V/4 already has the look's render
  assert.deepEqual(V.overrideAsk(c['all-render'], KEYS, { key: 'V/1', own, changes }), ['V/3']);
  assert.deepEqual(V.overrideAsk(c['all-render'], KEYS, { key: 'V/1', own: () => false, changes }), []);
  // Appearance only changes no render: nothing to ask.
  assert.deepEqual(V.overrideAsk(c['all-appearance'], KEYS, { key: 'V/1', own: () => true, changes: () => true }), []);
});

test('the plan: Override gives every target the whole look; Keep their render gives the asked cells the appearance', () => {
  const c = byId(V.lookChoices({ total: 4, selected: [], key: 'V/1' }));
  assert.deepEqual(V.applyPlan(c['all-render'], KEYS), { whole: KEYS, appearance: [] });
  assert.deepEqual(V.applyPlan(c['all-render'], KEYS, { asked: ['V/3'], override: true }), { whole: KEYS, appearance: [] });
  assert.deepEqual(V.applyPlan(c['all-render'], KEYS, { asked: ['V/3', 'V/4'], override: false }),
    { whole: ['V/1', 'V/2'], appearance: ['V/3', 'V/4'] });
  assert.deepEqual(V.applyPlan(c['all-appearance'], KEYS), { whole: [], appearance: KEYS });
});

test('the question names the cells, shortened past six', () => {
  assert.equal(V.overrideText(['c5']), '1 cell has a render of its own (c5). Override it with the look\'s render?');
  assert.equal(V.overrideText(['c5', 'c6']), '2 cells have a render of their own (c5, c6). Override them with the look\'s render?');
  assert.match(V.overrideText(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']), /\(c1, c2, c3, c4, c5, c6 and 2 more\)/);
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
