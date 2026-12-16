// Tests for rendererror.js: the 3D render's error map (2.82.0).  A cell's surface measured as drawn,
// painted only on that very mesh, one scale for every cell, Hide within, the shared look (the
// Display panel's changes repaint it in place), the rims, the legend, and what it refuses.
//
// Run: node tests/js/test_rendererror.mjs

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'sbfsem_web', 'static', 'js');

// -- a fake DOM: what the legend and the Display panel use ------------------------------------
class FakeClassList {
  constructor() { this.set = new Set(); }
  add(c) { this.set.add(c); }
  remove(c) { this.set.delete(c); }
  contains(c) { return this.set.has(c); }
  toggle(c, on) { if (on ?? !this.set.has(c)) this.set.add(c); else this.set.delete(c); }
}
class FakeEl {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.children = []; this.listeners = new Map(); this.attrs = new Map();
    this.dataset = {}; this.classList = new FakeClassList(); this.hidden = false; this.disabled = false;
    this.textContent = ''; this.value = ''; this.checked = false; this.type = ''; this.style = {};
  }
  set className(v) { this.classList = new FakeClassList(); for (const c of String(v).split(/\s+/)) if (c) this.classList.add(c); }
  get className() { return [...this.classList.set].join(' '); }
  append(...nodes) { this.children.push(...nodes); for (const n of nodes) n.parentElement = this; }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(fn); }
  fire(type, event = {}) { for (const fn of this.listeners.get(type) || []) fn(event); }
}
globalThis.document = { createElement: (tag) => new FakeEl(tag), activeElement: null };

const E = await import(pathToFileURL(path.join(jsDir, 'rendererror.js')).href);
const L = await import(pathToFileURL(path.join(jsDir, 'errorlook.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

function memoryStore() {
  const items = new Map();
  return { items, getItem: (k) => (items.has(k) ? items.get(k) : null), setItem: (k, v) => { items.set(k, String(v)); } };
}

/** A renderer that records what the map asks of it. */
function fakeRenderer() {
  const r = {
    calls: [], rims: new Map(), painted: new Map(),
    recolorMesh(key, rgba) { r.calls.push(['recolorMesh', key]); if (!r.painted.has(key)) return false; r.painted.set(key, rgba); return true; },
    setRims(key, xyz, rgba, opts) { r.calls.push(['setRims', key, opts.style]); r.rims.set(key, { rgba, ...opts }); return {}; },
    recolorRims(key, rgba) { r.calls.push(['recolorRims', key]); const o = r.rims.get(key); if (!o) return false; o.rgba = rgba; return true; },
    removePoints(key) { r.calls.push(['removePoints', key]); r.rims.delete(key); },
    setStyle(key, style) { r.calls.push(['setStyle', key, style.visible]); },
    ribbons: new Map(), quiet: new Set(),
    setErrorRibbon(key, positions, rgba, opts) { r.calls.push(['setErrorRibbon', key, opts.width]); r.ribbons.set(key, { positions, rgba }); return {}; },
    recolorErrorRibbon(key, rgba) { r.calls.push(['recolorErrorRibbon', key]); const o = r.ribbons.get(key); if (!o) return false; o.rgba = rgba; return true; },
    removeErrorRibbon(key) { r.ribbons.delete(key); },
    setQuiet(key, on) { if (on) r.quiet.add(key); else r.quiet.delete(key); },
    pins: new Map(),
    setErrorPins(key, pins) { r.calls.push(['setErrorPins', key]); if (pins?.length) r.pins.set(key, pins); else r.pins.delete(key); return {}; },
    removeErrorPins(key) { r.pins.delete(key); },
    whiskers: new Map(),
    setErrorWhiskers(key, positions, rgba) { r.calls.push(['setErrorWhiskers', key]); r.whiskers.set(key, { positions, rgba }); return {}; },
    recolorErrorWhiskers(key, rgba) { r.calls.push(['recolorErrorWhiskers', key]); const o = r.whiskers.get(key); if (!o) return false; o.rgba = rgba; return true; },
    removeErrorWhiskers(key) { r.whiskers.delete(key); },
  };
  return r;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A mesh of four vertices, and a measurement of it: two agree, one 0.4 um too big, one 0.3 um too small. */
function meshAndResult(id = 'm1') {
  const mesh = { mesh_id: id, n_vertices: 4, n_faces: 2,
    vertices: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), faces: [0, 1, 2, 1, 3, 2] };
  const result = {
    mesh_id: id, n_vertices: 4,
    vertex_signed_um: [0, 0.01, 0.4, -0.3],
    vertex_um: [0, 0.01, 0.4, 0.3],
    signed_scale_um: 0.4, scale_um: 0.4,
    signed: { tolerance_um: 0.035, too_big_share: 0.25, too_small_share: 0.25, too_big_mean_um: 0.4,
      too_small_mean_um: 0.3, mean_signed_um: 0.02, hidden_share: 0 },
    rim_xyz: [0, 0, 0, 1, 0, 0, 0, 1, 0], rim_signed_um: [0, 0.2, -0.2], rim_ring: [0, 0, 0], rim_um: [0, 0.2, 0.2],
    rim_stride: 1, n_rims: 3,
    // The third vertex lies between annotated sections (0.4 um along Z from its nearest annotation).
    axial_um: [0, 0, 0.4, 0], vertex_radius_um: [2, 2, 0.5, 2], annotations: { radius: [2] },
    deviation: { surface_um: 0.18, annotation_um: 0.13, mean_um: 0.15, p95_um: 0.38, max_um: 0.4, n_discs: 1, n_curves: 0 },
  };
  return { mesh, result };
}

function setup({ result = null, fail = null, storage = memoryStore(), skeleton = null, spans = 'error' } = {}) {
  const renderer = fakeRenderer();
  const host = new FakeEl('div');
  const draws = [];
  const asked = [];
  const look = new L.LookStore(null);
  // Most cases are about something else: the surface between annotations as error, unless asked.
  if (spans) look.set({ spans });
  let resolve = null;
  const map = new E.RenderErrorMap({
    renderer, host, look, storage, skeleton,
    measure: (record, options, { signal }) => {
      asked.push({ record, options, signal });
      if (fail) return Promise.reject(fail);
      if (result) return Promise.resolve(result);
      return new Promise((ok) => { resolve = ok; });
    },
    draw: (record, mesh, rgba) => {
      draws.push({ key: record.key, mesh, rgba });
      if (rgba) renderer.painted.set(record.key, rgba); else renderer.painted.delete(record.key);
    },
  });
  return { map, renderer, host, draws, asked, look, storage, resolve: (v) => resolve(v) };
}

const cell = (key = 'i:943', on = true) => ({ key, id: 943, source: 'i', visible: true, display: { showError: on } });

test('a cell that shows its map is measured with the options that drew it, then painted on that mesh', async () => {
  const { mesh, result } = meshAndResult();
  const s = setup({ result });
  const record = cell();
  s.map.surfaceDrawn(record, mesh, { technique: 'voxel2' });
  assert.equal(s.asked.length, 1);
  assert.deepEqual(s.asked[0].options, { technique: 'voxel2' });
  await flush();
  assert.equal(s.map.statusOf(record.key).status, 'ready');
  assert.equal(s.draws.length, 1);
  assert.equal(s.draws[0].mesh, mesh);
  assert.equal(s.draws[0].rgba.length, 16, 'four numbers a vertex');
  // Within the tolerance is faint, past it solid at the scale.
  assert.equal(s.draws[0].rgba[3], L.ERROR_DISPLAY.agree);
  assert.equal(s.draws[0].rgba[11], 1);
  const rims = s.renderer.rims.get(record.key);
  assert.equal(rims.style, 'dots');
  assert.equal(rims.rgba.length, 12);
  assert.deepEqual(rims.ring, [0, 0, 0]);
  // The legend shows, with the numbers of this map.
  const legend = s.map.legend;
  assert.equal(legend.root.hidden, false);
  assert.ok(legend.name.textContent.startsWith('Error map · c943'));
  assert.ok(legend.stats.textContent.includes('too big 25 %'));
  assert.equal(legend.pin.value, '0.40');
  assert.equal(legend.left.textContent, '−0.40');
});

test('a cell that does not show its map is drawn plain and never measured; the legend stays hidden', () => {
  const { mesh, result } = meshAndResult();
  const s = setup({ result });
  s.map.surfaceDrawn(cell('i:1', false), mesh, {});
  assert.equal(s.asked.length, 0);
  assert.equal(s.draws.length, 0);
  assert.equal(s.map.legend, null);
});

test('another copy of the surface than the one on screen is refused, and the panel is told why', async () => {
  const { mesh, result } = meshAndResult();
  const s = setup({ result: { ...result, mesh_id: 'other' } });
  s.map.surfaceDrawn(cell(), mesh, {});
  await flush();
  const st = s.map.statusOf('i:943');
  assert.equal(st.status, 'failed');
  assert.match(st.message, /another copy/);
  assert.equal(s.draws.length, 0);
  assert.ok(!E.paintsMesh(mesh, { ...result, n_vertices: 5 }));
  assert.ok(E.paintsMesh(mesh, result));
});

test('a surface the server would not measure as drawn is left plain and says why, without asking', () => {
  const { mesh, result } = meshAndResult();
  const s = setup({ result });
  s.map.surfaceDrawn(cell(), mesh, {}, { measurable: false, reason: 'Not while the surface is cut.' });
  assert.equal(s.asked.length, 0);
  assert.deepEqual(s.map.statusOf('i:943'), { status: 'unavailable', message: 'Not while the surface is cut.', result: null });
  assert.equal(s.map.legend.bar.hidden, true, 'no map: the legend names the cell and why, without a bar');
  assert.match(s.map.legend.state.textContent, /cut/);
});

test('a failed measurement says what failed; an aborted one says nothing', async () => {
  const { mesh } = meshAndResult();
  const s = setup({ fail: new Error('server said no') });
  s.map.surfaceDrawn(cell(), mesh, {});
  await flush();
  assert.equal(s.map.statusOf('i:943').status, 'failed');
  assert.equal(s.map.statusOf('i:943').message, 'server said no');
  const t = setup({ fail: Object.assign(new Error('stopped'), { name: 'AbortError' }) });
  t.map.surfaceDrawn(cell(), mesh, {});
  await flush();
  assert.equal(t.map.statusOf('i:943').status, 'measuring', 'left as it was: the next draw decides');
});

test('turning it off draws the surface plain and takes the rims away; on again paints from the map it has', async () => {
  const { mesh, result } = meshAndResult();
  const s = setup({ result });
  const record = cell();
  s.map.surfaceDrawn(record, mesh, {});
  await flush();
  record.display.showError = false;
  s.map.setShown(record, false);
  assert.equal(s.draws.at(-1).rgba, null);
  assert.ok(!s.renderer.rims.has(record.key));
  assert.equal(s.map.legend.root.hidden, true);
  record.display.showError = true;
  s.map.setShown(record, true);
  assert.equal(s.asked.length, 1, 'the same surface: not measured again');
  assert.ok(s.draws.at(-1).rgba);
});

test('a new surface is measured again; the old measurement is stopped and never paints the new mesh', async () => {
  const first = meshAndResult('m1');
  const second = meshAndResult('m2');
  const s = setup();
  const record = cell();
  s.map.surfaceDrawn(record, first.mesh, {});
  const old = s.asked[0];
  s.map.surfaceDrawn(record, second.mesh, {});
  assert.ok(old.signal.aborted);
  assert.equal(s.asked.length, 2);
  s.resolve(second.result);
  await flush();
  assert.equal(s.map.statusOf('i:943').status, 'ready');
  assert.equal(s.draws.at(-1).mesh, second.mesh);
  // cancel(): a rebuild starts; the measuring stops and the cell waits for its next surface.
  const t = setup();
  t.map.surfaceDrawn(record, first.mesh, {});
  t.map.cancel(record.key);
  assert.ok(t.asked[0].signal.aborted);
  assert.equal(t.map.statusOf(record.key).status, 'waiting');
});

test('every cell is drawn at one scale: the largest map\'s, or the one typed, and the typed one is kept', async () => {
  const a = meshAndResult('a');
  const b = meshAndResult('b');
  b.result.signed_scale_um = 0.8;
  const storage = memoryStore();
  const results = { 'i:1': a.result, 'i:2': b.result };
  const renderer = fakeRenderer();
  const map = new E.RenderErrorMap({
    renderer, host: new FakeEl('div'), look: new L.LookStore(null), storage,
    measure: (record) => Promise.resolve(results[record.key]),
    draw: (record, mesh, rgba) => { if (rgba) renderer.painted.set(record.key, rgba); },
  });
  map.surfaceDrawn(cell('i:1'), a.mesh, {});
  map.surfaceDrawn(cell('i:2'), b.mesh, {});
  await flush();
  assert.equal(map.scale(), 0.8);
  // c1's 0.4 um vertex is drawn at c2's scale: short of solid at 0.8, fainter still pinned at 2.
  const at08 = renderer.painted.get('i:1')[11];
  assert.ok(at08 > 0.5 && at08 < 1, String(at08));
  map.setScale(2);
  assert.equal(map.scale(), 2);
  assert.ok(renderer.painted.get('i:1')[11] < at08, 'pinned far past it, the 0.4 um vertex is fainter');
  assert.equal(JSON.parse(storage.getItem(E.SETTINGS_KEY)).scale, 2);
  map.setScale(null);
  assert.equal(map.scale(), 0.8);
  assert.equal(E.sharedScale([], null), 1);
});

test('Hide within ghosts what is nearer than it, in place, and is kept for the next page', async () => {
  const { mesh, result } = meshAndResult();
  const s = setup({ result });
  s.map.surfaceDrawn(cell(), mesh, {});
  await flush();
  const before = s.draws.length;
  s.map.setThreshold(0.35);
  assert.equal(s.draws.length, before, 'colored again where it is: no new surface');
  const rgba = s.renderer.painted.get('i:943');
  assert.ok(Math.abs(rgba[15] - L.ERROR_DISPLAY.ghost) < 1e-6, 'the 0.3 um vertex is within 0.35: a ghost');
  assert.equal(rgba[11], 1, 'the 0.4 um vertex is past it');
  assert.equal(s.map.legend.out.textContent, '0.35 µm');
  assert.ok(s.map.legend.row.classList.contains('on'));
  const kept = new E.RenderErrorMap({ renderer: fakeRenderer(), host: new FakeEl('div'), look: new L.LookStore(null),
    storage: s.storage, measure: () => null, draw: () => {} });
  assert.equal(kept.threshold, 0.35);
  // The slider sets it as a share of the scale.
  s.map.legend.slider.value = String(E.THRESHOLD_STEPS / 2);
  s.map.legend.slider.fire('input');
  assert.equal(s.map.threshold, 0.2);
});

test('the shared look repaints in place; a rim change draws the rims again, as a line when asked', async () => {
  const { mesh, result } = meshAndResult();
  const s = setup({ result });
  s.map.surfaceDrawn(cell(), mesh, {});
  await flush();
  const draws = s.draws.length;
  s.renderer.calls.length = 0;
  s.look.set({ agree: 0 });
  assert.equal(s.draws.length, draws);
  assert.equal(s.renderer.painted.get('i:943')[3], 0);
  assert.ok(s.renderer.calls.some(([k]) => k === 'recolorRims'));
  assert.ok(!s.renderer.calls.some(([k]) => k === 'setRims'), 'colors only: the rims are colored again, not drawn');
  s.look.set({ rimStyle: 'line', rimSize: 2, rimStroke: 1, rimStrokeColor: '#112233' });
  const rims = s.renderer.rims.get('i:943');
  assert.equal(rims.style, 'line');
  assert.equal(rims.size, 2);
  assert.equal(rims.stroke, 1);
  assert.equal(rims.strokeColor, '#112233');
  s.look.set({ rimPaint: 'fixed', rimColor: '#ffffff' });
  assert.deepEqual([...s.renderer.rims.get('i:943').rgba.slice(0, 4)], [1, 1, 1, 1]);
  s.look.set({ rims: false });
  assert.ok(!s.renderer.rims.has('i:943'));
  // By size: the bar runs from 0.
  s.look.set({ colors: 'size' });
  assert.equal(s.map.legend.left.textContent, '0');
  assert.match(s.map.legend.middle.textContent, /^off by/);
});

test('the Display panel in the legend sets the shared look and opens and closes, kept for the next page', async () => {
  const { mesh, result } = meshAndResult();
  const s = setup({ result });
  s.map.surfaceDrawn(cell(), mesh, {});
  await flush();
  const panel = s.map.legend.display;
  assert.equal(panel.root.hidden, true);
  panel.button.fire('click', { stopPropagation() {} });
  assert.equal(panel.root.hidden, false);
  assert.equal(JSON.parse(s.storage.getItem(E.SETTINGS_KEY)).displayOpen, true);
  panel.values.rimStyle.buttons[1].fire('click', { stopPropagation() {} });
  assert.equal(s.look.get().rimStyle, 'line');
  assert.equal(panel.names.Size.textContent, 'Width', 'a line has a width, a dot a size');
});

test('a cell let go of takes its rims and its measurement with it; the legend goes with the last', async () => {
  const { mesh } = meshAndResult();
  const s = setup();
  s.map.surfaceDrawn(cell(), mesh, {});
  const asked = s.asked[0];
  s.map.forget('i:943');
  assert.ok(asked.signal.aborted);
  assert.ok(s.renderer.calls.some(([k, key]) => k === 'removePoints' && key === 'i:943'));
  assert.equal(s.map.legend.root.hidden, true);
  assert.equal(s.map.statusOf('i:943').status, 'off');
});

test('kept settings are made safe', () => {
  assert.deepEqual(E.keptSettings(null), { threshold: 0, scale: null, displayOpen: false, stage: 'brief' });
  assert.deepEqual(E.keptSettings({ threshold: -1, scale: 'x', displayOpen: 'yes', stage: 'tiny' }),
    { threshold: 0, scale: null, displayOpen: false, stage: 'brief' });
  assert.deepEqual(E.keptSettings({ threshold: 0.12345, scale: 0.5, displayOpen: true, stage: 'hidden' }),
    { threshold: 0.123, scale: 0.5, displayOpen: true, stage: 'hidden' });
});

test('the legend opens brief: the error in a line or two; ▴ shows the settings, ▾▾ leaves a chip with the overall error', async () => {
  const { mesh, result } = meshAndResult();
  const s = setup({ result });
  s.map.surfaceDrawn(cell(), mesh, {});
  await flush();
  const g = s.map.legend;
  assert.ok(g.root.classList.contains('stage-brief'));
  assert.equal(g.brief.textContent.split('\n').length, 3);
  assert.match(g.brief.textContent, /\nbetween annotations \d+ % of the surface · 100 % of too big\n/);
  assert.match(g.brief.textContent, /^too big 25 % \(0\.400\) · too small 25 % \(0\.300\)/);
  assert.match(g.brief.textContent, /error 0\.150 µm mean/);
  assert.equal(g.stage.chip.hidden, true);
  g.stage.more.fire('click', { stopPropagation() {} });
  assert.equal(s.map.stage, 'full');
  assert.ok(g.root.classList.contains('stage-full') && !g.root.classList.contains('stage-brief'));
  assert.equal(g.stage.more.disabled, true, 'nothing more to show');
  g.stage.less.fire('click', { stopPropagation() {} });
  g.stage.less.fire('click', { stopPropagation() {} });
  assert.equal(s.map.stage, 'hidden');
  assert.equal(g.root.hidden, true);
  assert.equal(g.stage.chip.hidden, false);
  assert.equal(g.stage.chip.textContent, '▴ c943 error 0.150 µm');
  assert.equal(JSON.parse(s.storage.getItem(E.SETTINGS_KEY)).stage, 'hidden');
  g.stage.chip.fire('click', { stopPropagation() {} });
  assert.equal(s.map.stage, 'brief');
  assert.equal(g.root.hidden, false);
  assert.equal(g.stage.chip.hidden, true);
  // A cell's map turned off takes the chip with the legend.
  const record = s.map.cells.get('i:943').record;
  s.map.setStage('hidden');
  record.display.showError = false;
  s.map.setShown(record, false);
  assert.equal(g.stage.chip.hidden, true);
});

test('Display → Surface and Lighting draw the surface again with the look; colors and opacity recolor it', async () => {
  const { mesh, result } = meshAndResult();
  const s = setup({ result });
  s.map.surfaceDrawn(cell(), mesh, {});
  await flush();
  const draws = s.draws.length;
  s.look.set({ fill: 'wire' });
  assert.equal(s.draws.length, draws + 1, 'drawn again');
  s.look.set({ lighting: 'flat' });
  assert.equal(s.draws.length, draws + 2);
  s.look.set({ opacity: 0.5 });
  assert.equal(s.draws.length, draws + 2, 'only colored again');
  assert.equal(s.renderer.painted.get('i:943')[11], 0.5, 'the solid red vertex at half');
  s.look.set({ bigColor: '#00ff00' });
  const rgba = s.renderer.painted.get('i:943');
  assert.deepEqual([rgba[8], rgba[9], rgba[10]], [0, 1, 0], 'too big in the color picked');
  assert.match(s.map.legend.bar.style.background, /rgba\(0,255,0,0\.5\) 100%/);
});

test('Display → Ribbon draws the error along the skeleton, colors it in place, and Quiet puts the rings away', async () => {
  const { mesh, result } = meshAndResult();
  // The four vertices beside two links: the first link's worst is 0.4 too big, the second's 0.3 too small.
  mesh.vertices = Float32Array.from([1, 0, 0, 2, 0, 0, 3, 0, 0, 13, 0, 0]);
  const asked = [];
  const s = setup({
    result,
    skeleton: (record) => { asked.push(record.key); return Promise.resolve({ segments: [{ points_um: [[0, 0, 0], [10, 0, 0], [20, 0, 0]] }] }); },
  });
  const record = cell();
  s.map.surfaceDrawn(record, mesh, { technique: 'voxel2' });
  await flush();
  assert.equal(s.renderer.ribbons.size, 0, 'off to start');
  assert.equal(asked.length, 0, 'and the skeleton is not asked for');
  s.look.set({ ribbon: true, quiet: true });
  await flush();
  assert.deepEqual(asked, ['i:943']);
  const ribbon = s.renderer.ribbons.get('i:943');
  assert.ok(ribbon, 'the ribbon is drawn');
  assert.equal(ribbon.positions.length, 12, 'two links');
  assert.equal(ribbon.rgba.length, 8);
  // The worst link is drawn last: the first link (0.4 too big), red over blue.
  assert.deepEqual([...ribbon.positions.subarray(6, 12)], [0, 0, 0, 10, 0, 0]);
  assert.ok(ribbon.rgba[4] > ribbon.rgba[6], 'too big is red');
  assert.ok(ribbon.rgba[2] > ribbon.rgba[0], 'too small is blue');
  assert.ok(s.renderer.quiet.has('i:943'));
  // A color changes it in place; the width draws it again; the skeleton is asked for once.
  s.renderer.calls.length = 0;
  s.look.set({ bigColor: '#ff8a1f' });
  assert.ok(s.renderer.calls.some(([k]) => k === 'recolorErrorRibbon'));
  assert.ok(!s.renderer.calls.some(([k]) => k === 'setErrorRibbon'));
  s.look.set({ ribbonWidth: 8 });
  assert.deepEqual(s.renderer.calls.find(([k]) => k === 'setErrorRibbon'), ['setErrorRibbon', 'i:943', 8]);
  assert.equal(asked.length, 1);
  // Off: the ribbon goes and the rings come back, with the look or with the cell's map.
  s.look.set({ quiet: false });
  assert.ok(!s.renderer.quiet.has('i:943'));
  s.look.set({ quiet: true });
  record.display.showError = false;
  s.map.setShown(record, false);
  assert.equal(s.renderer.ribbons.size, 0);
  assert.ok(!s.renderer.quiet.has('i:943'));
});

test('Display → Whiskers draws a line from each rim point past the tolerance, colored by side; the gain and Hide within build them again', async () => {
  const { mesh, result } = meshAndResult();
  // Three rim points of one annotation: one agrees, one is 0.2 inside the render, one 0.2 outside it.
  const s = setup({ result });
  const record = cell();
  s.map.surfaceDrawn(record, mesh, { technique: 'voxel2' });
  await flush();
  assert.equal(s.renderer.whiskers.size, 0, 'off to start');
  s.look.set({ whiskers: true });
  const drawn = s.renderer.whiskers.get('i:943');
  assert.ok(drawn, 'the whiskers are drawn');
  assert.equal(drawn.positions.length, 12, 'two of the three rim points are past the tolerance');
  assert.equal(drawn.rgba.length, 8);
  assert.ok(drawn.rgba[0] > drawn.rgba[2], 'too big is red');
  assert.ok(drawn.rgba[6] > drawn.rgba[4], 'too small is blue');
  assert.equal(drawn.rgba[3], 1);
  // Five times the error: 0.2 um is drawn 1 um long.
  const length = Math.hypot(drawn.positions[3] - drawn.positions[0], drawn.positions[4] - drawn.positions[1]);
  assert.ok(Math.abs(length - 1) < 1e-5, `length ${length}`);
  // A color changes them in place; the gain builds them again, twice as long.
  s.renderer.calls.length = 0;
  s.look.set({ bigColor: '#ff8a1f' });
  assert.ok(s.renderer.calls.some(([k]) => k === 'recolorErrorWhiskers'));
  assert.ok(!s.renderer.calls.some(([k]) => k === 'setErrorWhiskers'));
  s.look.set({ whiskerGain: 10 });
  const longer = s.renderer.whiskers.get('i:943').positions;
  assert.ok(Math.abs(Math.hypot(longer[3] - longer[0], longer[4] - longer[1]) - 2) < 1e-5);
  // Hide within past every rim point's error leaves none; off takes them away with the map.
  s.map.setThreshold(0.3);
  assert.equal(s.renderer.whiskers.size, 0);
  s.map.setThreshold(0);
  assert.equal(s.renderer.whiskers.size, 1);
  record.display.showError = false;
  s.map.setShown(record, false);
  assert.equal(s.renderer.whiskers.size, 0);
});

test('the ribbon draws a link that is too big only between annotated sections in that surface\'s color', async () => {
  const { mesh, result } = meshAndResult();
  // The first link's too big is vertex 2's, which lies between sections; the second link is too small.
  // No rims: a rim too big beside the link would be error on an annotated section, and the link red.
  mesh.vertices = Float32Array.from([1, 0, 0, 2, 0, 0, 3, 0, 0, 13, 0, 0]);
  Object.assign(result, { rim_xyz: [], rim_signed_um: [], rim_ring: [], rim_um: [] });
  const s = setup({
    result, spans: null,
    skeleton: () => Promise.resolve({ segments: [{ points_um: [[0, 0, 0], [10, 0, 0], [20, 0, 0]] }] }),
  });
  s.map.surfaceDrawn(cell(), mesh, { technique: 'voxel2' });
  await flush();
  s.look.set({ ribbon: true });
  await flush();
  const colorOf = () => {
    const { positions, rgba } = s.renderer.ribbons.get('i:943');
    const first = positions[0] === 0 ? 0 : 1;  // the links are drawn worst last
    return { big: [...rgba.slice(4 * first, 4 * first + 4)], small: [...rgba.slice(4 * (1 - first), 4 * (1 - first) + 4)] };
  };
  const marked = colorOf();
  assert.ok(marked.big[1] > marked.big[0] && marked.big[1] > marked.big[2], `green: ${marked.big}`);
  assert.ok(marked.small[2] > marked.small[0], 'the too-small link is blue as ever');
  s.look.set({ spans: 'error' });
  await flush();
  const asError = colorOf();
  assert.ok(asError.big[0] > asError.big[2], 'as error, red');
  assert.equal(asError.big[3], marked.big[3], 'as strong either way');
  s.look.set({ spans: 'plain' });
  await flush();
  const plain = colorOf();
  assert.ok(Math.abs(plain.big[0] - plain.big[2]) < 0.1 && plain.big[3] <= 0.31, `agreeing, a faint line: ${plain.big}`);
});

test('Spots, in the legend, pins the worst spots on the cell and lists them; a row or a click on a pin flies there; Between and Hide within are followed', async () => {
  const { mesh, result } = meshAndResult();
  // Three spots: too big on the vertex between sections (vertex 2), too small at a rim, too big on a supported vertex.
  result.signed_spots = [
    { side: 1, xyz: [0, 1, 0], section: 12, annotation_id: 501, excess_um3: 0.5, share: 0.5, mean: 0.3, max: 0.4 },
    { side: -1, xyz: [1, 0, 0], section: 14, annotation_id: 502, excess_um3: 0.3, share: 0.3, mean: 0.15, max: 0.2 },
    { side: 1, xyz: [1, 1, 0], section: 15, annotation_id: 503, excess_um3: 0.1, share: 0.1, mean: 0.05, max: 0.06 },
  ];
  const flown = [];
  const s = setup({ result, spans: null });
  s.map.locate = (record, info) => flown.push([record.key, info.x, info.y, info.z]);
  s.map.surfaceDrawn(cell(), mesh, { technique: 'voxel2' });
  await flush();
  const g = s.map.legend;
  assert.equal(s.renderer.pins.size, 0, 'none until asked for');
  assert.equal(g.spots.hidden, true);
  assert.equal(g.spotsButton.hidden, false);
  s.map.setSpotsOpen(true);
  const pins = s.renderer.pins.get('i:943');
  assert.deepEqual(pins.map((p) => p.text), ['1', '2', '3']);
  assert.deepEqual(pins.map((p) => p.color), ['#3b73eb', '#db3838', '#3fae7a'], 'the sides, then between in its own color');
  assert.deepEqual(pins[2].xyz, [0, 1, 0]);
  const rows = () => g.spots.children.map((li) => li.children[0]?.children[1]?.textContent ?? li.textContent);
  assert.deepEqual(rows(), [
    '1. too small · to 0.20 µm · section 14',
    '2. too big · to 0.060 µm · section 15',
    '3. too big · to 0.40 µm · section 12 · between annotations',
  ]);
  assert.equal(g.spotsButton.textContent, 'Spots ▾');
  // A row flies to its pin and is marked.
  // The Section view, when open, is given the same point as an object (errorsection.js `setSectionAt`).
  const sent = [];
  s.map.pickedAt = (key, point) => sent.push(point);
  g.spots.children[0].children[0].fire('click');
  assert.deepEqual(sent, [{ x: 1, y: 0, z: 0 }]);
  assert.deepEqual(flown, [['i:943', 1, 0, 0]]);
  assert.equal(g.spots.children[0].children[0].getAttribute('aria-current'), 'true');
  // A click on a pin in the 3D view (the renderer names it by its place) is its row's click.
  s.renderer.onErrorPinClick('i:943', 2);
  assert.deepEqual(flown.at(-1), ['i:943', 0, 1, 0]);
  assert.equal(g.spots.children[2].children[0].getAttribute('aria-current'), 'true');
  assert.equal(g.spots.children[0].children[0].getAttribute('aria-current'), null);
  s.renderer.onErrorPinClick('i:943', 9);
  s.renderer.onErrorPinClick('i:none', 0);
  assert.equal(flown.length, 2, 'a pin that is not there does nothing');
  // As error: the server's order, largest first, and the first pin is red.  Agreeing: it is left out, the rest renumbered, and the list says so.
  s.look.set({ spans: 'error' });
  assert.equal(s.renderer.pins.get('i:943')[0].color, '#db3838');
  assert.deepEqual(s.renderer.pins.get('i:943')[0].xyz, [0, 1, 0]);
  s.look.set({ spans: 'plain' });
  assert.deepEqual(s.renderer.pins.get('i:943').map((p) => [p.text, p.xyz[0]]), [['1', 1], ['2', 1]]);
  assert.match(rows().at(-1), /^1 more between annotations/);
  // Hide within leaves out a spot whose worst is nearer than it.
  s.look.set({ spans: 'mark' });
  s.map.setThreshold(0.1);
  assert.equal(s.renderer.pins.get('i:943').length, 2);
  assert.match(rows().at(-1), /^1 more nearer than 0\.10 µm/);
  // Closed, or the map off: the pins go.
  s.map.setSpotsOpen(false);
  assert.equal(s.renderer.pins.size, 0);
  assert.equal(g.spots.hidden, true);
  s.map.setSpotsOpen(true);
  assert.equal(s.renderer.pins.size, 1);
  s.map.forget('i:943');
  assert.equal(s.renderer.pins.size, 0);
});

test('Display → Error in × radius paints the error over the local radius; the scale and Hide within change unit', async () => {
  const { mesh, result } = meshAndResult();
  const s = setup({ result });
  s.map.surfaceDrawn(cell(), mesh, { technique: 'voxel2' });
  await flush();
  assert.equal(s.map.unit(), 'µm');
  assert.equal(s.map.scale(), 0.4);
  s.map.setScale(0.3);
  s.map.setThreshold(0.1);
  const before = [...s.renderer.painted.get('i:943')];
  s.look.set({ measure: 'radius' });
  assert.equal(s.map.unit(), '× radius');
  // 0.4 um on a radius of 0.5 is 0.8; -0.3 on 2 is -0.15; the rims 0.2 on 2 are 0.1.  The typed scale and
  // Hide within were distances and are let go.
  assert.equal(s.map.pinned, null);
  assert.equal(s.map.threshold, 0);
  const values = s.map._values(s.map.cells.get('i:943'));
  assert.deepEqual([...values.surface].map((v) => Math.round(v * 1000) / 1000), [0, 0, 0.8, -0.15]);
  assert.equal(values.unit, 'r');
  // The map's own scale is the 98th percentile of its sizes, as the server's is in µm; one typed is a share.
  assert.ok(Math.abs(s.map.scale() - 0.15) < 1e-6, `scale ${s.map.scale()}`);
  s.map.setScale(1);
  assert.equal(s.map.umScale(), 0.4, 'the Section view keeps a distance');
  const after = s.renderer.painted.get('i:943');
  // The thin process (vertex 2) is as red as before; the wide one's -0.3 um is paler than it was.
  assert.ok(after[4 * 3 + 3] < before[4 * 3 + 3], 'the same miss on a wide annotation is fainter');
  assert.match(s.map.legend.middle.textContent, /× radius/);
  // A result from before the radii were sent stays in µm.
  const old = setup({ result: { ...result, vertex_radius_um: undefined } });
  old.look.set({ measure: 'radius' });
  old.map.surfaceDrawn(cell(), mesh, { technique: 'voxel2' });
  await flush();
  assert.equal(old.map.unit(), 'µm');
});

test('the surface between annotated sections is drawn in its own color to start; Display → Between draws it as error or as agreeing; the legend says how much it is', async () => {
  const { mesh, result } = meshAndResult();
  const s = setup({ result, spans: null });
  s.map.surfaceDrawn(cell(), mesh, { technique: 'voxel2' });
  await flush();
  const colorsNow = () => [...s.renderer.painted.get('i:943')];
  assert.equal(s.look.get().spans, 'mark');
  const marked = colorsNow();
  assert.ok(marked[9] > marked[8] && marked[9] > marked[10], 'its own color, green to start');
  assert.match(s.map.legend.brief.textContent, /between annotations \d+ % of the surface · 100 % of too big/);
  assert.match(s.map.legend.stats.textContent, /between annotations/);
  s.look.set({ spans: 'error' });
  const asError = colorsNow();
  assert.ok(asError[8] > asError[10], 'as error, the span is red');
  assert.equal(marked[11], asError[11], 'its own color was as strong as its error is');
  assert.deepEqual(marked.slice(12), asError.slice(12), 'the too-small vertex is the same either way');
  s.look.set({ spans: 'plain' });
  const plain = colorsNow();
  assert.deepEqual(plain.slice(8, 12), plain.slice(0, 4), 'drawn as where they agree');
  // A result with no gap along Z has nothing to tell apart: drawn as error, and the legend says nothing.
  const bare = setup({ result: { ...result, axial_um: [] }, spans: null });
  bare.map.surfaceDrawn(cell(), mesh, { technique: 'voxel2' });
  await flush();
  assert.ok(!/between annotations/.test(bare.map.legend.brief.textContent));
  const c = bare.renderer.painted.get('i:943');
  assert.ok(c[8] > c[10]);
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
