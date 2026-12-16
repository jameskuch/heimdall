// Panels in windows of their own (static/js/popout.js; 2.86.0, every drawer since 2.109.0):
// which panels are out is kept per tab for its next page, a window the browser refuses
// leaves the panel in the page, ↩ in the bar along the bottom brings it back, a reload
// leaves the windows open for the next page to take back, and app.js's `$()` finds an
// element in them.  The windows themselves are tools/check_app.py's (--only panels).
//
//     node tests/js/test_popout.mjs
//
// Dependency free: the window, the elements and the storage are stand-ins.
// tests/unit/test_js.py runs it with the other suites.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'sbfsem_web', 'static', 'js');

const storage = (map = new Map()) => ({
  map,
  getItem: (k) => (map.has(k) ? map.get(k) : null),
  setItem: (k, v) => map.set(k, String(v)),
  removeItem: (k) => map.delete(k),
});

/** An element, as much of one as popout.js and drawer.js touch. */
function element(tag = 'div', doc = null) {
  const listeners = {};
  const classes = new Set();
  const el = {
    tag, ownerDocument: doc, children: [], parentNode: null, hidden: false, textContent: '', title: '',
    className: '', type: '', dataset: {}, attrs: {},
    classList: {
      toggle: (c, on) => { if (on) classes.add(c); else classes.delete(c); },
      contains: (c) => classes.has(c),
      add: (c) => classes.add(c),
    },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
    click() { for (const fn of listeners.click ?? []) fn(); },
    // A node put into another document's element is adopted by it, as the DOM does.
    append(...nodes) {
      for (const n of nodes) {
        if (n.parentNode) n.parentNode.children.splice(n.parentNode.children.indexOf(n), 1);
        n.parentNode = this;
        if (this.ownerDocument) n.ownerDocument = this.ownerDocument;
        this.children.push(n);
      }
    },
    insertBefore(n, before) {
      if (n.parentNode) n.parentNode.children.splice(n.parentNode.children.indexOf(n), 1);
      n.parentNode = this;
      if (this.ownerDocument) n.ownerDocument = this.ownerDocument;
      const at = before ? this.children.indexOf(before) : -1;
      if (at < 0) this.children.push(n); else this.children.splice(at, 0, n);
    },
    remove() {
      if (this.parentNode) this.parentNode.children.splice(this.parentNode.children.indexOf(this), 1);
      this.parentNode = null;
    },
    get nextSibling() {
      const p = this.parentNode;
      return p ? p.children[p.children.indexOf(this) + 1] ?? null : null;
    },
    getBoundingClientRect: () => ({ width: 400, height: 300 }),
    querySelector: () => null,
  };
  return el;
}

function documentStandIn() {
  const doc = { createElement: (tag) => element(tag, doc), byId: new Map() };
  doc.getElementById = (id) => doc.byId.get(id) ?? null;
  return doc;
}

const pageDoc = documentStandIn();
const pageListeners = {};
const opened = [];
let refuse = false;
globalThis.document = Object.assign(pageDoc, {
  documentElement: { lang: 'en', className: '', dataset: {} },
  querySelectorAll: () => [],
});
globalThis.localStorage = storage();
globalThis.window = {
  screenX: 0,
  screenY: 0,
  addEventListener: (type, fn) => { (pageListeners[type] ??= []).push(fn); },
  open: (url, name, features) => {
    if (refuse) return null;
    const win = {
      name, features, closed: false, focused: 0, orphaned: 0, adopted: 0,
      document: documentStandIn(),
      location: { pathname: '/static/panel-window.html', replace() {} },
      focus() { this.focused += 1; },
      close() { this.closed = true; },
      pwOrphaned() { this.orphaned += 1; },
      pwAdopted() { this.adopted += 1; },
    };
    opened.push(win);
    return win;
  },
};
// The windows' watch is a timer; the tests look by hand (check) and let node end.
globalThis.setInterval = () => 0;
globalThis.clearInterval = () => {};
const fire = (type) => { for (const fn of pageListeners[type] ?? []) fn({ persisted: false }); };

const { PanelWindows, keptOut, keepOut, OUT_KEY, windowName } = await import(pathToFileURL(path.join(jsDir, 'popout.js')).href);
const { Drawer } = await import(pathToFileURL(path.join(jsDir, 'drawer.js')).href);

let failures = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (err) {
    failures += 1;
    console.log(`FAIL ${name}\n     ${err.stack || err}`);
  }
}

/** A drawer section in the page: its bar, head and body, with the body in a home. */
function drawerSection(name) {
  const section = element('section', pageDoc);
  section.dataset.drawer = name;
  section.dataset.open = 'true';
  const bar = element('div', pageDoc);
  const head = element('button', pageDoc);
  const body = element('div', pageDoc);
  bar.append(head);
  section.append(bar, body);
  section.isConnected = true;
  section.querySelector = (sel) => ({ '.drawer-head': head, '.drawer-body': body, '.drawer-bar': bar }[sel] ?? null);
  return { section, bar, head, body };
}

const panels = (store = storage(), blocked = []) => {
  const taskbar = element('div', pageDoc);
  const windows = new PanelWindows({ taskbar, store, onBlocked: (title, why) => blocked.push([title, why]) });
  return { windows, taskbar, store, blocked };
};

await test('which panels are out is kept as a list of ids, and junk reads as none', () => {
  const s = storage();
  assert.deepEqual(keptOut(s), []);
  keepOut(s, ['cx-paths', 'strata-stats']);
  assert.deepEqual(keptOut(s), ['cx-paths', 'strata-stats']);
  keepOut(s, []);
  assert.equal(s.map.has(OUT_KEY), false, 'nothing kept when none are out');
  s.setItem(OUT_KEY, '{"not":"a list"}');
  assert.deepEqual(keptOut(s), []);
  s.setItem(OUT_KEY, '["a", "a", 3, "", "b"]');
  assert.deepEqual(keptOut(s), ['a', 'b']);
  assert.deepEqual(keptOut(null), []);
});

await test('⧉ moves a drawer into its window, kept for the tab, with a button and ↩ along the bottom', () => {
  opened.length = 0;
  const { windows, taskbar, store } = panels();
  const { section, bar, body } = drawerSection('cx-paths');
  const drawer = new Drawer(section, { store: null });
  windows.attach(drawer, 'Paths · Connectivity');
  const [note, back, pop] = bar.children.slice(1);
  assert.equal(pop.textContent, '⧉');
  assert.equal(back.hidden, true, '↩ only while it is out');
  assert.equal(note.hidden, true);
  pop.click();
  assert.equal(opened.length, 1);
  assert.equal(opened[0].name, windowName('cx-paths'));
  assert.equal(drawer.popped, true);
  assert.equal(back.hidden, false);
  assert.equal(note.hidden, false);
  assert.match(note.textContent, /window of its own/);
  assert.deepEqual(keptOut(store), ['cx-paths']);
  const item = taskbar.children[0];
  assert.equal(item.dataset.panel, 'cx-paths');
  assert.equal(item.children[0].textContent, '⧉ Paths · Connectivity');
  // A second ⧉ brings the window to the front rather than opening another.
  pop.click();
  assert.equal(opened.length, 1);
  assert.equal(opened[0].focused, 2);
  // ↩ along the bottom: home, the window closed, nothing kept.
  item.children[1].click();
  assert.equal(drawer.popped, false);
  assert.equal(opened[0].closed, true);
  assert.equal(taskbar.children.length, 0);
  assert.equal(body.parentNode, section, 'the body is back in its place');
  assert.deepEqual(keptOut(store), []);
});

await test('↩ in the panel\'s bar on its tab brings it back too', () => {
  opened.length = 0;
  const { windows } = panels();
  const { section, bar } = drawerSection('net-legend');
  const drawer = windows.attach(new Drawer(section, { store: null }), 'Link types · Network');
  bar.children[3].click();
  assert.equal(windows.isOut('net-legend'), true);
  bar.children[2].click();
  assert.equal(windows.isOut('net-legend'), false);
  assert.equal(drawer.popped, false);
});

await test('a window the browser refuses leaves the panel in the page and says why', () => {
  opened.length = 0;
  const { windows, blocked, store } = panels();
  const { section, bar } = drawerSection('strata-stats');
  const drawer = windows.attach(new Drawer(section, { store: null }), 'Statistics');
  refuse = true;
  try { bar.children[3].click(); } finally { refuse = false; }
  assert.equal(drawer.popped, false);
  assert.deepEqual(blocked, [['Statistics', 'click']]);
  assert.deepEqual(keptOut(store), []);
});

await test('a reload leaves each window open, waiting, and the next page takes it back as it makes the panel', () => {
  opened.length = 0;
  const store = storage();
  const first = panels(store);
  const one = drawerSection('cx-query');
  first.windows.attach(new Drawer(one.section, { store: null }), 'Query');
  one.bar.children[3].click();
  fire('pagehide');
  assert.equal(opened[0].closed, false, 'left open for the next page');
  assert.equal(opened[0].orphaned, 1, 'and told it waits');
  assert.deepEqual(keptOut(store), ['cx-query']);
  // The next page of the same tab.
  const second = panels(store);
  const again = drawerSection('cx-query');
  const drawer = second.windows.attach(new Drawer(again.section, { store: null }), 'Query');
  assert.equal(drawer.popped, true, 'taken back into its window as it is made');
  assert.equal(opened[1].name, windowName('cx-query'));
  assert.equal(opened[1].focused, 0, 'a window taken back is not brought to the front');
  // Made again in a page where the browser refuses: in the page, and said so.
  const third = panels(store);
  refuse = true;
  try {
    const last = drawerSection('cx-query');
    const d = third.windows.attach(new Drawer(last.section, { store: null }), 'Query');
    assert.equal(d.popped, false);
  } finally { refuse = false; }
  assert.deepEqual(third.blocked, [['Query', 'restore']]);
});

await test('a panel made once its window has stopped waiting opens in the page', () => {
  opened.length = 0;
  const store = storage();
  keepOut(store, ['settings-server']);
  const taskbar = element('div', pageDoc);
  const late = new PanelWindows({ taskbar, store, restoreMs: 0 });
  assert.equal(late.awaits('settings-'), false);
  const one = drawerSection('settings-server');
  const d = late.attach(new Drawer(one.section, { store: null }), 'This server');
  assert.equal(d.popped, false);
  assert.equal(opened.length, 0);
  const early = new PanelWindows({ taskbar, store: (keepOut(store, ['settings-server']), store) });
  assert.equal(early.awaits('settings-'), true, 'app.js builds the Settings tab early for it');
  assert.equal(early.awaits('cx-'), false);
});

await test('another tab (its own sessionStorage) opens none of them', () => {
  opened.length = 0;
  const store = storage();
  const { windows } = panels(store);
  const one = drawerSection('cx-nodes');
  windows.attach(new Drawer(one.section, { store: null }), 'Intermediate nodes');
  one.bar.children[3].click();
  const other = panels(storage());
  const there = drawerSection('cx-nodes');
  const d = other.windows.attach(new Drawer(there.section, { store: null }), 'Intermediate nodes');
  assert.equal(d.popped, false);
  assert.equal(opened.length, 1);
});

await test('$() finds an element in a panel\'s window once the panel is there', () => {
  opened.length = 0;
  const { windows } = panels();
  const one = drawerSection('cx-paths');
  windows.attach(new Drawer(one.section, { store: null }), 'Paths');
  one.bar.children[3].click();
  const win = opened[0];
  const list = element('ul', win.document);
  win.document.byId.set('cx-list', list);
  assert.equal(windows.find('cx-list'), null, 'not until the panel has moved in');
  one.body.ownerDocument = win.document;
  assert.equal(windows.find('cx-list'), list);
  assert.equal(windows.find('nothing-here'), null);
});

await test('a window closed by the person brings the panel home on the next look', () => {
  opened.length = 0;
  const { windows, store } = panels();
  const one = drawerSection('compare-shift');
  const drawer = windows.attach(new Drawer(one.section, { store: null }), 'Position shift');
  one.bar.children[3].click();
  opened[0].closed = true;
  windows.check('compare-shift', Date.now());
  assert.equal(drawer.popped, false);
  assert.deepEqual(keptOut(store), []);
});

// -- 2.110.0: a card, Display & context, the readout and the marker table ---------------

/** The same elements in the same order (deepEqual walks the parents' circles). */
const sameNodes = (actual, expected, message) => {
  assert.equal(actual.length, expected.length, message);
  actual.forEach((node, i) => assert.equal(node, expected[i], message));
};

/** What mount does with a stand-in, without a window's page: stand-in in the node's place, node in the window. */
function mountByHand(win, node, standIn) {
  if (standIn && node.parentNode) node.parentNode.insertBefore(standIn, node);
  const body = element('body', win.document);
  body.append(node);
  node.ownerDocument = win.document;
  return body;
}

await test('a card moves out whole, its stand-in keeps its place, and ↩ puts it back there', () => {
  opened.length = 0;
  const { windows, taskbar } = panels();
  const cards = element('div', pageDoc);
  const [before, card, after] = [element('div', pageDoc), element('div', pageDoc), element('div', pageDoc)];
  cards.append(before, card, after);
  const standIn = element('div', pageDoc);
  assert.equal(windows.popOut({ id: 'an-density', title: 'Density · Analyses', node: card, standIn }), true);
  assert.equal(card.parentNode, cards, 'in the page until its window\'s page has loaded');
  mountByHand(opened[0], card, standIn);
  sameNodes(cards.children, [before, standIn, after]);
  assert.equal(taskbar.children[0].dataset.panel, 'an-density');
  windows.back('an-density');
  sameNodes(cards.children, [before, card, after], 'back where the stand-in was, the stand-in gone');
  assert.equal(standIn.parentNode, null);
});

await test('a card made again for another cell takes the place of the one in the window', () => {
  opened.length = 0;
  const { windows } = panels();
  const cards = element('div', pageDoc);
  const first = element('div', pageDoc);
  cards.append(first);
  const firstStand = element('div', pageDoc);
  windows.popOut({ id: 'an-links', title: 'Linked neurons · Analyses', node: first, standIn: firstStand });
  const body = mountByHand(opened[0], first, firstStand);
  // The tab makes its cards again: the old stand-in goes with the old cards.
  cards.children.length = 0;
  firstStand.parentNode = null;
  const second = element('div', pageDoc);
  cards.append(second);
  const secondStand = element('div', pageDoc);
  assert.equal(windows.swap('an-links', second, { standIn: secondStand }), true);
  sameNodes(body.children, [second], 'the new card in the window, the old one let go');
  assert.equal(first.parentNode, null);
  sameNodes(cards.children, [secondStand], 'its stand-in on the tab');
  assert.equal(windows.swap('an-links', second), false, 'the same card again changes nothing');
  // With no such card for this cell, a note: nothing of it goes back to the page.
  const note = element('div', pageDoc);
  windows.swap('an-links', note);
  sameNodes(body.children, [note]);
  sameNodes(cards.children, [], 'the stand-in went with the card it stood for');
  windows.back('an-links');
  sameNodes(cards.children, [], 'a note has no place in the page to go back to');
  assert.equal(windows.swap('an-links', element('div', pageDoc)), false, 'not out: nothing to swap');
});

await test('a card swapped before its window\'s page loaded is the one moved in', () => {
  opened.length = 0;
  const { windows } = panels();
  const cards = element('div', pageDoc);
  const first = element('div', pageDoc);
  cards.append(first);
  windows.popOut({ id: 'an-types', title: 'Connectivity by type · Analyses', node: first });
  const second = element('div', pageDoc);
  cards.children.length = 0;
  first.parentNode = null;
  cards.append(second);
  const stand = element('div', pageDoc);
  windows.swap('an-types', second, { standIn: stand });
  sameNodes(cards.children, [second], 'nothing moves until the window\'s page is there');
  windows.back('an-types');
  sameNodes(cards.children, [second], '↩ before then leaves the card where it is');
});

await test('claim takes back a panel that is not a drawer, once, and front and the id lists say what is out', () => {
  opened.length = 0;
  const store = storage();
  keepOut(store, ['display', 'an-density', 'an-links', 'readout']);
  const { windows } = panels(store);
  assert.deepEqual(windows.waitingIds('an-').sort(), ['an-density', 'an-links']);
  const node = element('div', pageDoc);
  const home = element('div', pageDoc);
  home.append(node);
  const asked = [];
  const open = (restoring) => { asked.push(restoring); return windows.popOut({ id: 'display', title: 'Display & context', node, restoring }); };
  assert.equal(windows.claim('display', open), true);
  assert.deepEqual(asked, [true], 'opened as a window taken back');
  assert.equal(opened[0].focused, 0, 'and not brought to the front');
  assert.equal(windows.claim('display', open), false, 'only once');
  assert.equal(windows.claim('markers', open), false, 'a panel that was not out stays in the page');
  assert.deepEqual(windows.outIds(), ['display']);
  assert.deepEqual(windows.outIds('an-'), []);
  assert.equal(windows.front('display'), true);
  assert.equal(opened[0].focused, 1);
  assert.equal(windows.front('readout'), false, 'not out');
  assert.deepEqual(keptOut(store).sort(), ['an-density', 'an-links', 'display', 'readout'], 'the ones still waiting are kept too');
});

await test('a panel popped out unlisted (Display & context) has no button on the status line; ⧉ again fronts it, ↩ says so', () => {
  opened.length = 0;
  const { windows, taskbar, store } = panels();
  const node = element('div', pageDoc);
  const home = element('div', pageDoc);
  home.append(node);
  const changes = [];
  const open = () => windows.popOut({
    id: 'display', title: 'Display & context · 3D render', node, listed: false, onChange: (out) => changes.push(out),
  });
  assert.equal(open(), true);
  assert.deepEqual(changes, [true]);
  assert.equal(taskbar.children.length, 0, 'nothing on the status line');
  assert.deepEqual(keptOut(store), ['display'], 'kept for a reload all the same');
  const focused = opened[0].focused;
  // ⧉ pressed again: the same window to the front and focused, no second one.
  assert.equal(open(), true);
  assert.equal(opened.length, 1);
  assert.equal(opened[0].focused, focused + 1);
  assert.deepEqual(changes, [true], 'no second change');
  // Back to the page (its window's ↩, or the window closed): the change says it is in.
  windows.back('display');
  assert.deepEqual(changes, [true, false]);
  assert.equal(opened[0].closed, true);
  assert.equal(node.parentNode, home);
  assert.equal(taskbar.children.length, 0);
  // The readout and the marker table, whose ⧉ go into the window with them, keep theirs.
  const readout = element('div', pageDoc);
  element('div', pageDoc).append(readout);
  windows.popOut({ id: 'readout', title: 'Readout · 3D render', node: readout });
  assert.equal(taskbar.children[0].dataset.panel, 'readout');
  windows.back('readout');
});

await test('windowlookup finds an element in a panel\'s window after the page', async () => {
  opened.length = 0;
  const { byId } = await import(pathToFileURL(path.join(jsDir, 'windowlookup.js')).href);
  const { windows } = panels();
  const here = element('input', pageDoc);
  pageDoc.byId.set('opt-invert', here);
  assert.equal(byId('opt-invert'), here);
  const node = element('div', pageDoc);
  element('div', pageDoc).append(node);
  windows.popOut({ id: 'display', title: 'Display & context', node });
  mountByHand(opened[0], node, null);
  const there = element('input', opened[0].document);
  opened[0].document.byId.set('grad-delete', there);
  assert.equal(byId('grad-delete'), there, 'gradientpanel.js finds its button in the window');
  assert.equal(byId('nowhere'), null);
  pageDoc.byId.delete('opt-invert');
});

if (failures) {
  console.log(`${failures} failed`);
  process.exit(1);
}
console.log('all passed');
