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
const {
  Drawer, Fold, foldCard, setAllIn, drawersIn, retierDrawers, keptOpen, keepOpen, DRAWER_KEY,
} = await import(pathToFileURL(path.join(jsDir, 'drawer.js')).href);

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
    isConnected: true,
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

test('a summary with hover help takes no tooltip beside it', () => {
  const s = section();
  const d = new Drawer(s.el, { store: storage() });
  d.summary('modes: c476 0.75');
  s.summaryEl.dataset = { help: 'Mode of each cell' };
  s.summaryEl.removeAttribute = (name) => { delete s.summaryEl[name]; };
  d.summary('modes: c476 0.75 · c514 0.76');
  assert.equal(s.summaryEl.textContent, 'modes: c476 0.75 · c514 0.76');
  assert.equal(s.summaryEl.title, undefined);
});

/** A host and a button for a Fold (2.90.0), as much of them as it touches. */
function part() {
  const classes = new Set();
  const attrs = {};
  const listeners = [];
  const host = {
    isConnected: true,
    classList: {
      contains: (c) => classes.has(c),
      toggle: (c, on) => { if (on) classes.add(c); else classes.delete(c); },
      add: (c) => classes.add(c),
    },
  };
  const button = {
    setAttribute: (k, v) => { attrs[k] = v; },
    addEventListener: (type, fn) => { if (type === 'click') listeners.push(fn); },
    click: () => listeners.forEach((fn) => fn()),
  };
  return { host, button, attrs, classes };
}

test('a Fold starts as `open` says for the tier, and a click is kept', () => {
  const store = storage();
  const p = part();
  const f = new Fold(p.host, { name: 'nav-hint', button: p.button, open: 'spacious', store, tier: 'compact' });
  assert.equal(f.isOpen, false);
  assert.equal(p.attrs['aria-expanded'], 'false');
  assert.equal(store.map.size, 0, 'starting writes nothing');
  p.button.click();
  assert.equal(f.isOpen, true);
  assert.equal(p.attrs['aria-expanded'], 'true');
  assert.equal(store.map.get(`${DRAWER_KEY}nav-hint`), '1');
  const again = part();
  assert.equal(new Fold(again.host, { name: 'nav-hint', button: again.button, open: 'spacious', store, tier: 'compact' }).isOpen, true);
});

test('a new tier opens or folds what a person has not set, and leaves what they set', () => {
  const store = storage();
  const loose = part();
  const set = part();
  const a = new Fold(loose.host, { name: 'tier-a', button: loose.button, open: 'spacious', store, tier: 'regular' });
  const b = new Fold(set.host, { name: 'tier-b', button: set.button, open: 'spacious', store, tier: 'regular' });
  set.button.click();       // opened by hand
  set.button.click();       // and folded again: kept folded
  retierDrawers('spacious');
  assert.equal(a.isOpen, true);
  assert.equal(b.isOpen, false);
  retierDrawers('compact');
  assert.equal(a.isOpen, false);
  // A Drawer follows the tier the same way, by its data-open.
  const s = section({ name: 'tier-drawer', open: 'spacious' });
  const d = new Drawer(s.el, { store, tier: 'regular' });
  assert.equal(d.isOpen, false);
  retierDrawers('spacious');
  assert.equal(d.isOpen, true);
  assert.equal(store.map.has(`${DRAWER_KEY}tier-drawer`), false, 'a new tier is not a choice');
});

test('Fold all and Open all set every part within the root, and keep it', () => {
  const store = storage();
  const inside = [part(), part()];
  const outside = part();
  const root = { contains: (el) => inside.some((p) => p.host === el) };
  const folds = inside.map((p, i) => new Fold(p.host, { name: `all-${i}`, button: p.button, open: 'true', store }));
  const other = new Fold(outside.host, { name: 'all-out', button: outside.button, open: 'true', store });
  assert.equal(drawersIn(root).length, 2);
  assert.equal(setAllIn(root, false), 2);
  assert.deepEqual(folds.map((f) => f.isOpen), [false, false]);
  assert.equal(other.isOpen, true, 'outside the root: untouched');
  assert.equal(store.map.get(`${DRAWER_KEY}all-0`), '0');
  assert.equal(setAllIn(root, false), 0, 'nothing left to fold');
  assert.equal(setAllIn(root, true), 2);
});

test('a part taken off the page leaves the list', () => {
  const p = part();
  new Fold(p.host, { name: 'gone', button: p.button, store: storage() });
  const root = { contains: (el) => el === p.host };
  assert.equal(drawersIn(root).length, 1);
  p.host.isConnected = false;
  assert.equal(drawersIn(root).length, 0);
});

test('foldCard puts the title in a button and folds the card by its class', () => {
  const made = [];
  const node = (tag) => {
    const classes = new Set();
    const attrs = {};
    const listeners = [];
    const el = {
      tag, textContent: '', children: [], className: '', type: '', isConnected: true,
      classList: {
        contains: (c) => classes.has(c),
        toggle: (c, on) => { if (on) classes.add(c); else classes.delete(c); },
        add: (c) => classes.add(c),
      },
      setAttribute: (k, v) => { attrs[k] = v; },
      getAttribute: (k) => attrs[k],
      addEventListener: (type, fn) => { if (type === 'click') listeners.push(fn); },
      click: () => listeners.forEach((fn) => fn()),
      append: (...kids) => { el.children.push(...kids); el.textContent += kids.map((k) => k.textContent).join(''); },
      replaceChildren: (...kids) => { el.children = [...kids]; el.textContent = kids.map((k) => k.textContent).join(''); },
    };
    made.push(el);
    return el;
  };
  const doc = { createElement: node };
  const card = node('div');
  card.ownerDocument = doc;
  const heading = node('h3');
  heading.textContent = 'Morphology — c943';
  card.firstElementChild = heading;
  const store = storage();
  const fold = foldCard(card, { name: 'an-morphology', open: 'true', store, tier: 'compact' });
  const button = heading.children[0];
  assert.equal(button.tag, 'button');
  assert.equal(button.className, 'card-fold');
  assert.equal(heading.textContent, '▸Morphology — c943');
  assert.ok(card.classList.contains('fold-card'));
  assert.equal(fold.isOpen, true);
  button.click();
  assert.equal(card.classList.contains('open'), false);
  assert.equal(store.map.get(`${DRAWER_KEY}an-morphology`), '0');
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
