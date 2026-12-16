// The cell list's modes (static/js/celllist.js, 2.106.0; the layout audit's R3): which mode
// a size tier and a choice give, what is kept, the rail's chips, and the controller's states
// on a stand-in page (docked, hidden, over the view, folded to its rail).  The real page --
// where the list floats, the rail's room, a click in the view -- is tools/check_app.py's.
//
//     node tests/js/test_celllist.mjs
//
// tests/unit/test_js.py runs it with the other suites.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const {
  MODE_KEY, SHOWN_KEY, MODES, MODE_LABELS, chosenMode, setChosenMode, modeFor, keptHidden, keepHidden,
  railChips, CellList,
} = await import(pathToFileURL(path.join(jsDir, 'celllist.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

class FakeStorage {
  constructor(entries = {}) { this.map = new Map(Object.entries(entries)); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}
class BlockedStorage {
  getItem() { throw new Error('SecurityError'); }
  setItem() { throw new Error('SecurityError'); }
  removeItem() { throw new Error('SecurityError'); }
}

// A stand-in page: elements with classes, attributes, listeners and children.
class FakeElement {
  constructor(doc, tag = 'div', id = '') {
    this.doc = doc;
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.attrs = new Map();
    this.classes = new Set();
    this.listeners = new Map();
    this.children = [];
    this.dataset = {};
    this.style = {};
    this.hidden = false;
    this.title = '';
    this.textContent = '';
    this.value = '';
    const el = this;
    this.classList = {
      add: (...c) => c.forEach((x) => el.classes.add(x)),
      remove: (...c) => c.forEach((x) => el.classes.delete(x)),
      contains: (c) => el.classes.has(c),
      toggle: (c, on) => { if (on ?? !el.classes.has(c)) el.classes.add(c); else el.classes.delete(c); },
    };
  }
  set className(v) { this.classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get className() { return [...this.classes].join(' '); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.get(k) ?? null; }
  addEventListener(type, fn) { (this.listeners.get(type) ?? this.listeners.set(type, []).get(type)).push(fn); }
  dispatch(type, event = {}) {
    const ev = { target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...event };
    for (const fn of this.listeners.get(type) ?? []) fn(ev);
    return ev;
  }
  click() { this.dispatch('click'); }
  focus() { this.doc.activeElement = this; }
  append(...kids) { this.children.push(...kids); }
  replaceChildren(...kids) { this.children = kids; }
}
function fakePage() {
  const doc = { activeElement: null };
  const make = (tag, id) => new FakeElement(doc, tag, id);
  const els = Object.fromEntries(['sidebar', 'cells-hide', 'cells-show', 'cells-pin', 'cells-edge', 'cells-rail']
    .map((id) => [id, make(id.startsWith('cells-') && id !== 'cells-edge' && id !== 'cells-rail' ? 'button' : 'div', id)]));
  doc.body = make('body');
  doc.content = make('section');
  doc.getElementById = (id) => els[id] ?? null;
  doc.querySelector = (sel) => (sel === '.content' ? doc.content : null);
  doc.createElement = (tag) => make(tag);
  return { doc, els };
}
const page = (opts = {}) => {
  const { doc, els } = fakePage();
  const changes = [];
  const list = new CellList({ doc, store: opts.store ?? new FakeStorage(), tier: opts.tier ?? 'regular',
    onChange: (mode, folded) => changes.push([mode, folded]), ...opts.extra });
  return { doc, els, list, changes, body: doc.body };
};

test('Auto: over the view at Compact, beside it at Regular and Spacious (decision D4)', () => {
  assert.deepEqual(MODES, ['docked', 'overlay']);
  assert.equal(modeFor('auto', 'compact'), 'overlay');
  assert.equal(modeFor('auto', 'regular'), 'docked');
  assert.equal(modeFor('auto', 'spacious'), 'docked');
  assert.equal(modeFor('docked', 'compact'), 'docked');
  assert.equal(modeFor('overlay', 'spacious'), 'overlay');
  assert.equal(modeFor('nonsense', 'compact'), 'overlay');
  // A phone-wide window keeps the list above the view under Auto; a choice still holds there.
  assert.equal(modeFor('auto', 'compact', true), 'docked');
  assert.equal(modeFor('overlay', 'compact', true), 'overlay');
  assert.deepEqual(Object.keys(MODE_LABELS), ['auto', 'docked', 'overlay']);
});

test('the choice is kept, Auto as nothing; anything unknown reads as Auto', () => {
  const store = new FakeStorage();
  assert.equal(chosenMode(store), 'auto');
  assert.equal(setChosenMode(store, 'overlay'), true);
  assert.equal(store.getItem(MODE_KEY), 'overlay');
  assert.equal(chosenMode(store), 'overlay');
  setChosenMode(store, 'auto');
  assert.equal(store.getItem(MODE_KEY), null);
  assert.equal(chosenMode(new FakeStorage({ [MODE_KEY]: 'sideways' })), 'auto');
  assert.equal(chosenMode(new BlockedStorage()), 'auto');
  assert.equal(setChosenMode(new BlockedStorage(), 'docked'), false);
});

test('◀ keeps the docked list hidden, under the key 2.86.0 to 2.101 used', () => {
  assert.equal(SHOWN_KEY, 'sbfsem:cell-list');
  const store = new FakeStorage();
  assert.equal(keptHidden(store), false);
  keepHidden(store, true);
  assert.equal(store.getItem(SHOWN_KEY), 'hidden');
  assert.equal(keptHidden(store), true);
  keepHidden(store, false);
  assert.equal(store.getItem(SHOWN_KEY), 'shown');
  assert.equal(keptHidden(new BlockedStorage()), false);
  keepHidden(new BlockedStorage(), true);   // says nothing
});

test('the rail\'s chips: the list\'s order, each cell\'s color, eye and number, the one in focus', () => {
  const records = [
    { key: 'a', id: 943, source: 'NeitzInferiorMonkey', color: '#4cc9f0', visible: true, summary: { label: 'ON parasol' } },
    { key: 'b', id: 21768, source: 'NeitzInferiorMonkey', color: '#f72585', visible: false, summary: {} },
  ];
  const chips = railChips(records, { selected: 'b', volumeOf: () => 'Inferior Monkey' });
  assert.deepEqual(chips.map((c) => c.label), ['c943', 'c21768']);
  assert.deepEqual(chips.map((c) => [c.color, c.visible, c.primary]), [['#4cc9f0', true, false], ['#f72585', false, true]]);
  assert.equal(chips[0].title, 'c943 · Inferior Monkey · ON parasol');
  assert.equal(chips[1].title, 'c21768 · Inferior Monkey');
  assert.deepEqual(railChips(records, { colorOf: () => '#000' }).map((c) => c.color), ['#000', '#000']);
  assert.deepEqual(railChips([]), []);
});

test('docked: ◀ hides it and keeps that, ▶ brings it back; the focus goes to the other button', () => {
  const store = new FakeStorage();
  const { els, list, body, doc } = page({ store });
  assert.equal(list.mode, 'docked');
  assert.equal(body.classList.contains('cells-overlay'), false);
  assert.equal(body.classList.contains('cells-hidden'), false);
  assert.equal(els['cells-rail'].hidden, true);
  assert.equal(els['cells-pin'].getAttribute('aria-pressed'), 'true');
  assert.equal(els['cells-pin'].title, 'Unpin cells panel');
  els['cells-hide'].click();
  assert.equal(body.classList.contains('cells-hidden'), true);
  assert.equal(store.getItem(SHOWN_KEY), 'hidden');
  assert.equal(els['cells-show'].getAttribute('aria-expanded'), 'false');
  assert.equal(doc.activeElement, els['cells-show']);
  els['cells-show'].click();
  assert.equal(body.classList.contains('cells-hidden'), false);
  assert.equal(store.getItem(SHOWN_KEY), 'shown');
  assert.equal(doc.activeElement, els['cells-hide']);
});

test('docked: a press in the content and Esc leave it alone', () => {
  const { els, list, doc } = page();
  doc.content.dispatch('pointerdown');
  els.sidebar.dispatch('keydown', { key: 'Escape', target: els.sidebar });
  assert.equal(list.folded, false);
});

test('a page loaded hidden stays hidden; at Compact the hidden choice does not fold the overlay', () => {
  const store = new FakeStorage({ [SHOWN_KEY]: 'hidden' });
  assert.equal(page({ store }).list.folded, true);
  const compact = page({ store, tier: 'compact' }).list;
  assert.equal(compact.mode, 'overlay');
  assert.equal(compact.folded, false);
});

test('over the view: open on a new page, a press in the content folds it to the rail, not kept', () => {
  const store = new FakeStorage();
  const { els, list, body, doc } = page({ store, tier: 'compact' });
  assert.equal(list.mode, 'overlay');
  assert.equal(body.classList.contains('cells-overlay'), true);
  assert.equal(body.classList.contains('cells-hidden'), false);
  assert.equal(els['cells-rail'].hidden, false);
  assert.equal(els['cells-pin'].getAttribute('aria-pressed'), 'false');
  assert.equal(els['cells-pin'].title, 'Pin cells panel');
  doc.content.dispatch('pointerdown');
  assert.equal(list.folded, true);
  assert.equal(body.classList.contains('cells-hidden'), true);
  assert.equal(store.getItem(SHOWN_KEY), null);
  // The rail's own room opens it; a chip's parts do not count as the room.
  els['cells-edge'].dispatch('click', { target: els['cells-edge'] });
  assert.equal(list.folded, false);
  // ◀ folds it too, and is not kept either (◀ keeps only the docked list's state).
  els['cells-hide'].click();
  assert.equal(list.folded, true);
  assert.equal(store.getItem(SHOWN_KEY), null);
  els['cells-show'].click();
  assert.equal(list.folded, false);
  // ▶, at the rail's top above the open list, is ◀ then and folds it as well.
  assert.equal(els['cells-show'].textContent, '◀');
  assert.equal(els['cells-show'].title, 'Hide cells panel');
  els['cells-show'].click();
  assert.equal(list.folded, true);
  assert.equal(els['cells-show'].textContent, '▶');
  assert.equal(els['cells-show'].title, 'Expand cells panel');
});

test('over the view: Esc folds it, but not from a box with words in it', () => {
  const { els, list } = page({ tier: 'compact' });
  const box = new FakeElement(null, 'input');
  box.value = 'ON BP';
  els.sidebar.dispatch('keydown', { key: 'Escape', target: box });
  assert.equal(list.folded, false);
  els.sidebar.dispatch('keydown', { key: 'Escape', target: box, defaultPrevented: true });
  assert.equal(list.folded, false);
  box.value = '';
  els.sidebar.dispatch('keydown', { key: 'Escape', target: box });
  assert.equal(list.folded, true);
});

test('a restore folds the overlay when it brought cells back, and never touches the docked list', () => {
  const over = page({ tier: 'compact' }).list;
  over.restored(0);
  assert.equal(over.folded, false);
  over.restored(3);
  assert.equal(over.folded, true);
  const docked = page().list;
  docked.restored(3);
  assert.equal(docked.folded, false);
});

test('the pin: docked to over the view and back, shown each time, and kept', () => {
  const store = new FakeStorage({ [SHOWN_KEY]: 'hidden' });
  const { els, list, changes } = page({ store });
  assert.equal(list.folded, true);
  els['cells-pin'].click();
  assert.equal(list.mode, 'overlay');
  assert.equal(list.folded, false);
  assert.equal(store.getItem(MODE_KEY), 'overlay');
  els['cells-pin'].click();
  assert.equal(list.mode, 'docked');
  assert.equal(list.folded, false);
  assert.equal(store.getItem(MODE_KEY), 'docked');
  assert.equal(store.getItem(SHOWN_KEY), 'shown');
  assert.deepEqual(changes.at(-1), ['docked', false]);
  // Auto again: at Regular that is docked, so nothing moves.
  assert.equal(list.choose('auto'), true);
  assert.equal(store.getItem(MODE_KEY), null);
  assert.equal(list.mode, 'docked');
  assert.equal(new CellList({ doc: fakePage().doc, store: new BlockedStorage() }).choose('overlay'), false);
});

test('under Auto a change of tier changes the mode: into the overlay folded, back to docked as left', () => {
  const store = new FakeStorage();
  const { list, body } = page({ store });
  list.setTier('compact');
  assert.equal(list.mode, 'overlay');
  assert.equal(list.folded, true);
  assert.equal(body.classList.contains('cells-overlay'), true);
  list.setTier('regular');
  assert.equal(list.mode, 'docked');
  assert.equal(list.folded, false);
  keepHidden(store, true);
  list.setTier('compact');
  list.setTier('spacious');
  assert.equal(list.folded, true);
  // A phone-wide window: back to the list above the view, and to the rail when it widens.
  list.setTier('compact');
  assert.equal(list.mode, 'overlay');
  list.setPhone(true);
  assert.equal(list.mode, 'docked');
  list.setPhone(false);
  assert.equal(list.mode, 'overlay');
  // A chosen mode holds at every tier.
  list.choose('docked');
  list.setTier('compact');
  assert.equal(list.mode, 'docked');
});

test('the rail draws its chips while it is shown, and after when it was not', () => {
  const eyes = [];
  const opened = [];
  const { els, list } = page({ extra: {
    eyeIcon: (open) => ({ open }), onEye: (k) => eyes.push(k), onChip: (k) => opened.push(k),
  } });
  const chips = railChips([{ key: 'a', id: 1, color: '#fff', visible: true }, { key: 'b', id: 2, color: '#000', visible: false }],
    { selected: 'a' });
  list.setChips(chips);
  assert.equal(els['cells-rail'].children.length, 0);   // docked: nothing drawn yet
  list.choose('overlay');
  const items = els['cells-rail'].children;
  assert.equal(items.length, 2);
  assert.equal(items[0].className, 'rail-chip primary');
  assert.equal(items[1].className, 'rail-chip off');
  const [eye, name] = items[1].children;
  assert.equal(eye.style.color, '#000');
  assert.equal(eye.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(eye.children, [{ open: false }]);
  assert.equal(name.textContent, 'c2');
  eye.click();
  assert.deepEqual(eyes, ['b']);
  list.fold();
  name.click();
  assert.deepEqual(opened, ['b']);
  assert.equal(list.folded, false);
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
console.log(`\n${cases.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
