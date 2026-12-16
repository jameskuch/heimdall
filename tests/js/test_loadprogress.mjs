// The load strip's bookkeeping (static/js/loadprogress.js), against a stand-in for
// the page.  There is no JS runner in this repo: run it with
//
//     node tests/js/test_loadprogress.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);

// Just enough page for LoadProgress to draw into.
const element = () => ({
  hidden: false,
  textContent: '',
  value: 0,
  max: 1,
  className: '',
  children: [],
  style: {},
  dataset: {},
  attributes: {},
  classList: { remove() {}, add() {}, toggle() {} },
  setAttribute(name, value) { this.attributes[name] = value; },
  addEventListener() {},
  append(...nodes) { this.children.push(...nodes); },
  replaceChildren(...nodes) { this.children = nodes; },
});
globalThis.document = { createElement: () => element() };
const {
  LoadProgress, MAX_LINES, PHASE, TASK_COLORS, elapsedText, jobProgress, stageFraction,
} = await load('loadprogress.js');

function strip({ now, onStopAll, onActive } = {}) {
  const parts = {
    '.load-title': element(), progress: element(), '.load-cells': element(), '.load-stop': element(),
    '.load-overall-text': element(),
  };
  const root = { ...element(), querySelector: (selector) => parts[selector] };
  const options = { ...(now ? { now } : {}), onStopAll, onActive };
  return { strip: new LoadProgress(root, options), parts, root };
}

/** The lines drawn: each task's name, stage, state, color and bar width. */
function lines(parts) {
  return parts['.load-cells'].children.map((li) => {
    if (li.className === 'load-more') return { more: li.textContent };
    const [head, bar] = li.children;
    return {
      name: head.children[0].textContent, stage: head.children[1].textContent,
      className: li.className, color: li.dataset.color, width: bar.children[0].style.width,
    };
  });
}

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test('the same numeric ID in two volumes is two cells, and the bar completes (W1-F10)', () => {
  const { strip: bar, parts } = strip();
  const run = bar.begin(3);
  // A restored session holding c1 of two volumes, and c2 of one.
  const a = run.cell(1, 'NeitzInferiorMonkey/1');
  const b = run.cell(1, 'RC1/1');
  const c = run.cell(2, 'NeitzInferiorMonkey/2');
  assert.equal(run.cells.size, 3, 'all three are tracked');
  a.done(true);
  b.done(true);
  c.done(true);
  assert.equal(run.done, 3, 'three done of three');
  assert.equal(run.cells.size, 0);
  run.end();
  assert.equal(parts['.load-title'].textContent, 'Loaded 3 cells');
  assert.equal(parts.progress.value, 3);
  assert.equal(parts.progress.max, 3);
});

test('without a key the ID still tells cells apart, as it did', () => {
  const { strip: bar } = strip();
  const run = bar.begin(2);
  const a = run.cell(7);
  const b = run.cell(8);
  assert.equal(run.cells.size, 2);
  a.done(true);
  b.done(false);
  assert.equal(run.done, 2);
  assert.equal(run.failed, 1);
});

test('a cell finishing twice is counted once', () => {
  const { strip: bar } = strip();
  const run = bar.begin(2);
  const a = run.cell(1, 'A/1');
  run.cell(1, 'B/1');
  a.done(true);
  a.done(true);
  assert.equal(run.done, 1);
});

test('Stop drops the cells still fetching, in each volume, and keeps the one drawing', () => {
  const { strip: bar } = strip();
  let stopped = 0;
  const run = bar.begin(3, { onStop: () => { stopped += 1; } });
  run.cell(1, 'A/1');
  run.cell(1, 'B/1');
  const drawing = run.cell(2, 'A/2');
  drawing.stage('drawing');
  bar.stop();
  assert.equal(stopped, 1);
  assert.equal(run.dropped, 2, 'both c1 are dropped, whichever volume');
  assert.equal(run.cells.size, 1, 'the cell already drawing finishes');
});

test('the cells not started are listed as waiting, and the rest counted on one line', () => {
  const { strip: bar, parts } = strip();
  const waiting = Array.from({ length: 12 }, (_, i) => ({ id: 100 + i, key: `V/${100 + i}` }));
  const run = bar.begin(12, { waiting });
  run.cell(100, 'V/100');
  run.cell(101, 'V/101');
  const shown = lines(parts);
  assert.equal(shown.length, MAX_LINES + 1, 'eight lines and the count of the rest');
  assert.deepEqual(shown.slice(0, 2).map((l) => l.stage), ['fetching annotations', 'fetching annotations']);
  assert.match(shown[0].className, /active busy/, 'a phase with nothing to count shimmers');
  assert.equal(shown[2].stage, 'waiting');
  assert.match(shown[2].className, /waiting/);
  assert.deepEqual(shown[MAX_LINES], { more: '+ 4 more waiting' });
  run.end();
});

test('each line has a color of its own, dealt in turn and kept when a waiting task starts', () => {
  const { strip: bar, parts } = strip();
  const run = bar.begin(3, { waiting: [{ id: 1, key: 'V/1' }, { id: 2, key: 'V/2' }, { id: 3, key: 'V/3' }] });
  assert.deepEqual(lines(parts).map((l) => l.color), ['0', '1', '2']);
  run.cell(3, 'V/3');   // the third starts first
  assert.deepEqual(lines(parts).map((l) => [l.name, l.color]), [['c3', '2'], ['c1', '0'], ['c2', '1']]);
  // More tasks than colors: they come round again.
  const many = bar.begin(TASK_COLORS + 1, { waiting: Array.from({ length: TASK_COLORS + 1 }, (_, i) => ({ id: i, key: `W/${i}` })) });
  assert.equal(many.queue.get(`W/${TASK_COLORS}`).color, (3 + TASK_COLORS) % TASK_COLORS);
  run.end();
  many.end();
});

test('a job moves its line only forward: queued, the build stages and counts, the download', () => {
  const memo = {};
  assert.deepEqual(jobProgress({ status: 'queued' }, memo), { fraction: PHASE.queued, counted: false });
  const a = jobProgress({ status: 'running', progress: { stage: 'contouring', done: 0, total: 100 } }, memo);
  const b = jobProgress({ status: 'running', progress: { stage: 'contouring', done: 50, total: 100 } }, memo);
  const c = jobProgress({ status: 'running', progress: { stage: 'smoothing the surface' } }, memo);
  const d = jobProgress({ status: 'running', progress: { stage: 'decimating', done: 9, total: 10 } }, memo);
  assert.equal(a.fraction, PHASE.build);
  assert.ok(b.fraction > a.fraction && b.counted, 'half the first stage is counted');
  assert.ok(c.fraction > b.fraction && !c.counted, 'a new stage starts where the last one ended');
  assert.ok(d.fraction > c.fraction && d.fraction < PHASE.download, 'every stage stays inside the build');
  const down = jobProgress({ status: 'done', downloading: { received: 3, total: 4 } }, memo);
  assert.ok(down.fraction > PHASE.download && down.fraction < PHASE.draw && down.counted);
  assert.equal(jobProgress({ status: 'running', reconnecting: true }, memo).fraction, null, 'no news keeps it');
  assert.equal(stageFraction('queued on the server'), PHASE.queued);
  assert.equal(stageFraction('reading its outlines from webKnossos (a first load: up to a minute)'), PHASE.fetch);
  assert.equal(stageFraction('drawing'), PHASE.draw);
  assert.equal(stageFraction('trying Voxel remesh'), null);
});

test('a line follows its job, and the overall bar sums the tasks done and the shares under way', () => {
  let clock = 1000;
  const { strip: bar, parts } = strip({ now: () => clock });
  const run = bar.begin(2, { waiting: [{ id: 1, key: 'V/1' }, { id: 2, key: 'V/2' }] });
  const one = run.cell(1, 'V/1');
  one.name('ON bipolar');
  one.job({ status: 'running', seconds: 4, progress: { stage: 'contouring', done: 1, total: 2 } });
  let [first] = lines(parts);
  assert.equal(first.name, 'c1 ON bipolar');
  assert.equal(first.stage, 'contouring 1 of 2 · 4 s');
  assert.doesNotMatch(first.className, /busy/, 'a counted stage does not shimmer');
  const share = jobProgress({ status: 'running', progress: { stage: 'contouring', done: 1, total: 2 } }, {}).fraction;
  assert.equal(first.width, `${(100 * share).toFixed(1)}%`);
  // A poll that says less (the server lost for a moment) does not move the bar back.
  one.job({ status: 'running', reconnecting: true, reconnectSeconds: 3 });
  [first] = lines(parts);
  assert.equal(first.width, `${(100 * share).toFixed(1)}%`);
  assert.equal(parts.progress.max, 2);
  assert.ok(Math.abs(parts.progress.value - share) < 1e-9);
  clock += 14_000;
  one.done(true);
  bar.draw();
  assert.equal(parts.progress.value, 1, 'one of two done, the other not started');
  assert.equal(parts['.load-overall-text'].textContent, 'Overall 50 % · 1 task left · 14 s');
  run.cell(2, 'V/2').done(true);
  run.end();
  assert.equal(parts['.load-title'].textContent, 'Loaded 2 cells');
  assert.equal(parts.progress.value, 2);
});

test('a draw a newer one took over leaves the queue without counting, done or failed', () => {
  const { strip: bar, parts } = strip();
  const run = bar.begin(2, { verb: 'Rebuilding', first: 'asking the server' });
  run.cell(1, 'V/1').done(true, { gone: true });
  assert.equal(run.total, 1);
  run.cell(2, 'V/2').done(true);
  run.end();
  assert.equal(parts['.load-title'].textContent, 'Rebuilt 1 cell');
});

test('Stop shows for every kind of run, a rebuild and an error map too (2.169.0)', () => {
  const { strip: bar, parts } = strip();
  const rebuild = bar.begin(1, { verb: 'Rebuilding' });
  rebuild.cell(1, 'V/1');
  assert.equal(parts['.load-stop'].hidden, false, 'a rebuild shows Stop: until 2.169.0 it had none');
  const load = bar.begin(1, { onStop: () => {} });
  load.cell(2, 'V/2');
  assert.equal(parts['.load-stop'].hidden, false);
  assert.equal(parts['.load-title'].textContent, 'Rendering 0 of 2 cells', 'two kinds of run at once');
  rebuild.end();
  load.end();
  const measure = bar.begin(1, { verb: 'Measuring', noun: 'error map', suffix: 'error map' });
  measure.cell(3, 'V/3');
  assert.equal(parts['.load-stop'].hidden, false, 'an error map shows Stop');
  measure.end();
});

test('Stop stops every run, the ones with no onStop too, and the page\'s builds', () => {
  let pageStops = 0;
  const { strip: bar, parts } = strip({ onStopAll: () => { pageStops += 1; } });
  const rebuild = bar.begin(3, {
    verb: 'Rebuilding', waiting: [{ id: 2, key: 'V/2' }, { id: 3, key: 'V/3' }],
  });
  rebuild.cell(1, 'V/1');
  let loadStopped = 0;
  const load = bar.begin(1, { onStop: () => { loadStopped += 1; } });
  load.cell(4, 'V/4');
  bar.stop();
  assert.equal(pageStops, 1, 'the page is told once');
  assert.equal(loadStopped, 1);
  assert.ok(rebuild.stopped && load.stopped, 'both runs are stopped');
  assert.equal(rebuild.queue.size, 0, 'the rebuild\'s waiting cells will not start');
  assert.equal(parts['.load-stop'].hidden, true, 'nothing left to stop');
  assert.match(parts['.load-title'].textContent, /^Stopped/);
});

test('the page says it is busy or idle, and Stop follows builds no line lists', () => {
  const heard = [];
  const { strip: bar, parts, root } = strip({ onActive: (on) => heard.push(on) });
  const run = bar.begin(1, { verb: 'Rebuilding' });
  const cell = run.cell(1, 'V/1');
  assert.equal(bar.active, true);
  cell.done(true);
  run.end();
  assert.deepEqual(heard, [true, false]);
  // A new run: the page has a build no line lists yet, Stop shows for it as well.
  const again = bar.begin(1, { verb: 'Rebuilding' });
  again.cell(2, 'V/2');
  bar.showStop(true);
  assert.equal(parts['.load-stop'].hidden, false);
  again.stop();
  bar.showStop(true);
  assert.equal(root.hidden, false);
  assert.equal(parts['.load-stop'].hidden, false, 'still a build the page holds: Stop stays');
  bar.showStop(false);
  assert.equal(parts['.load-stop'].hidden, true);
  again.end();
});

test('an error map is its own kind of task', () => {
  const { strip: bar, parts } = strip();
  const run = bar.begin(1, { verb: 'Measuring', noun: 'error map', suffix: 'error map', first: 'asking the server' });
  const task = run.cell(943, 'V/943');
  assert.equal(parts['.load-title'].textContent, 'Measuring 1 error map');
  assert.equal(lines(parts)[0].name, 'c943 · error map');
  task.done(true);
  run.end();
  assert.equal(parts['.load-title'].textContent, 'Measured 1 error map');
});

test('the clock reads in seconds, then minutes', () => {
  assert.equal(elapsedText(0), '0 s');
  assert.equal(elapsedText(59_900), '59 s');
  assert.equal(elapsedText(125_000), '2 min 05 s');
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n${error.stack || error}`);
  }
}
console.log(failed ? `${failed} of ${cases.length} failed` : `${cases.length} passed`);
process.exit(failed ? 1 : 0);
