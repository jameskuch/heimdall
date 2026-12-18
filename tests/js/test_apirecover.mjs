// A cell the server forgot (static/js/api.js, 2.203.0).  A restart empties the server's
// table of loaded cells while the page still shows them; every request about one then
// answers 404 "cN is not loaded" (James's report of 2026-12-18: NeitzNasalMonkey's c8,
// c11345 and c12868 under every technique).  The page loads the copy again from the body
// that loaded it, the same setting and manual moves, and asks once more; only when that
// load fails does the request fail, saying why.  And what the failure banner says to do
// for a failure no setting caused (renderfallback.js troubleNext).  Run it with
//
//     node tests/js/test_apirecover.mjs

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const A = await import(pathToFileURL(path.join(jsDir, 'api.js')).href);
const { troubleNext } = await import(pathToFileURL(path.join(jsDir, 'renderfallback.js')).href);
const { activityCorner } = await import(pathToFileURL(path.join(jsDir, 'appcore.js')).href);
const { api, notLoadedOf, LostCellError, ApiError, onCellReloaded, setMovesProvider, loadsOf } = A;

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

/**
 * A server holding the copies in `held` (`source:id:tag`), each load adding its copy (the
 * tag from the body: `off.1`, or `neighbor.1.m<token>` with moves); `restart()` forgets
 * them all.  `loadFails` makes every load answer 503.
 */
function server({ loadFails = false } = {}) {
  const held = new Set();
  const calls = [];
  const reply = (status, body) => ({ ok: status < 400, status, statusText: '', json: async () => body });
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method || 'GET';
    const [route, query = ''] = String(url).split('?');
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ method, route, query, body });
    if (method === 'POST' && route === '/api/neurons') {
      if (loadFails) return reply(503, { detail: 'Viking is not answering' });
      const moves = body.manual_moves ? '.m5e54141fa622' : '';
      const tag = `${body.section_corrections === 'off' ? 'off' : 'neighbor'}.1${moves}`;
      held.add(`${body.source}:${body.id}:${tag}`);
      return reply(200, { summary: { source: body.source, id: body.id, copy_tag: tag, n_nodes: 5 } });
    }
    const cell = /^\/api\/neurons\/([^/]+)\/(\d+)/.exec(route);
    if (cell) {
      const copy = new URLSearchParams(query).get('copy') || '';
      if (method === 'DELETE') return reply(200, { unloaded: true });
      if (!held.has(`${cell[1]}:${cell[2]}:${copy}`)) {
        const others = [...held].some((k) => k.startsWith(`${cell[1]}:${cell[2]}:`));
        return reply(404, { detail: `'c${cell[2]} is not loaded${others ? ` with the setting ${copy}` : ''} for ${cell[1]}'` });
      }
      return reply(200, { nodes: [], copy });
    }
    return reply(404, {});
  };
  return { calls, held, restart: () => held.clear() };
}
const loadsIn = (calls) => calls.filter((c) => c.method === 'POST' && c.route === '/api/neurons');

test('the server\'s 404 names the cell, its copy and its volume', () => {
  assert.deepEqual(notLoadedOf(404, "'c12868 is not loaded with the setting off.1 for NeitzNasalMonkey'"),
    { source: 'NeitzNasalMonkey', id: 12868, copy: 'off.1' });
  // The copy the request named wins over the one the answer names.
  assert.deepEqual(notLoadedOf(404, "'c8 is not loaded for NeitzNasalMonkey'", '/api/neurons/NeitzNasalMonkey/8/nodes?copy=neighbor.1.mab'),
    { source: 'NeitzNasalMonkey', id: 8, copy: 'neighbor.1.mab' });
  assert.equal(notLoadedOf(404, 'No such library: x'), null);
  assert.equal(notLoadedOf(500, "'c8 is not loaded for RC1'"), null);
});

test('after a restart a request about a shown cell loads it again with its setting and is answered', async () => {
  const s = server();
  await api.load({ id: 12868, source: 'NeitzNasalMonkey', section_corrections: 'off', check_fresh: true });
  const heard = [];
  const stop = onCellReloaded((c) => heard.push(c));
  s.restart();
  const nodes = await api.nodes('NeitzNasalMonkey', 12868);
  stop();
  assert.equal(nodes.copy, 'off.1');
  const [first, again] = loadsIn(s.calls);
  assert.equal(again.body.section_corrections, 'off', 'the same correction setting');
  assert.equal(again.body.check_fresh, false, 'read from the server\'s cache, not checked against Viking');
  assert.equal(first.body.id, again.body.id);
  assert.deepEqual(heard, [{ source: 'NeitzNasalMonkey', id: 12868, copy: 'off.1' }], 'the status line is told');
});

test('a manual-moves copy comes back with its moves', async () => {
  const s = server();
  setMovesProvider((source, id) => (id === 8 ? { 'neighbor.1': [{ id: 175, dx_um: 1.5 }] } : null));
  await api.load({ id: 8, source: 'NeitzNasalMonkey' });
  setMovesProvider(null);
  s.restart();
  const nodes = await api.nodes('NeitzNasalMonkey', 8);
  assert.equal(nodes.copy, 'neighbor.1.m5e54141fa622');
  const again = loadsIn(s.calls).at(-1);
  assert.deepEqual(again.body.manual_moves, { 'neighbor.1': [{ id: 175, dx_um: 1.5 }] });
});

test('many requests a restart failed share one load of the cell', async () => {
  const s = server();
  await api.load({ id: 11345, source: 'NeitzNasalMonkey' });
  s.restart();
  const before = loadsIn(s.calls).length;
  const begun = loadsOf('NeitzNasalMonkey', 11345).begun;
  await Promise.all([1, 2, 3].map(() => api.nodes('NeitzNasalMonkey', 11345)));
  assert.equal(loadsIn(s.calls).length - before, 1);
  assert.equal(loadsOf('NeitzNasalMonkey', 11345).begun - begun, 1, 'counted as a load of the tab\'s cell');
});

test('another copy (a Render compare layer) is loaded again as that copy, not as the tab\'s', async () => {
  const s = server();
  await api.load({ id: 9, source: 'RC1' });                          // the tab's: neighbor.1
  await api.loadCopy({ id: 9, source: 'RC1', section_corrections: 'off' });  // a layer's: off.1
  s.restart();
  const begun = loadsOf('RC1', 9).begun;
  const nodes = await api.nodes('RC1', 9, true, { copy: 'off.1' });
  assert.equal(nodes.copy, 'off.1');
  assert.equal(loadsIn(s.calls).at(-1).body.section_corrections, 'off');
  assert.equal(loadsOf('RC1', 9).begun, begun, 'not a load of the tab\'s cell');
  // The tab's own copy still comes back as the tab's.
  const own = await api.nodes('RC1', 9);
  assert.equal(own.copy, 'neighbor.1');
});

test('when loading it again fails, the request fails saying so, and is not asked again', async () => {
  const s = server();
  await api.load({ id: 12, source: 'RC2' });
  s.restart();
  globalThis.fetch = ((inner) => async (url, options = {}) => (
    (options.method === 'POST' && String(url) === '/api/neurons')
      ? { ok: false, status: 503, statusText: '', json: async () => ({ detail: 'Viking is not answering' }) }
      : inner(url, options)))(globalThis.fetch);
  const before = s.calls.length;
  const error = await api.nodes('RC2', 12).then(() => null, (e) => e);
  assert.ok(error instanceof LostCellError && error instanceof ApiError);
  assert.match(error.detail, /no longer holds c12 \(it restarted since this page loaded it\), and loading it again failed \(Viking is not answering\)/);
  assert.deepEqual(error.lost, { source: 'RC2', id: 12, copy: 'neighbor.1' });
  assert.equal(s.calls.length - before, 1, 'one request, then nothing more');
});

test('a cell this page never loaded (or let go of) is not loaded by a late request', async () => {
  const s = server();
  const error = await api.nodes('RC1', 404).then(() => null, (e) => e);
  assert.ok(error instanceof LostCellError);
  assert.match(error.detail, /no record of how it was loaded/);
  await api.load({ id: 5, source: 'RC1' });
  await api.unload('RC1', 5);
  s.restart();
  await assert.rejects(() => api.nodes('RC1', 5), LostCellError);
  assert.equal(loadsIn(s.calls).length, 1, 'only the first load');
});

test('a DELETE of a forgotten cell is not a reason to load it', async () => {
  const s = server();
  await api.load({ id: 6, source: 'RC1' });
  s.restart();
  globalThis.fetch = ((inner) => async (url, options = {}) => (options.method === 'DELETE'
    ? { ok: false, status: 404, statusText: '', json: async () => ({ detail: "'c6 is not loaded for RC1'" }) }
    : inner(url, options)))(globalThis.fetch);
  await assert.rejects(() => api.unload('RC1', 6), (e) => e instanceof ApiError && !(e instanceof LostCellError));
  assert.equal(loadsIn(s.calls).length, 1);
});

test('the banner says what to do by the cause, never "try again" for a cause trying again cannot mend', () => {
  const lost = new LostCellError({ source: 'NeitzNasalMonkey', id: 12868, copy: 'off.1' }, 'Viking is not answering');
  assert.match(troubleNext(lost), /^reload the page \(your session is restored\): the cell is loaded again/);
  assert.doesNotMatch(troubleNext(lost), /try again|a moment/);
  assert.match(troubleNext(new ApiError(0, 'lost contact')), /could not reach the server: check the connection/);
  assert.match(troubleNext(new TypeError('Failed to fetch')), /could not reach the server/);
  // A fault in the page itself is not the network's.
  assert.doesNotMatch(troubleNext(new TypeError('x is undefined')), /could not reach/);
  assert.match(troubleNext(new ApiError(502, 'x')), /restarting for an update: ↻ on its row in a minute/);
  assert.match(troubleNext(new ApiError(504, 'x')), /Fast render, or a coarser Detail or Face cap/);
  assert.match(troubleNext(new ApiError(403, 'x')), /sign in again/);
  assert.match(troubleNext(new ApiError(429, 'x')), /busy with other builds/);
  assert.match(troubleNext(new ApiError(500, 'x')), /not a setting: ↻ on its row once; if it fails again, reload the page/);
});

test('the status list\'s corner over the 3D render: above the toolbar, past the docked column', () => {
  const views = { left: 300, top: 40, right: 1400, bottom: 900 };
  const viewport = { left: 300, right: 1400, top: 40, bottom: 850 };
  const tools = { top: 850, height: 50 };
  assert.deepEqual(activityCorner({ views, viewport, tools, column: null }), { bottom: 50, left: 0 });
  // The docked column over the render's left edge: the list starts past its right edge.
  const column = { left: 300, right: 560, top: 40, bottom: 850, width: 260 };
  assert.deepEqual(activityCorner({ views, viewport, tools, column }), { bottom: 50, left: 260 });
  // A column beside the render (in the grid, left of it) moves nothing.
  assert.deepEqual(activityCorner({ views, viewport, tools,
    column: { left: 40, right: 300, top: 40, bottom: 900, width: 260 } }), { bottom: 50, left: 0 });
  // A toolbar wrapped to two rows raises the foot.
  assert.equal(activityCorner({ views, viewport, tools: { top: 810, height: 90 }, column: null }).bottom, 90);
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n${error.stack}`);
  }
}
console.log(`${cases.length - failed}/${cases.length} passed`);
process.exit(failed ? 1 : 0);
