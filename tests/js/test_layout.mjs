// The page's size tier (static/js/layout.js), the status bar's history
// (static/js/statusbar.js) and when a folding panel starts open (static/js/drawer.js
// `openAt`).  Run it with
//
//     node tests/js/test_layout.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const {
  TIER_KEY, TIERS, EDGES, tierFor, chosenTier, setChosenTier, effectiveTier, sizeText, tierText, watchTier,
} = await load('layout.js');
const { HISTORY_SIZE, addMessage, topicOf, clockText, kindOf, isIdle } = await load('statusbar.js');
const { openAt } = await load('drawer.js');
const { groupOf } = await load('settings.js');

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

test('the tier follows the window in CSS px, at the edges the user chose', () => {
  assert.deepEqual(EDGES, { compactWidth: 1280, compactHeight: 760, spaciousWidth: 1800, spaciousHeight: 1000 });
  // The audit's sizes (docs/context/ui-audit-2026-12-15.md).
  assert.equal(tierFor(1190, 620), 'compact', 'the VM at 1.68×');
  assert.equal(tierFor(1024, 560), 'compact');
  assert.equal(tierFor(1440, 740), 'compact', 'wide enough but too short');
  assert.equal(tierFor(1279, 900), 'compact');
  assert.equal(tierFor(1280, 760), 'regular');
  assert.equal(tierFor(1512, 868), 'regular', 'a 14-inch MacBook');
  assert.equal(tierFor(1920, 960), 'regular', 'wide but under 1000 tall');
  assert.equal(tierFor(1800, 1000), 'spacious');
  assert.equal(tierFor(2560, 1335), 'spacious');
  assert.equal(tierFor(0, 0), 'regular', 'a window not laid out yet');
  assert.equal(tierFor(NaN, 800), 'regular');
});

test('a tier chosen by hand wins, and auto is no entry at all', () => {
  const store = new FakeStorage();
  assert.equal(chosenTier(store), 'auto');
  assert.equal(setChosenTier(store, 'spacious'), true);
  assert.equal(chosenTier(store), 'spacious');
  assert.equal(effectiveTier('spacious', 1190, 620), 'spacious');
  assert.equal(effectiveTier('auto', 1190, 620), 'compact');
  assert.equal(setChosenTier(store, 'auto'), true);
  assert.equal(store.getItem(TIER_KEY), null);
  assert.equal(chosenTier(new FakeStorage({ [TIER_KEY]: 'huge' })), 'auto', 'an unknown value is auto');
  assert.equal(chosenTier(new BlockedStorage()), 'auto');
  assert.equal(setChosenTier(new BlockedStorage(), 'compact'), false);
  assert.deepEqual(TIERS, ['compact', 'regular', 'spacious']);
  assert.equal(groupOf(TIER_KEY).id, 'layout', 'Settings lists it with what is saved');
});

test('the size and tier are said as Settings shows them', () => {
  assert.equal(sizeText(1190, 620, 1.68), '1190 × 620 CSS px at 1.68×');
  assert.equal(sizeText(1512.4, 868, 2), '1512 × 868 CSS px at 2×');
  assert.equal(sizeText(800, 600, undefined), '800 × 600 CSS px at 1×');
  assert.equal(tierText('auto', 'compact'), 'Compact (auto)');
  assert.equal(tierText('spacious', 'spacious'), 'Spacious (chosen)');
});

test('the watcher writes data-density and calls back only when the tier changes', () => {
  const listeners = {};
  const win = {
    innerWidth: 1190, innerHeight: 620, devicePixelRatio: 1.68,
    document: { documentElement: { dataset: {} } },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  const calls = [];
  const watch = watchTier({ store: new FakeStorage(), win, onChange: (tier) => calls.push(tier) });
  assert.equal(win.document.documentElement.dataset.density, 'compact');
  assert.deepEqual(calls, ['compact'], 'once at the start');
  win.innerWidth = 1200;
  listeners.resize();
  assert.deepEqual(calls, ['compact'], 'a resize within the tier says nothing');
  win.innerWidth = 1600; win.innerHeight = 900;
  listeners.resize();
  assert.deepEqual(calls, ['compact', 'regular']);
  assert.equal(watch.tier, 'regular');
  assert.equal(watch.choose('compact'), true);
  assert.equal(win.document.documentElement.dataset.density, 'compact');
  assert.equal(watch.info().choice, 'compact');
  watch.choose('auto');
  assert.equal(watch.tier, 'regular');
});

test('a folding panel starts open at the tiers its data-open names', () => {
  assert.equal(openAt('true', 'compact'), true);
  assert.equal(openAt('false', 'spacious'), false);
  assert.equal(openAt('spacious', 'spacious'), true);
  assert.equal(openAt('spacious', 'regular'), false);
  assert.equal(openAt('regular spacious', 'regular'), true);
  assert.equal(openAt('regular spacious', 'compact'), false);
  assert.equal(openAt(undefined, 'spacious'), false, 'no data-open: folded');
});

test('the status history keeps what was said, not what only moved on', () => {
  let h = [];
  h = addMessage(h, { text: 'ready', kind: '', at: 1 });
  h = addMessage(h, { text: 'working…', kind: 'busy', at: 2 });
  assert.deepEqual(h, [], 'idle words are not kept');
  h = addMessage(h, { text: 'c1178: building… 34 %', kind: 'busy', at: 3 });
  h = addMessage(h, { text: 'c1178: building… 61 %', kind: 'busy', at: 4 });
  assert.deepEqual(h.map((e) => e.text), ['c1178: building… 61 %'], 'progress on the same topic replaces');
  h = addMessage(h, { text: 'c943: building… 10 %', kind: 'busy', at: 5 });
  h = addMessage(h, { text: 'c1178: drawn with Hybrid', kind: '', at: 6 });
  h = addMessage(h, { text: 'c1178: drawn with Hybrid', kind: '', at: 7 });
  assert.deepEqual(h.map((e) => e.text), ['c1178: building… 61 %', 'c943: building… 10 %', 'c1178: drawn with Hybrid'],
    'another topic is a new line; a repeat is not');
  for (let i = 0; i < HISTORY_SIZE + 10; i += 1) h = addMessage(h, { text: `message ${i}`, kind: '', at: 10 + i });
  assert.equal(h.length, HISTORY_SIZE);
  assert.equal(h[h.length - 1].text, `message ${HISTORY_SIZE + 9}`);
  assert.equal(topicOf('c1178: drawn'), 'c1178');
  assert.equal(topicOf('Restored 3 neuron(s) from earlier'), 'Restored 3 neuron(s) fro');
  assert.equal(kindOf('status busy'), 'busy');
  assert.equal(kindOf('status error'), 'error');
  assert.equal(kindOf('status'), '');
  assert.match(clockText(Date.UTC(2026, 11, 15, 14, 3, 21)), /^\d\d:03:21$/);
});

test('the status list is faint only while the page has nothing to say (2.118.0)', () => {
  assert.equal(isIdle('ready'), true);
  assert.equal(isIdle(' ready '), true);
  assert.equal(isIdle(''), true);
  assert.equal(isIdle(null), true);
  assert.equal(isIdle('c943: drawn with Voxel remesh'), false);
  assert.equal(isIdle('Viking answered 503'), false);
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
