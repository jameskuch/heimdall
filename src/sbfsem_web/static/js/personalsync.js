// Named renders, saved Looks and Remembered renders kept on the server under the person's
// sign-in (2.119.0; Remembered renders, 2.125.0).
//
// The user's report of 2026-12-16: they were kept in each browser alone, so moving to
// another computer meant exporting a file and importing it there.  The server now keeps one
// document of each kind per person (api/personal.py), and this browser's store
// (`sbfsem:cell-named-renders`, `sbfsem.visualizations.v1`, `sbfsem:cell-renders`) is a copy of it:
//
// - At the start, and again when the tab is looked at after REFRESH_MS, the page asks for
//   the server's.  The copy is replaced by it, unless this browser holds what the server
//   does not have yet: the first time it meets this person (what it kept before 2.119.0),
//   or after a change the server did not take.  Then the two are merged (`mergeNamed`,
//   `mergeSaved`: a name once) and the merge is sent.
// - A change (save, rename, delete, import) is made on the copy at once, so the menus never
//   wait, and then made again on the server's last document and sent with that document's
//   revision.  When another page wrote in between, the server answers with what it keeps
//   now, and the change is made again on that: neither page's change is lost.  Once every
//   change is sent, the copy is the server's.
// - With nobody signed in on a server that has sign-in, or a server from before 2.119.0, the
//   page keeps them in this browser alone, as before.
// - A cell's load reads its Remembered render, so a load waits for the first answer (`ready`,
//   at most READY_MS): on a computer that has never remembered it, a cell loaded at once still
//   loads with the render remembered on another.
//
// `sbfsem:server-copy:<kind>` records whose copy this browser holds and whether a change
// is waiting to be sent; the Settings tab clears it with the copy.  Pure but the fetch and the
// storage it is given: node tests it (tests/js/test_personalsync.mjs).

import { NAMED_KEY, mergeNamed } from './namedrenders.js';
import { REMEMBER_KEY, mergeRemembered } from './renderpanel.js';
import { STORE_KEY, mergeSaved } from './visualizations.js';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** What is kept per person: the browser's key, the empty document, and the merge. */
export const KINDS = Object.freeze({
  'named-renders': Object.freeze({ key: NAMED_KEY, empty: () => ({}), ok: isObject, merge: mergeNamed }),
  looks: Object.freeze({ key: STORE_KEY, empty: () => [], ok: Array.isArray, merge: mergeSaved }),
  // Remembered renders (2.125.0): the one render each cell loads with.
  'cell-renders': Object.freeze({ key: REMEMBER_KEY, empty: () => ({}), ok: isObject, merge: mergeRemembered }),
});

/** What each kind is called in the status line. */
const KIND_WORDS = Object.freeze({
  'named-renders': 'named renders', looks: 'saved looks', 'cell-renders': 'remembered renders',
});

/** Where this browser records whose copy it holds, and whether a change waits to be sent. */
export const copyKey = (kind) => `sbfsem:server-copy:${kind}`;

/** The server's is asked for again when the tab is looked at this long after the last time. */
export const REFRESH_MS = 30000;
/** The longest a cell's load waits for the first answer before it reads this browser's copy. */
export const READY_MS = 3000;
/** How many times a change is made again on what another page wrote, before it gives up. */
const MAX_TRIES = 5;

/** A store over one document in memory, as the stores' own functions read and write it. */
export function memoryStorage(key, text) {
  let held = text ?? null;
  return {
    getItem: (k) => (k === key ? held : null),
    setItem: (k, v) => { if (k === key) held = String(v); },
    removeItem: (k) => { if (k === key) held = null; },
    get text() { return held; },
  };
}

/** Whether a store's function did what it was asked: `{ ok: true }` or `true`. */
export const succeeded = (result) => result === true || (isObject(result) && result.ok === true);

const sameName = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();

/**
 * At the start: what this browser's copy of `kind` becomes, and whether it holds anything
 * the server does not (`push`: the merge is to be sent).
 *
 * `server`: `{ value, rev }`; `local`: the copy's document; `copy`: the record of whose it is.
 */
export function reconcile(kind, { server, local, copy, me }) {
  const { empty, ok, merge } = KINDS[kind];
  const theirs = ok(server?.value) ? server.value : empty();
  const rev = Number.isInteger(server?.rev) ? server.rev : 0;
  const who = isObject(copy) ? copy.who : null;
  // Another person's copy (a shared computer): never merged into this person's.
  if (typeof who === 'string' && who && !sameName(who, me)) return { value: theirs, push: false };
  // This person's, with nothing waiting: the server's is the one.
  if (sameName(who, me) && !copy.pending && rev > 0) return { value: theirs, push: false };
  // The first time here, a change the server did not take, or nothing kept there yet.
  const merged = merge(theirs, ok(local) ? local : empty());
  return { value: merged, push: JSON.stringify(merged) !== JSON.stringify(theirs) };
}

/** The server's answer to a write, or a thrown Error with its words. */
async function readReply(response) {
  let body = null;
  try { body = await response.json(); } catch { /* not JSON */ }
  return body;
}

/**
 * This browser's copies of a person's named renders and saved Looks, kept in step with the
 * server's.
 *
 *   new ServerCopy({ storage, fetch, onChange, onError })
 *
 * `onChange()`: a copy changed under the page (the server's replaced it, or a merge), so
 * the menus are drawn again.  `onError(text)`: a change the server did not take; it stays in
 * this browser and is sent again at the next start.
 */
export class ServerCopy {
  constructor({ storage = null, fetch: fetchFn = globalThis.fetch?.bind(globalThis), onChange = () => {},
    onError = () => {}, now = () => Date.now() } = {}) {
    this.storage = storage;
    this.fetch = fetchFn;
    this.onChange = onChange;
    this.onError = onError;
    this.now = now;
    /** Who the server says this is, once it has said; null: kept in this browser alone. */
    this.me = null;
    this.server = {};
    this.queues = {};
    this.waiting = 0;
    this.failed = {};
    this.asked = -Infinity;
    this.asking = null;
    /** The first answer, once asked for (`ready`). */
    this.first = null;
    /** Changes made while the first answer is awaited: made again on the server's copy after it. */
    this.held = [];
  }

  /** Whether the copies follow the server: the person is signed in and the server keeps them. */
  get on() { return Boolean(this.me); }

  /** Where a saved one is kept, in words for the status line. */
  where() { return this.on ? 'under your sign-in, on any computer' : 'in this browser'; }

  _read(kind) {
    try {
      const text = this.storage?.getItem(KINDS[kind].key);
      return text ? JSON.parse(text) : null;
    } catch { return null; }
  }

  _write(kind, value) {
    const text = JSON.stringify(value);
    try {
      if (this.storage?.getItem(KINDS[kind].key) === text) return false;
      this.storage?.setItem(KINDS[kind].key, text);
      return true;
    } catch { return false; }
  }

  _copy(kind) {
    try { return JSON.parse(this.storage?.getItem(copyKey(kind)) || 'null'); } catch { return null; }
  }

  _mark(kind, pending) {
    try { this.storage?.setItem(copyKey(kind), JSON.stringify({ who: this.me, pending })); } catch { /* not kept */ }
  }

  /**
   * Ask the server for the person's documents and bring the copies in step: at the start, and
   * from `refresh`.  Resolves true when the copies follow the server.
   */
  start() {
    if (this.asking) return this.asking;
    this.asking = this._start().finally(() => { this.asking = null; });
    this.first ??= this.asking.catch(() => false);
    return this.asking;
  }

  async _start() {
    this.asked = this.now();
    let got = null;
    try {
      const response = await this.fetch('/api/personal', { headers: { Accept: 'application/json' } });
      if (response.ok) got = await response.json();
    } catch { /* the server is out of reach: this browser's copies serve */ }
    if (!isObject(got) || typeof got.me !== 'string' || !got.me || !isObject(got.items)) {
      this.me = null;
      this.held = [];
      return false;
    }
    // A change being sent now ends with the copy the server's: leave the copies to it.
    if (this.waiting) return true;
    this.me = got.me;
    let changed = false;
    for (const kind of Object.keys(KINDS)) {
      const item = isObject(got.items[kind]) ? got.items[kind] : { value: KINDS[kind].empty(), rev: 0 };
      const server = { value: KINDS[kind].ok(item.value) ? item.value : KINDS[kind].empty(),
        rev: Number.isInteger(item.rev) ? item.rev : 0 };
      this.server[kind] = server;
      const local = this._read(kind);
      const { value, push } = reconcile(kind, { server, local, copy: this._copy(kind), me: this.me });
      if (this._write(kind, value)) changed = true;
      this._mark(kind, push);
      if (push) {
        const text = JSON.stringify(local);
        this._send(kind, (store) => {
          const key = KINDS[kind].key;
          let theirs;
          try { theirs = JSON.parse(store.getItem(key) || 'null'); } catch { theirs = null; }
          store.setItem(key, JSON.stringify(KINDS[kind].merge(theirs, JSON.parse(text))));
          return true;
        });
      }
    }
    // What the person changed while the answer was on its way, made again on the copy and sent.
    const held = this.held;
    this.held = [];
    for (const [kind, fn] of held) {
      if (succeeded(fn(this.storage))) this._send(kind, fn);
      changed = true;
    }
    if (changed) this.onChange();
    return true;
  }

  /**
   * Resolves once the first answer is in and the copies are in step (true when they follow the
   * server), or after `ms`, whichever is first; at once when the page never asked.
   */
  ready(ms = READY_MS) {
    if (!this.first) return Promise.resolve(this.on);
    let timer;
    const late = new Promise((resolve) => { timer = setTimeout(() => resolve(false), ms); });
    return Promise.race([this.first, late]).finally(() => clearTimeout(timer));
  }

  /** Ask again when the tab is looked at, at most once each REFRESH_MS, and never while sending. */
  refresh() {
    if (this.waiting || this.now() - this.asked < REFRESH_MS) return Promise.resolve(false);
    return this.start();
  }

  /**
   * Make a change on `kind`'s copy at once: `fn(storage)` is the store's own function on a
   * store (`saveNamed`, `storeSaved`, ...), and its result is returned.  Done, it is sent: made
   * again on the server's last document and kept there.
   */
  change(kind, fn) {
    const result = fn(this.storage);
    if (!succeeded(result)) return result;
    if (this.on) this._send(kind, fn);
    else if (this.asking) this.held.push([kind, fn]);
    return result;
  }

  /** Every change on its way: resolves when all of them have an answer. */
  settled() {
    return Promise.all(Object.values(this.queues));
  }

  _send(kind, fn) {
    this.waiting += 1;
    this._mark(kind, true);
    const done = (this.queues[kind] ?? Promise.resolve())
      .then(() => this._put(kind, fn))
      .catch((error) => this._fail(kind, error?.message || String(error)))
      .finally(() => {
        this.waiting -= 1;
        if (this.queues[kind] === done) this._drained(kind);
      });
    this.queues[kind] = done;
    return done;
  }

  /** Every change of `kind` is answered: the copy is the server's, unless one was not taken. */
  _drained(kind) {
    delete this.queues[kind];
    if (this.failed[kind]) {
      delete this.failed[kind];
      return;
    }
    this._mark(kind, false);
    if (this._write(kind, this.server[kind].value)) this.onChange();
  }

  async _put(kind, fn) {
    const { key } = KINDS[kind];
    let base = this.server[kind] ?? { value: KINDS[kind].empty(), rev: 0 };
    for (let tries = 0; tries < MAX_TRIES; tries += 1) {
      const store = memoryStorage(key, JSON.stringify(base.value));
      if (!succeeded(fn(store))) return;  // Not possible on what is kept now (full, gone): it stands.
      let value;
      try { value = JSON.parse(store.text); } catch { return; }
      let response;
      try {
        response = await this.fetch(`/api/personal/${encodeURIComponent(kind)}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ value, rev: base.rev }),
        });
      } catch {
        this._fail(kind, 'the server could not be reached');
        return;
      }
      const body = await readReply(response);
      if (response.ok && Number.isInteger(body?.rev)) {
        this.server[kind] = { value, rev: body.rev };
        return;
      }
      if (response.status === 409 && isObject(body?.current)) {
        const current = body.current;
        base = { value: KINDS[kind].ok(current.value) ? current.value : KINDS[kind].empty(),
          rev: Number.isInteger(current.rev) ? current.rev : 0 };
        this.server[kind] = base;
        continue;
      }
      this._fail(kind, typeof body?.detail === 'string' ? body.detail : `the server answered ${response.status}`);
      return;
    }
    this._fail(kind, 'other pages kept changing it');
  }

  _fail(kind, why) {
    this.failed[kind] = true;
    this._mark(kind, true);
    const what = KIND_WORDS[kind] ?? kind;
    this.onError(`Kept in this browser only for now: the server did not keep your ${what} (${why}). `
      + 'It is sent again when the page next starts.');
  }
}
