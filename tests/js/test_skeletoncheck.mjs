// The Skeleton check section (static/js/skeletoncheck.js) against a minimal fake
// page: what the line under the facts says while the shortest path through every
// annotation is being found, when that request fails, and what a problem is
// called; and (2.175.0, from Inferior Monkey c1178) the rows of an unlinked piece
// and a Terminal mark, with the link that most likely joins them.  There is no JS
// runner in this repo: run it with
//
//     node tests/js/test_skeletoncheck.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');

// Just enough of a document for the section: elements that remember what they were
// given, and a click that runs the handlers and waits for them.
class Element {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.className = '';
    this.textContent = '';
    this.title = '';
    this.dataset = {};
    this.disabled = false;
    this.listeners = {};
    this.classList = { add: (name) => { this.className = `${this.className} ${name}`.trim(); } };
  }

  append(...kids) { this.children.push(...kids); }

  addEventListener(type, handler) { (this.listeners[type] ||= []).push(handler); }

  async click() { for (const handler of this.listeners.click || []) await handler(); }

  find(predicate, out = []) {
    if (predicate(this)) out.push(this);
    for (const kid of this.children) kid.find(predicate, out);
    return out;
  }
}
globalThis.document = { createElement: (tag) => new Element(tag) };

const { buildSkeletonCheck, SKELETON_FIX_GUIDE_URL, guideFor, problemLabel, forgetSkeletonCheck, rowText, candidateLink } = await import(
  pathToFileURL(path.join(jsDir, 'skeletoncheck.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

const record = { key: 'NeitzInferiorMonkey/1178', source: 'NeitzInferiorMonkey', id: 1178,
  summary: { data_stamp: '2026-09-23T22:13:01.890Z', copy_tag: 'off.0' } };
const result = {
  summary: {
    n_annotations: 1200, n_components: 1, n_loops: 0, total_length_um: 1072.9, swc_length_um: 1000,
    rim_corrected_length_um: 990, n_spokes: 0, spoke_ratio: 2, spoke_length_um: 0, spoke_length_by_radius_um: 0,
  },
  problems: [],
};

/** A section for `record` with a fake server: `morphometrics` is answered by `answer`. */
function section(answer) {
  const calls = { rerender: 0, fail: [] };
  const body = new Element('div');
  const deps = {
    api: { skeletonCheck: async () => result, morphometrics: answer },
    renderer: {}, nodesFor: async () => [], openLocationInViking: null,
    rerender: () => { calls.rerender += 1; },
    fail: (error) => { calls.fail.push(error); },
    volumeName: (source) => source,
  };
  const draw = () => {
    body.children.length = 0;
    buildSkeletonCheck(body, record, deps);
    return body;
  };
  return { calls, draw, body };
}
const text = (root) => root.find((e) => e.className.includes('skel-facts')).map((e) => e.textContent);
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

test('the tutorial link sits under the button, before and after a check, and opens apart', async () => {
  forgetSkeletonCheck(record.key);
  const s = section(async () => ({ length_floor_um: 1, length_floor_by_radius_um: 1 }));
  const link = (root) => root.find((e) => e.className === 'skel-guide');
  const before = link(s.draw());
  assert.equal(before.length, 1);
  assert.equal(before[0].href, SKELETON_FIX_GUIDE_URL);
  // The illustrated page this site serves (2.195.0), not the Markdown on GitHub.
  assert.equal(SKELETON_FIX_GUIDE_URL, '/static/tutorials/viking-skeleton-fixes/index.html');
  assert.equal(before[0].textContent, 'How to fix these in Viking ↗');
  assert.equal(before[0].target, '_blank');
  assert.equal(before[0].rel, 'noopener');
  await s.draw().find((e) => e.tagName === 'button')[0].click();
  await settle();
  assert.equal(link(s.draw()).length, 1);
});

test('every kind opens its own recipe; spokes, stubs and lamellae share the export\'s', async () => {
  const fs = await import('node:fs');
  const page = fs.readFileSync(path.join(jsDir, '..', 'tutorials', 'viking-skeleton-fixes', 'index.html'), 'utf8');
  for (const kind of ['loop', 'fragment', 'terminal', 'jump', 'hairpin', 'spike', 'spoke', 'stub', 'lamella']) {
    const anchor = guideFor(kind).split('#')[1];
    assert.ok(anchor, kind);
    assert.ok(page.includes(`id="${anchor}"`), `${kind}: #${anchor} is not on the page`);
  }
  assert.equal(guideFor('spoke'), guideFor('lamella'));
  assert.equal(guideFor('unknown'), SKELETON_FIX_GUIDE_URL);
});

test('while the shortest path is being found the line says so', async () => {
  forgetSkeletonCheck(record.key);
  let release;
  const slow = new Promise((resolve) => { release = resolve; });
  const s = section(() => slow.then(() => ({ length_floor_um: 880.5, length_floor_by_radius_um: 870 })));
  const run = s.draw().find((e) => e.tagName === 'button')[0];
  await run.click();
  assert.ok(text(s.draw()).includes('finding the shortest path through every annotation…'));
  release();
  await settle();
  assert.ok(text(s.draw()).some((t) => t.startsWith('no shorter than 880.5 µm')), text(s.draw()).join(' | '));
});

test('a failed shortest-path request is said, and the section is drawn again', async () => {
  forgetSkeletonCheck(record.key);
  const s = section(async () => { throw new Error('504 — the server took too long'); });
  const run = s.draw().find((e) => e.tagName === 'button')[0];
  await run.click();
  await settle();
  // One redraw when the check starts, one when it ends, and one for the failed request:
  // without the last, "finding the shortest path..." stays on screen until something else redraws.
  assert.equal(s.calls.rerender, 3);
  const lines = s.draw().find((e) => e.className.includes('skel-facts'));
  const failed = lines.find((e) => e.textContent.includes('could not find'));
  assert.ok(failed, lines.map((e) => e.textContent).join(' | '));
  assert.match(failed.textContent, /504 — the server took too long/);
  assert.ok(failed.className.includes('error'), 'marked as an error');
  assert.ok(!lines.some((e) => e.textContent.includes('finding the shortest path')));
  assert.deepEqual(s.calls.fail, [], 'the list found stands: nothing is reported over it');
});

test('a failure that arrives after the cell was forgotten changes nothing', async () => {
  forgetSkeletonCheck(record.key);
  let fail;
  const late = new Promise((_, reject) => { fail = reject; });
  const s = section(() => late);
  await s.draw().find((e) => e.tagName === 'button')[0].click();
  const before = s.calls.rerender;
  forgetSkeletonCheck(record.key);
  fail(new Error('too late'));
  await settle();
  assert.equal(s.calls.rerender, before, 'no redraw for a check that is gone');
});

test('an older run\'s failure cannot overwrite a newer run\'s answer', async () => {
  forgetSkeletonCheck(record.key);
  const rejects = [];
  let calls = 0;
  const s = section(() => {
    calls += 1;
    if (calls === 1) return new Promise((_, reject) => { rejects.push(reject); });   // run 1 hangs
    return Promise.resolve({ length_floor_um: 880.5, length_floor_by_radius_um: 870 }); // run 2 answers
  });
  await s.draw().find((e) => e.tagName === 'button')[0].click();   // Check the skeleton
  await s.draw().find((e) => e.tagName === 'button')[0].click();   // Check again
  await settle();
  assert.ok(text(s.draw()).some((t) => t.startsWith('no shorter than 880.5 µm')), 'run 2 answered');
  rejects[0](new Error('504 gateway timeout'));                     // run 1 fails, late
  await settle();
  const lines = text(s.draw());
  assert.ok(lines.some((t) => t.startsWith('no shorter than 880.5 µm')), lines.join(' | '));
  assert.ok(!lines.some((t) => t.includes('could not find')), 'the stale failure is not shown');
});

test('a problem is named in the singular: Lamellae is a Lamella, not Lamellae', () => {
  assert.equal(problemLabel('lamella'), 'Lamella');
  assert.equal(problemLabel('loop'), 'Loop');
  assert.equal(problemLabel('fragment'), 'Unlinked piece');
  assert.equal(problemLabel('hairpin'), 'Hairpin');
  assert.equal(problemLabel('unheard-of'), 'unheard-of', 'a kind this page does not know is named as it came');
});

const fragment = (extra) => ({
  kind: 'fragment', fix: 'viking', z_section: 1083, anchor_id: 95154, xyz_um: [0, 0, 0],
  location_ids: [95154, ...Array.from({ length: 196 }, (_, k) => k + 1)], links: [],
  length_um: 79.52, detail: 'a piece', extra: { nearest_id: 1233012, gap_um: 14.93, ...extra },
});
const marked = (extra, z = 1108) => ({
  kind: 'terminal', fix: 'viking', z_section: z, anchor_id: 39658, xyz_um: [0, 0, 0],
  location_ids: [39658, 39655], links: [], length_um: 0, detail: 'a mark', extra,
});

test('an unlinked piece\'s row says which to link first', () => {
  const after = fragment({ join_first: [39658], join_carries: [], candidate_link: [95154, 1335614] });
  assert.equal(rowText(after), 'section 1083 · 197 annotations · 79.52 µm · after 39658');
  assert.deepEqual(candidateLink(after), [95154, 1335614]);
  const first = fragment({ join_first: [], join_carries: [95154], candidate_link: [39658, 39655] });
  assert.equal(rowText(first), 'section 1083 · 197 annotations · 79.52 µm · link first');
  assert.equal(rowText(fragment({ join_first: [], join_carries: [] })),
    'section 1083 · 197 annotations · 79.52 µm');
  // A result from before the join plan reads as it did, and draws nothing more.
  const old = { kind: 'fragment', z_section: 1099, location_ids: [1307960], length_um: 0,
    extra: { nearest_id: 1307962, gap_um: 0.99 } };
  assert.equal(rowText(old), 'section 1099 · 1 annotation · 0.00 µm');
  assert.equal(candidateLink(old), null);
  assert.equal(rowText({ kind: 'loop', z_section: 869, location_ids: [1, 2, 3, 4], length_um: 6.5, extra: {} }),
    'section 869 · 4 annotations · 6.50 µm');
});

test('a Terminal mark\'s row says what it is marked and why it is listed', () => {
  const near = marked({ mark: 'Terminal', reason: 'near', near_id: 39655, near_xy_gap_um: 0.265,
    candidate_link: [39658, 39655] });
  assert.equal(rowText(near), 'section 1108 · Terminal · 0.27 µm from 39655');
  assert.deepEqual(candidateLink(near), [39658, 39655]);
  assert.equal(rowText(marked({ ...near.extra, near_id: 39632, near_xy_gap_um: -0.22 })),
    'section 1108 · Terminal · over 39632');
  const linked = marked({ mark: 'Off Edge', reason: 'linked', n_links: 2 }, 1248);
  assert.equal(rowText(linked), 'section 1248 · Off Edge · 2 links');
  assert.equal(candidateLink(linked), null);
  assert.equal(problemLabel('terminal'), 'Terminal mark');
});

test('the marks\' header has no length, and a row opens Viking at either end of its link', async () => {
  forgetSkeletonCheck(record.key);
  const near = marked({ mark: 'Terminal', reason: 'near', near_id: 39655, near_xy_gap_um: 0.265,
    candidate_link: [39658, 39655] });
  const piece = fragment({ join_first: [39658], join_carries: [], candidate_link: [95154, 1335614] });
  const opened = [];
  const selected = [];
  const body = new Element('div');
  const node = (id, x) => ({ id, xyz_um: [x, 0, 0], radius_um: 0.3 });
  const deps = {
    api: { skeletonCheck: async () => ({ ...result, problems: [piece, near] }),
      morphometrics: async () => ({ length_floor_um: 1, length_floor_by_radius_um: 1 }) },
    renderer: { select: (s) => selected.push(s), flyTo: async () => {}, toWorld: (p) => p },
    nodesFor: async () => [node(39658, 0), node(39655, 1), node(95154, 2), node(1335614, 3)],
    openLocationInViking: (_, id) => opened.push(id),
    rerender: () => {}, fail: (error) => { throw error; }, volumeName: (source) => source,
  };
  const draw = () => { body.children.length = 0; buildSkeletonCheck(body, record, deps); return body; };
  await draw().find((e) => e.tagName === 'button')[0].click();
  await settle();
  const heads = draw().find((e) => e.className.startsWith('skel-kind') && e.tagName === 'button')
    .map((e) => e.textContent);
  // Each open kind's own button to its recipe in the tutorial.
  const kindGuides = draw().find((e) => e.className === 'skel-kind-guide');
  assert.deepEqual(kindGuides.map((a) => [a.textContent, a.href, a.target, a.rel]), [
    ['How to fix unlinked pieces in Viking ↗', `${SKELETON_FIX_GUIDE_URL}#fix-fragment`, '_blank', 'noopener'],
    ['How to fix Terminal marks in Viking ↗', `${SKELETON_FIX_GUIDE_URL}#fix-terminal`, '_blank', 'noopener'],
  ]);
  assert.ok(heads.some((t) => t.includes('Terminal marks — 1 · fix in Viking')), heads.join(' | '));
  assert.ok(heads.some((t) => t.includes('Unlinked pieces — 1 · 79.5 µm · fix in Viking')), heads.join(' | '));

  const row = draw().find((e) => e.className.startsWith('skel-row')
    && e.textContent.startsWith('section 1108'))[0];
  await row.click();
  await settle();
  // The mark and the annotation it lies against, with the link between them drawn.
  const shown = selected.at(-1);
  assert.deepEqual(shown.nodes.map((n) => n.id), [39658, 39655]);
  assert.deepEqual(shown.links, [[[0, 0, 0], [1, 0, 0]]]);
  const buttons = draw().find((e) => e.tagName === 'button' && /Open .*in Viking/.test(e.textContent));
  assert.deepEqual(buttons.map((b) => b.textContent), ['Open in Viking', 'Open 39655 in Viking']);
  for (const b of buttons) await b.click();
  assert.deepEqual(opened, [39658, 39655]);
});

test('(2.179.0) the open row of a mark or a piece shows its side view, from the links the page holds', async () => {
  forgetSkeletonCheck(record.key);
  const near = marked({ mark: 'Terminal', reason: 'near', near_id: 39655, near_xy_gap_um: 0.265,
    candidate_link: [39658, 39655] });
  const loop = { kind: 'loop', fix: 'viking', z_section: 869, anchor_id: 1, xyz_um: [0, 0, 0],
    location_ids: [1, 2, 3], links: [], length_um: 2, detail: 'a ring', extra: {} };
  const node = (id, y, s, terminal = false) => ({ id, xyz_um: [0, y, s * 0.09], radius_um: 0.3, z_section: s, terminal });
  const nodes = [node(39658, 0, 1108, true), node(39655, 1, 1109), node(39654, 2, 1110),
    node(1, 5, 869), node(2, 6, 870), node(3, 5, 871)];
  let asked = 0;
  let refuse = false;
  const body = new Element('div');
  const deps = {
    api: { skeletonCheck: async () => ({ ...result, problems: [near, loop] }),
      morphometrics: async () => ({ length_floor_um: 1, length_floor_by_radius_um: 1 }) },
    renderer: { select: () => {}, flyTo: async () => {}, toWorld: (p) => p },
    nodesFor: async () => nodes,
    adjacencyFor: async () => {
      asked += 1;
      if (refuse) throw new Error('annotation links… 503');
      return new Map([[39655, [39654]], [39654, [39655]], [1, [2]], [2, [1, 3]], [3, [2]]]);
    },
    openLocationInViking: null,
    rerender: () => {}, fail: (error) => { throw error; }, volumeName: (source) => source,
  };
  const draw = () => { body.children.length = 0; buildSkeletonCheck(body, record, deps); return body; };
  const views = () => draw().find((e) => e.className === 'skel-view-box');
  await draw().find((e) => e.tagName === 'button')[0].click();
  await settle();
  assert.equal(views().length, 0, 'nothing open, nothing drawn');
  const rowOf = (start) => draw().find((e) => e.className.startsWith('skel-row') && e.textContent.startsWith(start))[0];
  await rowOf('section 1108').click();
  await settle();
  const [box] = views();
  assert.ok(box, 'the open row has its side view');
  assert.match(box.innerHTML, /<svg class="skel-view"/);
  assert.match(box.innerHTML, /data-from="39658" data-to="39655"/);
  assert.match(box.innerHTML, /<circle class="piece marked"[^>]*data-id="39658">/);
  assert.equal(asked, 1);
  // Drawn again from what the entry keeps, not asked again.
  draw();
  assert.equal(asked, 1);
  // A loop gets none (not in this version).
  await rowOf('section 869').click();
  await settle();
  assert.equal(views().length, 0);
  // Back to the mark: the view kept for it, not asked again.
  await rowOf('section 1108').click();
  await settle();
  assert.equal(views().length, 1);
  assert.equal(asked, 1);
  // Check again, and links that cannot be fetched: the row stands, and says so.
  refuse = true;
  await draw().find((e) => e.tagName === 'button' && e.textContent === 'Check again')[0].click();
  await settle();
  await rowOf('section 1108').click();
  await settle();
  assert.equal(views().length, 0);
  const notes = draw().find((e) => e.className === 'note' && e.textContent.startsWith('could not draw the side view'));
  assert.equal(notes.length, 1);
  assert.match(notes[0].textContent, /503/);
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
