// Render compare kept in the browser (static/js/comparekeep.js, 2.98.0): what is written, what is
// written again, what is let go, and what Restore reads back.  Run it with
//
//     node tests/js/test_comparekeep.mjs
//
// It prints one line per case and exits non-zero if any failed.  IndexedDB is a small stand-in
// that keeps values by structured clone, answers asynchronously and commits a transaction once its
// requests are done.  tests/unit/test_js.py runs it.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(here, '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const keep = await import(pathToFileURL(path.join(jsDir, 'comparekeep.js')).href);

/** IndexedDB as comparekeep.js uses it. */
class FakeIDB {
  constructor() { this.stores = new Map(); this.puts = 0; }
  open() {
    const request = {};
    setTimeout(() => {
      const db = {
        objectStoreNames: { contains: (n) => this.stores.has(n) },
        createObjectStore: (n) => { this.stores.set(n, new Map()); },
        transaction: (names) => this._tx(names),
      };
      request.result = db;
      if (!this.stores.size) request.onupgradeneeded?.();
      request.onsuccess?.();
    });
    return request;
  }
  _tx(names) {
    const fake = this;
    let pending = 0;
    const tx = {};
    const settle = () => { if (!pending) setTimeout(() => { if (!pending) tx.oncomplete?.(); }); };
    const ask = (fn) => {
      const request = {};
      pending += 1;
      setTimeout(() => {
        request.result = fn();
        pending -= 1;
        request.onsuccess?.();
        settle();
      });
      return request;
    };
    tx.objectStore = (name) => {
      assert.ok(names.includes(name), `the transaction names ${name}`);
      const store = fake.stores.get(name);
      return {
        put: (value, key) => { fake.puts += 1; return ask(() => { store.set(key, structuredClone(value)); }); },
        get: (key) => ask(() => (store.has(key) ? structuredClone(store.get(key)) : undefined)),
        delete: (key) => ask(() => { store.delete(key); }),
        getAll: () => ask(() => [...store.keys()].sort().map((k) => structuredClone(store.get(k)))),
        getAllKeys: () => ask(() => [...store.keys()].sort()),
      };
    };
    settle();
    return tx;
  }
}

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

const surface = (n) => ({ vertices: new Float32Array(n * 3).fill(1.5), faces: new Uint32Array(n).fill(2) });
const held = (mesh, camera = [1, 2, 3]) => ({
  settings: { panes: 2, look: 'x' },
  cell: { source: 'RC2', id: 74420 },
  maximized: null,
  panes: [
    { camera: { position: camera }, layers: [{ mesh, request: { method: 'cylinder' }, deviation: null }] },
    { camera: { position: [0, 0, 1] }, layers: [null] },
  ],
});

test('an array keeps its name for as long as the page holds it; another array has another', () => {
  const a = new Float32Array(4);
  assert.equal(keep.arrayName(a), keep.arrayName(a));
  assert.notEqual(keep.arrayName(a), keep.arrayName(new Float32Array(4)));
});

test('the kept document names its arrays and keeps small lists (a camera) in its words', () => {
  const mesh = surface(10);
  const out = keep.keptDocument(held(mesh), { savedAt: new Date('2026-12-15T00:00:00Z') });
  assert.equal(out.light, false);
  assert.equal(out.arrays.size, 2);
  assert.equal(out.bytes, 10 * 3 * 4 + 10 * 4);
  assert.match(out.text, /"position":\[1,2,3\]/);
  assert.ok(out.text.includes(keep.arrayName(mesh.vertices)));
});

test('past the limit the renders are left out and the settings kept', () => {
  const out = keep.keptDocument(held(surface(1000)), { limit: 100 });
  assert.equal(out.light, true);
  assert.equal(out.arrays.size, 0);
  const doc = JSON.parse(out.text);
  assert.deepEqual(doc.state.panes.map((p) => p.layers), [[null], [null]]);
  assert.deepEqual(doc.state.settings, { panes: 2, look: 'x' });
});

test('kept, read back as it was, the surfaces written once however often the camera turns', async () => {
  const idb = new FakeIDB();
  const keeper = new keep.CompareKeeper({ indexedDB: idb });
  const mesh = surface(50);
  const first = await keeper.keep(held(mesh), ['tab:a', 'last']);
  assert.equal(first.written, true);
  const puts = idb.puts;
  assert.equal(puts, 2 + 2, 'two arrays and the document in two slots');
  assert.equal((await keeper.keep(held(mesh), ['tab:a', 'last'])).written, false, 'nothing changed: nothing written');
  await keeper.keep(held(mesh, [9, 9, 9]), ['tab:a', 'last']);
  assert.equal(idb.puts, puts + 2, 'a camera turned: the document again, not the surfaces');
  const back = await keeper.load(['tab:zz', 'last']);
  assert.deepEqual(back.state.panes[0].camera.position, [9, 9, 9]);
  assert.ok(back.state.panes[0].layers[0].mesh.vertices instanceof Float32Array);
  assert.deepEqual([...back.state.panes[0].layers[0].mesh.vertices.slice(0, 3)], [1.5, 1.5, 1.5]);
  assert.equal(back.state.panes[1].layers[0], null);
  assert.equal(back.light, false);
});

test('a surface replaced is let go once no slot names it; Discard lets go of the rest', async () => {
  const idb = new FakeIDB();
  const keeper = new keep.CompareKeeper({ indexedDB: idb });
  await keeper.keep(held(surface(5)), ['tab:a', 'last']);
  await keeper.keep(held(surface(6)), ['tab:a', 'last']);
  assert.equal(idb.stores.get('arrays').size, 2, 'only the new surface\'s two arrays');
  await keeper.keep(held(surface(7)), ['tab:b']);
  assert.equal(idb.stores.get('arrays').size, 4, 'another tab\'s are kept beside them');
  await keeper.clear(['tab:a', 'last']);
  assert.equal(idb.stores.get('arrays').size, 2);
  assert.equal(await keeper.load(['tab:a', 'last']), null);
  assert.ok(await keeper.load(['tab:b']));
});

test('a tab\'s slot is let go a fortnight after it was written; the last kept stays', async () => {
  const idb = new FakeIDB();
  let now = Date.parse('2026-12-01T00:00:00Z');
  const keeper = new keep.CompareKeeper({ indexedDB: idb, now: () => now });
  await keeper.keep(held(surface(3)), ['tab:old', 'last']);
  now += keep.TAB_KEEP_MS + 1000;
  await keeper.keep(held(surface(4)), ['tab:new']);
  assert.equal(await keeper.load(['tab:old']), null);
  assert.ok(await keeper.load(['last']));
});

test('a view on a larger buffer is stored as itself, not the whole buffer', async () => {
  const idb = new FakeIDB();
  const keeper = new keep.CompareKeeper({ indexedDB: idb });
  const big = new Float32Array(1000);
  const mesh = { vertices: big.subarray(0, 6), faces: new Uint32Array(2) };
  await keeper.keep(held(mesh), ['last']);
  const stored = idb.stores.get('arrays').get(keep.arrayName(mesh.vertices));
  assert.equal(stored.buffer.byteLength, 24);
});

test('with no IndexedDB nothing is kept and nothing fails', async () => {
  const keeper = new keep.CompareKeeper({ indexedDB: null });
  assert.deepEqual(await keeper.keep(held(surface(2)), ['last']), { written: false });
  assert.equal(await keeper.load(['last']), null);
  await keeper.clear(['last']);
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n     ${error.stack.split('\n').slice(0, 3).join('\n     ')}`);
  }
}
console.log(`${cases.length - failed} of ${cases.length} passed`);
process.exit(failed ? 1 : 0);
