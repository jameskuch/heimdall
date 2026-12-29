// The render options panel's decisions (static/js/renderpanel.js, 2.56.0): which
// controls show at each level, the titles and notes, whether a cell's render is
// its own, the renders remembered in this browser and the pickers' groups.
//
//     node tests/js/test_renderpanel.mjs
//
// Dependency free, no DOM.  tests/unit/test_js.py runs it with the other suites.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(here, '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const rp = await load('renderpanel.js');
const { DEFAULT_RENDER, RENDER_FIELDS, RENDER_PRESETS, normalizeRender } = await load('renderoptions.js');

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

/** A localStorage stand-in; `broken` throws as a private window's does. */
function store({ broken = false } = {}) {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { if (broken) throw new Error('QuotaExceededError'); data.set(k, String(v)); },
    removeItem: (k) => data.delete(k),
    data,
  };
}

const shownAt = (options, level, defaults) => {
  const plan = rp.levelPlan(options, level, defaults ?? { ...DEFAULT_RENDER, ...options });
  return Object.keys(plan.fields).filter((k) => plan.fields[k].shown);
};

test('every panel control has one step and one level', () => {
  const placed = Object.values(rp.STEP_KEYS).flat();
  assert.equal(placed.length, new Set(placed).size);
  assert.deepEqual(new Set(placed), new Set(RENDER_FIELDS.filter((f) => f.slot).map((f) => f.key)));
  assert.deepEqual(rp.STEPS.map(([s]) => s), ['technique', 'detail', 'connection', 'triangles', 'view']);
  assert.deepEqual(rp.LEVELS, ['Simple', 'Standard', 'Advanced', 'Expert']);
  for (const key of placed) assert.ok([0, 1, 2, 3].includes(rp.LEVEL_OF[key]), key);
});

test('Simple shows each technique its own size and fit, and nothing else', () => {
  const voxel2 = { ...DEFAULT_RENDER };
  assert.deepEqual(shownAt(voxel2, 0), ['voxel2_um', 'smooth_iterations', 'voxel_smooth_um']);
  const cc = { ...DEFAULT_RENDER, method: 'closedcurve', pathway: 'original' };
  assert.deepEqual(shownAt(cc, 0), ['pixel_size_um']);
  const poisson = { ...DEFAULT_RENDER, method: 'poisson', pathway: 'original' };
  assert.deepEqual(shownAt(poisson, 0), ['poisson_um', 'poisson_weight']);
  const hybrid = { ...DEFAULT_RENDER, method: 'hybrid', pathway: 'voxel2' };
  assert.deepEqual(shownAt(hybrid, 0), ['pixel_size_um', 'voxel2_um', 'smooth_iterations', 'voxel_smooth_um']);
});

test('each level adds to the one before it', () => {
  for (const options of [
    { ...DEFAULT_RENDER },
    { ...DEFAULT_RENDER, method: 'closedcurve', pathway: 'original' },
    { ...DEFAULT_RENDER, method: 'poisson', pathway: 'original' },
    { ...DEFAULT_RENDER, method: 'hybrid', pathway: 'voxel' },
  ]) {
    let before = [];
    for (let level = 0; level < 4; level += 1) {
      const now = shownAt(options, level);
      for (const key of before) assert.ok(now.includes(key), `${options.method} ${key} at ${level}`);
      before = now;
    }
    // Expert shows everything the options do not hide.
    assert.ok(shownAt(options, 3).includes('meshlab'));
  }
  // Closed curve at Standard: its joins, links and the moved annotations.
  const cc = shownAt({ ...DEFAULT_RENDER, method: 'closedcurve', pathway: 'original' }, 1);
  for (const key of ['curve_tie_um', 'curve_link_bridge_um', 'curve_avg_discs', 'curve_avg_paths',
    'surface_smooth_um', 'clip_ipl']) assert.ok(cc.includes(key), key);
  assert.ok(!cc.includes('curve_bridge_um') && !cc.includes('meshlab'));
});

test('a setting a level would hide shows anyway, marked raised', () => {
  const options = { ...DEFAULT_RENDER, voxel2_blend_um: 0.4, tie_um: 8 };
  const plan = rp.levelPlan(options, 0, DEFAULT_RENDER);
  assert.deepEqual(plan.fields.voxel2_blend_um, { shown: true, raised: true, level: 2 });
  assert.deepEqual(plan.fields.tie_um, { shown: true, raised: true, level: 1 });
  assert.equal(plan.fields.exact_tube_deg.shown, false);
  // At its own level it is simply shown.
  assert.equal(rp.levelPlan(options, 2, DEFAULT_RENDER).fields.voxel2_blend_um.raised, false);
  // One the build ignores is not raised, and shows (grayed) only from Advanced: Passes
  // under Closed curve.
  const cc = { ...DEFAULT_RENDER, method: 'closedcurve', pathway: 'original', smooth_iterations: 4 };
  assert.deepEqual(rp.levelPlan(cc, 0, DEFAULT_RENDER).fields.smooth_iterations,
    { shown: false, raised: false, level: 0 });
  assert.equal(rp.levelPlan(cc, 1, DEFAULT_RENDER).fields.reduce_fraction.shown, false);
  assert.equal(rp.levelPlan(cc, 2, DEFAULT_RENDER).fields.smooth_iterations.shown, true);
  assert.equal(rp.GRAYED_FROM, 2);
  // A hidden one never shows, set or not: Screened Poisson's Detail under Voxel remesh.
  const hidden = rp.levelPlan({ ...DEFAULT_RENDER, poisson_um: 0.1 }, 3, DEFAULT_RENDER);
  assert.equal(hidden.fields.poisson_um.shown, false);
  // Method and Pathway are the technique picker's: built, never shown (2.57.0).
  for (const key of ['method', 'pathway']) {
    assert.deepEqual(rp.levelPlan(DEFAULT_RENDER, 3, DEFAULT_RENDER).fields[key], { shown: false, raised: false, level: 2 });
  }
});

test('a panel that offers fewer options hears only of those (Render compare: no Clip IPL)', () => {
  const all = rp.levelPlan(DEFAULT_RENDER, 0, DEFAULT_RENDER);
  const offered = new Set(Object.keys(all.fields).filter((k) => k !== 'clip_ipl'));
  const some = rp.levelPlan(DEFAULT_RENDER, 0, DEFAULT_RENDER, {}, offered);
  assert.equal('clip_ipl' in some.fields, false);
  assert.equal(some.more[1], all.more[1] - 1);
  assert.equal(some.steps.view, false);
  for (const key of offered) assert.deepEqual(some.fields[key], all.fields[key], key);
});

test('a step with nothing to show is empty, and the levels above say what they add', () => {
  const plan = rp.levelPlan({ ...DEFAULT_RENDER, method: 'closedcurve', pathway: 'original' }, 0, DEFAULT_RENDER);
  assert.equal(plan.steps.detail, true);
  assert.equal(plan.steps.connection, false);
  assert.equal(plan.steps.triangles, false);
  assert.ok(plan.more[1] >= 5 && plan.more[2] >= 2 && plan.more[3] >= 1);
  assert.match(rp.moreText(plan.more, 0), /^\d+ more at Standard, \d+ at Advanced, \d+ at Expert$/);
  assert.equal(rp.moreText(rp.levelPlan(DEFAULT_RENDER, 3).more, 3), '');
});

test('values compare as settings, not as strings', () => {
  assert.ok(rp.sameValue(0.1 + 0.2, 0.3));
  assert.ok(rp.sameValue(undefined, null) && rp.sameValue('', undefined));
  assert.ok(!rp.sameValue(0, undefined));
  assert.ok(rp.sameValue('voxel2', 'voxel2') && !rp.sameValue('voxel2', 'voxel'));
  assert.ok(!rp.sameValue(0.05, 0.25));
});

test('the level is kept, clamped, and survives a browser that keeps nothing', () => {
  const s = store();
  assert.equal(rp.loadLevel(s), 0);
  assert.ok(rp.storeLevel(s, 2));
  assert.equal(rp.loadLevel(s), 2);
  s.setItem(rp.LEVEL_KEY, '9');
  assert.equal(rp.loadLevel(s), 3);
  s.setItem(rp.LEVEL_KEY, 'expert');
  assert.equal(rp.loadLevel(s), 0);
  assert.equal(rp.storeLevel(store({ broken: true }), 1), false);
  assert.equal(rp.loadLevel(null), 0);
  assert.equal(rp.clampLevel(-1), 0);
  assert.equal(rp.clampLevel(1.6), 2);
});

test('the title names the cell with its volume', () => {
  assert.equal(rp.panelTitle({ id: 262, volume: 'RPC1' }), 'Render · c262 · RPC1');
  assert.equal(rp.panelTitle({ id: 1178 }), 'Render · c1178');
  assert.equal(rp.panelTitle(null), 'Render · next load');
});

test('the annotation note says what a disc technique does to traced outlines', () => {
  const summary = { n_disc_annotations: 1937, n_curve_annotations: 1269 };
  const voxel2 = rp.annotationNote(summary, DEFAULT_RENDER, 'Voxel remesh');
  assert.equal(voxel2.text, '1,937 discs and 1,269 traced outlines');
  assert.match(voxel2.warn, /^Voxel remesh draws each traced outline as a disc/);
  for (const method of ['closedcurve', 'hybrid', 'poisson']) {
    assert.equal(rp.annotationNote(summary, { ...DEFAULT_RENDER, method }).warn, '', method);
  }
  assert.deepEqual(rp.annotationNote({ n_disc_annotations: 1 }, DEFAULT_RENDER),
    { text: '1 disc', warn: '' });
  assert.deepEqual(rp.annotationNote(null, DEFAULT_RENDER), { text: '', warn: '' });
});

test('a cell traced from a segmentation says where its outlines came from', () => {
  const summary = { n_disc_annotations: 0, n_curve_annotations: 1396 };
  const voxel = rp.annotationNote(summary, DEFAULT_RENDER, 'Voxel remesh', { tracedFrom: 'webKnossos' });
  assert.equal(voxel.text, "1,396 outlines traced from webKnossos's segmentation");
  // Voxel remesh still draws them as discs, and still says so.
  assert.match(voxel.warn, /^Voxel remesh draws each traced outline as a disc/);
  const curve = rp.annotationNote(summary, { ...DEFAULT_RENDER, method: 'closedcurve', pathway: 'original' },
    'Closed curve', { tracedFrom: 'webKnossos' });
  assert.equal(curve.warn, '');
  assert.equal(rp.annotationNote({ n_curve_annotations: 1 }, DEFAULT_RENDER, '', { tracedFrom: 'webKnossos' }).text,
    "1 outline traced from webKnossos's segmentation");
});

test('a render of its own is told from its start, by what the build reads', () => {
  const base = { ...DEFAULT_RENDER };
  assert.deepEqual(rp.customRender(base, base), { custom: false, changes: [] });
  // A knob the technique ignores is no change: Passes under Closed curve.
  const cc = { ...DEFAULT_RENDER, method: 'closedcurve', pathway: 'original' };
  assert.equal(rp.customRender({ ...cc, smooth_iterations: 5 }, cc).custom, false);
  const own = rp.customRender({ ...cc, pixel_size_um: 0.1, curve_tie_um: 0 }, cc);
  assert.deepEqual(own, { custom: true, changes: ['Outline detail', 'Join gaps µm'] });
  // Method and pathway are one change, the technique.
  const tech = rp.customRender({ ...base, method: 'poisson', pathway: 'original' }, base);
  assert.equal(tech.changes[0], 'Technique');
  assert.equal(tech.changes.filter((c) => c === 'Technique').length, 1);
  // The cell's own depth coloring is not its render.
  assert.equal(rp.customRender({ ...base, color_by_strata: true }, base).custom, false);
  assert.match(rp.customText(own, false), /^Its own render: Outline detail, Join gaps µm\. For this session/);
  assert.match(rp.customText(own, true), /Remembered for this cell: it loads with these settings/);
});

test('a remembered render is kept per volume and ID, and forgotten', () => {
  const s = store();
  assert.equal(rp.rememberedFor(s, 'RPC1', 262), null);
  const options = { ...DEFAULT_RENDER, method: 'poisson', pathway: 'original', poisson_weight: 8,
    color_by_strata: true };
  assert.ok(rp.remember(s, 'RPC1', 262, options));
  const back = rp.rememberedFor(s, 'RPC1', 262);
  assert.equal(back.method, 'poisson');
  assert.equal(back.poisson_weight, 8);
  assert.equal(back.color_by_strata, DEFAULT_RENDER.color_by_strata);
  // The same number in another volume is another cell (CLAUDE.md rule 11).
  assert.equal(rp.rememberedFor(s, 'NeitzInferiorMonkey', 262), null);
  assert.equal(rp.cellKey('RPC1', 262), 'RPC1:262');
  assert.ok(rp.forget(s, 'RPC1', 262));
  assert.equal(rp.forget(s, 'RPC1', 262), false);
  assert.equal(rp.rememberedFor(s, 'RPC1', 262), null);
  // A store that is not JSON, or a private window, costs nothing.
  s.setItem(rp.REMEMBER_KEY, '{not json');
  assert.equal(rp.rememberedFor(s, 'RPC1', 262), null);
  assert.equal(rp.remember(store({ broken: true }), 'RPC1', 262, options), false);
});

test('the pickers list every technique once, under its family', () => {
  const groups = rp.techniqueGroups();
  assert.deepEqual(groups.map(([label]) => label),
    ['Smooth', 'Held to the annotations', 'MATLAB']);
  const ids = groups.flatMap(([, presets]) => presets.map((p) => p.id));
  assert.deepEqual(new Set(ids), new Set(RENDER_PRESETS.map((p) => p.id)));
  assert.equal(ids.length, RENDER_PRESETS.length);
  assert.deepEqual(groups.map(([, presets]) => presets.map((p) => p.id)),
    [['voxel2'], ['poisson', 'closedcurve', 'hybrid'], ['original', 'tube']]);
});

// -- the most accurate render (2.68.0) ---------------------------------------------
test('Most accurate sets Screened Poisson held as hard as it goes, with nothing smoothed', () => {
  const o = rp.mostAccurateRender({ ...DEFAULT_RENDER, poisson_weight: 0, poisson_faces: 1000000,
    meshlab: 'isotropic', surface_smooth_um: 0.3, curve_avg_paths: 2, tube_depth_um: 0.6 });
  assert.equal(o.method, 'poisson');
  assert.equal(o.poisson_weight, 32);
  assert.equal(o.poisson_um, 0);
  assert.equal(o.poisson_faces, 0);
  assert.equal(o.meshlab, 'none');
  for (const k of ['curve_avg_discs', 'curve_avg_paths', 'surface_smooth_um', 'curve_links_um',
    'tube_depth_um']) assert.equal(o[k], 0, k);
  assert.equal(o.curve_bridge_um, 1);
  assert.equal(o.curve_link_bridge_um, 5);
});

test('Most accurate sets every option, keeps the view\'s and ignores saved technique defaults', () => {
  const current = { ...DEFAULT_RENDER, method: 'closedcurve', clip_ipl: 0.4, keep_above: false,
    voxel_smooth_um: 1.5, pixel_size_um: 0.0215 };
  const o = rp.mostAccurateRender(current);
  // Every option of the app is there, so nothing of the panel before carries over.
  assert.deepEqual(Object.keys(o).sort(), Object.keys(DEFAULT_RENDER).sort());
  assert.equal(o.clip_ipl, 0.4);
  assert.equal(o.keep_above, false);
  assert.equal(o.voxel_smooth_um, DEFAULT_RENDER.voxel_smooth_um);
  assert.equal(o.pixel_size_um, DEFAULT_RENDER.pixel_size_um);
});

test('Most accurate shows at Expert only and says when the panel is set to it', () => {
  const expert = rp.LEVELS.indexOf('Expert');
  assert.equal(rp.MOST_ACCURATE_LEVEL, expert);
  for (let level = 0; level < rp.LEVELS.length; level += 1) {
    assert.equal(rp.mostAccurateButton(level, {}, DEFAULT_RENDER).hidden, level !== expert, `level ${level}`);
  }
  const before = rp.mostAccurateButton(expert, {}, DEFAULT_RENDER);
  assert.equal(before.done, false);
  assert.equal(before.label, 'Most accurate');
  const set = rp.mostAccurateRender(DEFAULT_RENDER);
  const after = rp.mostAccurateButton(expert, {}, set);
  assert.equal(after.done, true);
  assert.equal(after.label, 'Most accurate ✓');
  assert.match(after.help, /set to it now/);
  // An option Screened Poisson does not read changes nothing; one it reads does.
  assert.equal(rp.isMostAccurate({ ...set, voxel_smooth_um: 2 }), true);
  assert.equal(rp.isMostAccurate({ ...set, poisson_weight: 16 }), false);
  assert.equal(rp.isMostAccurate({ ...set, meshlab: 'isotropic' }), false);
});

test('Most accurate is disabled, and says why, where the server has no MeshLab', () => {
  const expert = rp.MOST_ACCURATE_LEVEL;
  const off = rp.mostAccurateButton(expert, { meshlabOff: true }, DEFAULT_RENDER);
  assert.equal(off.disabled, true);
  assert.match(off.help, /Screened Poisson/);
  assert.equal(rp.mostAccurateButton(expert, { meshlabOff: false }, DEFAULT_RENDER).disabled, false);
});

// -- the render speeds (2.79.0) ----------------------------------------------------
test('The render speeds are Fast, Recommended and Best, each a whole render that keeps the view', () => {
  assert.deepEqual(rp.SPEED_TIERS.map((t) => t.id), ['fast', 'recommended', 'best']);
  const current = { ...DEFAULT_RENDER, method: 'closedcurve', clip_ipl: 0.4, keep_above: false,
    voxel_smooth_um: 1.5, pixel_size_um: 0.0215, tube_depth_um: 0.6 };
  for (const tier of rp.SPEED_TIERS) {
    const o = rp.speedTierRender(tier.id, current);
    assert.deepEqual(Object.keys(o).sort(), Object.keys(DEFAULT_RENDER).sort(), tier.id);
    assert.equal(o.clip_ipl, 0.4, tier.id);
    assert.equal(o.keep_above, false, tier.id);
    for (const [key, value] of Object.entries(tier.set)) assert.equal(o[key], value, `${tier.id} ${key}`);
    // What the tier does not set is the app's default, not what the panel had.
    for (const key of ['voxel_smooth_um', 'pixel_size_um', 'tube_depth_um']) {
      if (!(key in tier.set)) assert.equal(o[key], DEFAULT_RENDER[key], `${tier.id} ${key}`);
    }
    assert.ok(RENDER_PRESETS.some((p) => p.method === o.method), `${tier.id} is an app technique`);
    assert.match(tier.help, /Apply builds it\./, tier.id);
  }
  assert.throws(() => rp.speedTierRender('warp'), /no render speed/);
});

test('The More menu ticks the speed the panel is set to, and greys one the server cannot build', () => {
  const none = rp.speedTierEntries({}, DEFAULT_RENDER).filter((e) => e.done).map((e) => e.id);
  assert.deepEqual(none, rp.speedTierOf(DEFAULT_RENDER) ? [rp.speedTierOf(DEFAULT_RENDER)] : []);
  for (const tier of rp.SPEED_TIERS) {
    const set = rp.speedTierRender(tier.id, DEFAULT_RENDER);
    const entries = rp.speedTierEntries({}, set);
    const entry = entries.find((e) => e.id === tier.id);
    assert.equal(rp.speedTierOf(set), tier.id);
    assert.equal(entry.done, true, tier.id);
    assert.equal(entry.label, `${tier.label} ✓`);
    assert.match(entry.help, /set to it now/);
    assert.equal(entries.filter((e) => e.done).length, 1, tier.id);
    const off = rp.speedTierEntries({ meshlabOff: true }, set).find((e) => e.id === tier.id);
    assert.equal(off.disabled, tier.requires === 'meshlab', tier.id);
    if (off.disabled) assert.match(off.help, /pymeshlab/);
  }
});

test('A cell\'s kind is read from its own annotations: discs only, both, outlines only', () => {
  assert.equal(rp.speedKindOf({ n_disc_annotations: 40, n_curve_annotations: 0 }), 'discs');
  assert.equal(rp.speedKindOf({}), 'discs');
  assert.equal(rp.speedKindOf({ n_disc_annotations: 4, n_curve_annotations: 9 }), 'mixed');
  assert.equal(rp.speedKindOf({ n_disc_annotations: 0, n_curve_annotations: 9 }), 'traced');
  assert.deepEqual(rp.SPEED_KINDS.map((k) => k.id), ['discs', 'mixed', 'traced']);
  assert.equal(rp.commonSpeedKind([{ n_curve_annotations: 2 }, { n_curve_annotations: 5 }]), 'traced');
  assert.equal(rp.commonSpeedKind([{ n_curve_annotations: 2 }, { n_disc_annotations: 5 }]), null);
  assert.equal(rp.commonSpeedKind([]), null);
  assert.equal(rp.speedKindLabel('mixed'), 'Discs and outlines');
});

test('Apply under a speed keeps every option the speed does not set, as the panel has it', () => {
  // 2.97.0 to 2.105.0: a panel at Recommended (Closed curve 0.1 µm, Outline blur box, Join gaps
  // 5 µm) with any other option changed still matched Recommended, and each cell was built from
  // the app's defaults and the speed alone: the change was dropped and Apply said "Those cells
  // already use these settings".
  const panel = { ...rp.speedTierRender('recommended', {}, 'mixed'), surface_smooth_um: 0.5, curve_links_um: 20 };
  const mixedCell = { n_disc_annotations: 3, n_curve_annotations: 4 };
  assert.deepEqual(rp.speedTierMatch(panel, 'mixed'), { id: 'recommended', kind: 'mixed' });
  const own = rp.speedTierForCell(panel, mixedCell, 'mixed');
  assert.equal(own.surface_smooth_um, 0.5);
  assert.equal(own.curve_links_um, 20);
  assert.deepEqual(own, normalizeRender(panel), 'a cell of the panel\'s kind is built as the panel says');
  // A cell of another kind takes its kind's speed, and the panel's other options still.
  const swap = { method: 'poisson', pathway: 'original', poisson_weight: 32 };
  try {
    rp.setSpeedTable({ traced: { recommended: swap } });
    const traced = rp.speedTierForCell(panel, { n_curve_annotations: 4 }, 'mixed');
    assert.equal(traced.method, 'poisson');
    assert.equal(traced.poisson_weight, 32);
    assert.equal(traced.surface_smooth_um, 0.5);
    // What the panel's speed set and the cell's does not goes back to the app's default.
    assert.equal(traced.curve_tie_um, DEFAULT_RENDER.curve_tie_um);
    assert.equal(traced.pixel_size_um, DEFAULT_RENDER.pixel_size_um);
  } finally {
    rp.setSpeedTable(null);
  }
});

test('A speed a site admin set for one kind is that kind\'s alone, and Apply gives each cell its own', () => {
  const poisson = { method: 'poisson', pathway: 'original', poisson_weight: 32 };
  try {
    rp.setSpeedTable({ traced: { best: poisson } });
    const traced = rp.speedTierRender('best', { clip_ipl: 0.3 }, 'traced');
    assert.equal(traced.method, 'poisson');
    assert.equal(traced.poisson_weight, 32);
    assert.equal(traced.clip_ipl, 0.3, 'the view is the panel\'s');
    assert.equal(rp.speedTierRender('best', {}, 'mixed').method, 'closedcurve');
    assert.equal(rp.speedTierRender('best', {}).method, 'closedcurve', 'no kind: the tier\'s own');
    assert.equal(rp.speedTierOf(traced, 'traced'), 'best');
    assert.equal(rp.speedTierOf(traced, 'mixed'), null);
    // The panel set to Best for an outlines-only cell still reads Best for a mixed cell: each its own.
    assert.deepEqual(rp.speedTierMatch(traced, 'mixed'), { id: 'best', kind: 'traced' });
    const mixedCell = { n_disc_annotations: 3, n_curve_annotations: 4 };
    assert.equal(rp.speedTierForCell(traced, mixedCell, 'traced').method, 'closedcurve');
    assert.equal(rp.speedTierForCell(traced, { n_curve_annotations: 4 }, 'traced').method, 'poisson');
    // Not a speed: the panel's own, untouched.
    const own = { ...DEFAULT_RENDER, voxel_smooth_um: 1.7 };
    assert.equal(rp.speedTierForCell(own, mixedCell, 'mixed'), own);
    // The menu says the speed was set by a site admin, and needs MeshLab for Screened Poisson.
    const entries = rp.speedTierEntries({}, traced, 'traced');
    assert.equal(entries.find((e) => e.done).id, 'best');
    assert.match(entries.find((e) => e.id === 'best').help, /site admin set it .*Screened Poisson/);
    assert.equal(rp.speedTierEntries({ meshlabOff: true }, traced, 'traced').find((e) => e.id === 'best').disabled, true);
    assert.equal(rp.speedTierEntries({ meshlabOff: true }, traced, 'mixed').find((e) => e.id === 'best').disabled, false);
  } finally {
    rp.setSpeedTable(null);
  }
  assert.equal(rp.speedTierRender('best', {}, 'traced').method, 'closedcurve');
});

test('the Annotations step offers a traced cell its outlines as outlines or as discs', () => {
  const mixed = { n_disc_annotations: 1937, n_curve_annotations: 1269 };
  const traced = { n_disc_annotations: 0, n_curve_annotations: 1396 };
  const voxel2 = { ...DEFAULT_RENDER, method: 'cylinder', pathway: 'voxel2' };
  // Under a technique that draws them as discs: the other way is what a load seeds.
  assert.deepEqual(rp.outlineChoice(mixed, voxel2), { drawn: 'discs', other: 'hybrid' });
  assert.deepEqual(rp.outlineChoice(traced, voxel2), { drawn: 'discs', other: 'closedcurve' });
  assert.deepEqual(rp.outlineChoice(mixed, { ...DEFAULT_RENDER, method: 'curvemesh', pathway: 'original' }),
    { drawn: 'discs', other: 'hybrid' });
  // Under one that draws them as outlines: the startup default when it reads them as discs, else Voxel remesh.
  for (const method of ['closedcurve', 'hybrid', 'poisson']) {
    assert.deepEqual(rp.outlineChoice(mixed, { ...DEFAULT_RENDER, method }), { drawn: 'outlines', other: 'voxel2' }, method);
  }
  const original = { ...DEFAULT_RENDER, method: 'cylinder', pathway: 'original' };
  assert.deepEqual(rp.outlineChoice(mixed, { ...DEFAULT_RENDER, method: 'hybrid' }, original),
    { drawn: 'outlines', other: 'original' });
  // A startup default that draws outlines as outlines is not "as discs".
  assert.deepEqual(rp.outlineChoice(mixed, { ...DEFAULT_RENDER, method: 'hybrid' }, { ...DEFAULT_RENDER, method: 'poisson' }),
    { drawn: 'outlines', other: 'voxel2' });
  // Nothing to choose for a cell with no traced outlines, or none in hand.
  assert.equal(rp.outlineChoice({ n_disc_annotations: 189 }, voxel2), null);
  assert.equal(rp.outlineChoice(null, voxel2), null);
});

let failed = 0;
test('Apply changes to…: the four buttons, in the user\'s order, counts after a group, greyed with none', () => {
  assert.deepEqual(Object.keys(rp.APPLY_BUTTONS), ['this', 'all', 'selected', 'visible']);
  assert.equal(rp.APPLY_BUTTONS.selected, 'apply-selected');
  const c = (...ids) => ids.map((id) => ({ id }));
  assert.deepEqual(rp.applyButton('this', c(3481)),
    { text: 'this cell', disabled: false, title: 'Build c3481 under these settings', now: 'Now: c3481.' });
  assert.equal(rp.applyButton('this', []).disabled, true);
  assert.equal(rp.applyButton('all', c(1, 2, 3)).text, 'all cells (3)');
  assert.equal(rp.applyButton('selected', c(7)).text, 'selected cells');
  assert.equal(rp.applyButton('selected', c(7)).title, 'Build c7 under these settings');
  assert.deepEqual(rp.applyButton('visible', []),
    { text: 'visible cells', disabled: true, title: 'No cell is shown', now: 'No cell is shown.' });
  assert.equal(rp.applyButton('selected', []).disabled, true);
});
test('Apply changes to…: the title words what is applied (Materials gives a finish, 2.198.0)', () => {
  const give = (cells) => `Give ${cells} this material`;
  assert.equal(rp.applyButton('selected', [{ id: 5 }, { id: 6 }], give).title, 'Give these 2 cells this material');
  assert.equal(rp.applyButton('this', [{ id: 5 }], give).title, 'Give c5 this material');
  assert.equal(rp.applyButton('this', [{ id: 5 }]).title, 'Build c5 under these settings');
});


for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n     ${error.message.split('\n').join('\n     ')}`);
  }
}
console.log(`${cases.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
