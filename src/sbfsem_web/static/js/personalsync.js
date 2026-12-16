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
//   or after a change the server did not take.  Then the two are merged and the merge is sent.
//   The first time, the merge unites the two (`mergeNamed`, `mergeSaved`: a name once).  After a
//   change the server did not take (out of reach, signed out), it is three-way (`mergeThree`,
//   2.131.0): against `base`, the server's document the change was made on, so what this browser
//   deleted stays deleted and what another computer changed or deleted since stands too.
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
// `sbfsem:server-copy:<kind>` records whose copy this browser holds, whether a change is waiting
// to be sent, the server's revision the copy was last in step with (`rev`), and from the first
// such change until the server has them all, `base`: the server's document they were made on.
// The Settings tab clears it with the copy.
//
// Two tabs of one browser share the copy and the record, so neither may set the copy to the
// server's when its sends end: the other may hold a change not yet sent.  A tab whose sends end
// merges the server's document into the copy three ways against `base` instead (`_drained`, 2.142.0),
// and a tab whose reply comes after the other tab's newer one leaves the copy alone (`rev`).  Pure but the fetch and the
// storage it is given: node tests it (tests/js/test_personalsync.mjs).

import { MAX_PER_CELL, NAMED_KEY, cleanName, mergeNamed } from './namedrenders.js';
import { REMEMBER_KEY, mergeRemembered } from './renderpanel.js';
import { STORE_KEY, mergeSaved, normalizeSaved } from './visualizations.js';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const jsonOf = (v) => JSON.stringify(v);

// Each kind as entries for the three-way merge: `[id, entry]` in order, and back.
const namedEntries = (doc) => Object.entries(isObject(doc) ? doc : {}).flatMap(([cell, list]) =>
  (Array.isArray(list) ? list : []).filter((e) => isObject(e) && cleanName(e.name))
    .map((e) => [`${cell}\u0000${cleanName(e.name).toLowerCase()}`, { cell, entry: e }]));
const namedDoc = (pairs) => {
  const out = {};
  for (const [, { cell, entry }] of pairs) {
    out[cell] ??= [];
    if (out[cell].length < MAX_PER_CELL) out[cell].push(entry);
  }
  return mergeNamed(out, {});
};
// A Look's id is made again where two share one (normalizeSaved), so it is not what is compared.
const lookEntries = (doc) => normalizeSaved(doc).map((v) => [v.name.toLowerCase(), v]);
const withoutId = ({ id, ...rest }) => rest;
const ENTRIES = Object.freeze({
  'named-renders': Object.freeze({
    entries: namedEntries, doc: namedDoc, key: (v) => jsonOf(v?.entry),
    // Both changed it: the later save, as mergeNamed.
    pick: (mine, theirs) => (String(mine.entry.saved ?? '') > String(theirs.entry.saved ?? '') ? mine : theirs),
  }),
  looks: Object.freeze({
    entries: lookEntries, doc: (pairs) => mergeSaved(pairs.map(([, v]) => v), []),
    key: (v) => (v === undefined ? undefined : jsonOf(withoutId(v))), pick: (mine, theirs) => theirs,
  }),
  'cell-renders': Object.freeze({
    entries: (doc) => Object.entries(isObject(doc) ? doc : {}).filter(([, v]) => isObject(v)),
    doc: (pairs) => mergeRemembered(Object.fromEntries(pairs), {}), key: jsonOf, pick: (mine, theirs) => theirs,
  }),
});

/**
 * Three-way merge of `kind` (2.131.0): `mine` and `theirs` both made from `base`.  A change or a
 * delete made on one side only is kept; the same change on both is kept once; changed on one side
 * and deleted on the other, the change stands; changed differently on both, `theirs` (for named
 * renders, the later save).  The order is theirs, then what only `mine` has.
 */
export function mergeThree(kind, base, mine, theirs) {
  const { entries, doc, key, pick } = ENTRIES[kind];
  const b = new Map(entries(base));
  const m = new Map(entries(mine));
  const t = new Map(entries(theirs));
  const out = [];
  for (const id of [...t.keys(), ...[...m.keys()].filter((k) => !t.has(k))]) {
    const was = key(b.get(id));
    const here = m.get(id);
    const there = t.get(id);
    let keep;
    if (key(here) === key(there)) keep = there;                        // the same (a Look's id: the server's)
    else if (key(there) === was) keep = here;                          // changed or deleted here only
    else if (key(here) === was) keep = there;                          // changed or deleted there only
    else if (here === undefined) keep = there;                         // deleted here, changed there
    else if (there === undefined) keep = here;                         // changed here, deleted there
    else keep = pick(here, there);
    if (keep !== undefined) out.push([id, keep]);
  }
  return doc(out);
}

/** What is kept per person: the browser's key, the empty document, and the merge. */
export const KINDS = Object.freeze({
  'named-renders': Object.freeze({ key: NAMED_KEY, empty: () => ({}), ok: isObject, merge: mergeNamed }),
  looks: Object.freeze({ key: STORE_KEY, empty: () => [], ok: Array.isArray, merge: mergeSaved }),
  // Remembered renders (2.125.0): the one render each cell loads with.
  'cell-renders': Object.freeze({ key: REMEMBER_KEY, empty: () => ({}), ok: isObject, merge: mergeRemembered }),
});

/** Whether a browser store's key is one of the copies: another tab changed it, so the menus follow. */
export const isCopyKey = (key) => key === null || Object.values(KINDS).some((k) => k.key === key);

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
  const mine = ok(local) ? local : empty();
  // This person's, changed here since the server's `base`: merged three ways.
  if (sameName(who, me) && rev > 0 && 'base' in copy && ok(copy.base)) {
    const merged = mergeThree(kind, copy.base, mine, theirs);
    return { value: merged, push: jsonOf(merged) !== jsonOf(theirs), three: true };
  }
  // This person's, with nothing waiting: the server's is the one.
  if (sameName(who, me) && !copy.pending && rev > 0) return { value: theirs, push: false };
  // The first time here, a change from before 2.131.0 the server did not take, or nothing kept
  // there (a server that lost them is never taken to have deleted them): united.
  const merged = merge(theirs, mine);
  return { value: merged, push: jsonOf(merged) !== jsonOf(theirs) };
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

  /**
   * Record whose copy this is and whether a change waits.  `set.rev`, `set.base`: what to record;
   * left out, the record's own stay (`base` only while a change waits).
   */
  _mark(kind, pending, set = {}) {
    const was = isObject(this._copy(kind)) ? this._copy(kind) : {};
    const record = { who: this.me ?? was.who ?? null, pending };
    const rev = 'rev' in set ? set.rev : was.rev;
    if (Number.isInteger(rev)) record.rev = rev;
    const base = 'base' in set ? set.base : was.base;
    if (pending && base !== undefined) record.base = base;
    try { this.storage?.setItem(copyKey(kind), JSON.stringify(record)); } catch { /* not kept */ }
  }

  /**
   * A change was made on `kind`'s copy, whose text was `before`: the first since the copy was the
   * server's records that as `base`, so the next start merges the change in three ways.  Only for a
   * person's copy: a browser that never met the server unites at the first start.
   */
  _diverge(kind, before) {
    const copy = this._copy(kind);
    const who = this.me ?? (isObject(copy) ? copy.who : null);
    if (typeof who !== 'string' || !who) return;
    if (isObject(copy) && sameName(copy.who, who) && ('base' in copy || copy.pending)) return;
    let base;
    try { base = before ? JSON.parse(before) : null; } catch { base = null; }
    if (!KINDS[kind].ok(base)) base = KINDS[kind].empty();
    this._mark(kind, true, { base });
  }

  _text(kind) {
    try { return this.storage?.getItem(KINDS[kind].key) ?? null; } catch { return null; }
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
      // What was changed while the answer was awaited waits for the next start.
      for (const [kind, , before] of this.held) this._diverge(kind, before);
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
      const copy = this._copy(kind);
      const { value, push, three } = reconcile(kind, { server, local, copy, me: this.me });
      if (this._write(kind, value)) changed = true;
      // What is sent is made from the server's document of now: the base until it is kept.
      this._mark(kind, push, push ? { rev: server.rev, base: server.value } : { rev: server.rev });
      if (push) {
        const text = JSON.stringify(local);
        const base = three ? JSON.stringify(copy.base) : null;
        this._send(kind, (store) => {
          const key = KINDS[kind].key;
          let theirs;
          try { theirs = JSON.parse(store.getItem(key) || 'null'); } catch { theirs = null; }
          const mine = JSON.parse(text);
          store.setItem(key, JSON.stringify(base === null ? KINDS[kind].merge(theirs, mine)
            : mergeThree(kind, JSON.parse(base), mine, theirs)));
          return true;
        });
      }
    }
    // What the person changed while the answer was on its way, made again on the copy and sent.
    const held = this.held;
    this.held = [];
    for (const [kind, fn] of held) {
      const before = this._text(kind);
      if (succeeded(fn(this.storage))) {
        this._diverge(kind, before);
        this._send(kind, fn);
      }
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
    const before = this._text(kind);
    const result = fn(this.storage);
    if (!succeeded(result)) return result;
    if (this.on) {
      this._diverge(kind, before);
      this._send(kind, fn);
    } else if (this.asking) this.held.push([kind, fn, before]);
    // Out of reach or signed out: kept here, and merged in at the next start that reaches it.
    else this._diverge(kind, before);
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

  /**
   * Every change of `kind` this tab made is answered.  The copy becomes the server's document with
   * what the copy holds that the server does not (another tab's change on its way or not taken, made
   * since `base`) merged in three ways; it is the server's when nothing is left.  A copy another tab
   * has brought to a later revision stands.  After a change this tab could not send, all is left.
   */
  _drained(kind) {
    delete this.queues[kind];
    if (this.failed[kind]) {
      delete this.failed[kind];
      return;
    }
    const kept = this.server[kind];
    const record = this._copy(kind);
    const was = isObject(record) ? record : {};
    if (Number.isInteger(was.rev) && was.rev > kept.rev) return;
    const { ok, empty } = KINDS[kind];
    let value = kept.value;
    if ('base' in was && ok(was.base)) {
      const mine = this._read(kind);
      value = mergeThree(kind, was.base, ok(mine) ? mine : empty(), kept.value);
    }
    const left = jsonOf(value) !== jsonOf(kept.value);
    this._mark(kind, left, left ? { rev: kept.rev, base: kept.value } : { rev: kept.rev });
    if (this._write(kind, value)) this.onChange();
  }

  /**
   * Send a change.  What is sent is everything this browser changed since `base` (its record's),
   * merged three ways into the server's latest document: a change that an earlier send failed to
   * keep goes with it, so the copy set to the server's after it has that one too (2.131.0).
   * Without a base (none recorded), `fn` is made again on the server's document.
   */
  async _put(kind, fn) {
    const { key, ok, empty } = KINDS[kind];
    let base = this.server[kind] ?? { value: empty(), rev: 0 };
    for (let tries = 0; tries < MAX_TRIES; tries += 1) {
      // Read at each try: another tab's ended sends may have moved it on.
      const record = this._copy(kind);
      const since = isObject(record) && 'base' in record && ok(record.base) ? record.base : null;
      let value;
      if (since !== null) {
        const mine = this._read(kind);
        value = mergeThree(kind, since, ok(mine) ? mine : empty(), base.value);
        if (jsonOf(value) === jsonOf(base.value)) return;  // Nothing of this browser's left to keep.
      } else {
        const store = memoryStorage(key, JSON.stringify(base.value));
        if (!succeeded(fn(store))) return;  // Not possible on what is kept now (full, gone): it stands.
        try { value = JSON.parse(store.text); } catch { return; }
      }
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
