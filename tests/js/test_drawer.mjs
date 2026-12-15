// A panel that folds to its header (static/js/drawer.js, 2.85.0): open or folded as
// kept per panel, the default from the markup, a panel that keeps nothing, and the
// line it shows while folded.  The page itself (the Stratification statistics and
// method note, the Connectivity query) is tools/check_app.py's.
//
//     node tests/js/test_drawer.mjs
//
// Dependency free: the elements and the storage are stand-ins.
// tests/unit/test_js.py runs it with the other suites.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const { Drawer, keptOpen, keepOpen, DRAWER_KEY } = await import(pathToFileURL(path.join(jsDir, 'drawer.js')).href);

const storage = (map = new Map()) => ({
  map,
  getItem: (k) => (map.has(k) ? map.get(k) : null),
  setItem: (k, v) => map.set(k, String(v)),
});

/** A `.drawer` with its head, body and summary, as much of them as Drawer touches. */
function section({ name = 'stats', open = 'true', keep } = {}) {
  const classes = new Set();
  const attrs = {};
  const listeners = {};
  const head = {
    setAttribute: (k, v) => { attrs[k] = v; },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    click: () => listeners.click?.(),
  };
  const body = { hidden: false };
  const summaryEl = { textContent: '', title: '' };
  const el = {
    dataset: { drawer: name, open, ...(keep === undefined ? {} : { keep }) },
    classList: {
      contains: (c) => classes.has(c),
      toggle: (c, on) => { if (on) classes.add(c); else classes.delete(c); },
    },
    querySelector: (sel) => ({ '.drawer-head': head, '.drawer-body': body, '.drawer-summary': summaryEl })[sel],
  };
  return { el, head, body, summaryEl, attrs };
}

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test('nothing kept: the markup says open or folded', () => {
  const store = storage();
  assert.equal(keptOpen(store, 'a', true), true);
  assert.equal(keptOpen(store, 'a', false), false);
});

test('what was kept wins over the markup', () => {
  const store = storage();
  keepOpen(store, 'a', false);
  assert.equal(store.map.get(`${DRAWER_KEY}a`), '0');
  assert.equal(keptOpen(store, 'a', true), false);
  keepOpen(store, 'a', true);
  assert.equal(keptOpen(store, 'a', false), true);
});

test('a refused or missing storage is the markup, and keeping into it throws nothing', () => {
  const refused = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  assert.equal(keptOpen(refused, 'a', true), true);
  assert.equal(keptOpen(null, 'a', false), false);
  keepOpen(refused, 'a', true);
  keepOpen(null, 'a', true);
});

test('a drawer starts as the markup says, its body shown, its head expanded', () => {
  const s = section({ open: 'true' });
  const d = new Drawer(s.el, { store: storage() });
  assert.equal(d.isOpen, true);
  assert.equal(s.body.hidden, false);
  assert.equal(s.attrs['aria-expanded'], 'true');
  const f = section({ open: 'false' });
  const folded = new Drawer(f.el, { store: storage() });
  assert.equal(folded.isOpen, false);
  assert.equal(f.body.hidden, true);
  assert.equal(f.attrs['aria-expanded'], 'false');
});

test('a click on the head folds it, keeps that, and a new page starts folded', () => {
  const store = storage();
  const s = section({ open: 'true' });
  const seen = [];
  const d = new Drawer(s.el, { store, onToggle: (open) => seen.push(open) });
  s.head.click();
  assert.equal(d.isOpen, false);
  assert.equal(s.body.hidden, true);
  assert.equal(store.map.get(`${DRAWER_KEY}stats`), '0');
  assert.deepEqual(seen, [true, false]);
  const again = new Drawer(section({ open: 'true' }).el, { store });
  assert.equal(again.isOpen, false);
});

test('starting does not write: only a person\'s choice is kept', () => {
  const store = storage();
  new Drawer(section({ open: 'true' }).el, { store });
  assert.equal(store.map.size, 0);
});

test('data-keep="false": folds and opens, keeps nothing, starts as the markup says', () => {
  const store = storage();
  const s = section({ name: 'cx-query', open: 'true', keep: 'false' });
  const d = new Drawer(s.el, { store });
  d.set(false);
  assert.equal(d.isOpen, false);
  assert.equal(store.map.size, 0);
  assert.equal(new Drawer(section({ name: 'cx-query', open: 'true', keep: 'false' }).el, { store }).isOpen, true);
});

test('the summary is the folded line and its tooltip', () => {
  const s = section();
  const d = new Drawer(s.el, { store: storage() });
  d.summary('c1178 median 0.0006 · c8232 median 0.9271');
  assert.equal(s.summaryEl.textContent, 'c1178 median 0.0006 · c8232 median 0.9271');
  assert.equal(s.summaryEl.title, s.summaryEl.textContent);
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
