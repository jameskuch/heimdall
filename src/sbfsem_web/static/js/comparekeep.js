// Render compare kept in the browser (2.98.0): everything it holds (CompareView.savedState) —
// the panes, every layer's settings, its surface, error map and Difference, and the cameras —
// in this browser's IndexedDB, so that Restore puts it back at once, as it was, with nothing
// built again (the user's choice of 2026-12-15).  Kept per tab (`tab:<id>`, as session.js keeps
// the cells) and as the last kept by any tab (`last`), which a new tab's Restore reads.
//
// The large arrays are stored once each, under a name that stays with the array for as long as
// the page holds it (`arrayName`); the small document that names them is written whenever it
// changes, so a camera turned writes a few kilobytes, not the surfaces again.  Arrays no kept
// document names any more are let go.  Past `KEEP_LIMIT_BYTES` the renders are left out and only
// the settings are kept: Restore then puts the panes back unbuilt, and Compare builds them.
//
// Pure but CompareKeeper, which takes an IndexedDB factory (node tests give it a stand-in).

import { pack, unpack } from './comparefile.js';

export const KEEP_DB = 'sbfsem-compare-keep';
export const KEEP_LIMIT_BYTES = 300 * 1024 * 1024;
/** A tab's kept compare is let go a fortnight after it was last written, as its session is. */
export const TAB_KEEP_MS = 14 * 24 * 3600 * 1000;

const DOCS = 'docs';
const ARRAYS = 'arrays';

const names = new WeakMap();
const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
let count = 0;

/** The name an array is kept under, the same for as long as this page holds that array. */
export function arrayName(array) {
  let name = names.get(array);
  if (!name) {
    count += 1;
    name = `${run}-${count.toString(36)}`;
    names.set(array, name);
  }
  return name;
}

/** `held` with every layer's render left out: its settings stay (in `settings`), its panes unbuilt. */
export function withoutRenders(held) {
  return { ...held, panes: (held?.panes ?? []).map((pane) => ({ ...pane, layers: (pane.layers ?? []).map(() => null) })) };
}

/** What to keep of `held`: `{ text, arrays, bytes, light }`, `text` the document as JSON naming the
 *  arrays.  Past `limit` the renders are left out (`light`). */
export function keptDocument(held, { savedAt = new Date(), limit = KEEP_LIMIT_BYTES } = {}) {
  const make = (state) => {
    const { doc, arrays } = pack({ saved_at: savedAt.toISOString(), state }, { slotOf: arrayName });
    let bytes = 0;
    for (const typed of arrays.values()) bytes += typed.byteLength;
    return { doc, arrays, bytes };
  };
  let out = make(held);
  let light = false;
  if (out.bytes > limit) {
    out = make(withoutRenders(held));
    light = true;
  }
  return { text: JSON.stringify(out.doc), arrays: out.arrays, bytes: out.bytes, light };
}

/** An array as it is stored: on a buffer of its own, so that a view on a larger one does not store all of it. */
function own(typed) {
  return typed.byteOffset === 0 && typed.byteLength === typed.buffer.byteLength ? typed : typed.slice();
}

const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const finished = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onabort = () => reject(tx.error || new Error('the browser stopped the write'));
  tx.onerror = () => reject(tx.error);
});

export class CompareKeeper {
  constructor({ indexedDB = globalThis.indexedDB, limit = KEEP_LIMIT_BYTES, now = () => Date.now() } = {}) {
    this.factory = indexedDB;
    this.limit = limit;
    this.now = now;
    this._db = null;
    this._stored = new Set();     // array names this page has written
    this._last = new Map();       // slot -> the text last written there
    this._chain = Promise.resolve();
  }

  get available() { return !!this.factory; }

  _open() {
    if (!this._db) {
      this._db = new Promise((resolve, reject) => {
        const request = this.factory.open(KEEP_DB, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(DOCS)) db.createObjectStore(DOCS);
          if (!db.objectStoreNames.contains(ARRAYS)) db.createObjectStore(ARRAYS);
        };
        request.onsuccess = () => {
          const db = request.result;
          // Another tab deleting the database (Settings' reset) waits for no one.
          db.onversionchange = () => { db.close(); this._db = null; };
          resolve(db);
        };
        request.onerror = () => reject(request.error);
      });
      this._db.catch(() => { this._db = null; });
    }
    return this._db;
  }

  /** One write at a time, in the order asked. */
  _serial(fn) {
    const next = this._chain.then(fn, fn);
    this._chain = next.catch(() => {});
    return next;
  }

  /**
   * Keep `held` in each of `slots` where it changed since this page last wrote there.  Answers
   * `{ written, light, bytes }`.  A browser that refuses (full, or a private window) answers
   * the error; nothing that was kept before is lost by it.
   */
  keep(held, slots, { savedAt = new Date(this.now()) } = {}) {
    if (!this.available || !slots.length) return Promise.resolve({ written: false });
    const kept = keptDocument(held, { savedAt, limit: this.limit });
    // The time is in the text: compare without it.
    const sign = kept.text.replace(/^\{"saved_at":"[^"]*",/, '{');
    const changed = slots.filter((slot) => this._last.get(slot) !== sign);
    if (!changed.length) return Promise.resolve({ written: false, light: kept.light, bytes: kept.bytes });
    return this._serial(async () => {
      const db = await this._open();
      const tx = db.transaction([DOCS, ARRAYS], 'readwrite');
      const arrays = tx.objectStore(ARRAYS);
      const fresh = [];
      for (const [name, typed] of kept.arrays) {
        if (this._stored.has(name)) continue;
        arrays.put(own(typed), name);
        fresh.push(name);
      }
      const entry = { text: kept.text, names: [...kept.arrays.keys()], bytes: kept.bytes, light: kept.light,
        saved_at: savedAt.toISOString() };
      for (const slot of changed) tx.objectStore(DOCS).put(entry, slot);
      await finished(tx);
      for (const name of fresh) this._stored.add(name);
      for (const slot of changed) this._last.set(slot, sign);
      await this._sweep(db);
      return { written: true, light: kept.light, bytes: kept.bytes };
    });
  }

  /** The first of `slots` kept: `{ state, saved_at, light, bytes }`, or null. */
  async load(slots) {
    if (!this.available) return null;
    const db = await this._open();
    const tx = db.transaction([DOCS, ARRAYS], 'readonly');
    let entry = null;
    for (const slot of slots) {
      entry = await done(tx.objectStore(DOCS).get(slot));
      if (entry) break;
    }
    if (!entry) return null;
    const arrays = new Map();
    for (const name of entry.names ?? []) {
      const typed = await done(tx.objectStore(ARRAYS).get(name));
      if (!typed) return null;     // let go of under it: nothing half kept is put back
      arrays.set(name, typed);
    }
    const doc = unpack(JSON.parse(entry.text), arrays);
    return { state: doc.state, saved_at: doc.saved_at, light: !!entry.light, bytes: entry.bytes || 0 };
  }

  /** Let go of what `slots` keep (Discard). */
  clear(slots) {
    if (!this.available) return Promise.resolve();
    return this._serial(async () => {
      const db = await this._open();
      const tx = db.transaction([DOCS], 'readwrite');
      for (const slot of slots) {
        tx.objectStore(DOCS).delete(slot);
        this._last.delete(slot);
      }
      await finished(tx);
      await this._sweep(db);
    });
  }

  /** No more writes, and everything kept let go: the database deleted (Settings → reset Saved sessions). */
  async forget() {
    this.factory = null;
    try { (await this._db)?.close(); } catch { /* not open */ }
    this._db = null;
    try { globalThis.indexedDB?.deleteDatabase(KEEP_DB); } catch { /* nothing kept */ }
  }

  /** Tabs' slots unwritten for a fortnight, and every array no slot names, let go. */
  async _sweep(db) {
    const tx = db.transaction([DOCS, ARRAYS], 'readwrite');
    const docs = tx.objectStore(DOCS);
    const slots = await done(docs.getAllKeys());
    const entries = await done(docs.getAll());
    const named = new Set();
    entries.forEach((entry, i) => {
      const old = String(slots[i]).startsWith('tab:')
        && this.now() - (Date.parse(entry?.saved_at) || 0) > TAB_KEEP_MS;
      if (old) docs.delete(slots[i]);
      else for (const name of entry?.names ?? []) named.add(name);
    });
    const arrays = tx.objectStore(ARRAYS);
    for (const name of await done(arrays.getAllKeys())) {
      if (!named.has(name)) {
        arrays.delete(name);
        this._stored.delete(name);
      }
    }
    await finished(tx);
  }
}
