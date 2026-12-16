/**
 * The render queue: everything the 3D render is still waiting on, listed over the viewport.
 *
 * It began as the load strip, asked for in #ai-requests on 2026-09-26 ("bar one"): someone
 * who follows a link from Viking, or asks for 207 ON bipolars, should see at once that the
 * request arrived, which cells are in hand, and how many are done -- not a 12px counter in
 * the status corner.  On 2026-12-15 the user found the loading line in the bar along the
 * bottom of the window too small, and asked for a list instead (2.103.0): the tasks under
 * way and the ones still waiting, each a line of its own color with a very thin progress
 * bar under it, and under them all one bar for the whole queue, so it can be read when
 * the 3D render will be up to date.  Since 2.118.0 the status line heads it, in one
 * see-through column at the top of the view (index.html `#activity`).  The list is see-through, text and bars at half
 * opacity (app.css `.load-progress`), so the render behind it stays in view.
 *
 * A task is a cell being loaded, restored or rebuilt (its annotations fetched, its surface
 * queued, built and downloaded, then drawn), or a cell's error map being measured.  A
 * line's bar is that task's share done: the phases of a draw have fixed shares (`PHASE`),
 * and inside the build and the download the server's counts move it (`jobProgress`).  A
 * phase with nothing to count shimmers instead (`busy`).  The overall bar is the tasks'
 * shares summed over every task asked for since the queue was last empty.
 *
 * Several loads may overlap (a second paste while the first runs, a link arriving during
 * a restore, Apply while a load runs); the queue sums them, and goes away a moment after
 * the last one ends.  The status line keeps its own final report.
 *
 * Stop (asked for in #ai-requests on 2026-10-14: "how do I cancel the generation of the
 * entire batch?") stops every task the queue shows: each run's `onStop` drops what the
 * load has not drawn, a stopped run starts no further cells, and the page's `onStopAll`
 * ends every build and measurement under way, on the server too (app.js stopEverything).
 * Until 2.169.0 a run with no `onStop` (a rebuild, an error map) had no Stop, and the Stop
 * a load showed beside it left it building: Stop shows now whenever anything runs.
 *
 * The bookkeeping is node-tested (tests/js/test_loadprogress.mjs) against a stand-in for
 * the page.
 */

import { progressText } from './api.js';

const LINGER_MS = 2500;
const LINGER_FAILED_MS = 6000;
/** Lines of tasks at most; the rest are one line, "+ 12 more waiting". */
export const MAX_LINES = 8;
/** How many line colors there are (app.css `.load-task[data-color]`), dealt in turn. */
export const TASK_COLORS = 10;

/**
 * Where each phase of a cell's draw starts, as a share of the whole task.  The build
 * takes the largest share, its stages and counts moving the bar across it; the download
 * moves it by bytes.
 */
export const PHASE = Object.freeze({
  fetch: 0.04, estimate: 0.12, queued: 0.16, build: 0.2, download: 0.8, draw: 0.95,
});

/** A stage said as text, by the app, before any job answers: its phase's share, or null. */
export function stageFraction(text) {
  const t = String(text || '');
  if (/^(fetching|reading|asking|starting)\b/.test(t)) return PHASE.fetch;
  if (t.startsWith('estimating')) return PHASE.estimate;
  if (t.startsWith('queued') || t.startsWith('waiting for')) return PHASE.queued;
  if (t.startsWith('drawing')) return PHASE.draw;
  return null;
}

/**
 * How far a polled job is, as a share of the task (`fraction`, null for no news: the
 * line stays where it was), and whether a count says so (`counted`) or the phase only
 * (the line's bar shimmers).  `memo` is the task's own, kept between polls: each stage
 * the build names takes half of what is left of the build's share, so a build whose
 * stages are not known in advance still moves only forward.
 */
export function jobProgress(job, memo = {}) {
  if (!job) return { fraction: PHASE.build, counted: false };
  const down = job.downloading;
  if (down) {
    if (!(down.total > 0)) return { fraction: PHASE.download, counted: false };
    const share = Math.min(1, Math.max(0, down.received / down.total));
    return { fraction: PHASE.download + (PHASE.draw - PHASE.download) * share, counted: true };
  }
  if (job.reconnecting) return { fraction: null, counted: false };
  if (job.status === 'queued') return { fraction: PHASE.queued, counted: false };
  if (job.status === 'running') {
    const p = job.progress;
    const name = p?.stage || '';
    if (name && name !== memo.stage) {
      memo.stage = name;
      memo.stages = (memo.stages || 0) + 1;
    }
    const k = memo.stages || 0;
    if (!k) return { fraction: PHASE.build, counted: false };
    const at = (n) => PHASE.build + (PHASE.download - PHASE.build) * (1 - 0.5 ** n);
    const counted = !!(p && p.total > 0 && Number.isFinite(p.done));
    const share = counted ? Math.min(1, Math.max(0, p.done / p.total)) : 0;
    return { fraction: at(k - 1) + (at(k) - at(k - 1)) * share, counted };
  }
  if (job.status === 'done') return { fraction: PHASE.download, counted: false };
  return { fraction: null, counted: false };
}

/** What the poll's state means to someone watching, for one cell. */
export function stageText(job) {
  if (!job) return 'building';
  // A finished product on its way down (api.js pollJob): a surface of millions
  // of triangles can take a minute on a slow link, and is no longer building.
  const down = job.downloading;
  if (down) {
    const what = job.kind === 'mesh' ? 'the surface' : 'the result';
    const got = progressText(down.received, down.total);
    if (down.broke && job.reconnecting) return `downloading ${what} broke off at ${got}, asking again`;
    return `downloading ${what}, ${got}`;
  }
  // The follow lost the server (api.js pollJob keeps trying for a minute): say
  // so, rather than leave the last stage and clock frozen on screen.
  if (job.reconnecting) {
    const silent = Math.round(job.reconnectSeconds || 0);
    return silent >= 1
      ? `no answer from the server for ${silent} s, retrying` : 'no answer from the server, retrying';
  }
  if (job.status === 'queued') {
    if (job.waiting === 'memory') return 'waiting for server memory';
    // A heavy build waits for the machine to have its price free (jobs.py, 2.71.0).
    if (job.waiting === 'machine') return 'waiting for the server machine to have memory free';
    return 'queued on the server';
  }
  if (job.status === 'running') {
    // The build's own stage when it has reported one (sbfsem.progress):
    // "contouring 412 of 1,830 · 14 s"; until then just the seconds.
    const p = job.progress;
    let text = 'building';
    if (p && p.stage) {
      text = p.stage;
      // A count needs both numbers; the server may send either as null.
      if (p.total && Number.isFinite(p.done)) {
        text += ` ${p.done.toLocaleString()} of ${p.total.toLocaleString()}`;
      }
    }
    return job.seconds >= 1 ? `${text} · ${Math.round(job.seconds)} s` : text;
  }
  return 'building';
}

/** "14 s", "2 min 05 s": how long the queue has been working. */
export function elapsedText(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
}

/** A run's verb said once its tasks are over. */
const PAST = { Loading: 'Loaded', Restoring: 'Restored', Rebuilding: 'Rebuilt', Measuring: 'Measured' };
const plural = (noun, n) => (n === 1 ? noun : `${noun}s`);

export class LoadProgress {
  /**
   * @param {HTMLElement} root  the queue's container, hidden while idle
   * @param {{ now?: () => number }} [options]  `now`, the clock (tests)
   */
  constructor(root, { now = () => Date.now(), onStopAll = null, onActive = null } = {}) {
    this.root = root;
    this.title = root.querySelector('.load-title');
    // The overall bar, and its line of text under it.
    this.bar = root.querySelector('progress');
    this.overall = root.querySelector('.load-overall-text');
    this.list = root.querySelector('.load-cells');
    this.stopButton = root.querySelector('.load-stop');
    this.runs = new Set();
    this.timer = null;       // the final report's linger
    this.ticker = null;      // the clock while anything runs
    this.now = now;
    this.since = now();      // when the queue last started from empty
    this.colors = 0;         // the next line's color
    this.serial = 0;
    this.lines = new Map();  // a task's uid -> its line's elements
    // What else Stop ends (the page's builds), and who hears that the queue started or ended.
    this.onStopAll = onStopAll;
    this.onActive = onActive;
    this.active = false;     // anything listed and not stopped
    this.extraStop = false;  // the page has builds under way that no line lists yet
    this.stopButton?.addEventListener('click', () => this.stop());
  }

  /** Stop every task in progress, and whatever else the page says Stop ends. */
  stop() {
    for (const run of this.runs) run.stop();
    this.onStopAll?.();
  }

  /** The page has builds under way (or none): Stop shows while it has, lines or not. */
  showStop(on) {
    this.extraStop = !!on;
    if (this.stopButton && !this.root.hidden) {
      this.stopButton.hidden = !(on || this.active);
    }
  }

  _setActive(on) {
    if (this.active === on) return;
    this.active = on;
    try { this.onActive?.(on); } catch (error) { console.error(error); }
  }

  /** A task's bookkeeping: its line's color is dealt now and kept for its life. */
  entry(id, label, state, stage, fraction = 0) {
    this.serial += 1;
    const color = this.colors % TASK_COLORS;
    this.colors += 1;
    return {
      uid: this.serial, id, label: label || '', state, stage, fraction, busy: state === 'active', memo: {}, color,
    };
  }

  /**
   * Begin `total` tasks.  Returns the run, whose `cell(id, key)` gives a handle per
   * task: `name(label)`, `stage(text, fraction?)`, `job(job)` (a polled job, its stage
   * and share), `done(ok, { stopped, gone })`.  `key` is what tells two cells apart (the
   * app passes `source/id`): a numeric ID is numbered per volume, so a run holding c1 of
   * two volumes tracked one of them, counted one done of two and never completed.  It
   * defaults to the ID.  `gone` takes a task out of the run unfinished and uncounted (a
   * newer draw of the cell took over).
   *
   * `waiting` lists the tasks not started yet (`{ id, key, label }`), so they show as
   * waiting lines; `cell(id, key)` starts one.  `verb` and `noun` say what the run does
   * ("Rebuilding", "cell"); `first` is a started task's stage until it says another;
   * `suffix` follows each task's name ("error map").  `run.stopped` turns true when
   * Stop is pressed, after `onStop` has run; a cell the stop dropped reports
   * `done(false, { stopped: true })`.
   */
  begin(total, {
    verb = 'Loading', noun = 'cell', onStop = null, waiting = [], first = 'fetching annotations', suffix = '',
  } = {}) {
    // A load that starts while the last one's result lingers starts afresh.
    if ([...this.runs].every((r) => r.ended)) {
      this.runs.clear();
      this.since = this.now();
      this.colors = 0;
    }
    const run = {
      total, done: 0, failed: 0, dropped: 0, verb, noun, suffix, cells: new Map(), queue: new Map(),
      ended: false, stopped: false, stoppable: !!onStop,
    };
    for (const w of waiting.slice(0, total)) {
      run.queue.set(w.key ?? w.id, this.entry(w.id, w.label, 'waiting', 'waiting'));
    }
    this.runs.add(run);
    clearTimeout(this.timer);
    this.timer = null;
    const strip = this;
    run.cell = (id, key = id) => {
      let entry = run.queue.get(key);
      if (entry) run.queue.delete(key);
      else entry = strip.entry(id, '', 'active', first);
      entry.state = 'active';
      entry.stage = first;
      entry.busy = true;
      entry.fraction = Math.max(entry.fraction, stageFraction(first) ?? 0);
      run.cells.set(key, entry);
      strip.draw();
      return {
        name(label) { entry.label = label || ''; strip.draw(); },
        stage(text, fraction = undefined) {
          const f = fraction ?? stageFraction(text);
          const moved = f != null && f > entry.fraction;
          if (entry.stage === text && !moved) return;
          entry.stage = text;
          if (moved) entry.fraction = f;
          entry.busy = fraction == null;
          strip.draw();
        },
        job(job) {
          const { fraction, counted } = jobProgress(job, entry.memo);
          entry.stage = stageText(job);
          if (fraction != null) entry.fraction = Math.max(entry.fraction, fraction);
          entry.busy = !counted;
          strip.draw();
        },
        done(ok = true, { stopped = false, gone = false } = {}) {
          if (!run.cells.delete(key)) return;
          if (gone) run.total = Math.max(run.done + run.cells.size + run.queue.size, run.total - 1);
          else {
            run.done += 1;
            if (stopped) run.dropped += 1;
            else if (!ok) run.failed += 1;
          }
          strip.draw();
        },
      };
    };
    run.stop = () => {
      if (run.ended || run.stopped) return;
      run.stopped = true;
      onStop?.();
      // What is still fetching or building is dropped now, not when its
      // request comes back: an annotation fetch ran on for more than 15 s
      // after Stop in testing.  A cell already drawing its surface is placed,
      // and finishes.  The tasks not started never will be.
      run.queue.clear();
      for (const [key, entry] of run.cells) {
        if (entry.stage === 'drawing') continue;
        run.cells.delete(key);
        run.done += 1;
        run.dropped += 1;
      }
      strip.draw();
    };
    run.end = () => {
      run.ended = true;
      run.cells.clear();
      run.queue.clear();
      strip.draw();
    };
    this.draw();
    return run;
  }

  /** Redraw every second while anything runs, so the clock and the shimmer say it is alive. */
  tick(on) {
    if (on && !this.ticker) {
      this.ticker = setInterval(() => this.draw(), 1000);
      this.ticker?.unref?.();
    } else if (!on && this.ticker) {
      clearInterval(this.ticker);
      this.ticker = null;
    }
  }

  draw() {
    const runs = [...this.runs];
    const total = runs.reduce((n, r) => n + r.total, 0);
    const done = runs.reduce((n, r) => n + r.done, 0);
    const failed = runs.reduce((n, r) => n + r.failed, 0);
    const dropped = runs.reduce((n, r) => n + r.dropped, 0);
    const stopped = runs.some((r) => r.stopped);
    // A stopped run with nothing left drawing is over, whatever its requests
    // still in the air (their answers are dropped when they come).
    const live = runs.filter((r) => !r.ended && !(r.stopped && !r.cells.size));

    if (!live.length) {
      this._setActive(false);
      this.finish(total, done - dropped, failed, stopped, runs);
      return;
    }
    this.tick(true);
    this.root.hidden = false;
    this.root.classList.remove('finished', 'has-failures');
    const going = live.some((r) => !r.stopped);
    this._setActive(going);
    if (this.stopButton) this.stopButton.hidden = !(going || this.extraStop);
    const verbs = new Set(live.map((r) => r.verb));
    const verb = verbs.size === 1 ? live[0].verb : 'Rendering';
    const nouns = new Set(live.map((r) => r.noun));
    const noun = nouns.size === 1 ? live[0].noun : 'task';
    if (live.every((r) => r.stopped)) {
      this.title.textContent = `Stopping · ${done - dropped - failed} of ${total} ${plural(noun, total)} done`;
    } else {
      this.title.textContent = (total === 1 ? `${verb} 1 ${noun}` : `${verb} ${done} of ${total} ${plural(noun, total)}`)
        + (failed ? ` · ${failed} failed` : '');
    }

    // The lines: the tasks under way, then the ones waiting, then how many more.
    const active = live.flatMap((r) => [...r.cells.values()].map((e) => [e, r]));
    const waiting = live.flatMap((r) => (r.stopped ? [] : [...r.queue.values()].map((e) => [e, r])));
    const unlisted = live.reduce((n, r) => n + (r.stopped ? 0
      : Math.max(0, r.total - r.done - r.cells.size - r.queue.size)), 0);
    const shown = [...active, ...waiting].slice(0, MAX_LINES);
    const more = active.length + waiting.length - shown.length + unlisted;
    const nodes = shown.map(([entry, run]) => this.line(entry, run));
    for (const uid of [...this.lines.keys()]) {
      if (!shown.some(([e]) => e.uid === uid)) this.lines.delete(uid);
    }
    if (more > 0) {
      const li = document.createElement('li');
      li.className = 'load-more';
      li.textContent = `+ ${more} more waiting`;
      nodes.push(li);
    }
    const same = nodes.length === this.list.children?.length
      && nodes.every((n, i) => n === this.list.children[i]);
    if (!same) this.list.replaceChildren(...nodes);

    // The whole queue: the tasks done, and the shares of those under way.
    const partial = active.reduce((s, [e]) => s + e.fraction, 0);
    const value = Math.min(total, done + partial);
    const pct = total ? Math.floor((100 * value) / total) : 0;
    this.bar.hidden = false;
    this.bar.max = Math.max(1, total);
    this.bar.value = value;
    this.bar.setAttribute('aria-valuetext', `${pct} % of the 3D view's tasks done`);
    if (this.overall) {
      const left = total - done;
      this.overall.textContent = `Overall ${pct} % · ${left} ${plural('task', left)} left · ${elapsedText(this.now() - this.since)}`;
    }
  }

  /** A task's line, made once and updated in place, so its bar slides rather than jumps. */
  line(entry, run) {
    let line = this.lines.get(entry.uid);
    if (!line) {
      const li = document.createElement('li');
      const head = document.createElement('div');
      head.className = 'load-line';
      const name = document.createElement('span');
      name.className = 'load-name';
      const stage = document.createElement('span');
      stage.className = 'load-stage';
      head.append(name, stage);
      const bar = document.createElement('div');
      bar.className = 'load-bar';
      const fill = document.createElement('i');
      bar.append(fill);
      li.append(head, bar);
      line = { li, name, stage, fill };
      this.lines.set(entry.uid, line);
    }
    line.li.className = `load-task ${entry.state}${entry.state === 'active' && entry.busy ? ' busy' : ''}`;
    line.li.dataset.color = String(entry.color);
    line.name.textContent = `c${entry.id}${entry.label ? ` ${entry.label}` : ''}${run.suffix ? ` · ${run.suffix}` : ''}`;
    line.stage.textContent = entry.stage;
    line.fill.style.width = `${(100 * entry.fraction).toFixed(1)}%`;
    return line.li;
  }

  /** The final report: `done` counts the tasks that finished, failed or not. */
  finish(total, done, failed, stopped = false, runs = [...this.runs]) {
    this.tick(false);
    this.lines.clear();
    // A build the page still has under way that no line lists keeps Stop on the report.
    if (this.stopButton) this.stopButton.hidden = !this.extraStop;
    if (!total) { this.root.hidden = true; return; }
    this.root.hidden = false;
    this.root.classList.add('finished');
    this.root.classList.toggle('has-failures', failed > 0);
    const verbs = new Set(runs.map((r) => r.verb));
    const nouns = new Set(runs.map((r) => r.noun));
    const past = verbs.size === 1 ? PAST[runs[0].verb] || 'Done' : 'Done';
    const noun = nouns.size === 1 ? runs[0].noun : 'task';
    const ok = done - failed;
    if (stopped) {
      this.title.textContent = `Stopped · ${ok} of ${total} ${plural(noun, total)} done`
        + (failed ? ` · ${failed} failed` : '');
    } else {
      this.title.textContent = failed
        ? `${past} ${ok} of ${total} ${plural(noun, total)} · ${failed} failed`
        : `${past} ${total} ${plural(noun, total)}`;
    }
    this.bar.hidden = false;
    this.bar.max = Math.max(1, total);
    this.bar.value = done;
    this.bar.setAttribute('aria-valuetext', `${done} of ${total} done`);
    if (this.overall) this.overall.textContent = `Overall ${total ? Math.floor((100 * done) / total) : 0} % · ${elapsedText(this.now() - this.since)}`;
    this.list.replaceChildren();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.runs.clear();
      this.root.hidden = true;
      this.timer = null;
    }, failed ? LINGER_FAILED_MS : LINGER_MS);
  }
}
