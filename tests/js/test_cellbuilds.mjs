// One build per cell, the newest wins, and one Stop for all of them (static/js/cellbuilds.js,
// 2.169.0), and the page's id and cancels on the mesh route (api.js).  Run with
//
//     node tests/js/test_cellbuilds.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const { CellBuilds, makePageId, SUPERSEDED, STOPPED } = await load('cellbuilds.js');

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test('a newer build of a cell aborts the one before at once', () => {
  const counts = [];
  const builds = new CellBuilds({ onChange: (n) => counts.push(n) });
  const first = builds.begin('NeitzInferiorMonkey/1178');
  const second = builds.begin('NeitzInferiorMonkey/1178');
  const third = builds.begin('NeitzInferiorMonkey/1178');
  assert.equal(first.signal.aborted, true);
  assert.equal(first.signal.reason, SUPERSEDED);
  assert.equal(second.signal.aborted, true);
  assert.equal(third.signal.aborted, false);
  assert.equal(builds.count, 1, 'one build per cell');
  first.end();
  second.end();
  assert.equal(builds.count, 1, 'an older build ending leaves the newest listed');
  third.end();
  assert.equal(builds.count, 0);
  assert.deepEqual(counts, [1, 1, 1, 0]);
});

test('the same ID in two volumes is two cells', () => {
  const builds = new CellBuilds();
  const a = builds.begin('RC1/943');
  const b = builds.begin('NeitzInferiorMonkey/943');
  assert.equal(a.signal.aborted, false);
  assert.equal(b.signal.aborted, false);
  assert.equal(builds.count, 2);
});

test('Stop aborts every build and tracked measurement, and says how many', () => {
  const builds = new CellBuilds();
  const a = builds.begin('V/1');
  const b = builds.begin('V/2');
  const map = new AbortController();
  const untrack = builds.track(map);
  assert.equal(builds.count, 3);
  assert.equal(builds.stopAll(), 3);
  for (const s of [a.signal, b.signal, map.signal]) {
    assert.equal(s.aborted, true);
    assert.equal(s.reason, STOPPED);
  }
  assert.equal(builds.count, 0);
  untrack();
  a.end();
  assert.equal(builds.count, 0);
  assert.equal(builds.stopAll(), 0, 'nothing left');
});

test('an unloaded cell\'s build is aborted', () => {
  const builds = new CellBuilds();
  const a = builds.begin('V/1');
  assert.equal(builds.cancel('V/1'), true);
  assert.equal(a.signal.aborted, true);
  assert.equal(builds.cancel('V/1'), false);
});

test('a page id is one the server takes', () => {
  for (let i = 0; i < 20; i += 1) assert.match(makePageId(), /^[A-Za-z0-9_-]{1,64}$/);
  const saved = globalThis.crypto;
  Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
  try {
    assert.match(makePageId(() => 0.5), /^[a-z0-9]{24}$/);
  } finally {
    Object.defineProperty(globalThis, 'crypto', { value: saved, configurable: true });
  }
  assert.notEqual(makePageId(), makePageId());
});

// api.js: the page's id goes on the mesh route and on its cancel; Stop releases the page.
const calls = [];
globalThis.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), method: init.method || 'GET' });
  if (String(url).includes('/mesh-job?')) {
    return new Response(JSON.stringify({ job_id: 'j1', status: 'running' }), { status: 200 });
  }
  if (String(url).startsWith('/api/mesh-jobs/j1') && (init.method || 'GET') === 'GET') {
    return new Response(JSON.stringify({ job_id: 'j1', status: 'running', progress: null }), { status: 200 });
  }
  if (String(url).startsWith('/api/mesh-jobs?page=')) {
    return new Response(JSON.stringify({ stopped: 2 }), { status: 200 });
  }
  return new Response('{}', { status: 200 });
};
globalThis.location ??= { search: '' };
const { api } = await load('api.js');

test('a build asked as the page\'s carries the page id, and so does its cancel', async () => {
  calls.length = 0;
  const controller = new AbortController();
  const built = api.mesh('NeitzInferiorMonkey', 1178, { method: 'screened' },
    { signal: controller.signal, page: 'tab1', timing: undefined });
  await new Promise((r) => setTimeout(r, 30));
  controller.abort('superseded');
  await assert.rejects(built, (e) => e.aborted === true);
  await new Promise((r) => setTimeout(r, 10));
  const start = calls.find((c) => c.url.includes('/mesh-job?'));
  assert.match(start.url, /[?&]page=tab1(&|$)/);
  const cancel = calls.find((c) => c.method === 'DELETE');
  assert.equal(cancel.url, '/api/mesh-jobs/j1?page=tab1');
});

test('a build with no page asks and cancels as before', async () => {
  calls.length = 0;
  const controller = new AbortController();
  const built = api.mesh('RC1', 943, { method: 'volume' }, { signal: controller.signal });
  await new Promise((r) => setTimeout(r, 30));
  controller.abort();
  await assert.rejects(built, (e) => e.aborted === true);
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(!calls.some((c) => c.url.includes('page=')));
  assert.ok(calls.some((c) => c.method === 'DELETE' && c.url === '/api/mesh-jobs/j1'));
});

test('Stop asks the server to let go of the page\'s builds', async () => {
  calls.length = 0;
  assert.equal(await api.releasePage('tab1'), 2);
  assert.deepEqual(calls, [{ url: '/api/mesh-jobs?page=tab1', method: 'DELETE' }]);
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
