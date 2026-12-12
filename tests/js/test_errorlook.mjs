// Tests for errorlook.js: the page's one look for error maps (2.82.0), kept and shared; the rims
// as dots or a line and their colors; the Display panel, built against a small fake DOM.
//
// Run: node tests/js/test_errorlook.mjs

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'sbfsem_web', 'static', 'js');

// -- a fake DOM: what displayPanel uses -----------------------------------------------------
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
    this.textContent = ''; this.value = ''; this.checked = false; this.type = '';
  }
  set className(v) { this.classList = new FakeClassList(); for (const c of String(v).split(/\s+/)) if (c) this.classList.add(c); }
  get className() { return [...this.classList.set].join(' '); }
  append(...nodes) { this.children.push(...nodes); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(fn); }
  fire(type, event = {}) { for (const fn of this.listeners.get(type) || []) fn(event); }
}
globalThis.document = { createElement: (tag) => new FakeEl(tag), activeElement: null };

const L = await import(pathToFileURL(path.join(jsDir, 'errorlook.js')).href);
const P = await import(pathToFileURL(path.join(jsDir, 'errorpaint.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

function memoryStore() {
  const items = new Map();
  return {
    items,
    getItem: (k) => (items.has(k) ? items.get(k) : null),
    setItem: (k, v) => { items.set(k, String(v)); },
  };
}

test('the look starts as the error map did before the panel, and its rims as 3 px dots by their error', () => {
  assert.deepEqual({ ...L.normalizeErrorDisplay(null) }, { ...L.ERROR_DISPLAY });
  assert.equal(L.ERROR_DISPLAY.agree, P.AGREE_OPACITY);
  assert.equal(L.ERROR_DISPLAY.solidAt, P.SOLID_AT);
  assert.equal(L.ERROR_DISPLAY.ghost, P.HIDDEN_OPACITY);
  assert.equal(L.ERROR_DISPLAY.rimStyle, 'dots');
  assert.equal(L.ERROR_DISPLAY.rimPaint, 'error');
  assert.ok(Object.isFrozen(L.normalizeErrorDisplay({})));
});

test('the store keeps the look, answers one object until it changes, tells its subscribers, and adopts only when it has none', () => {
  const storage = memoryStore();
  const store = new L.LookStore(storage);
  assert.equal(store.owned, false);
  const first = store.get();
  assert.equal(store.get(), first, 'the same object until a change');
  const heard = [];
  const off = store.subscribe((next, was) => heard.push([next, was]));
  assert.equal(store.set({ agree: 0.125 }), false, 'nothing changed: nothing told');
  assert.equal(heard.length, 0);
  assert.equal(store.set({ rimStyle: 'line', rimSize: 5 }), true);
  assert.equal(heard.length, 1);
  assert.equal(heard[0][1], first);
  assert.equal(heard[0][0], store.get());
  assert.notEqual(store.get(), first);
  assert.equal(JSON.parse(storage.getItem(L.LOOK_KEY)).rimStyle, 'line');
  // Another page reads it back; a set that came from a stranger's hand is made safe.
  const again = new L.LookStore(storage);
  assert.equal(again.owned, true);
  assert.equal(again.get().rimStyle, 'line');
  assert.equal(again.get().rimSize, 5);
  assert.equal(again.adopt({ rimStyle: 'dots' }), false, 'it has a look of its own');
  // A browser with none takes Render compare's.
  const fresh = new L.LookStore(memoryStore());
  assert.equal(fresh.adopt({ colors: 'size', agree: 9 }), true);
  assert.equal(fresh.get().colors, 'size');
  assert.equal(fresh.get().agree, 1);
  assert.equal(fresh.adopt({ colors: 'side' }), false, 'once only');
  off();
  store.set({ rimSize: 6 });
  assert.equal(heard.length, 1, 'unsubscribed');
  // A store that refuses to write keeps the look in memory.
  const refusing = new L.LookStore({ getItem: () => '{not json', setItem: () => { throw new Error('full'); } });
  assert.deepEqual({ ...refusing.get() }, { ...L.ERROR_DISPLAY });
  assert.equal(refusing.set({ rimStroke: 1 }), true);
  assert.equal(refusing.get().rimStroke, 1);
});

test('only a change in what the rims are drawn as draws them again; a color change rewrites them', () => {
  const a = L.normalizeErrorDisplay({});
  for (const key of ['rims', 'rimSize', 'rimStyle', 'rimStroke', 'rimStrokeColor']) {
    const value = { rims: false, rimSize: 4, rimStyle: 'line', rimStroke: 1, rimStrokeColor: '#ff0000' }[key];
    assert.equal(L.rimsRedrawn(a, L.normalizeErrorDisplay({ [key]: value })), true, key);
  }
  for (const patch of [{ rimPaint: 'fixed' }, { rimColor: '#00ff00' }, { agree: 0 }, { colors: 'size' }]) {
    assert.equal(L.rimsRedrawn(a, L.normalizeErrorDisplay(patch)), false, JSON.stringify(patch));
  }
});

test('a line joins each annotation\'s rim points in order and closes it; one point draws nothing, two one segment', () => {
  const xyz = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, /* ring 9 */ 5, 5, 5, 6, 6, 6, /* ring 3 */ 7, 7, 7];
  const ring = [4, 4, 4, 4, 9, 9, 3];
  const { positions, ends, count } = L.rimSegments(xyz, ring);
  assert.equal(count, 5);
  assert.deepEqual(Array.from(ends), [0, 1, 1, 2, 2, 3, 3, 0, 4, 5]);
  assert.deepEqual(Array.from(positions.slice(18, 24)), [0, 1, 0, 0, 0, 0], 'the closing segment');
  assert.deepEqual(Array.from(positions.slice(24, 30)), [5, 5, 5, 6, 6, 6]);
  assert.equal(L.rimSegments(xyz, null).count, 0);
  assert.equal(L.rimSegments([], []).count, 0);
});

test('the rims by error are the map\'s colors, by side or by size; one color is that color, solid, in linear light', () => {
  const values = [0.2, -0.2, 0, 0.01];
  const opts = { tolerance: 0.035, threshold: 0, agree: 0.2, solidAt: 0.5, ghost: 0.04 };
  const side = L.normalizeErrorDisplay({});
  assert.deepEqual(Array.from(L.rimPaint(values, 0.3, null, opts, side)), Array.from(P.signedErrorPaint(values, 0.3, null, opts)));
  const size = L.normalizeErrorDisplay({ colors: 'size' });
  assert.deepEqual(Array.from(L.rimPaint(values, 0.3, null, opts, size)), Array.from(P.sizeErrorPaint(values, 0.3, null, opts)));
  assert.deepEqual(Array.from(L.lookPaint(values, 0.3, null, opts, size)), Array.from(P.sizeErrorPaint(values, 0.3, null, opts)));
  const fixed = L.normalizeErrorDisplay({ rimPaint: 'fixed', rimColor: '#ff8000' });
  const rgba = L.rimPaint(values, 0.3, null, opts, fixed);
  const [r, g, b] = L.hexToLinear('#ff8000');
  assert.equal(r, 1);
  assert.ok(Math.abs(g - 0.2158605) < 1e-6, `128/255 in linear light: ${g}`);
  assert.equal(b, 0);
  for (let i = 0; i < values.length; i += 1) {
    assert.deepEqual(Array.from(rgba.slice(4 * i, 4 * i + 4)), Array.from(Float32Array.from([r, g, b, 1])));
  }
  assert.equal(L.rimPaint(values, 0.3, rgba, opts, fixed), rgba, 'its buffer reused');
  assert.deepEqual(L.rimStyleOf(L.normalizeErrorDisplay({ rimStyle: 'line', rimSize: 4, rimStroke: 1, rimStrokeColor: '#ffffff' })),
    { style: 'line', size: 4, stroke: 1, strokeColor: '#ffffff' });
});

test('the Display panel sets what it shows, and shows what is set: every row, the rims\' rows greyed with the rims off', () => {
  const changes = [];
  let toggled = 0;
  const helps = [];
  const ui = L.displayPanel({
    onChange: (patch) => changes.push(patch), onToggle: () => { toggled += 1; },
    help: (node, text) => { helps.push(text); node.dataset.help = text; return node; },
  });
  assert.equal(ui.root.hidden, true);
  ui.button.fire('click', {});
  assert.equal(toggled, 1);
  let look = L.normalizeErrorDisplay({});
  L.syncDisplayPanel(ui, look, { open: true, tolerance: 0.035 });
  assert.equal(ui.root.hidden, false);
  assert.equal(ui.button.textContent, 'Display ▾');
  assert.equal(ui.values.rimSize.out.textContent, '3 px');
  assert.equal(ui.values.rimStroke.out.textContent, 'none');
  assert.equal(ui.values.rimStrokeColor.color.value, '#000000');
  assert.equal(ui.values.rimStrokeColor.color.disabled, true, 'no stroke: its color greyed');
  assert.equal(ui.values.rimColor.color.value, '#ffffff');
  assert.deepEqual(ui.values.rimStyle.buttons.map((b) => b.classList.contains('on')), [true, false]);
  assert.deepEqual(ui.values.rimPaint.buttons.map((b) => b.classList.contains('on')), [true, false]);
  assert.equal(ui.values.tolerance.buttons[0].textContent, '±0.035 µm');
  assert.equal(ui.reset.disabled, true);
  // Each control says what it sets.
  ui.values.rimStyle.buttons[1].fire('click', {});
  ui.values.rimSize.input.value = '5';
  ui.values.rimSize.input.fire('input');
  ui.values.rimStroke.input.value = '3';
  ui.values.rimStroke.input.fire('input');
  ui.values.rimStrokeColor.color.value = '#ffffff';
  ui.values.rimStrokeColor.color.fire('input');
  ui.values.rimColor.color.value = '#00ff00';
  ui.values.rimColor.color.fire('input');
  ui.values.rimPaint.buttons[0].fire('click', {});
  assert.deepEqual(changes, [
    { rimStyle: 'line' }, { rimSize: 5 }, { rimStroke: 1.5 }, { rimStrokeColor: '#ffffff' },
    { rimPaint: 'fixed', rimColor: '#00ff00' }, { rimPaint: 'error' },
  ]);
  look = L.normalizeErrorDisplay({ rimStyle: 'line', rimSize: 5, rimStroke: 1.5, rimStrokeColor: '#ffffff', rims: false });
  L.syncDisplayPanel(ui, look, { open: true });
  assert.equal(ui.values.rimStroke.out.textContent, '1.5 px');
  assert.equal(ui.values.rimStroke.input.value, '3');
  assert.equal(ui.values.rimSize.input.disabled, true, 'the rims off: their rows greyed');
  assert.ok(ui.values.rimStyle.buttons.every((b) => b.disabled));
  assert.equal(ui.values.tolerance.buttons[0].textContent, 'Gap', 'no tolerance known');
  assert.equal(ui.reset.disabled, false);
  ui.reset.fire('click', {});
  assert.deepEqual(changes.at(-1), { ...L.ERROR_DISPLAY });
  assert.ok(helps.some((t) => /line around each annotation/.test(t)));
  // A Difference's panel: what it follows (2.83.0: the palette and the surface too), and its Reset only those.
  const diff = L.displayPanel({ kind: 'diff', onChange: (patch) => changes.push(patch) });
  assert.deepEqual(Object.keys(diff.values).sort(), ['agree', 'agreeColor', 'bigColor', 'fill', 'lighting', 'opacity', 'smallColor', 'solidAt']);
  assert.deepEqual([...L.DIFF_KEYS].sort(), ['agree', 'agreeColor', 'bigColor', 'fill', 'lighting', 'opacity', 'smallColor', 'solidAt']);
  L.syncDisplayPanel(diff, look, { open: true });
  assert.equal(diff.reset.disabled, true, 'what it follows is as it starts');
  diff.reset.fire('click', {});
  assert.deepEqual(changes.at(-1), Object.fromEntries(L.DIFF_KEYS.map((k) => [k, L.ERROR_DISPLAY[k]])));
  // Closed, it shows nothing and changes no value.
  L.syncDisplayPanel(ui, look, { open: false });
  assert.equal(ui.root.hidden, true);
  assert.equal(ui.button.textContent, 'Display ▸');
});

test('the surface\'s look (2.82.0): colors, opacity, filled or wire, lit or flat, kept safe; the defaults paint as before, to the bit', () => {
  const look = L.normalizeErrorDisplay({ smallColor: '#00FF00', agreeColor: 'grey', bigColor: '#123456',
    opacity: 0.333, fill: 'both', lighting: 'flat' });
  assert.equal(look.smallColor, '#00ff00');
  assert.equal(look.agreeColor, L.ERROR_DISPLAY.agreeColor);
  assert.equal(look.opacity, 0.35, 'onto its 5 % step');
  assert.equal(look.fill, 'both');
  assert.equal(look.lighting, 'flat');
  assert.equal(L.normalizeErrorDisplay({ fill: 'mesh', lighting: 'dark', opacity: 0 }).fill, 'solid');
  assert.equal(L.normalizeErrorDisplay({ opacity: 0 }).opacity, 0.05, 'never invisible');
  // The default colors are the paint's own stops: the default look paints as the paint does alone.
  const values = Float64Array.from([-0.5, -0.2, -0.04, 0, 0.03, 0.1, 0.25, 0.5, Number.NaN]);
  const opts = { tolerance: 0.035, threshold: 0.02, agree: 0.125, solidAt: 0.5, ghost: 0.04 };
  for (const colors of ['side', 'size']) {
    const d = L.normalizeErrorDisplay({ colors });
    const alone = (colors === 'size' ? P.sizeErrorPaint : P.signedErrorPaint)(values, 0.4, null, opts);
    assert.deepEqual(Array.from(L.lookPaint(values, 0.4, null, opts, d)), Array.from(alone));
    const bar = (colors === 'size' ? P.sizeFaintGradient : P.signedFaintGradient)(0.4, opts);
    assert.equal(L.lookGradient(0.4, opts, d), bar);
  }
  // A color picked is drawn as the bar draws it; the opacity scales every vertex.
  const picked = L.normalizeErrorDisplay({ bigColor: '#ff8000', smallColor: '#000080', opacity: 0.5 });
  const rgba = L.lookPaint(Float64Array.from([1, -1, 0]), 0.4, null, {}, picked);
  assert.deepEqual(Array.from(rgba.slice(0, 4)).map((v) => +v.toFixed(4)), [1, +(128 / 255).toFixed(4), 0, 0.5]);
  assert.deepEqual(Array.from(rgba.slice(4, 8)).map((v) => +v.toFixed(4)), [0, 0, +(128 / 255).toFixed(4), 0.5]);
  assert.match(L.lookGradient(0.4, {}, picked), /rgba\(255,128,0,0\.5\) 100%/);
  // By size with another too-big color runs through the two mixed, not amber.
  const sized = L.paintOf(L.normalizeErrorDisplay({ colors: 'size', bigColor: '#ffffff' }));
  assert.deepEqual(sized.ramp[2], [1, 1, 1]);
  assert.ok(sized.ramp[1].every((c, i) => Math.abs(c - (P.ERROR_STOPS[0][i] + 1) / 2) < 1e-12));
  assert.equal(L.paintOf(L.ERROR_DISPLAY).ramp[1], P.ERROR_STOPS[1], 'amber with the default red');
});

test('Surface and Lighting: which parts show and the finish, and when the surface is drawn again', () => {
  const d = L.ERROR_DISPLAY;
  assert.deepEqual(L.surfaceParts(d, { surface: true, wire: false }), { surface: true, wire: false });
  assert.deepEqual(L.surfaceParts({ ...d, fill: 'wire' }, { surface: true, wire: false }), { surface: false, wire: true });
  assert.deepEqual(L.surfaceParts({ ...d, fill: 'both' }, { surface: true, wire: false }), { surface: true, wire: true });
  assert.deepEqual(L.surfaceParts({ ...d, fill: 'both' }, { surface: false, wire: false }), { surface: false, wire: true },
    'the layer\'s own Surface box off stays off');
  assert.equal(L.lookFinish(d, 'Satin'), 'Satin');
  assert.equal(L.lookFinish({ ...d, lighting: 'flat' }, 'Satin'), 'Unlit');
  assert.ok(L.surfaceRedrawn(d, { ...d, fill: 'wire' }));
  assert.ok(L.surfaceRedrawn(d, { ...d, lighting: 'flat' }));
  assert.ok(!L.surfaceRedrawn(d, { ...d, opacity: 0.5, bigColor: '#ffffff' }));
});

test('the legend\'s stages: brief by default, a step at a time, the chip only when hidden', () => {
  assert.deepEqual([...L.LEGEND_STAGES], ['hidden', 'brief', 'full']);
  assert.equal(L.legendStage('nope'), 'brief');
  assert.equal(L.stepStage('brief', 1), 'full');
  assert.equal(L.stepStage('full', 1), 'full');
  assert.equal(L.stepStage('brief', -1), 'hidden');
  assert.equal(L.stepStage('hidden', -1), 'hidden');
  const asked = [];
  const ui = L.stageControls({ onStage: (st) => asked.push(st) });
  const root = new FakeEl('div');
  L.syncStage(ui, root, 'brief', { chip: 'error 0.150 µm' });
  assert.ok(root.classList.contains('stage-brief'));
  assert.equal(ui.chip.hidden, true);
  ui.more.fire('click', { stopPropagation() {} });
  ui.less.fire('click', { stopPropagation() {} });
  assert.deepEqual(asked, ['full', 'hidden']);
  L.syncStage(ui, root, 'hidden', { chip: 'error 0.150 µm' });
  assert.ok(root.classList.contains('stage-hidden') && !root.classList.contains('stage-brief'));
  assert.equal(ui.chip.hidden, false);
  assert.equal(ui.chip.textContent, '▴ error 0.150 µm');
  assert.equal(ui.less.disabled, true);
  ui.chip.fire('click', { stopPropagation() {} });
  assert.equal(asked.at(-1), 'brief');
  L.syncStage(ui, root, 'hidden', { shown: false });
  assert.equal(ui.chip.hidden, true, 'nothing to show: no chip');
  // The brief lines: the sides, then the distance.
  const dev = { signed: { tolerance_um: 0.045, too_big_share: 0.82, too_small_share: 0.004, too_big_mean_um: 0.203,
    too_small_mean_um: 0.05 }, deviation: { mean_um: 0.197, p95_um: 0.5, max_um: 0.75 } };
  assert.deepEqual(L.legendBrief(dev, { sides: true }), [
    'too big 82 % (0.203) · too small 0.4 % (0.050) · within ±0.045 18 %',
    'error 0.197 µm mean · p95 0.50 · max 0.75 µm']);
  assert.deepEqual(L.legendBrief(dev, { sides: false }), ['error 0.197 µm mean · p95 0.50 · max 0.75 µm']);
  assert.equal(L.overallError(dev), 0.197);
  assert.equal(L.overallError({}), null);
});

test('the panel\'s surface rows: the palette, Filled/Wire/Both, Opacity and Lit/Flat send their keys', () => {
  const changes = [];
  const ui = L.displayPanel({ kind: 'error', onChange: (c) => changes.push(c) });
  ui.values.fill.buttons.find((b) => b.dataset.value === 'both').fire('click', { stopPropagation() {} });
  ui.values.lighting.buttons.find((b) => b.dataset.value === 'flat').fire('click', { stopPropagation() {} });
  ui.values.opacity.input.value = '40';
  ui.values.opacity.input.fire('input');
  ui.values.bigColor.color.value = '#00ff00';
  ui.values.bigColor.color.fire('input');
  assert.deepEqual(changes, [{ fill: 'both' }, { lighting: 'flat' }, { opacity: 0.4 }, { bigColor: '#00ff00' }]);
  const look = L.normalizeErrorDisplay({ colors: 'size', opacity: 0.4, fill: 'both' });
  L.syncDisplayPanel(ui, look, { open: true });
  assert.equal(ui.values.opacity.out.textContent, '40 %');
  assert.equal(ui.values.smallColor.color.disabled, true, 'by size has no too-small color');
  assert.ok(ui.values.fill.buttons.find((b) => b.dataset.value === 'both').classList.contains('on'));
  assert.equal(ui.reset.disabled, false);
  // A Difference's panel has them too (2.83.0), and its too-small color is never greyed: it always has two sides.
  const diff = L.displayPanel({ kind: 'diff', onChange: (c) => changes.push(c) });
  diff.values.fill.buttons.find((b) => b.dataset.value === 'wire').fire('click', { stopPropagation() {} });
  assert.deepEqual(changes.at(-1), { fill: 'wire' });
  L.syncDisplayPanel(diff, look, { open: true });
  assert.equal(diff.values.smallColor.color.disabled, false);
  assert.equal(diff.values.opacity.out.textContent, '40 %');
  assert.equal(diff.values.colors, undefined, 'no By side / By size: a Difference is by side');
  assert.equal(diff.values.rims, undefined);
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
