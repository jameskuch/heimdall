// The side view under an open Skeleton check row (static/js/skeletonview.js, 2.179.0):
// what is shown and where, which axis is drawn across, the likely links and their
// order, the colors by piece, the labels, and the markup; and on Inferior Monkey
// c1178 (tests/fixtures/skeleton_side_view_c1178.json), the figure made by hand for
// "Fixing skeleton errors in Viking".  Run:
//
//     node tests/js/test_skeletonview.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jsDir = process.env.SBFSEM_JS_DIR || path.join(here, '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const M = await import(pathToFileURL(path.join(jsDir, 'skeletonview.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

const node = (id, x, y, s, { terminal = false, off_edge = false } = {}) => ({
  id, xyz_um: [x, y, s * 0.09], z_section: s, terminal, off_edge,
});
/** A chain of annotations, one per section from `s`, stepping by (dx, dy) µm. */
function chain(first, x, y, s, n, dx = 0, dy = 0) {
  return Array.from({ length: n }, (_, k) => node(first + k, x + k * dx, y + k * dy, s + k));
}
function adjacencyOf(nodes, links) {
  const adjacency = new Map(nodes.map((n) => [n.id, []]));
  for (const [a, b] of links) {
    adjacency.get(a).push(b);
    adjacency.get(b).push(a);
  }
  return adjacency;
}
const linksOf = (list) => list.slice(1).map((n, k) => [list[k].id, n.id]);

// The cell: a process running up from section 100 along Y.  An unlinked piece: a
// process from section 60 to 99 off to one side, its top three sections from the
// cell's bottom; it spreads along Y.  A branch of the cell 20 µm behind in X.
function scene() {
  const cell = chain(1000, 50, 30, 100, 40, 0, 0.5);
  const piece = chain(2000, 50, 10, 60, 38, 0.02, 0.5);
  const behind = chain(3000, 70, 25, 90, 20, 0, 0.5);
  const near = chain(4000, 52, 32, 104, 4, 0, 0);    // unlinked to anything: drawn as context
  piece[piece.length - 1].terminal = true;
  cell[6].off_edge = true;
  const nodes = [...cell, ...piece, ...behind, ...near];
  const links = [...linksOf(cell), ...linksOf(piece), ...linksOf(behind), ...linksOf(near), [1010, 3005]];
  const fragment = {
    kind: 'fragment', anchor_id: 2037, location_ids: piece.map((n) => n.id), z_section: 97,
    extra: { candidate_link: [2037, 1000], join_first: [], join_carries: [] },
  };
  const near4000 = {
    kind: 'fragment', anchor_id: 4000, location_ids: near.map((n) => n.id), z_section: 104,
    extra: { candidate_link: [4000, 1004] },
  };
  return { nodes, adjacency: adjacencyOf(nodes, links), problems: [fragment, near4000], fragment };
}

test('only an unlinked piece and a Terminal mark get a side view', () => {
  for (const kind of ['fragment', 'terminal']) assert.equal(M.hasSideView({ kind }), true);
  for (const kind of ['loop', 'jump', 'hairpin', 'spike', 'spoke', 'stub', 'lamella']) {
    assert.equal(M.hasSideView({ kind }), false);
    const { nodes, adjacency } = scene();
    assert.equal(M.sideView({ problem: { kind, anchor_id: 1000, location_ids: [1000] }, nodes, adjacency }), null);
  }
  assert.equal(M.hasSideView(null), false);
});

test('an unlinked piece: the sections around its link, Y across, its piece in color, the cell gray', () => {
  const { nodes, adjacency, problems, fragment } = scene();
  const view = M.sideView({ problem: fragment, problems, nodes, adjacency });
  // The link joins section 97 to 100: twelve sections either side.
  assert.deepEqual(view.sections, [97 - M.VIEW_PAD_SECTIONS, 100 + M.VIEW_PAD_SECTIONS]);
  assert.equal(view.axis, 'Y');
  assert.equal(view.depthAxis, 'X');
  const role = new Map(view.dots.map((d) => [d.id, d.role]));
  assert.equal(role.get(2037), 'piece');
  assert.equal(role.get(1000), 'cell');
  assert.equal(role.get(4001), 'other', 'another unlinked piece inside the box is drawn, in its own color');
  for (const d of view.dots) {
    assert.ok(d.section >= view.sections[0] && d.section <= view.sections[1], `${d.id} is in the window`);
  }
  // Nothing behind the slab looked through: the branch 20 µm away in X stays out.
  assert.ok(!view.dots.some((d) => d.id >= 3000 && d.id < 4000));
  assert.ok(view.deep[1] - view.deep[0] >= M.VIEW_MIN_DEPTH_UM - 1e-9);
  // The likely link, rim to rim, and a ring at each end.
  assert.equal(view.joins.length, 1);
  assert.deepEqual([view.joins[0].from, view.joins[0].to, view.joins[0].own], [2037, 1000, true]);
  assert.deepEqual(view.rings.map((r) => r.id).sort(), [1000, 2037]);
  // Section up: a higher section is drawn higher (smaller y).
  const at = new Map(view.dots.map((d) => [d.id, d]));
  assert.ok(at.get(1000).cy < at.get(2037).cy);
  // The marked end is filled, and both ends of the link are named.
  assert.equal(at.get(2037).mark, 'Terminal');
  assert.equal(at.get(1006).mark, 'Off Edge');
  const named = view.labels.map((l) => l.id);
  assert.ok(named.includes(2037) && named.includes(1000), named.join(','));
  // A link is drawn only between annotations both shown, once.
  const shown = new Set(view.dots.map((d) => d.id));
  const pairs = new Set();
  for (const s of view.segments) {
    assert.ok(shown.has(s.a) && shown.has(s.b));
    assert.ok(!pairs.has(`${s.a}-${s.b}`));
    pairs.add(`${s.a}-${s.b}`);
  }
});

test('the axis across is the one the piece spreads along: X for a piece running in X', () => {
  const cell = chain(1000, 30, 50, 100, 30, 0.5, 0);
  const piece = chain(2000, 10, 50, 70, 28, 0.5, 0.03);
  const nodes = [...cell, ...piece];
  const adjacency = adjacencyOf(nodes, [...linksOf(cell), ...linksOf(piece)]);
  const fragment = { kind: 'fragment', anchor_id: 2027, location_ids: piece.map((n) => n.id),
    extra: { candidate_link: [2027, 1000] } };
  const view = M.sideView({ problem: fragment, problems: [fragment], nodes, adjacency });
  assert.equal(view.axis, 'X');
  assert.equal(view.depthAxis, 'Y');
  assert.equal(M.sideViewKey(view)[0].text, 'this piece, 28 annotations, sections 70 to 97');
});

test('a piece that joins through another brings that link too, while the two fit in the figure', () => {
  const cell = chain(1000, 50, 40, 140, 20, 0, 0.3);
  const middle = chain(2000, 50, 30, 110, 28, 0, 0.3);   // joins the cell at 137 -> 140
  const outer = chain(3000, 50, 20, 80, 28, 0, 0.3);     // joins middle at 107 -> 110
  const nodes = [...cell, ...middle, ...outer];
  const adjacency = adjacencyOf(nodes, [...linksOf(cell), ...linksOf(middle), ...linksOf(outer)]);
  const rowMiddle = { kind: 'fragment', anchor_id: 2027, location_ids: middle.map((n) => n.id),
    extra: { candidate_link: [2027, 1000], join_first: [], join_carries: [3027] } };
  const rowOuter = { kind: 'fragment', anchor_id: 3027, location_ids: outer.map((n) => n.id),
    extra: { candidate_link: [3027, 2000], join_first: [2027], join_carries: [] } };
  const problems = [rowMiddle, rowOuter];
  const byId = new Map(nodes.map((n) => [n.id, n.z_section]));
  const links = M.viewLinks(rowOuter, problems, (id) => byId.get(id));
  assert.deepEqual(links, [{ from: 3027, to: 2000, own: true }, { from: 2027, to: 1000, own: false }]);
  const view = M.sideView({ problem: rowOuter, problems, nodes, adjacency });
  assert.deepEqual(view.sections, [107 - M.VIEW_PAD_SECTIONS, 140 + M.VIEW_PAD_SECTIONS]);
  assert.equal(view.others.length, 1);
  assert.equal(view.others[0].key, 2027);
  assert.match(M.sideViewMarkup(view), /class="join own"[^>]*data-from="3027" data-to="2000"/);
  assert.match(M.sideViewMarkup(view), /class="join"[^>]*data-from="2027" data-to="1000"[^]*link it first/);
  // Spread too far apart: only the row's own.
  const far = (id) => (id === 2027 || id === 1000 ? byId.get(id) + 100 : byId.get(id));
  assert.deepEqual(M.viewLinks(rowOuter, problems, far), [{ from: 3027, to: 2000, own: true }]);
  // The middle row draws only its own (nothing to link before it).
  assert.equal(M.viewLinks(rowMiddle, problems, (id) => byId.get(id)).length, 1);
});

test('a Terminal mark with two links on the cell: no likely link, the mark and its links in color', () => {
  const cell = chain(1000, 50, 30, 100, 30, 0, 0.4);
  cell[15].terminal = true;
  const nodes = cell;
  const adjacency = adjacencyOf(nodes, linksOf(cell));
  const mark = { kind: 'terminal', anchor_id: 1015, location_ids: [1015, 1014, 1016],
    extra: { reason: 'linked', mark: 'Terminal', n_links: 2 } };
  const view = M.sideView({ problem: mark, problems: [mark], nodes, adjacency });
  assert.equal(view.joins.length, 0);
  assert.equal(view.rings.length, 0);
  const role = new Map(view.dots.map((d) => [d.id, d.role]));
  assert.deepEqual([role.get(1014), role.get(1015), role.get(1016), role.get(1020)], ['piece', 'piece', 'piece', 'cell']);
  // The mark is on section 115, its links on 114 and 116.
  assert.deepEqual(view.sections, [114 - M.VIEW_PAD_SECTIONS, 116 + M.VIEW_PAD_SECTIONS]);
  const key = M.sideViewKey(view).map((k) => k.text);
  assert.deepEqual(key, ['the mark and the annotations linked to it', 'the cell', 'marked Terminal or Off Edge']);
  for (const id of [1014, 1015, 1016]) assert.ok(view.labels.some((l) => l.id === id), `${id} named`);
});

test('a Terminal end near another piece: its link drawn, the mark on a single unlinked annotation', () => {
  const cell = chain(1000, 50, 30, 100, 20, 0, 0.4);
  const lone = node(5000, 50.3, 29.8, 98, { terminal: true });
  const nodes = [...cell, lone];
  const adjacency = adjacencyOf(nodes, linksOf(cell));
  const frag = { kind: 'fragment', anchor_id: 5000, location_ids: [5000], extra: { candidate_link: [5000, 1000] } };
  const mark = { kind: 'terminal', anchor_id: 5000, location_ids: [5000, 1000],
    extra: { reason: 'near', mark: 'Terminal', candidate_link: [5000, 1000] } };
  const view = M.sideView({ problem: mark, problems: [frag, mark], nodes, adjacency });
  assert.equal(view.joins.length, 1);
  // A lone annotation is not drawn across the whole figure.
  assert.ok(view.across[1] - view.across[0] >= M.VIEW_MIN_SPAN_UM - 1e-9);
  assert.equal(M.sideViewKey(view)[0].text, 'this unlinked annotation, section 98');
  assert.match(M.dotTitle(view.dots.find((d) => d.id === 5000), view),
    /^Location 5000 · section 98 · this piece · marked Terminal$/);
});

test('a row whose annotations the page no longer holds has no side view', () => {
  const { nodes, adjacency, problems, fragment } = scene();
  const without = nodes.filter((n) => n.id !== 2037);
  assert.equal(M.sideView({ problem: fragment, problems, nodes: without, adjacency }), null);
  // Its link's other end gone: the anchor still draws, without the link.
  const view = M.sideView({ problem: fragment, problems, nodes: nodes.filter((n) => n.id !== 1000), adjacency });
  assert.equal(view.joins.length, 0);
});

test('labels never overlap one another, and an end of the link is named even in a crowd', () => {
  const plot = { left: 40, right: 312, top: 8, bottom: 210 };
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let round = 0; round < 40; round += 1) {
    const dots = Array.from({ length: 60 }, (_, k) => ({
      id: 1000000 + k, cx: plot.left + random() * (plot.right - plot.left),
      cy: plot.top + random() * (plot.bottom - plot.top), role: 'cell', focus: k < 2,
    }));
    const labels = M.placeLabels(dots.slice(0, 12), dots, plot);
    for (const id of [1000000, 1000001]) assert.ok(labels.some((l) => l.id === id), `round ${round}: ${id}`);
    const boxes = labels.map((l) => {
      const w = l.text.length * 6.1;
      const left = l.anchor === 'end' ? l.x - w : l.x;
      return { left, right: left + w, top: l.y - 8, bottom: l.y + 2.5 };
    });
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const [a, b] = [boxes[i], boxes[j]];
        assert.ok(!(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom),
          `round ${round}: ${labels[i].id} over ${labels[j].id}`);
      }
    }
  }
});

test('laid out at the panel\'s width, within bounds; the default when it is not known', () => {
  assert.deepEqual(M.viewSize(0), M.VIEW_SIZE);
  assert.deepEqual(M.viewSize(undefined), M.VIEW_SIZE);
  assert.deepEqual([M.viewSize(252).width, M.viewSize(252).height], [252, 202]);
  assert.deepEqual([M.viewSize(120).width, M.viewSize(120).height], [200, 180]);
  assert.deepEqual([M.viewSize(900).width, M.viewSize(900).height], [480, 340]);
  const { nodes, adjacency, problems, fragment } = scene();
  const view = M.sideView({ problem: fragment, problems, nodes, adjacency, size: M.viewSize(252) });
  assert.match(M.sideViewMarkup(view), /viewBox="0 0 252 202"/);
  for (const d of view.dots) assert.ok(d.cx >= view.plot.left - 1e-9 && d.cx <= view.plot.right + 1e-9);
});

test('the markup: escaped, one circle per dot, the key and the caption', () => {
  const { nodes, adjacency, problems, fragment } = scene();
  const view = M.sideView({ problem: fragment, problems, nodes, adjacency });
  const svg = M.sideViewMarkup(view);
  assert.match(svg, /^<svg class="skel-view" viewBox="0 0 320 240" role="img" aria-label="Seen along X/);
  assert.equal((svg.match(/<circle class=/g) || []).length, view.dots.length);
  assert.match(svg, /<circle class="piece marked"[^>]*data-id="2037">/);
  assert.match(svg, />Y \(µm\)</);
  assert.match(svg, />section</);
  assert.ok(!/NaN|undefined/.test(svg));
  assert.match(M.sideViewCaption(view), /^Seen along X \(\d+\.\d to \d+\.\d µm\): Y across, sections 85 to 112 up$/);
  const box = { innerHTML: '' };
  M.fillSideView(box, view);
  assert.match(box.innerHTML, /<span class="skel-key piece"><i><\/i>this piece, 38 annotations, sections 60 to 97<\/span>/);
  assert.match(box.innerHTML, /<span class="skel-key join"><i><\/i>the likely link<\/span>/);
});

// Inferior Monkey c1178: the 197-annotation piece at 95154 hangs on the 42-annotation
// piece at 39658, which joins the cell at 39655.
const fixture = JSON.parse(fs.readFileSync(path.join(here, '..', 'fixtures', 'skeleton_side_view_c1178.json'), 'utf8'));
const c1178 = {
  nodes: fixture.nodes,
  adjacency: adjacencyOf(fixture.nodes, fixture.edges.map(({ a, b }) => [a, b])),
  problems: fixture.problems,
};
const row = (kind, anchor) => c1178.problems.find((p) => p.kind === kind && p.anchor_id === anchor);

test('c1178, the piece at 95154: both links to make, as drawn by hand for the tutorial', () => {
  const view = M.sideView({ problem: row('fragment', 95154), ...c1178 });
  assert.equal(view.axis, 'Y');
  assert.deepEqual(view.sections, [1071, 1121]);
  assert.deepEqual(view.joins.map((j) => [j.from, j.to, j.own]), [[95154, 1335614, true], [39658, 39655, false]]);
  // Looked through X 74.9 to 82.9 µm; the hand-made figure kept X 74 to 82.5.
  assert.ok(view.deep[0] > 74.5 && view.deep[0] < 75.5 && view.deep[1] > 82.5 && view.deep[1] < 83.5, view.deep.join());
  assert.ok(view.across[0] < 56 && view.across[1] > 85, view.across.join());
  const named = new Set(view.labels.map((l) => l.id));
  for (const id of [95154, 1335614, 39658, 39655]) assert.ok(named.has(id), `${id} named`);
  const counts = { piece: 0, other: 0, cell: 0 };
  for (const d of view.dots) counts[d.role] += 1;
  assert.deepEqual(counts, { piece: 31, other: 42, cell: 32 });
  const key = M.sideViewKey(view).map((k) => k.text);
  assert.deepEqual(key, ['this piece, 197 annotations, sections 978 to 1090',
    'the 42-annotation piece at 39658, sections 1085 to 1108', 'the cell', 'marked Terminal or Off Edge',
    'the likely links']);
  // The marks the tutorial names are filled.
  const at = new Map(view.dots.map((d) => [d.id, d]));
  for (const id of [39658, 1720958, 1720965, 1720970, 39689]) assert.equal(at.get(id).mark, 'Terminal', String(id));
});

test('c1178, the piece at 39658 and its Terminal mark: one link, to the cell\'s 39655', () => {
  for (const kind of ['fragment', 'terminal']) {
    const view = M.sideView({ problem: row(kind, 39658), ...c1178 });
    assert.deepEqual(view.joins.map((j) => [j.from, j.to]), [[39658, 39655]]);
    assert.deepEqual(view.sections, [1096, 1121]);
    assert.equal(view.axis, 'Y');
    assert.equal(view.dots.find((d) => d.id === 39658).role, 'piece');
    assert.equal(view.dots.find((d) => d.id === 39655).role, 'cell');
  }
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n     ${error.stack || error}`);
  }
}
console.log(`${cases.length - failed} passed${failed ? `, ${failed} failed` : ''}`);
process.exit(failed ? 1 : 0);
