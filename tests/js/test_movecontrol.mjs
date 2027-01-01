// Move mode's controller (static/js/movecontrol.js MoveController) driven without a page:
// a stand-in renderer holds the yellow selection and the red and blue markers, and the
// controller is told of every change as app.js tells it (`update()`, from focusShifts).
// What the set holds as the selection changes, Esc, and the drag in the screen's plane.
// Run with
//
//     node tests/js/test_movecontrol.mjs
//
// One line per case; exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const { MoveController } = await load('movecontrol.js');
const M = await load('manualmoves.js');

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

const TAG = 'neighbor.1';
const KEY = 'NeitzInferiorMonkey:1178';

/** Six annotations of one cell: 1 to 3 on section 100, 4 to 6 on 101; 0.09 um sections. */
function cellNodes() {
  return [1, 2, 3, 4, 5, 6].map((id) => ({
    id, z_section: id <= 3 ? 100 : 101, radius_um: 0.5, xyz_um: [id, 2 * id, (id <= 3 ? 100 : 101) * 0.09],
  }));
}

class StandInRenderer {
  constructor() {
    this.selection = null;
    this.markers = { above: null, below: null };
    this.moveSets = new Map();
    this.boxArmed = false;
    this.frame = { right: [1, 0, 0], up: [0, 1, 0], out: [0, 0, 1] };
  }

  slotItem(slot) { return slot === 'primary' ? this.selection : this.markers[slot] ?? null; }
  setMoveSet(key, rings) { if (rings.length) this.moveSets.set(key, rings); else this.moveSets.delete(key); }
  // The rings drawn ahead of the surface (nudgeDiscs): the last deltas each cell was given.
  nudgeDiscs(key, deltas) { (this.discDeltas ??= new Map()).set(key, deltas ? new Map(deltas) : null); }
  viewAxes() { return this.frame; }
  disarmBox() { this.boxArmed = false; }
  markerColor() { return '#ffc107'; }
  // The drag, as Renderer3D runs it: a press asks `start`, the pointer `move`, the release `end`.
  armDrag(handlers) { this.drag = handlers; }
  disarmDrag() { this.drag = null; }
  cancelDrag() {
    if (!this.dragging) return;
    this.dragging = false;
    this.drag?.end({ cancelled: true });
  }
  press() {
    const begin = this.drag?.start() ?? null;
    this.dragging = !!begin;
    return begin;
  }
  release() {
    if (!this.dragging) return;
    this.dragging = false;
    this.drag.end({ cancelled: false });
  }
}

/** A controller over one cell, its annotations fetched, nothing moved. */
function setup() {
  const renderer = new StandInRenderer();
  const record = {
    key: KEY, id: 1178, source: 'NeitzInferiorMonkey', summary: { copy_tag: TAG },
    volume: { volume_scale: [2.18, 2.18, 90] }, manualMoves: {},
  };
  const nodes = cellNodes();
  const state = { neurons: new Map([[KEY, record]]) };
  const said = [];
  let persisted = 0;
  const reloads = [];
  const moves = new MoveController({
    renderer, state,
    nodesFor: async () => nodes,
    cachedNodes: () => nodes,
    activeSlot: () => 'primary',
    hooks: {
      persist: () => { persisted += 1; }, reload: async (r) => { reloads.push(r.id); return r; }, renderNeuronList: () => {},
      status: (text) => said.push(text), flare: (text) => said.push(text), fail: (e) => { throw e; },
      fly: () => {}, prepare: () => {},
    },
    dom: {},
  });
  const choose = (id) => {
    renderer.selection = id == null ? null : { kind: 'annotation', key: KEY, locationId: id };
    moves.update();     // app.js onSelectionChange -> focusShifts -> moves.update()
  };
  const moved = () => Object.keys(M.movesOf(record.manualMoves, TAG)).map(Number).sort((a, b) => a - b);
  const persists = () => persisted;
  return { renderer, record, nodes, state, moves, choose, moved, said, persists, reloads };
}

test('a set picked by hand is let go when the selection is cleared and another annotation chosen', async () => {
  // James, 2026-12-16: "Any time I click off and then click on a new one, the original group
  // that I had multi-selected are always still selected and move."
  const { moves, choose, moved } = setup();
  choose(1);
  assert.equal(await moves.start(), true);
  moves.toggleMember(KEY, 2);
  moves.toggleMember(KEY, 3);
  assert.deepEqual(moves.members(), [1, 2, 3]);
  moves.nudge(1);
  assert.deepEqual(moved(), [1, 2, 3]);
  choose(null);         // a plain click on empty space lets go of the selection
  choose(5);            // a triple click chooses another annotation of the cell
  assert.deepEqual(moves.members(), [5], 'only the new one moves');
  moves.nudge(1);
  assert.deepEqual(moved(), [1, 2, 3, 5], '1 to 3 kept their one step; only 5 took the second');
});

test('choosing another annotation outright starts a new set too, scope and range included', async () => {
  const { moves, choose } = setup();
  choose(1);
  await moves.start();
  moves.setRange(100, 101);
  moves.toggleMember(KEY, 6);
  assert.equal(moves.scope, 'range');
  choose(4);
  assert.equal(moves.scope, 'one');
  assert.equal(moves.range, null);
  assert.deepEqual(moves.members(), [4]);
});

test('the set stays while the same annotation stays chosen: a marker placed, an Apply', async () => {
  const { moves, choose, renderer, record } = setup();
  choose(1);
  await moves.start();
  moves.toggleMember(KEY, 3);
  // The red marker placed with Up: the yellow stays, so does the set.
  renderer.markers.above = { kind: 'annotation', key: KEY, locationId: 4, section: 101 };
  moves.update();
  renderer.markers.above = null;
  moves.update();
  assert.deepEqual(moves.members(), [1, 3]);
  // Apply draws the cell again, which lets go of the selection for a moment and puts it back.
  moves.nudge(1);
  moves.hooks.reload = async (r) => {
    choose(null);
    choose(1);
    return r;
  };
  await moves.apply(record);
  assert.deepEqual(moves.members(), [1, 3], 'still the set after Apply');
});

test('Esc goes back to the chosen one alone first, then leaves move mode', async () => {
  const { moves, choose } = setup();
  choose(1);
  await moves.start();
  moves.setScope('section');
  moves.toggleMember(KEY, 5);
  assert.deepEqual(moves.members(), [1, 2, 3, 5]);
  assert.equal(moves.onKey({ key: 'Escape' }), true);
  assert.equal(moves.active, true, 'still moving');
  assert.equal(moves.scope, 'one');
  assert.deepEqual(moves.members(), [1]);
  assert.equal(moves.onKey({ key: 'Escape' }), true);
  assert.equal(moves.active, false, 'the second Esc leaves');
});

test('Clear goes back to the chosen one alone; it has nothing to do with the one alone', async () => {
  const { moves, choose } = setup();
  choose(2);
  await moves.start();
  assert.equal(moves.hasSet(), false);
  moves.setScope('section');
  assert.equal(moves.hasSet(), true);
  moves.clearPicks();
  assert.equal(moves.scope, 'one');
  assert.deepEqual(moves.members(), [2]);
  moves.toggleMember(KEY, 6);
  assert.equal(moves.hasSet(), true);
  moves.clearPicks();
  assert.equal(moves.hasSet(), false);
});

test('d turns the drag on: a press at the chosen one carries the whole set with the pointer', async () => {
  const { moves, choose, renderer, record, persists } = setup();
  choose(1);
  await moves.start();
  moves.toggleMember(KEY, 2);
  moves.toggleMember(KEY, 5);
  assert.equal(renderer.drag ?? null, null, 'off until asked');
  assert.equal(moves.onKey({ key: 'd' }), true);
  assert.equal(moves.dragOn, true);
  const begin = renderer.press();
  assert.deepEqual(begin, { anchor: [1, 2, 100 * 0.09], source: 'NeitzInferiorMonkey' }, 'the chosen one, where it is');
  renderer.drag.move([0.5, -0.25, 0]);
  renderer.drag.move([1.5, -0.5, 1e-14]);   // each delta from where the drag began, not the last
  const set = M.movesOf(record.manualMoves, TAG);
  assert.deepEqual(Object.keys(set).map(Number), [1, 2, 5]);
  for (const id of [1, 2, 5]) assert.deepEqual([set[id].dx, set[id].dy, set[id].dz], [1.5, -0.5, 0]);
  assert.equal(persists(), 0, 'kept in the page once, at the release');
  renderer.release();
  assert.equal(persists(), 1);
  // A second drag starts from the first one's end, the chosen one where it now is.
  assert.deepEqual(renderer.press().anchor, [2.5, 1.5, 100 * 0.09]);
  renderer.drag.move([0, 0, 0.09 * 2]);       // a tilted view: two sections up
  renderer.release();
  assert.deepEqual([M.movesOf(record.manualMoves, TAG)[5].dx, M.movesOf(record.manualMoves, TAG)[5].dz], [1.5, 2]);
  assert.equal(moves.onKey({ key: 'd' }), true);
  assert.equal(moves.dragOn, false);
  assert.equal(renderer.drag, null);
});

test('a drag held at the limit flares once, and nothing writes over it while it holds or when it is let go', async () => {
  const { moves, choose, renderer, record, said } = setup();
  choose(1);
  await moves.start();
  moves.toggleDrag(true);
  renderer.press();
  renderer.drag.move([499, 0, 0]);
  assert.match(said.at(-1), /^Dragging/);
  const before = said.length;
  renderer.drag.move([530, 0, 0]);
  renderer.drag.move([540, 1, 0]);
  renderer.drag.move([550, 2, 0]);
  assert.equal(said.length, before + 1, 'said once');
  assert.equal(said.at(-1), 'Held at the limit of a manual move: 500 µm in X');
  renderer.release();
  assert.match(said.at(-1), /^Held at the limit/, 'still there once let go');
  assert.deepEqual([M.movesOf(record.manualMoves, TAG)[1].dx, M.movesOf(record.manualMoves, TAG)[1].dy], [500, 2]);
  moves.setAxis('x');
  moves.nudge(1);
  assert.match(said.at(-1), /^Held at the limit/, 'a step says it too');
  renderer.press();
  renderer.drag.move([-5, 0, 0]);
  assert.match(said.at(-1), /^Dragging/, 'back inside the limit, the line says the drag again');
});

test('Esc during a drag puts the set back where the drag found it, and leaves the set picked', async () => {
  const { moves, choose, renderer, record } = setup();
  choose(4);
  await moves.start();
  moves.nudge(1);                               // 4 had a move before the drag
  const before = record.manualMoves;
  moves.setScope('section');
  moves.toggleDrag(true);
  renderer.press();
  renderer.drag.move([3, 3, 0]);
  assert.notEqual(record.manualMoves, before);
  assert.equal(moves.onKey({ key: 'Escape' }), true);
  assert.equal(record.manualMoves, before, 'put back');
  assert.equal(moves.scope, 'section', 'the first Esc took the drag only');
  assert.equal(moves.active, true);
});

test('with nothing chosen a press is not a drag: the view turns; leaving move mode turns the drag off', async () => {
  const { moves, choose, renderer } = setup();
  choose(3);
  await moves.start();
  moves.toggleDrag(true);
  choose(null);
  assert.equal(renderer.press(), null);
  choose(3);
  moves.onKey({ key: 'Escape' });               // nothing picked: Esc leaves
  assert.equal(moves.active, false);
  assert.equal(moves.dragOn, false);
  assert.equal(renderer.drag, null);
});

test('another annotation chosen during a drag ends it, put back', async () => {
  const { moves, choose, renderer, record } = setup();
  choose(1);
  await moves.start();
  moves.toggleDrag(true);
  renderer.press();
  renderer.drag.move([1, 0, 0]);
  choose(6);
  assert.deepEqual(record.manualMoves, {}, 'the half-made drag of 1 put back');
  assert.equal(renderer.dragging, false);
  assert.equal(moves.dragOn, true, 'the drag stays on for the next one');
  assert.deepEqual(renderer.press().anchor, [6, 12, 101 * 0.09]);
});

const key = (k, more = {}) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, repeat: false, ...more });

test('Enter keeps: the moves stay, a new set starts, nothing is built; the rings follow', async () => {
  // James, 2026-12-17: "'accept move' is different from 'exit manual move and re-render'".
  const { moves, choose, moved, reloads, renderer, persists } = setup();
  choose(1);
  await moves.start();
  moves.toggleMember(KEY, 2);
  moves.nudge(1);
  const saved = persists();
  assert.equal(moves.onKey(key('Enter')), true);
  assert.deepEqual(reloads, [], 'no build on Keep');
  assert.equal(moves.active, true, 'still moving');
  assert.deepEqual(moves.members(), [1], 'a fresh set: the chosen one alone');
  assert.deepEqual(moved(), [1, 2], 'both moves kept');
  assert.ok(persists() >= saved, 'kept with the page as each step was');
  assert.deepEqual([...renderer.discDeltas.get(KEY).keys()].sort(), [1, 2], 'the rings drawn where the moves put them');
  // Another set, kept too: still no build.
  choose(5);
  moves.nudge(-1);
  moves.onKey(key('Enter'));
  assert.deepEqual(reloads, []);
  assert.deepEqual(moved(), [1, 2, 5]);
  assert.equal(moves.pendingOf(moves.state.neurons.get(KEY)).length, 3, 'the surface three moves behind');
});

test('Done (Shift+Enter) leaves and builds once with every move kept', async () => {
  const { moves, choose, reloads } = setup();
  choose(1);
  await moves.start();
  moves.nudge(1);
  moves.keep();
  choose(4);
  moves.nudge(1);
  moves.keep();
  moves.onKey(key('Enter', { shiftKey: true }));
  await new Promise((r) => setTimeout(r, 0));
  await moves.applying?.catch(() => {});
  assert.equal(moves.active, false);
  assert.deepEqual(reloads, [1178], 'one build for both');
});

test('Esc at the end is Done too; with a set it lets go of the set first', async () => {
  const { moves, choose, reloads } = setup();
  choose(1);
  await moves.start();
  moves.toggleMember(KEY, 3);
  moves.nudge(1);
  moves.onKey(key('Escape'));
  assert.equal(moves.active, true, 'the set let go of first');
  assert.deepEqual(reloads, []);
  moves.onKey(key('Escape'));
  await new Promise((r) => setTimeout(r, 0));
  await moves.applying?.catch(() => {});
  assert.equal(moves.active, false);
  assert.deepEqual(reloads, [1178]);
});

test('Undo in move mode waits for Done; outside it, it builds as before', async () => {
  const { moves, choose, reloads, moved, record } = setup();
  choose(1);
  await moves.start();
  moves.nudge(1);
  await moves.remove(record, [1]);
  assert.deepEqual(moved(), []);
  assert.deepEqual(reloads, [], 'no build in move mode');
  moves.nudge(1);
  await moves.stop({ apply: false });
  await moves.remove(record, [1]);
  assert.deepEqual(reloads, [1178], 'the cell panel\'s Delete builds');
});

// -- Straighten (2.204.0) ----------------------------------------------------------------------

/** A zigzag of 11 annotations, one a section, linked 1-2-...-11, X off by ±0.15 um alternately. */
function zigSetup() {
  const ctx = setup();
  const nodes = Array.from({ length: 11 }, (_, k) => ({
    id: k + 1, z_section: 200 + k, radius_um: 0.3, xyz_um: [1 + (k % 2 ? 0.15 : -0.15), 2, (200 + k) * 0.09],
  }));
  ctx.nodes.splice(0, ctx.nodes.length, ...nodes);
  const adjacency = new Map(nodes.map((n) => [n.id, [n.id - 1, n.id + 1].filter((i) => i >= 1 && i <= 11)]));
  ctx.moves.adjacencyFor = async () => adjacency;
  return ctx;
}
const settle = () => new Promise((r) => setTimeout(r, 0));

/** A stand-in for guidedraw.js's GuideDraw: what a person would draw, without a page. */
function fakeGuides(moves) {
  const made = [];
  moves.guideDrawFor = (handlers) => {
    const g = {
      ...handlers, drawing: null, guide: null, started: [],
      get active() { return !!this.drawing; },
      get shown() { return !!this.drawing || !!this.guide; },
      start(opts) { this.guide = null; this.drawing = { ...opts, points: [] }; this.started.push(opts); },
      finish() {
        if (!this.drawing || this.drawing.points.length < 2) return false;
        this.guide = { points: this.drawing.points, curved: this.drawing.curved, source: this.drawing.source,
          right: [1, 0, 0], up: [0, 1, 0] };
        this.drawing = null;
        this.onDone(this.guide);
        return true;
      },
      cancel({ quiet = false } = {}) { if (!this.drawing) return false; this.drawing = null; if (!quiet) this.onCancel(); return true; },
      clear() { this.drawing = null; this.guide = null; },
    };
    made.push(g);
    return g;
  };
  return made;
}

test('s straightens what a step moves: anchors stay, Z stays, the moves are ordinary moves', async () => {
  const { moves, choose, record, moved, said } = zigSetup();
  choose(6);
  await moves.start();
  moves.setRange(202, 208);                      // 3 to 9: 2 and 10 the anchors
  assert.equal(moves.onKey(key('s')), true);
  await settle();
  assert.deepEqual(moved(), [3, 4, 5, 6, 7, 8, 9]);
  const set = M.movesOf(record.manualMoves, TAG);
  for (const m of Object.values(set)) {
    assert.equal(m.dz, 0, 'never a section');
    assert.ok(Math.hypot(m.dx, m.dy) < 0.36);
  }
  assert.ok(Object.values(set).some((m) => Math.hypot(m.dx, m.dy) > 0.2), 'the far side moves about the swing');
  assert.match(said.at(-1), /^Straightened 7 annotations in 1 run: .* Intensity 100 % · Enter keeps · Esc puts it back/);
  assert.equal(moves.pendingOf(record).length, 7, 'drawn ahead of the surface, not built');
});

test('Intensity does it again from where it began; 0 % moves nothing', async () => {
  const { moves, choose, record } = zigSetup();
  choose(6);
  await moves.start();
  moves.setRange(202, 208);
  await moves.straighten();
  const full = M.movesOf(record.manualMoves, TAG)['5'].dx;
  moves.setIntensity(0.5);
  assert.ok(Math.abs(M.movesOf(record.manualMoves, TAG)['5'].dx - full / 2) < 2e-4, 'half, not half of the full');
  moves.setIntensity(0);
  assert.deepEqual(Object.keys(M.movesOf(record.manualMoves, TAG)), [], 'nothing moved');
  moves.setIntensity(1);
  assert.ok(Math.abs(M.movesOf(record.manualMoves, TAG)['5'].dx - full) < 2e-4);
  await moves.straighten();                     // again on the same set: the same, not twice
  assert.ok(Math.abs(M.movesOf(record.manualMoves, TAG)['5'].dx - full) < 2e-4);
});

test('Esc puts a straightening back, earlier moves kept; then Esc lets go of the set', async () => {
  const { moves, choose, record, moved } = zigSetup();
  choose(6);
  await moves.start();
  moves.nudge(1);                               // 6 moved by a step first
  const before = M.movesOf(record.manualMoves, TAG)['6'];
  moves.setRange(202, 208);
  await moves.straighten();
  assert.equal(moved().length, 7);
  moves.onKey(key('Escape'));
  assert.deepEqual(moved(), [6]);
  assert.deepEqual(M.movesOf(record.manualMoves, TAG)['6'], before);
  assert.equal(moves.active, true);
  assert.equal(moves.scope, 'range', 'the set stays for the next Esc');
  moves.onKey(key('Escape'));
  assert.equal(moves.scope, 'one');
});

test('Enter keeps a straightening: Esc then no longer puts it back; Done builds it once', async () => {
  const { moves, choose, moved, reloads } = zigSetup();
  choose(6);
  await moves.start();
  moves.setRange(202, 208);
  await moves.straighten();
  moves.onKey(key('Enter'));
  assert.equal(moves._straight, null);
  moves.onKey(key('Escape'));                   // nothing to let go of: Done
  await settle();
  assert.equal(moves.active, false);
  assert.deepEqual(moved(), [3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(reloads, [1178]);
});

test('a step, a box or another annotation chosen keeps the straightening and closes it', async () => {
  const { moves, choose, moved } = zigSetup();
  choose(6);
  await moves.start();
  moves.setRange(202, 208);
  await moves.straighten();
  moves.nudge(1);
  assert.equal(moves._straight, null);
  assert.deepEqual(moved(), [3, 4, 5, 6, 7, 8, 9]);
  await moves.straighten();
  choose(1);
  assert.equal(moves._straight, null);
  assert.deepEqual(moved(), [3, 4, 5, 6, 7, 8, 9]);
});

test('Undo these moves after a straightening takes them all back', async () => {
  const { moves, choose, moved } = zigSetup();
  choose(6);
  await moves.start();
  moves.setRange(202, 208);
  await moves.straighten();
  await moves.remove(moves.target().record, moves.members());
  assert.deepEqual(moved(), []);
  assert.equal(moves._straight, null);
});

test('one annotation at a tip, or nothing linked, straightens nothing and says why', async () => {
  const { moves, choose, moved, said } = zigSetup();
  choose(11);
  await moves.start();
  await moves.straighten();
  assert.deepEqual(moved(), []);
  assert.match(said.at(-1), /^Nothing to straighten \(held: 1 tip\)/);
  assert.equal(moves._straight, null);
});

test('Target Straight line: the run on the line through its anchors in X and Y; switching redoes it from the start', async () => {
  const { moves, choose, record, moved } = zigSetup();
  choose(6);
  await moves.start();
  moves.setRange(202, 208);                      // 3 to 9; anchors 2 and 10, both at x 1.15
  moves.setGoal('line');
  assert.equal(moves.goal, 'line');
  await moves.straighten();
  assert.deepEqual(moved(), [3, 5, 7, 9], 'those off the line; 4, 6 and 8 are on it already');
  const nodes = new Map(moves.cachedNodes(record).map((n) => [n.id, n]));
  for (const [id, m] of Object.entries(M.movesOf(record.manualMoves, TAG))) {
    assert.ok(Math.abs(nodes.get(Number(id)).xyz_um[0] + m.dx - 1.15) < 2e-4, `${id} on the line`);
    assert.ok(Math.abs(m.dy) < 2e-4);
    assert.equal(m.dz, 0);
  }
  moves.setGoal('curve');                        // back to the curve: from where it began, not on top
  const curve = M.movesOf(record.manualMoves, TAG);
  assert.ok(Math.hypot(curve['3'].dx, curve['3'].dy) < 0.36);
  assert.ok(Object.values(curve).some((m) => Math.abs(nodes.get(3).xyz_um[0] + m.dx - 1.15) > 1e-3)
    || Math.abs(curve['3'].dx) !== Math.abs(1.15 - nodes.get(3).xyz_um[0]));
});

test('g draws a guide: Esc lets go of it, an arrow then puts the centers on it, Align and Intensity redo it', async () => {
  const { moves, choose, record, moved, said } = zigSetup();
  const made = fakeGuides(moves);
  choose(6);
  await moves.start();
  moves.setRange(202, 208);
  assert.equal(moves.onKey(key('g')), true);
  await settle();
  const g = made[0];
  assert.equal(moves.goal, 'guide');
  assert.ok(g.active && moved().length === 0, 'drawing, nothing moved yet');
  assert.match(said.at(-1), /^Draw the arrow: click where it starts/);
  const z = 205 * 0.09;
  assert.ok(Math.abs(g.started[0].anchor[2] - z) < 1e-9, 'at the depth of the set (its center)');
  moves.onKey(key('Enter'));                     // one point is not a guide
  assert.match(said.at(-1), /two points/);
  moves.onKey(key('Escape'));                    // lets go of the drawing, not of move mode
  assert.equal(g.active, false);
  assert.equal(moves.active, true);
  moves.onKey(key('g'));
  await settle();
  g.drawing.points.push([1.0, 0, z], [1.0, 4, z]);
  g.finish();                                    // an arrow along +Y at x 1
  assert.deepEqual(moved(), [3, 4, 5, 6, 7, 8, 9]);
  const nodes = new Map(moves.cachedNodes(record).map((n) => [n.id, n]));
  const xs = () => Object.fromEntries(Object.entries(M.movesOf(record.manualMoves, TAG))
    .map(([id, m]) => [id, nodes.get(Number(id)).xyz_um[0] + m.dx]));
  for (const x of Object.values(xs())) assert.ok(Math.abs(x - 1.0) < 2e-4, 'centers on the guide');
  assert.match(said.at(-1), /^Put 7 annotations on the guide: .* Intensity 100 % · drag a handle/);
  moves.setAlign('left');                        // the left edge on it: each disc to its right
  for (const x of Object.values(xs())) assert.ok(Math.abs(x - 1.3) < 2e-4, `left edge ${x}`);
  moves.setIntensity(0.5);
  const half = M.movesOf(record.manualMoves, TAG)['3'];
  assert.ok(Math.abs(half.dx - (1.3 - nodes.get(3).xyz_um[0]) / 2) < 2e-4, 'half of the way, from the start');
  moves.onKey(key('Escape'));                    // put back
  assert.deepEqual(moved(), []);
  assert.equal(g.shown, false, 'the guide goes with the straightening');
});

test('Enter keeps a guide\'s moves and takes the guide off; another target lets go of the guide', async () => {
  const { moves, choose, record, moved } = zigSetup();
  const made = fakeGuides(moves);
  choose(6);
  await moves.start();
  moves.setRange(202, 208);
  await moves.drawGuide();
  const z = 205 * 0.09;
  made[0].drawing.points.push([1.0, 0, z], [1.0, 4, z]);
  made[0].finish();
  assert.equal(moved().length, 7);
  moves.setGoal('curve');                        // the guide goes; straightened toward the curve instead
  assert.equal(made[0].shown, false);
  assert.equal(moved().length, 7);
  await moves.drawGuide();
  made[0].drawing.points.push([1.0, 0, z], [1.0, 4, z]);
  made[0].finish();
  moves.onKey(key('Enter'));
  assert.equal(moved().length, 7, 'kept');
  assert.equal(made[0].shown, false, 'the guide taken off');
  assert.equal(moves._straight, null);
  assert.equal(record.manualMoves !== null, true);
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
