// Manual moves (static/js/manualmoves.js): the store kept per cell and registration
// setting, what a load sends, a step along each axis, and the list's rows.  Run with
//
//     node tests/js/test_manualmoves.mjs
//
// One line per case; exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const M = await load('manualmoves.js');
const S = await load('shifts.js');

const cases = [];
const test = (name, fn) => cases.push([name, fn]);
const close = (a, b, tol = 1e-9, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} vs ${b}`);

// -- the store -----------------------------------------------------------------------------

test('a copy tag names its setting; the words for it', () => {
  assert.equal(M.baseTag('neighbor.1'), 'neighbor.1');
  assert.equal(M.baseTag('neighbor.1.m0123456789ab'), 'neighbor.1');
  assert.equal(M.baseTag(''), null);
  assert.equal(M.baseTag(undefined), null);
  assert.equal(M.tagWords('neighbor.1'), 'Residual field correction, current transforms on');
  assert.equal(M.tagWords('curvefit.1'), 'Curve fit correction (retired), current transforms on');
  assert.equal(M.tagWords('off.0'), 'no section correction, current transforms off');
});

test('moves are set, replaced, deleted and reset per setting; each change is a new object', () => {
  let store = {};
  store = M.setMove(store, 'neighbor.1', 7, { dx: 0.1, dy: -0.2, dz: 0 }, 100);
  store = M.setMove(store, 'neighbor.1', 9, { dx: 0, dy: 0, dz: 2 }, 200);
  store = M.setMove(store, 'off.0', 7, { dx: 1 }, 300);
  const before = store;
  store = M.setMove(store, 'neighbor.1', 7, { dx: 0.3, dy: -0.2, dz: 0 }, 400);
  assert.notEqual(store, before);
  assert.deepEqual(before['neighbor.1']['7'], { dx: 0.1, dy: -0.2, dz: 0, t: 100 }, 'the old store is untouched');
  assert.deepEqual(store['neighbor.1']['7'], { dx: 0.3, dy: -0.2, dz: 0, t: 400 });
  assert.deepEqual(M.moveCounts(store, 'neighbor.1'), { here: 2, elsewhere: 1, other: [['off.0', 1]] });
  // A move back to nothing is no move.
  store = M.setMove(store, 'neighbor.1', 9, { dx: 0, dy: 0, dz: 0 });
  assert.equal(store['neighbor.1']['9'], undefined);
  store = M.deleteMoves(store, 'neighbor.1', [7]);
  assert.equal(store['neighbor.1'], undefined, 'an empty setting goes');
  assert.deepEqual(Object.keys(store), ['off.0']);
  store = M.setMove(store, 'neighbor.1', 1, { dx: 1 });
  store = M.resetMoves(store, 'neighbor.1');
  assert.deepEqual(Object.keys(store), ['off.0'], 'Reset all leaves the other settings\' moves');
});

test('a saved store is made safe: shapes dropped, numbers clamped and rounded', () => {
  assert.deepEqual(M.normalizeStore(null), {});
  assert.deepEqual(M.normalizeStore('moves'), {});
  assert.deepEqual(M.normalizeStore([1, 2]), {});
  const out = M.normalizeStore({
    'neighbor.1': {
      5: { dx: 0.123456789, dy: 'x', dz: 2.6 },
      six: { dx: 1 },
      7: { dx: 900, dy: -900, dz: -99 },
      8: { dx: 0, dy: 0, dz: 0 },
      9: null,
    },
    'bad tag': { 1: { dx: 1 } },
    'off.0': {},
  });
  assert.deepEqual(out, {
    'neighbor.1': {
      5: { dx: 0.1235, dy: 0, dz: 3, t: 0 },
      7: { dx: M.MAX_MOVE_UM, dy: -M.MAX_MOVE_UM, dz: -M.MAX_MOVE_SECTIONS, t: 0 },
    },
  });
});

test('moves saved under Curve fit or Field + fit join the residual field\'s, the latest of each kept', () => {
  assert.equal(M.currentTag('curvefit.1'), 'neighbor.1');
  assert.equal(M.currentTag('all.0'), 'neighbor.0');
  assert.equal(M.currentTag('off.1'), 'off.1');
  assert.equal(M.currentTag('neighbor.1'), 'neighbor.1');
  const out = M.normalizeStore({
    'curvefit.1': { 1: { dx: 0.1, t: 10 }, 2: { dx: 0.2, t: 50 }, 3: { dx: 0.3, t: 5 } },
    'neighbor.1': { 2: { dx: 0.9, t: 40 }, 3: { dx: 0.8, t: 5 } },
    'all.1': { 1: { dx: 0.5, t: 20 } },
    'all.0': { 4: { dz: 1, t: 1 } },
  });
  assert.deepEqual(out, {
    'neighbor.1': {
      1: { dx: 0.5, dy: 0, dz: 0, t: 20 },
      2: { dx: 0.2, dy: 0, dz: 0, t: 50 },
      3: { dx: 0.8, dy: 0, dz: 0, t: 5 },
    },
    'neighbor.0': { 4: { dx: 0, dy: 0, dz: 1, t: 1 } },
  });
  assert.deepEqual(Object.keys(M.movesBody({ 'all.1': { 7: { dx: 0.1 } } })), ['neighbor.1'],
    'a load names the setting as the server does');
});

test('a load sends every setting\'s moves, sorted, in the server\'s words; none is null', () => {
  let store = M.setMove({}, 'neighbor.1', 30, { dx: 0.25 });
  store = M.setMove(store, 'neighbor.1', 4, { dz: -1 });
  store = M.setMove(store, 'off.0', 2, { dy: 0.5 });
  assert.deepEqual(M.movesBody(store), {
    'neighbor.1': [{ id: 4, dx_um: 0, dy_um: 0, dz: -1 }, { id: 30, dx_um: 0.25, dy_um: 0, dz: 0 }],
    'off.0': [{ id: 2, dx_um: 0, dy_um: 0.5, dz: 0 }],
  });
  assert.equal(M.movesBody({}), null);
  assert.equal(M.movesBody(undefined), null);
  // The signature ignores when a move was made.
  const later = M.setMove(store, 'neighbor.1', 30, { dx: 0.25 }, 99999);
  assert.equal(M.setSignature(store, 'neighbor.1'), M.setSignature(later, 'neighbor.1'));
  assert.notEqual(M.setSignature(store, 'neighbor.1'), M.setSignature(store, 'off.0'));
});

// -- a step along an axis ---------------------------------------------------------------------

const top = { right: [1, 0, 0], up: [0, 1, 0], out: [0, 0, 1] };          // XY1: looking down Z
const side = { right: [1, 0, 0], up: [0, 0, 1], out: [0, -1, 0] };        // XZ: Z up the screen
const tilted = { right: [Math.SQRT1_2, Math.SQRT1_2, 0], up: [-0.5, 0.5, Math.SQRT1_2], out: [0.5, -0.5, Math.SQRT1_2] };

test('the volume\'s axes: X and Y by the step, Z by one section whatever the step', () => {
  let r = M.stepMove(null, 'x', 1, 0.05);
  assert.deepEqual([r.move, r.along], [{ dx: 0.05, dy: 0, dz: 0 }, 'xy']);
  r = M.stepMove(r.move, 'y', -1, 0.25);
  assert.deepEqual(r.move, { dx: 0.05, dy: -0.25, dz: 0 });
  r = M.stepMove(r.move, 'z', 1, 0.25);
  assert.deepEqual([r.move, r.along], [{ dx: 0.05, dy: -0.25, dz: 1 }, 'z']);
  r = M.stepMove(r.move, 'z', -1, 1);
  assert.equal(r.move.dz, 0);
  // Steps add up without float drift (0.1 nm kept).
  let m = null;
  for (let i = 0; i < 30; i += 1) m = M.stepMove(m, 'x', 1, 0.1).move;
  assert.equal(m.dx, 3);
});

test('the viewport\'s axes stay in the section plane, and move nothing where they point along Z', () => {
  // From above, Xp and Yp are X and Y; Zp points along Z and moves nothing.
  assert.deepEqual(M.stepMove(null, 'xp', 1, 0.1, { frame: top }).move, { dx: 0.1, dy: 0, dz: 0 });
  assert.deepEqual(M.stepMove(null, 'yp', -1, 0.1, { frame: top }).move, { dx: 0, dy: -0.1, dz: 0 });
  const zp = M.stepMove(null, 'zp', 1, 0.1, { frame: top });
  assert.deepEqual([zp.move, zp.along], [{ dx: 0, dy: 0, dz: 0 }, null]);
  // From the side, Yp is Z: it never carries the annotation to another section (2026-10-20:
  // it ran along the cell's own process); Zp is in the plane (toward the viewer: -Y).
  const yp = M.stepMove(null, 'yp', 1, 0.1, { frame: side });
  assert.deepEqual([yp.move, yp.along], [{ dx: 0, dy: 0, dz: 0 }, null]);
  assert.deepEqual(M.stepMove(null, 'zp', 1, 0.1, { frame: side }).move, { dx: 0, dy: -0.1, dz: 0 });
  // Tilted 45°: Yp moves in the plane, a full step.
  const t = M.stepMove(null, 'yp', 1, 0.1, { frame: tilted });
  assert.equal(t.along, 'xy');
  close(Math.hypot(t.move.dx, t.move.dy), 0.1, 1e-4, 'a full step in the plane');
  close(t.move.dx, -0.0707, 1e-4); close(t.move.dy, 0.0707, 1e-4);
  // Steep, 80° from the plane: under IN_PLANE_MIN of it lies in the plane -- nothing, never a section.
  const a = (80 * Math.PI) / 180;
  const steep = { right: [1, 0, 0], up: [0, Math.cos(a), Math.sin(a)], out: [0, -Math.sin(a), Math.cos(a)] };
  assert.ok(Math.cos(a) < M.IN_PLANE_MIN);
  assert.equal(M.stepMove(null, 'yp', 1, 0.1, { frame: steep }).along, null);
  // 70° from the plane: enough of it lies there, a full step in it.
  const b = (70 * Math.PI) / 180;
  const sloped = { right: [1, 0, 0], up: [0, Math.cos(b), Math.sin(b)], out: [0, -Math.sin(b), Math.cos(b)] };
  assert.deepEqual(M.stepMove(null, 'yp', 1, 0.1, { frame: sloped }).move, { dx: 0, dy: 0.1, dz: 0 });
  // No view axis ever answers 'z': only the volume's Z, chosen as such, changes the section.
  for (const frame of [top, side, tilted, steep, sloped]) {
    for (const axis of ['xp', 'yp', 'zp']) {
      for (const sign of [1, -1]) assert.equal(M.stepMove(null, axis, sign, 0.1, { frame }).move.dz, 0);
    }
  }
  // Without a frame a view axis does nothing.
  assert.equal(M.stepMove(null, 'xp', 1, 0.1).along, null);
});

test('the shift axis follows the annotation\'s own shift, and back', () => {
  const r = M.stepMove(null, 'shift', 1, 0.5, { shift: [0.3, -0.4] });
  close(r.move.dx, 0.3, 1e-9); close(r.move.dy, -0.4, 1e-9);
  const back = M.stepMove(r.move, 'shift', -1, 0.5, { shift: [0.3, -0.4] });
  assert.deepEqual(back.move, { dx: 0, dy: 0, dz: 0 });
  assert.equal(M.stepMove(null, 'shift', 1, 0.5, { shift: [0, 0] }).along, null);
  assert.equal(M.stepMove(null, 'shift', 1, 0.5).along, null);
  assert.match(M.axisNote('shift', 0.5), /no shift/);
  assert.equal(M.axisNote('z', 0.5), 'a section a step (+Z)');
  assert.equal(M.axisNote('x', 0.05), '0.05 µm a step along (+1.00, +0.00)');
  assert.match(M.axisNote('yp', 0.1, { frame: side }), /points along Z in this view/);
});

test('every axis is listed once, with help; the steps include the default', () => {
  assert.deepEqual([...M.AXIS_KEYS], ['x', 'y', 'z', 'xp', 'yp', 'zp', 'shift']);
  for (const a of M.AXES) assert.ok(a.help.length > 20, a.key);
  assert.ok(M.STEPS.includes(M.STEP_DEFAULT));
});

// -- the skeleton, bent to the moves not yet applied --------------------------------------------

test('pending deltas: what each move not yet applied adds, Z in um; a taken-back move goes home', () => {
  const d = M.pendingDeltas([
    { id: 5, want: { dx: 0.3, dy: 0, dz: 0 }, applied: { dx: 0.1, dy: 0, dz: 0 } },
    { id: 6, want: { dx: 0, dy: 0, dz: 2 }, applied: { dx: 0, dy: 0, dz: 0 } },
    { id: 7, want: null, applied: { dx: 0.5, dy: -0.25, dz: 0 } },
    { id: 8, want: { dx: 0.1, dy: 0, dz: 0 }, applied: { dx: 0.1, dy: 0, dz: 0 } },
  ], 0.07);
  close(d.get(5)[0], 0.2, 1e-12);
  assert.deepEqual(d.get(6), [0, 0, 0.14]);
  assert.deepEqual(d.get(7), [-0.5, 0.25, 0]);
  assert.ok(!d.has(8), 'nothing pending');
  assert.equal(M.pendingDeltas([], 0.07).size, 0);
});

test('the skeleton follows the moved annotations, point by point, and is not changed in place', () => {
  const skeleton = {
    neuron_id: 1,
    segments: [
      { location_ids: [1, 2, 3], points_um: [[0, 0, 0], [1, 0, 0], [2, 0, 0]], radii_um: [1, 1, 1] },
      { location_ids: [3, 4], points_um: [[2, 0, 0], [3, 0, 0]], radii_um: [1, 1] },
      { location_ids: [9, 10], points_um: [[5, 5, 5], [6, 5, 5]], radii_um: [1, 1] },
    ],
  };
  const frozen = JSON.stringify(skeleton);
  const bent = M.nudgedSkeleton(skeleton, new Map([[3, [0, 0.5, 0]], [4, [0, 0, 0.07]]]));
  assert.deepEqual(bent.segments[0].points_um, [[0, 0, 0], [1, 0, 0], [2, 0.5, 0]]);
  // A branch point shared by two segments moves in both.
  assert.deepEqual(bent.segments[1].points_um, [[2, 0.5, 0], [3, 0, 0.07]]);
  assert.equal(bent.segments[2], skeleton.segments[2], 'an untouched segment is the same object');
  assert.equal(JSON.stringify(skeleton), frozen, 'the server\'s skeleton is kept as it was');
  assert.equal(M.nudgedSkeleton(skeleton, new Map()), skeleton);
  assert.equal(M.nudgedSkeleton(skeleton, null), skeleton);
  assert.equal(M.nudgedSkeleton(skeleton, new Map([[99, [1, 1, 1]]])), skeleton, 'no point of it moved');
});

// -- the list ---------------------------------------------------------------------------------

test('the list: newest first, with the section as moved and Viking\'s', () => {
  let store = M.setMove({}, 'neighbor.1', 10, { dx: 0.3, dy: 0.4 }, 100);
  store = M.setMove(store, 'neighbor.1', 11, { dz: 2 }, 200);
  store = M.setMove(store, 'neighbor.1', 12, { dx: 1 }, 50);
  const nodes = [
    { id: 10, z_section: 500 },
    { id: 11, z_section: 503, manual_dz: 2 },
  ];
  const rows = M.moveRows(store, 'neighbor.1', nodes);
  assert.deepEqual(rows.map((r) => r.id), [11, 10, 12]);
  close(rows[1].um, 0.5);
  assert.equal(rows[0].section, 503);
  assert.equal(rows[0].vikingSection, 501);
  assert.equal(rows[2].found, false);
  assert.equal(rows[2].section, null);
  assert.deepEqual(M.moveRows(store, 'off.0', nodes), []);
  assert.equal(M.signedMove(0.25), '+0.25');
  assert.equal(M.signedMove(-0.1), '−0.10');
  assert.equal(M.signedMove(0), '0');
});

// -- the shift layer under a manual move --------------------------------------------------------

test('the shift layer measures from where the correction left an annotation, not the manual move', () => {
  const node = {
    id: 1, z_section: 12, radius_um: 1, type_code: 1, xyz_um: [10.5, 2, 12 * 0.07 + 0.14],
    shift_um: [0.3, 0], live_shift_um: null, manual_shift_um: [0.5, 0, 0.14], manual_dz: 2,
  };
  assert.deepEqual(S.correctedXyz(node).map((v) => +v.toFixed(9)), [10, 2, +(12 * 0.07).toFixed(9)]);
  assert.equal(S.vikingSection(node), 10);
  assert.deepEqual(S.stagePositions(node).corrected, [10, 2]);
  assert.deepEqual(S.pairEnds(node, 'correction').head, [10, 2]);
  const field = S.prepareField([node], 'correction');
  assert.equal(field.n, 1);
  close(field.hx[0], 10); close(field.z[0], 12 * 0.07);
  assert.equal(field.section[0], 10, 'Viking\'s section');
  // A node never moved by hand is as it was.
  const plain = { ...node, manual_shift_um: null, manual_dz: null };
  assert.deepEqual(S.correctedXyz(plain), plain.xyz_um);
  assert.equal(S.vikingSection(plain), 12);
});

// -- a set: several, a section, a run of sections (2026-10-20) ------------------------------------

const cellNodes = [
  { id: 1, z_section: 100 }, { id: 2, z_section: 100 }, { id: 3, z_section: 101 },
  { id: 4, z_section: 102 }, { id: 5, z_section: 103 },
  { id: 6, z_section: 104, manual_dz: 2 },           // Viking's 102, moved up two
];

test('what a step moves: the one, its section, a run of sections, plus the ones added', () => {
  assert.deepEqual(M.membersOf(cellNodes, { target: 3 }), [3]);
  assert.deepEqual(M.membersOf(cellNodes, { target: 3, extra: [5, 99] }), [3, 5], 'an ID the cell lacks is left out');
  assert.deepEqual(M.membersOf(cellNodes, { scope: 'section', target: 1 }), [1, 2]);
  assert.deepEqual(M.membersOf(cellNodes, { scope: 'section', target: 4 }), [4, 6], 'by Viking\'s section');
  assert.deepEqual(M.membersOf(cellNodes, { scope: 'range', target: 1, from: 102, to: 101 }), [1, 3, 4, 6]);
  assert.deepEqual(M.membersOf(cellNodes, { scope: 'range', target: 1 }), [1], 'no range yet: the one');
  assert.deepEqual(M.membersOf([], { target: 1 }), []);
  assert.deepEqual([...M.SCOPES], ['one', 'section', 'range']);
});

test('annotations taken out by hand leave the set, but never the chosen one', () => {
  assert.deepEqual(M.membersOf(cellNodes, { scope: 'section', target: 1, omit: [2] }), [1]);
  assert.deepEqual(M.membersOf(cellNodes, { scope: 'range', target: 1, from: 101, to: 102, omit: [4, 1] }), [1, 3, 6],
    'the target stays');
  assert.deepEqual(M.membersOf(cellNodes, { target: 1, extra: [3, 5], omit: [5] }), [1, 3], 'out wins over added');
});

test('a click toggles, a box adds or takes out: in the scope by taking out, beyond it by adding', () => {
  const none = { extra: new Set(), omit: new Set() };
  // This one: a click adds, a second takes back.
  let r = M.editPick(none, [5], { scoped: [3], target: 3 });
  assert.deepEqual([[...r.extra], [...r.omit], r.added, r.removed], [[5], [], 1, 0]);
  r = M.editPick(r, [5], { scoped: [3], target: 3 });
  assert.deepEqual([[...r.extra], [...r.omit], r.added, r.removed], [[], [], 0, 1]);
  // Its section: a click on a member takes it out, a second puts it back.
  r = M.editPick(none, [2], { scoped: [1, 2], target: 1 });
  assert.deepEqual([[...r.extra], [...r.omit]], [[], [2]]);
  assert.deepEqual(M.membersOf(cellNodes, { scope: 'section', target: 1, omit: [...r.omit] }), [1]);
  r = M.editPick(r, [2], { scoped: [1, 2], target: 1 });
  assert.deepEqual([[...r.extra], [...r.omit]], [[], []]);
  // The chosen one is never picked nor taken out.
  r = M.editPick(none, [1], { scoped: [1], target: 1, how: 'remove' });
  assert.deepEqual([[...r.extra], [...r.omit], r.added, r.removed], [[], [], 0, 0]);
  // A box adds what is not in; what is in already counts nothing; a repeated ID once.
  r = M.editPick({ extra: new Set([4]), omit: new Set([2]) }, [2, 4, 5, 5, 6], { scoped: [1, 2], target: 1, how: 'add' });
  assert.deepEqual([[...r.extra].sort(), [...r.omit], r.added, r.removed], [[4, 5, 6], [], 3, 0]);
  // An Alt box takes out: added ones go, scoped ones are omitted, the rest is untouched.
  r = M.editPick(r, [2, 5, 3], { scoped: [1, 2], target: 1, how: 'remove' });
  assert.deepEqual([[...r.extra].sort(), [...r.omit], r.added, r.removed], [[4, 6], [2], 0, 2]);
  // Taken out under Its section, then This one: a box brings it back (it stays out no longer).
  r = M.editPick({ extra: new Set(), omit: new Set([2]) }, [2], { scoped: [1], target: 1, how: 'add' });
  assert.deepEqual([[...r.extra], [...r.omit], r.added], [[2], [], 1]);
  assert.deepEqual(M.membersOf(cellNodes, { target: 1, extra: [...r.extra], omit: [...r.omit] }), [1, 2]);
  // ... and a click on it, out under any scope, counts as out: it comes in.
  r = M.editPick({ extra: new Set([2]), omit: new Set([2]) }, [2], { scoped: [1], target: 1 });
  assert.deepEqual([[...r.extra], [...r.omit], r.added], [[2], [], 1]);
  // The pick handed in is left as it was.
  const held = { extra: new Set([9]), omit: new Set() };
  M.editPick(held, [9, 8], { how: 'toggle' });
  assert.deepEqual([...held.extra], [9]);
});

test('a box: two corners either way, and the points inside it, edges included', () => {
  const box = M.boxFrom({ x: 50, y: 10 }, { x: 10, y: 40 });
  assert.deepEqual(box, { left: 10, right: 50, top: 10, bottom: 40 });
  const points = [
    { id: 1, x: 10, y: 10 }, { id: 2, x: 30, y: 25 }, { id: 3, x: 50.01, y: 20 },
    { id: 4, x: 20, y: 41 }, { id: 5, x: NaN, y: 20 }, { id: 6, x: 50, y: 40 },
  ];
  assert.deepEqual(M.idsInBox(points, box), [1, 2, 6]);
  assert.deepEqual(M.idsInBox(points, null), []);
  assert.deepEqual(M.idsInBox(null, box), []);
});

test('a set steps together: each member the same step from its own move, or none past the limit', () => {
  let store = M.setMove({}, 'neighbor.1', 2, { dx: 0.5 }, 1);
  const r = M.stepSet(store, 'neighbor.1', [1, 2], 'x', 1, 0.1);
  assert.equal(r.along, 'xy');
  assert.deepEqual(r.over, []);
  assert.equal(r.store['neighbor.1']['1'].dx, 0.1);
  assert.equal(r.store['neighbor.1']['2'].dx, 0.6, 'its earlier move kept, the same step added');
  const z = M.stepSet(r.store, 'neighbor.1', [1, 2], 'z', -1, 0.1);
  assert.deepEqual([z.store['neighbor.1']['1'].dz, z.store['neighbor.1']['2'].dz], [-1, -1]);
  // One member past the limit: nothing moves.
  store = M.setMove({}, 'neighbor.1', 2, { dx: M.MAX_MOVE_UM }, 1);
  const stopped = M.stepSet(store, 'neighbor.1', [1, 2], 'x', 1, 1);
  assert.deepEqual(stopped.over, [2]);
  assert.equal(stopped.store, store, 'unchanged');
  // No shift to follow: nothing.
  assert.equal(M.stepSet({}, 'neighbor.1', [1], 'shift', 1, 0.1).along, null);
  // setMoves: one copy for many, a move of nothing removed.
  const many = M.setMoves({}, 'off.0', [[1, { dx: 1 }], [2, { dy: 1 }], [3, { dx: 0 }]], 5);
  assert.deepEqual(Object.keys(many['off.0']), ['1', '2']);
  assert.equal(many['off.0']['1'].t, 5);
});

test('a drag carries every member by the same delta: X and Y to 0.1 nm, Z in whole sections', () => {
  let store = M.setMove({}, 'neighbor.1', 1, { dx: 0.5, dy: 0, dz: 1 }, 1);
  // Seen square to the sections: no Z at all, or the float noise of a view cube's turn.
  let r = M.dragSet(store, 'neighbor.1', [1, 2], [0.123456, -2, 1e-15], 0.09);
  assert.deepEqual(r.moved, [0.123456, -2, 0]);
  assert.deepEqual(r.held, []);
  assert.deepEqual(M.movesOf(r.store, 'neighbor.1')['1'], { dx: 0.6235, dy: -2, dz: 1, t: M.movesOf(r.store, 'neighbor.1')['1'].t });
  assert.equal(M.movesOf(r.store, 'neighbor.1')['2'].dx, 0.1235);
  assert.equal(M.movesOf(r.store, 'neighbor.1')['2'].dz, 0);
  // Tilted: Z rounds to the nearest section, either way; under half a section is none.
  r = M.dragSet(store, 'neighbor.1', [2], [0, 0, 0.14], 0.09);
  assert.deepEqual(r.moved, [0, 0, 2]);
  r = M.dragSet(store, 'neighbor.1', [2], [0, 0, -0.04], 0.09);
  assert.deepEqual(r.moved, [0, 0, 0]);
  assert.equal(r.store, store, 'nothing moved: the same store');
  // Seen from the side (an XZ slice of the screen): X and sections, no Y.
  r = M.dragSet({}, 'off.0', [7], [3, 0, -0.27], 0.09);
  assert.deepEqual(M.movesOf(r.store, 'off.0')['7'], { dx: 3, dy: 0, dz: -3, t: M.movesOf(r.store, 'off.0')['7'].t });
  // The drag starts from the store as it began: dragging back to the start puts each back.
  r = M.dragSet(store, 'neighbor.1', [1, 2], [0, 0, 0], 0.09);
  assert.equal(r.store, store);
});

test('a move at a limit says so in words, on its own axis, and a held drag says the limit first', () => {
  // James, 2026-12-31, whose panel read "Moved ΔX −100.00 ΔY +39.50 µm" and no more.
  const at = { dx: -M.MAX_MOVE_UM, dy: 39.5, dz: 0 };
  assert.deepEqual(M.atLimit(at), [true, false, false]);
  assert.match(M.movedWords(at), /^ΔX .500\.00 \(the 500 µm limit\)  ΔY \+39\.50 µm · ΔZ 0 sections$/);
  assert.doesNotMatch(M.movedWords({ dx: 499.9, dy: 0, dz: 1 }), /limit/);
  assert.match(M.movedWords({ dx: 0, dy: 0, dz: 50 }), /sections \(the 50 section limit\)$/);
  assert.equal(M.heldWords([{ axis: 'X', id: 1 }], 1), 'Held at the limit of a manual move: 500 µm in X');
  assert.equal(M.heldWords([{ axis: 'X', id: 1 }, { axis: 'Y', id: 1 }, { axis: 'Z', id: 7 }], 1),
    'Held at the limit of a manual move: 500 µm in X and Y, 50 sections in Z (reached by annotation 7)');
});

test('a drag is held at the limits by its member nearest them, axis by axis', () => {
  const store = M.setMoves({}, 'neighbor.1', [[1, { dx: M.MAX_MOVE_UM - 1, dy: 0, dz: M.MAX_MOVE_SECTIONS - 1 }], [2, { dx: -3 }]], 1);
  const r = M.dragSet(store, 'neighbor.1', [1, 2], [5, -4, 0.09 * 10], 0.09);
  assert.deepEqual(r.moved, [1, -4, 1], 'X held by 1, Y free, Z held to one section');
  assert.deepEqual(r.held, [{ axis: 'X', id: 1 }, { axis: 'Z', id: 1 }], 'which axes, and who reached them');
  assert.equal(M.movesOf(r.store, 'neighbor.1')['1'].dx, M.MAX_MOVE_UM);
  assert.equal(M.movesOf(r.store, 'neighbor.1')['2'].dx, -2);
  // A bad delta or thickness moves nothing, rather than NaN.
  assert.deepEqual(M.dragSet(store, 'neighbor.1', [2], [NaN, undefined, 0.5], 0).moved, [0, 0, 7], 'thickness 0: the 70 nm default');
  assert.deepEqual(M.dragSet(store, 'neighbor.1', [1], null, 0.09).moved, [0, 0, 0]);
});

test('the screen\'s tilt from the sections: 0 square to them either way, 90 edge-on', () => {
  close(M.tiltFromSections({ out: [0, 0, 1] }), 0);
  close(M.tiltFromSections({ out: [0, 0, -1] }), 0);
  close(M.tiltFromSections({ out: [0, 1, 0] }), 90);
  close(M.tiltFromSections({ out: [0, Math.sin(Math.PI / 12), Math.cos(Math.PI / 12)] }), 15, 1e-9);
  assert.equal(M.tiltFromSections(null), null);
  assert.equal(M.tiltFromSections({ out: [0, 0, 0] }), null);
});

test('the rings and outlines follow the moves kept, a Z move to its new section; the rest untouched', () => {
  const nodes = [
    { id: 1, xyz_um: [1, 2, 7], z_section: 100, radius_um: 0.5 },
    { id: 2, xyz_um: [3, 4, 7], z_section: 100, radius_um: 0.5 },
  ];
  const outlines = [
    { location_id: 9, outline_um: [[0, 0], [1, 0], [1, 1]], cutouts_um: [[[0.2, 0.2], [0.4, 0.2], [0.4, 0.4]]], z_um: 7, z_section: 100 },
    { location_id: 8, outline_um: [[5, 5], [6, 5], [6, 6]], cutouts_um: [], z_um: 7, z_section: 100 },
  ];
  const same = M.nudgedDiscs(nodes, outlines, new Map(), 0.07);
  assert.equal(same.nodes, nodes, 'nothing kept: the same arrays');
  assert.equal(same.outlines, outlines);
  const deltas = new Map([[2, [0.5, -1, 0.14]], [9, [1, 1, 0]]]);
  const moved = M.nudgedDiscs(nodes, outlines, deltas, 0.07);
  assert.equal(moved.nodes[0], nodes[0], 'an annotation not moved is the same object');
  assert.deepEqual(moved.nodes[1].xyz_um, [3.5, 3, 7.14]);
  assert.equal(moved.nodes[1].z_section, 102, 'two sections of 0.07 um');
  assert.deepEqual(nodes[1].xyz_um, [3, 4, 7], 'the original left as it was');
  assert.deepEqual(moved.outlines[0].outline_um, [[1, 1], [2, 1], [2, 2]]);
  assert.deepEqual(moved.outlines[0].cutouts_um, [[[1.2, 1.2], [1.4, 1.2], [1.4, 1.4]]]);
  assert.equal(moved.outlines[0].z_section, 100);
  assert.equal(moved.outlines[1], outlines[1]);
});

test('nudgedWire carries the annotation wireframe with the moves: a ring whole, a line point by its owners', () => {
  const t = 0.07;
  // Two annotations on section 10 (one moved 5 um in X), one on section 11 not moved.
  const nodes = [
    { id: 1, xyz_um: [0, 0, 10 * t], radius_um: 1, z_section: 10 },
    { id: 2, xyz_um: [20, 0, 10 * t], radius_um: 1, z_section: 10 },
    { id: 3, xyz_um: [0, 0, 11 * t], radius_um: 1, z_section: 11 },
  ];
  const ring = (cx, z) => [z, cx + 1, 0, cx, 1, cx - 1, 0, cx, -1, cx + 1, 0];
  const wire = {
    rings: [ring(0, 10 * t), ring(20, 10 * t), ring(0, 11 * t)],
    lines: [[0, 0, 10 * t, 0, 0, 10.5 * t, 0, 0, 11 * t]],
    ties: [20, 0.5, 10 * t, 20, -0.5, 10 * t],
  };
  assert.equal(M.nudgedWire(wire, nodes, new Map(), t), wire);
  assert.equal(M.nudgedWire(wire, nodes, new Map([[2, [3, 0, 0]]]), 0), wire);
  const moved = M.nudgedWire(wire, nodes, new Map([[1, [5, 2, 0]]]), t);
  assert.notEqual(moved, wire);
  assert.deepEqual(moved.rings[0], ring(0, 10 * t).map((v, i) => (i === 0 ? v : i % 2 ? v + 5 : v + 2)));
  assert.equal(moved.rings[1], wire.rings[1]);     // another annotation's ring, untouched
  assert.equal(moved.rings[2], wire.rings[2]);     // the next section's, not moved
  const line = moved.lines[0];
  close(line[0], 5); close(line[1], 2);            // on section 10: all the way
  close(line[3], 2.5); close(line[4], 1);          // half way to section 11: half
  close(line[6], 0); close(line[7], 0);            // on section 11: not at all
  assert.equal(moved.ties, wire.ties);             // annotation 2's tie stays
  assert.deepEqual(wire.rings[0], ring(0, 10 * t)); // the original left as it was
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
