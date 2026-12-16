// Named renders and saved Looks kept on the server under the person's sign-in
// (static/js/personalsync.js, 2.119.0): the first start carries what a browser kept
// before into the server's, later starts take the server's, a change on one computer
// reaches another, two pages writing at once both keep their change, and a server that
// does not take a change leaves it in the browser to send again.  A change made while the
// server is out of reach, a delete too, is merged in three ways at the next start that reaches
// it, against the server's document it was made on (`base`).
//
//     node tests/js/test_personalsync.mjs
//
// Dependency free, no DOM: a stand-in server speaks /api/personal as api/personal.py does.
// tests/unit/test_js.py runs it with the other suites.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(here, '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const ps = await load('personalsync.js');
const nr = await load('namedrenders.js');
const rp = await load('renderpanel.js');
const vis = await load('visualizations.js');

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

/** A localStorage stand-in. */
function browser() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    data,
  };
}

/** The server's side: one person's documents, with revisions; `down` refuses every request. */
function server({ me = 'alice' } = {}) {
  const docs = { 'named-renders': { value: {}, rev: 0 }, looks: { value: [], rev: 0 }, 'cell-renders': { value: {}, rev: 0 } };
  const s = { docs, me, down: false, puts: 0, refuse: null };
  const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });
  s.fetch = async (url, init = {}) => {
    if (s.down) throw new TypeError('Failed to fetch');
    if (url === '/api/personal') {
      if (!s.me) return reply(200, { me: null, items: {} });
      return reply(200, { me: s.me, items: JSON.parse(JSON.stringify(docs)) });
    }
    const kind = decodeURIComponent(url.split('/').pop());
    assert.equal(init.method, 'PUT');
    assert.equal(init.headers['Content-Type'], 'application/json');
    s.puts += 1;
    if (s.refuse) return reply(s.refuse.status, { detail: s.refuse.detail });
    const body = JSON.parse(init.body);
    if (body.rev !== docs[kind].rev) return reply(409, { detail: 'changed', current: JSON.parse(JSON.stringify(docs[kind])) });
    docs[kind] = { value: body.value, rev: docs[kind].rev + 1 };
    return reply(200, { rev: docs[kind].rev });
  };
  return s;
}

const voxel = (size) => ({ method: 'cylinder', pathway: 'voxel2', voxel2_um: size });
const names = (storage, cell = ['RC2', 1178]) => nr.namedRenders(storage, ...cell).map((e) => e.name);
const save = (name, step, now = Date.parse('2026-12-16T10:00:00Z')) => (store) => nr.saveNamed(store, 'RC2', 1178, name, voxel(step), { now });

function computer(srv, { onChange = () => {}, onError = () => {} } = {}) {
  const storage = browser();
  return { storage, copy: new ps.ServerCopy({ storage, fetch: srv.fetch, onChange, onError }) };
}

test('the first start carries what a browser kept before into the server, and fills the other computer', async () => {
  const srv = server();
  const a = computer(srv);
  save('fine soma', 0.1)(a.storage);
  vis.storeSaved([{ name: 'Dim', render: {}, display: {}, opacity: 0.4 }], a.storage);
  assert.equal(await a.copy.start(), true);
  await a.copy.settled();
  assert.deepEqual(Object.keys(srv.docs['named-renders'].value), ['RC2:1178']);
  assert.deepEqual(srv.docs.looks.value.map((v) => v.name), ['Dim']);
  const b = computer(srv);
  let changed = 0;
  b.copy.onChange = () => { changed += 1; };
  await b.copy.start();
  await b.copy.settled();
  assert.deepEqual(names(b.storage), ['fine soma']);
  assert.deepEqual(vis.loadSaved(b.storage).map((v) => v.name), ['Dim']);
  assert.ok(changed >= 1, 'the menus are drawn again');
  assert.equal(srv.docs['named-renders'].rev, 1, 'the second computer had nothing to add');
});

test('two browsers that both kept renders before keep them all, a name once, the later save winning', async () => {
  const srv = server();
  const a = computer(srv);
  const b = computer(srv);
  save('export', 0.2, Date.parse('2026-12-01T00:00:00Z'))(a.storage);
  save('fine soma', 0.1)(a.storage);
  save('Export', 0.3, Date.parse('2026-12-10T00:00:00Z'))(b.storage);
  save('coarse', 0.5)(b.storage);
  await a.copy.start(); await a.copy.settled();
  await b.copy.start(); await b.copy.settled();
  const kept = nr.namedRenders(ps.memoryStorage(nr.NAMED_KEY, JSON.stringify(srv.docs['named-renders'].value)), 'RC2', 1178);
  assert.deepEqual(kept.map((e) => e.name), ['Export', 'fine soma', 'coarse']);
  assert.equal(kept[0].options.voxel2_um, 0.3);
});

test('later starts take the server\'s: a render deleted on one computer is gone on the other', async () => {
  const srv = server();
  const a = computer(srv);
  const b = computer(srv);
  await a.copy.start();
  a.copy.change('named-renders', save('one', 0.1));
  a.copy.change('named-renders', save('two', 0.2));
  await a.copy.settled();
  await b.copy.start(); await b.copy.settled();
  assert.deepEqual(names(b.storage), ['one', 'two']);
  a.copy.change('named-renders', (store) => nr.deleteNamed(store, 'RC2', 1178, 'one'));
  await a.copy.settled();
  b.copy.asked = -Infinity;
  await b.copy.refresh();
  await b.copy.settled();
  assert.deepEqual(names(b.storage), ['two'], 'the deleted render did not come back');
  assert.deepEqual(names(a.storage), ['two']);
});

test('two pages writing at once both keep their change: a stale one is made again on the server\'s', async () => {
  const srv = server();
  const a = computer(srv);
  const b = computer(srv);
  await a.copy.start();
  await b.copy.start();
  a.copy.change('named-renders', save('from a', 0.1));
  await a.copy.settled();
  // b has not seen a's: its write names the old revision, and the server answers 409.
  b.copy.change('named-renders', save('from b', 0.2));
  await b.copy.settled();
  assert.deepEqual(names(ps.memoryStorage(nr.NAMED_KEY, JSON.stringify(srv.docs['named-renders'].value))),
    ['from a', 'from b']);
  assert.deepEqual(names(b.storage), ['from a', 'from b'], 'b\'s copy is the server\'s once sent');
  // A delete made on an old revision deletes only what it named.
  a.copy.change('named-renders', (store) => nr.deleteNamed(store, 'RC2', 1178, 'from a'));
  await a.copy.settled();
  assert.deepEqual(names(ps.memoryStorage(nr.NAMED_KEY, JSON.stringify(srv.docs['named-renders'].value))), ['from b']);
});

test('a change the server does not take stays in the browser, is said, and is sent at the next start', async () => {
  const srv = server();
  const errors = [];
  const a = computer(srv, { onError: (text) => errors.push(text) });
  await a.copy.start();
  srv.down = true;
  a.copy.change('looks', (store) => vis.storeSaved(vis.withSaved(vis.loadSaved(store),
    { name: 'Bright', render: {}, display: {}, opacity: 1 }), store));
  await a.copy.settled();
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Kept in this browser only.*saved looks/);
  assert.deepEqual(vis.loadSaved(a.storage).map((v) => v.name), ['Bright'], 'kept here');
  assert.equal(JSON.parse(a.storage.getItem(ps.copyKey('looks'))).pending, true);
  srv.down = false;
  const again = new ps.ServerCopy({ storage: a.storage, fetch: srv.fetch });
  await again.start(); await again.settled();
  assert.deepEqual(srv.docs.looks.value.map((v) => v.name), ['Bright']);
  assert.equal(JSON.parse(a.storage.getItem(ps.copyKey('looks'))).pending, false);
});

test('a refusal (too big) is said in the server\'s words', async () => {
  const srv = server();
  const errors = [];
  const a = computer(srv, { onError: (text) => errors.push(text) });
  await a.copy.start();
  srv.refuse = { status: 507, detail: 'Your looks exceed the 4 MB kept per person: delete some first' };
  a.copy.change('looks', (store) => vis.storeSaved([{ name: 'x', render: {}, display: {}, opacity: 1 }], store));
  await a.copy.settled();
  assert.match(errors[0], /exceed the 4 MB/);
});

test('with nobody signed in, or a server that keeps nothing, they stay in this browser as before', async () => {
  for (const srv of [server({ me: null }), Object.assign(server(), { down: true })]) {
    const a = computer(srv);
    assert.equal(await a.copy.start(), false);
    assert.equal(a.copy.on, false);
    assert.equal(a.copy.where(), 'in this browser');
    const r = a.copy.change('named-renders', save('here', 0.1));
    assert.ok(r.ok);
    await a.copy.settled();
    assert.deepEqual(names(a.storage), ['here']);
    assert.equal(srv.puts, 0);
  }
});

test('another person\'s copy on a shared computer is never merged into this person\'s', async () => {
  const srv = server({ me: 'bob' });
  const a = computer(srv);
  a.storage.setItem(ps.copyKey('named-renders'), JSON.stringify({ who: 'alice', pending: false }));
  save('alice\'s', 0.1)(a.storage);
  await a.copy.start(); await a.copy.settled();
  assert.deepEqual(names(a.storage), [], 'bob sees his own (none)');
  assert.deepEqual(srv.docs['named-renders'].value, {});
});

test('a change made while the first answer is awaited is made again on the server\'s copy', async () => {
  const srv = server();
  // The server already keeps a render from another computer.
  srv.docs['named-renders'] = { value: { 'RC2:1178': [{ name: 'elsewhere', options: voxel(0.4), saved: '2026-12-15T00:00:00Z' }] }, rev: 3 };
  const a = computer(srv);
  a.storage.setItem(ps.copyKey('named-renders'), JSON.stringify({ who: 'alice', pending: false }));
  const starting = a.copy.start();
  a.copy.change('named-renders', save('quick', 0.1));
  await starting; await a.copy.settled();
  assert.deepEqual(names(a.storage), ['elsewhere', 'quick']);
  assert.equal(srv.docs['named-renders'].rev, 4);
});

test('Remembered renders follow the sign-in: remembered on one computer, loaded with on another, forgotten on both (2.125.0)', async () => {
  const srv = server();
  const a = computer(srv);
  // Remembered before 2.125.0, in this browser alone: the first start carries it to the server.
  rp.remember(a.storage, 'RC2', 1178, voxel(0.2));
  await a.copy.start(); await a.copy.settled();
  assert.deepEqual(Object.keys(srv.docs['cell-renders'].value), ['RC2:1178']);
  a.copy.change('cell-renders', (store) => rp.remember(store, 'RPC1', 262, voxel(0.1)));
  await a.copy.settled();
  const b = computer(srv);
  await b.copy.start(); await b.copy.settled();
  assert.equal(rp.rememberedFor(b.storage, 'RC2', 1178).voxel2_um, 0.2);
  assert.equal(rp.rememberedFor(b.storage, 'RPC1', 262).voxel2_um, 0.1);
  // Reset to default on b: forgotten on the server, so a's next look has it gone.
  b.copy.change('cell-renders', (store) => [['RC2', 1178]].map(([s, i]) => rp.forget(store, s, i)).some(Boolean));
  await b.copy.settled();
  a.copy.asked = -Infinity;
  await a.copy.refresh(); await a.copy.settled();
  assert.equal(rp.rememberedFor(a.storage, 'RC2', 1178), null);
  assert.equal(rp.rememberedFor(a.storage, 'RPC1', 262).voxel2_um, 0.1);
});

test('a cell\'s load waits for the first answer, but never longer than READY_MS', async () => {
  const srv = server();
  srv.docs['cell-renders'] = { value: { 'RC2:1178': voxel(0.3) }, rev: 1 };
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const slow = async (url, init) => { await gate; return srv.fetch(url, init); };
  const storage = browser();
  const copy = new ps.ServerCopy({ storage, fetch: slow });
  assert.equal(await copy.ready(5), false, 'never asked: at once');
  copy.start();
  assert.equal(await copy.ready(20), false, 'no answer within the wait: the load goes on');
  const waiting = copy.ready(2000);
  release();
  assert.equal(await waiting, true);
  assert.equal(rp.rememberedFor(storage, 'RC2', 1178).voxel2_um, 0.3, 'read after the wait: the server\'s');
});

// -- a delete made while the server is out of reach (the open item of 2026-12-16) -------------
const onServer = (srv, cell = ['RC2', 1178]) => names(ps.memoryStorage(nr.NAMED_KEY,
  JSON.stringify(srv.docs['named-renders'].value)), cell);

test('a render deleted while the server is out of reach stays deleted at the next start', async () => {
  const srv = server();
  const a = computer(srv);
  await a.copy.start();
  a.copy.change('named-renders', save('keep', 0.1));
  a.copy.change('named-renders', save('drop', 0.2));
  await a.copy.settled();
  srv.down = true;
  a.copy.change('named-renders', (store) => nr.deleteNamed(store, 'RC2', 1178, 'drop'));
  await a.copy.settled();
  assert.deepEqual(names(a.storage), ['keep']);
  srv.down = false;
  const again = new ps.ServerCopy({ storage: a.storage, fetch: srv.fetch });
  await again.start(); await again.settled();
  assert.deepEqual(names(a.storage), ['keep'], 'the deleted render did not come back here');
  assert.deepEqual(onServer(srv), ['keep'], 'and is gone from the server');
});

test('a delete the server did not take is not undone by a later change that it does take', async () => {
  const srv = server();
  const a = computer(srv);
  await a.copy.start();
  a.copy.change('named-renders', save('drop', 0.2));
  await a.copy.settled();
  srv.down = true;
  a.copy.change('named-renders', (store) => nr.deleteNamed(store, 'RC2', 1178, 'drop'));
  await a.copy.settled();
  srv.down = false;
  a.copy.change('named-renders', save('new', 0.3));
  await a.copy.settled();
  assert.deepEqual(names(a.storage), ['new']);
  assert.deepEqual(onServer(srv), ['new']);
  assert.equal(JSON.parse(a.storage.getItem(ps.copyKey('named-renders'))).pending, false);
});

test('a delete made on a page that started with the server out of reach stays deleted', async () => {
  const srv = server();
  const a = computer(srv);
  await a.copy.start();
  a.copy.change('named-renders', save('keep', 0.1));
  a.copy.change('named-renders', save('drop', 0.2));
  await a.copy.settled();
  // The next page starts while the server is down: it keeps them in this browser.
  srv.down = true;
  const offline = new ps.ServerCopy({ storage: a.storage, fetch: srv.fetch });
  assert.equal(await offline.start(), false);
  offline.change('named-renders', (store) => nr.deleteNamed(store, 'RC2', 1178, 'drop'));
  srv.down = false;
  const again = new ps.ServerCopy({ storage: a.storage, fetch: srv.fetch });
  await again.start(); await again.settled();
  assert.deepEqual(names(a.storage), ['keep']);
  assert.deepEqual(onServer(srv), ['keep']);
});

test('a delete made while a start that never answers is awaited stays deleted', async () => {
  const srv = server();
  const a = computer(srv);
  await a.copy.start();
  a.copy.change('named-renders', save('keep', 0.1));
  a.copy.change('named-renders', save('drop', 0.2));
  await a.copy.settled();
  srv.down = true;
  const page = new ps.ServerCopy({ storage: a.storage, fetch: srv.fetch });
  const starting = page.start();
  page.change('named-renders', (store) => nr.deleteNamed(store, 'RC2', 1178, 'drop'));
  assert.equal(await starting, false);
  srv.down = false;
  const again = new ps.ServerCopy({ storage: a.storage, fetch: srv.fetch });
  await again.start(); await again.settled();
  assert.deepEqual(names(a.storage), ['keep']);
  assert.deepEqual(onServer(srv), ['keep']);
});

test('an offline delete gives way to a change made elsewhere since, and a delete elsewhere stands', async () => {
  const srv = server();
  const a = computer(srv);
  const b = computer(srv);
  await a.copy.start();
  a.copy.change('named-renders', save('mine', 0.1));
  a.copy.change('named-renders', save('theirs', 0.2));
  a.copy.change('named-renders', save('gone', 0.3));
  await a.copy.settled();
  await b.copy.start(); await b.copy.settled();
  srv.down = true;
  // a, cut off: deletes "theirs" and saves "fresh".
  a.copy.change('named-renders', (store) => nr.deleteNamed(store, 'RC2', 1178, 'theirs'));
  a.copy.change('named-renders', save('fresh', 0.4));
  await a.copy.settled();
  srv.down = false;
  // b, meanwhile: saves "theirs" again with other options, and deletes "gone".
  b.copy.change('named-renders', save('theirs', 0.25, Date.parse('2026-12-16T12:00:00Z')));
  b.copy.change('named-renders', (store) => nr.deleteNamed(store, 'RC2', 1178, 'gone'));
  await b.copy.settled();
  const again = new ps.ServerCopy({ storage: a.storage, fetch: srv.fetch });
  await again.start(); await again.settled();
  assert.deepEqual(onServer(srv), ['mine', 'theirs', 'fresh']);
  const kept = nr.namedRenders(a.storage, 'RC2', 1178);
  assert.equal(kept.find((e) => e.name === 'theirs').options.voxel2_um, 0.25, 'b\'s newer "theirs" kept');
});

test('looks and remembered renders deleted offline stay deleted too', async () => {
  const srv = server();
  const a = computer(srv);
  await a.copy.start();
  const look = (name) => ({ name, render: {}, display: {}, opacity: 1 });
  a.copy.change('looks', (store) => vis.storeSaved([look('Dim'), look('Bright')], store));
  a.copy.change('cell-renders', (store) => rp.remember(store, 'RC2', 1178, voxel(0.2))
    && rp.remember(store, 'RPC1', 262, voxel(0.1)));
  await a.copy.settled();
  srv.down = true;
  a.copy.change('looks', (store) => vis.storeSaved(vis.withoutNamed(vis.loadSaved(store), ['Bright']), store));
  a.copy.change('cell-renders', (store) => rp.forget(store, 'RC2', 1178));
  await a.copy.settled();
  srv.down = false;
  const again = new ps.ServerCopy({ storage: a.storage, fetch: srv.fetch });
  await again.start(); await again.settled();
  assert.deepEqual(srv.docs.looks.value.map((v) => v.name), ['Dim']);
  assert.deepEqual(Object.keys(srv.docs['cell-renders'].value), ['RPC1:262']);
  assert.deepEqual(vis.loadSaved(a.storage).map((v) => v.name), ['Dim']);
  assert.equal(rp.rememberedFor(a.storage, 'RC2', 1178), null);
});

test('the three-way merge: a change on either side kept, a delete on either side kept unless the other changed it', () => {
  const doc = (pairs) => Object.fromEntries(pairs);
  const out = ps.mergeThree('cell-renders',
    doc([['a', { v: 1 }], ['b', { v: 1 }], ['c', { v: 1 }], ['d', { v: 1 }], ['e', { v: 1 }]]),   // base
    doc([['a', { v: 2 }], ['c', { v: 1 }], ['d', { v: 1 }], ['e', { v: 1 }], ['f', { v: 1 }]]),   // here: a changed, b deleted, f added
    doc([['a', { v: 1 }], ['b', { v: 1 }], ['d', { v: 3 }], ['e', { v: 1 }], ['g', { v: 1 }]]));  // there: c deleted, d changed, g added
  assert.deepEqual(out, doc([['a', { v: 2 }], ['d', { v: 3 }], ['e', { v: 1 }], ['g', { v: 1 }], ['f', { v: 1 }]]));
  // Deleted here, changed there: the change stands.  Changed here, deleted there: the change stands.
  assert.deepEqual(ps.mergeThree('cell-renders', { x: { v: 1 }, y: { v: 1 } }, { y: { v: 2 } }, { x: { v: 5 } }),
    { x: { v: 5 }, y: { v: 2 } });
});

// -- two tabs of one browser: one store, one record, two pages sending -------------------------
/** A gate a tab's request or reply waits at until it is opened. */
function gate() {
  let open;
  const wait = new Promise((resolve) => { open = resolve; });
  return { wait, open };
}
/** Let every pending promise and timer of the stand-ins run. */
const flush = async (n = 5) => { for (let i = 0; i < n; i += 1) await new Promise((r) => setImmediate(r)); };
/** A tab's own fetch: PUTs refused (`fail`), held before reaching the server (`before`) or after (`after`). */
function tabFetch(srv, ctl) {
  return async (url, init = {}) => {
    if (init.method === 'PUT') {
      if (ctl.fail) throw new TypeError('Failed to fetch');
      if (ctl.before) await ctl.before.wait;
      const reply = await srv.fetch(url, init);
      if (ctl.after) await ctl.after.wait;
      return reply;
    }
    return srv.fetch(url, init);
  };
}
const sorted = (list) => [...list].sort();
/** Two tabs over one browser's store, both started and in step with the server. */
async function twoTabs(srv) {
  const storage = browser();
  const ctlA = {};
  const ctlB = {};
  const a = new ps.ServerCopy({ storage, fetch: tabFetch(srv, ctlA) });
  const b = new ps.ServerCopy({ storage, fetch: tabFetch(srv, ctlB) });
  await a.start();
  a.change('named-renders', save('keep', 0.1));
  a.change('named-renders', save('drop', 0.2));
  await a.settled();
  await b.start();
  return { storage, a, b, ctlA, ctlB };
}

test('two tabs: a delete one tab could not send survives the other tab\'s send, and is sent at the next start', async () => {
  const srv = server();
  const { storage, a, b, ctlA, ctlB } = await twoTabs(srv);
  ctlB.after = gate();
  b.change('named-renders', save('from b', 0.3));          // on its way; the server keeps it
  await flush();
  ctlA.fail = true;
  a.change('named-renders', (store) => nr.deleteNamed(store, 'RC2', 1178, 'drop'));
  await a.settled();
  ctlB.after.open();
  await b.settled();
  assert.deepEqual(sorted(names(storage)), ['from b', 'keep'], 'the delete stays in this browser');
  assert.deepEqual(sorted(onServer(srv)), ['drop', 'from b', 'keep']);
  const again = new ps.ServerCopy({ storage, fetch: srv.fetch });
  await again.start(); await again.settled();
  assert.deepEqual(sorted(onServer(srv)), ['from b', 'keep'], 'and is sent at the next start');
  assert.deepEqual(sorted(names(storage)), ['from b', 'keep']);
});

test('two tabs: a save in one tab is not lost when the other tab\'s send ends first', async () => {
  const srv = server();
  const { storage, a, b, ctlA, ctlB } = await twoTabs(srv);
  ctlA.before = gate();
  ctlB.before = gate();
  a.change('named-renders', save('from a', 0.4));          // made from the copy before b's save
  await flush();
  b.change('named-renders', save('from b', 0.3));
  await flush();
  ctlA.before.open();                                      // a's lands first and its send ends
  await a.settled();
  ctlB.before.open();                                      // b's meets a 409 and is made again
  await b.settled();
  assert.deepEqual(sorted(onServer(srv)), ['drop', 'from a', 'from b', 'keep'], 'both are kept on the server');
  assert.deepEqual(sorted(names(storage)), ['drop', 'from a', 'from b', 'keep'], 'and in the browser');
  assert.equal(JSON.parse(storage.getItem(ps.copyKey('named-renders'))).pending, false);
});

test('two tabs: a reply that comes late never sets the copy back to an older revision', async () => {
  const srv = server();
  const { storage, a, b, ctlA } = await twoTabs(srv);
  ctlA.after = gate();
  a.change('named-renders', save('from a', 0.4));          // kept on the server; the reply is late
  await flush();
  b.change('named-renders', save('from b', 0.3));          // 409, made again, kept after it
  await b.settled();
  ctlA.after.open();
  await a.settled();
  assert.deepEqual(sorted(onServer(srv)), ['drop', 'from a', 'from b', 'keep']);
  assert.deepEqual(sorted(names(storage)), ['drop', 'from a', 'from b', 'keep'], 'the later revision stands');
});

test('the copies\' keys, for the storage event another tab\'s change raises', () => {
  assert.equal(ps.isCopyKey(nr.NAMED_KEY), true);
  assert.equal(ps.isCopyKey(vis.STORE_KEY), true);
  assert.equal(ps.isCopyKey(rp.REMEMBER_KEY), true);
  assert.equal(ps.isCopyKey(null), true, 'the whole store cleared');
  assert.equal(ps.isCopyKey(ps.copyKey('looks')), false);
  assert.equal(ps.isCopyKey('sbfsem:layout'), false);
});

test('the merges: a name once, what is not a render or a look left out', () => {
  const server = { 'RC2:1': [{ name: 'a', options: {}, saved: '2026-12-01' }, { bad: true }] };
  const local = { 'RC2:1': [{ name: 'A', options: { x: 1 }, saved: '2026-11-01' }, { name: 'b', options: {} }], 'RC2:2': 'no' };
  assert.deepEqual(nr.mergeNamed(server, local), {
    'RC2:1': [{ name: 'a', options: {}, saved: '2026-12-01' }, { name: 'b', options: {} }],
  });
  assert.deepEqual(nr.mergeNamed(null, null), {});
  const looks = vis.mergeSaved([{ name: 'Dim', render: {}, display: {}, opacity: 0.4 }],
    [{ name: 'dim', render: {}, display: {}, opacity: 1 }, { name: 'Glow', render: {}, display: {}, opacity: 1 }]);
  assert.deepEqual(looks.map((v) => [v.name, v.opacity]), [['Dim', 0.4], ['Glow', 1]]);
  assert.deepEqual(vis.withoutNamed(looks, ['GLOW']).map((v) => v.name), ['Dim']);
  // A cell both remember keeps the server's; the browser's others join, what is not a render left out.
  assert.deepEqual(rp.mergeRemembered({ 'RC2:1': { a: 1 } }, { 'RC2:1': { a: 2 }, 'RC2:2': { b: 1 }, 'RC2:3': 'no' }),
    { 'RC2:1': { a: 1 }, 'RC2:2': { b: 1 } });
  assert.deepEqual(rp.mergeRemembered(null, undefined), {});
});

test('reconcile: whose copy it is decides between taking the server\'s and merging', () => {
  const server = { value: [{ name: 'S', render: {}, display: {}, opacity: 1 }], rev: 2 };
  const local = [{ name: 'L', render: {}, display: {}, opacity: 1 }];
  const take = ps.reconcile('looks', { server, local, copy: { who: 'Alice', pending: false }, me: 'alice' });
  assert.equal(take.push, false);
  assert.deepEqual(take.value, server.value);
  const merge = ps.reconcile('looks', { server, local, copy: { who: 'alice', pending: true }, me: 'alice' });
  assert.equal(merge.push, true);
  assert.deepEqual(merge.value.map((v) => v.name), ['S', 'L']);
  const first = ps.reconcile('looks', { server, local, copy: null, me: 'alice' });
  assert.equal(first.push, true);
  const empty = ps.reconcile('looks', { server: { value: [], rev: 4 }, local: [], copy: null, me: 'alice' });
  assert.equal(empty.push, false);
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
console.log(`${cases.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
