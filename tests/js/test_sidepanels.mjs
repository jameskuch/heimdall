// Display & context and the render options in the left column (static/js/sidepanels.js,
// 2.187.0): the bar's halves, one panel over the cell list at a time, a press off it folding
// it, the docked column and its divider, and the see-through column at Compact.  The real
// layout, drags and fades are tools/check_app.py's `sidepanels` section, in a browser.
//
//     node tests/js/test_sidepanels.mjs
//
// Dependency free: the elements, the page and its storage are stand-ins.
// tests/unit/test_js.py runs it with the other suites.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(here, '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const m = await import(pathToFileURL(path.join(jsDir, 'sidepanels.js')).href);

let failures = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`ok   ${name}`);
  } catch (err) {
    failures += 1;
    console.log(`FAIL ${name}\n     ${err.stack}`);
  }
}

const memory = (init = {}) => {
  const map = new Map(Object.entries(init));
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), map };
};

test('prefs: undocked, an even split by default; anything unreadable is the default', () => {
  assert.deepEqual(m.readPrefs(memory()), { docked: false, split: 0.5 });
  assert.deepEqual(m.readPrefs(memory({ [m.PREFS_KEY]: '{oops' })), { docked: false, split: 0.5 });
  assert.deepEqual(m.readPrefs(null), { docked: false, split: 0.5 });
  const store = memory();
  assert.equal(m.writePrefs(store, { docked: true, split: 0.3 }), true);
  assert.deepEqual(m.readPrefs(store), { docked: true, split: 0.3 });
  assert.equal(m.writePrefs({ setItem() { throw new Error('private'); } }, { docked: true }), false);
});

test('the split stays in range', () => {
  assert.equal(m.clampSplit(0.01), m.SPLIT.min);
  assert.equal(m.clampSplit(2), m.SPLIT.max);
  assert.equal(m.clampSplit('x'), 0.5);
  assert.equal(m.clampSplit(0.4), 0.4);
});

test('the divider: the pointer\'s share of the column, each panel kept 72 px or more', () => {
  assert.equal(m.splitAt(300, 100, 400), 0.5);
  assert.equal(m.splitAt(100, 100, 1000), 0.12);          // the floor (72 px is less than 12 %)
  assert.ok(Math.abs(m.splitAt(110, 100, 400) - 72 / 400) < 1e-9);   // 72 px of 400
  assert.ok(Math.abs(m.splitAt(495, 100, 400) - (1 - 72 / 400)) < 1e-9);
  assert.equal(m.splitAt(10, 0, 0), 0.5);
});

test('see-through only docked, at Compact', () => {
  assert.equal(m.seeThrough({ docked: true, tier: 'compact' }), true);
  assert.equal(m.seeThrough({ docked: true, tier: 'regular' }), false);
  assert.equal(m.seeThrough({ docked: false, tier: 'compact' }), false);
});

test('the body\'s classes: one of over, docked or see-through, and none with nothing shown', () => {
  const none = { display: false, render: false };
  const one = { display: true, render: false };
  assert.deepEqual(m.classesFor({ docked: false, tier: 'regular', shown: none }),
    { 'panels-docked': false, 'panels-see-through': false, 'panels-over': false });
  assert.deepEqual(m.classesFor({ docked: false, tier: 'compact', shown: one }),
    { 'panels-docked': false, 'panels-see-through': false, 'panels-over': true });
  assert.deepEqual(m.classesFor({ docked: true, tier: 'regular', shown: one }),
    { 'panels-docked': true, 'panels-see-through': false, 'panels-over': false });
  assert.deepEqual(m.classesFor({ docked: true, tier: 'compact', shown: one }),
    { 'panels-docked': false, 'panels-see-through': true, 'panels-over': false });
});

test('a press in what a panel opened in the body leaves it open', () => {
  const at = (selectors) => ({ closest: (s) => (selectors.some((x) => s.split(', ').includes(x)) ? {} : null) });
  for (const s of ['.sel-pop', '.help-pop', 'dialog', '.menu-pop', '.color-pop', '#toggle-render', '#pop-display']) {
    assert.equal(m.keepsOpen(at([s])), true, s);
  }
  assert.equal(m.keepsOpen(at(['canvas'])), false);
  assert.equal(m.keepsOpen(null), false);
});

const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });

test('over the list: its top to the bar; with the list hidden, at the content\'s left under the tabs', () => {
  const layout = rect(0, 50, 1400, 800);
  const sidebar = rect(0, 50, 320, 800);
  const bar = rect(0, 822, 320, 28);
  const content = rect(326, 50, 1074, 800);
  const views = rect(326, 90, 1074, 760);
  assert.deepEqual(m.overBox({ layout, sidebar, bar, content, views, listShown: true }),
    { left: 0, top: 0, width: 320, height: 772 });
  assert.deepEqual(m.overBox({ layout, sidebar, bar, content: rect(16, 50, 1384, 800), views: rect(16, 90, 1384, 760),
    listShown: false, listWidth: 340 }), { left: 16, top: 40, width: 340, height: 760 });
  // A 220 px list (narrow windows) still gets a panel 280 px wide.
  assert.equal(m.overBox({ layout, sidebar: rect(0, 50, 220, 800), bar, content, views, listShown: true }).width, 280);
});

test('the see-through column: at the content\'s left, under the tab row', () => {
  assert.deepEqual(m.seeThroughBox({ layout: rect(0, 50, 1190, 570), content: rect(74, 50, 1116, 570),
    views: rect(74, 90, 1116, 530) }), { left: 74, top: 40, height: 530 });
  // The list open over the content: right of it.
  assert.equal(m.seeThroughBox({ layout: rect(0, 50, 1190, 570), content: rect(74, 50, 1116, 570),
    views: rect(74, 90, 1116, 530), sidebar: rect(0, 90, 320, 530) }).left, 320);
  // On the 3D render, down to the foot of the view: its toolbar stays in reach.
  assert.equal(m.seeThroughBox({ layout: rect(0, 50, 1190, 570), content: rect(74, 50, 1116, 570),
    views: rect(74, 90, 1116, 530), viewport: rect(74, 90, 1116, 480) }).height, 480);
});

// The class, with stand-in elements.
function element(id) {
  const listeners = {};
  const classes = new Set();
  const attrs = {};
  return {
    id, hidden: false, title: '', textContent: '', listeners, attrs,
    style: { props: {}, setProperty(k, v) { this.props[k] = v; }, removeProperty(k) { delete this[k]; } },
    classList: {
      toggle: (c, on) => { if (on ?? !classes.has(c)) classes.add(c); else classes.delete(c); },
      add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c),
    },
    setAttribute: (k, v) => { attrs[k] = v; },
    getAttribute: (k) => attrs[k],
    addEventListener: (type, fn) => { listeners[type] = fn; },
    querySelector: () => null,
    contains: (t) => t === id || t?.inside === id,
    getBoundingClientRect: () => rect(0, 0, 300, 600),
    click() { listeners.click?.(); },
  };
}

function page({ store = memory(), tier = 'regular', displayOut = false } = {}) {
  const docListeners = {};
  const body = element('body');
  const doc = {
    body, defaultView: null, documentElement: { style: { getPropertyValue: () => '' } },
    addEventListener: (type, fn) => { docListeners[type] = fn; },
  };
  const shown = { display: false, render: false };
  const calls = [];
  const hook = (id) => ({
    shown: () => shown[id],
    out: () => (id === 'display' ? displayOut : false),
    open: () => { calls.push(`open ${id}`); shown[id] = true; },
    close: () => { calls.push(`close ${id}`); shown[id] = false; },
    pop: () => { calls.push(`pop ${id}`); },
  });
  const ids = ['root', 'display-slot', 'render-slot', 'divider', 'bar', 'half-display', 'half-render',
    'pop-display', 'pop-render', 'dock', 'layout', 'sidebar', 'content', 'views'];
  const el = Object.fromEntries(ids.map((id) => [id, element(id)]));
  const sp = new m.SidePanels({
    doc, store, tier, root: el.root, slots: { display: el['display-slot'], render: el['render-slot'] },
    divider: el.divider, bar: el.bar, halves: { display: el['half-display'], render: el['half-render'] },
    pops: { display: el['pop-display'], render: el['pop-render'] }, dockButton: el.dock,
    layout: el.layout, sidebar: el.sidebar, content: el.content, views: el.views,
    panels: { display: hook('display'), render: hook('render') },
  });
  const press = (target) => docListeners.pointerdown({ target });
  return { sp, el, shown, calls, body, press, store };
}

test('a half opens its panel over the list, the other closing it; a second click folds it', () => {
  const { sp, el, shown, body } = page();
  el['half-display'].click();
  assert.deepEqual(shown, { display: true, render: false });
  assert.equal(body.classList.contains('panels-over'), true);
  assert.equal(el['half-display'].getAttribute('aria-expanded'), 'true');
  assert.equal(el.root.hidden, false);
  assert.equal(el['render-slot'].hidden, true);
  el['half-render'].click();
  assert.deepEqual(shown, { display: false, render: true });
  el['half-render'].click();
  assert.deepEqual(shown, { display: false, render: false });
  assert.equal(el.root.hidden, true);
  assert.equal(body.classList.contains('panels-over'), false);
  assert.equal(sp.open, false);
});

test('a press off the panel folds it; on it, on the bar or in a list it opened does not', () => {
  const { el, shown, press } = page();
  el['half-render'].click();
  press({ inside: 'root', closest: () => null });
  press({ inside: 'bar', closest: () => null });
  press({ closest: (s) => (s.includes('.sel-pop') ? {} : null) });
  assert.equal(shown.render, true);
  press({ closest: () => null });
  assert.equal(shown.render, false);
});

test('docked: both show, a press off them folds nothing, the halves show or hide each; undocked, both fold', () => {
  const { sp, el, shown, press, body, store } = page();
  el.dock.click();
  assert.deepEqual(shown, { display: true, render: true });
  assert.equal(body.classList.contains('panels-docked'), true);
  assert.equal(el.divider.hidden, false);
  assert.equal(el.dock.getAttribute('aria-pressed'), 'true');
  assert.equal(m.readPrefs(store).docked, true);
  press({ closest: () => null });
  assert.deepEqual(shown, { display: true, render: true });
  el['half-display'].click();
  assert.deepEqual(shown, { display: false, render: true });
  assert.equal(el.divider.hidden, true);
  el['half-display'].click();
  assert.deepEqual(shown, { display: true, render: true });
  sp.setDocked(false);
  assert.deepEqual(shown, { display: false, render: false });
  assert.equal(m.readPrefs(store).docked, false);
});

test('docked at Compact is see-through, not a column of the grid', () => {
  const { sp, body } = page({ tier: 'compact' });
  sp.setDocked(true);
  assert.equal(body.classList.contains('panels-see-through'), true);
  assert.equal(body.classList.contains('panels-docked'), false);
  sp.setTier('regular');
  assert.equal(body.classList.contains('panels-docked'), true);
  assert.equal(body.classList.contains('panels-see-through'), false);
});

test('a panel in its own window: its half fronts the window, its ⧉ is outlined, docking leaves it there', () => {
  const { sp, el, calls, shown } = page({ displayOut: true });
  el['half-display'].click();
  assert.deepEqual(calls, ['pop display']);
  sp.sync();
  assert.equal(el['pop-display'].getAttribute('aria-pressed'), 'true');
  assert.equal(el['pop-render'].getAttribute('aria-pressed'), 'false');
  el['pop-render'].click();
  assert.equal(calls.at(-1), 'pop render');
  sp.setDocked(true);
  assert.deepEqual(shown, { display: false, render: true });
});

test('the split is kept, and the divider says it', () => {
  const store = memory({ [m.PREFS_KEY]: JSON.stringify({ docked: false, split: 0.3 }) });
  const { sp, el } = page({ store });
  assert.equal(el.root.style.props['--sp-split'], '30.00%');
  assert.equal(el.divider.getAttribute('aria-valuenow'), '30');
  el.divider.listeners.keydown({ key: 'ArrowDown', preventDefault() {} });
  assert.ok(Math.abs(sp.split - 0.35) < 1e-9);
  assert.ok(Math.abs(m.readPrefs(store).split - 0.35) < 1e-9);
  el.divider.listeners.dblclick();
  assert.equal(sp.split, 0.5);
});

if (failures) {
  console.log(`${failures} failed`);
  process.exit(1);
}
console.log('all passed');
