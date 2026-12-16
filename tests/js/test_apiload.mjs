// The page's load of a cell read from a source outside Viking for the first time
// (static/js/api.js `api.load`, 2.102.0): the server answers 202 and a job, which
// the page follows, then asks for the cell again.  Run it with
//
//     node tests/js/test_apiload.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency
// free, against a fake fetch; the poll timing is shrunk so the file runs in a
// fraction of a second.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const { api, POLL_TIMING } = await import(pathToFileURL(path.join(jsDir, 'api.js')).href);
const { stageText } = await import(pathToFileURL(path.join(jsDir, 'loadprogress.js')).href);
Object.assign(POLL_TIMING, { first: 1, every: 2, giveUp: 60000, requestTimeout: 0, wait: 0 });

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

const DETAIL = { summary: { source: 'Wk', id: 81, copy_tag: 'off.0', n_nodes: 12 } };

/**
 * A server whose first POST of the cell starts a job (`polls` answers of it
 * running, then `end`), and whose later POSTs answer with the cell.
 */
function server({ polls = 2, end = { status: 'done', result: { loaded: true } }, held = true } = {}) {
  const calls = [];
  let posts = 0;
  let asked = 0;
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method || 'GET';
    const [route] = String(url).split('?');
    calls.push({ method, route, body: options.body ? JSON.parse(options.body) : null });
    const reply = (status, body) => ({ ok: true, status, statusText: '', json: async () => body });
    if (method === 'POST' && route === '/api/neurons') {
      posts += 1;
      if (posts === 1 || !held) return reply(202, { job_id: 'L1', status: 'queued', kind: 'load' });
      return reply(200, DETAIL);
    }
    if (method === 'GET' && route === '/api/mesh-jobs/L1') {
      asked += 1;
      if (asked <= polls) {
        return reply(200, { job_id: 'L1', status: 'running', kind: 'load', seconds: asked * 10,
          progress: { stage: 'reading and tracing blocks', done: asked * 1000, total: 11348 } });
      }
      return reply(200, { job_id: 'L1', kind: 'load', seconds: 40, ...end });
    }
    if (method === 'DELETE') return reply(200, { cancelled: true });
    return reply(404, {});
  };
  return calls;
}

const posts = (calls) => calls.filter((c) => c.method === 'POST' && c.route === '/api/neurons');

test('a 202 is followed to its end, then the cell is asked for again without a refresh', async () => {
  const calls = server();
  const seen = [];
  const detail = await api.load({ id: 81, source: 'Wk', refresh: true }, { onStatus: (job) => seen.push(job) });
  assert.deepEqual(detail, DETAIL);
  const [first, second] = posts(calls);
  assert.equal(first.body.refresh, true);
  assert.equal(second.body.refresh, false, 'the read is done: asking again must not read it again');
  assert.equal(posts(calls).length, 2);
  // Its stage, as the load strip says it.
  const running = seen.filter((j) => j.status === 'running');
  assert.equal(running.length, 2);
  assert.equal(stageText(running[1]), 'reading and tracing blocks 2,000 of 11,348 · 20 s');
});

test('a load answered at once is one request, as before', async () => {
  const calls = server();
  await api.load({ id: 81, source: 'Wk' });           // the first: a job
  const before = calls.length;
  const detail = await api.load({ id: 81, source: 'Wk' });
  assert.deepEqual(detail, DETAIL);
  assert.equal(calls.length - before, 1);
});

test('a read that fails says why', async () => {
  server({ polls: 1, end: { status: 'error', detail: 'segment 81 is not in the dataset\'s segment index' } });
  await assert.rejects(() => api.load({ id: 81, source: 'Wk' }), /segment index/);
});

test('a load no longer wanted stops its job', async () => {
  const calls = server({ polls: 50 });
  let wanted = true;
  const out = api.load({ id: 81, source: 'Wk' }, {
    alive: () => wanted, onStatus: (job) => { if (job.status === 'running') wanted = false; },
  });
  await assert.rejects(() => out, /abandoned/);
  assert.ok(calls.some((c) => c.method === 'DELETE' && c.route === '/api/mesh-jobs/L1'), 'the job is cancelled');
  assert.equal(posts(calls).length, 1, 'and the cell is not asked for again');
});

test('another copy of the cell (Render compare) follows a 202 the same way', async () => {
  const calls = server();
  const detail = await api.loadCopy({ id: 81, source: 'Wk', live_registration: false });
  assert.deepEqual(detail, DETAIL);
  assert.equal(posts(calls).length, 2);
  assert.ok(posts(calls).every((c) => !('manual_moves' in c.body)), 'the copy is the setting\'s plain one');
});

test('a server that read the cell but does not hold it is an error, not a loop', async () => {
  server({ held: false });
  await assert.rejects(() => api.load({ id: 81, source: 'Wk' }), /no longer holds it/);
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
