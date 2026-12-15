// A volume's placement in the world frame (static/js/placement.js, 2.89.0): the same matrix
// as the server's (tests/fixtures/placement_cases.json, written by tests/unit/test_placement.py),
// the order of the turns and the scale, the anchor, a mirror, what is kept per person and per
// volume, and a session saved before 2.89.0.  Run it with
//
//     node tests/js/test_placement.mjs
//
// One line per case; exits non-zero if any failed.  Dependency free.
// tests/unit/test_js.py runs it with the other suites.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jsDir = process.env.SBFSEM_JS_DIR || path.join(here, '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const P = await import(pathToFileURL(path.join(jsDir, 'placement.js')).href);
const CASES = JSON.parse(fs.readFileSync(path.join(here, '..', 'fixtures', 'placement_cases.json'), 'utf8'));

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

class MemoryStorage {
  constructor() { this.items = new Map(); }
  getItem(k) { return this.items.has(k) ? this.items.get(k) : null; }
  setItem(k, v) { this.items.set(k, String(v)); }
}

const close = (a, b, tol, what) => {
  assert.equal(a.length, b.length, what);
  a.forEach((v, i) => {
    if (Array.isArray(v)) close(v, b[i], tol, `${what}[${i}]`);
    else assert.ok(Math.abs(v - b[i]) <= tol, `${what}[${i}]: ${v} vs ${b[i]}`);
  });
};

for (const c of CASES) {
  test(`the server's case "${c.name}": the same matrix, points and flags`, () => {
    const p = P.normalizePlacement(c.placement);
    assert.ok(p, c.name);
    close(P.placementMatrix(p), c.matrix, 1e-12, 'matrix');
    close(c.points.map((pt) => P.applyPlacement(p, pt)), c.world, 1e-9, 'world');
    close(c.world.map((pt) => P.invertPlacement(p, pt)), c.points, 1e-9, 'back');
    assert.equal(P.determinant(p), c.determinant);
    assert.equal(P.isIdentity(p), c.identity);
    assert.equal(P.isScaled(p), c.scaled);
  });
}

test('the turns are about x, then y, then z, and the scale comes before them', () => {
  const p = P.normalizePlacement({ r: [90, 0, 90] });
  close(P.applyPlacement(p, [1, 0, 0]), [0, 1, 0], 1e-12, 'x then z');
  const deep = P.normalizePlacement({ s: [1, 1, 3], r: [90, 0, 0] });
  close(P.applyPlacement(deep, [0, 0, 1]), [0, -3, 0], 1e-12, 'scale first');
});

test('the anchor stays put, and composeParts makes the same matrix three.js would', () => {
  const p = P.normalizePlacement({ anchor: [10, 20, 30], r: [0, 0, 90], s: [2, 2, 2], t: [1, 2, 3] });
  close(P.applyPlacement(p, [10, 20, 30]), [11, 22, 33], 1e-12, 'anchor');
  const { position, rotation, scale } = P.composeParts(p);
  // T · R · S applied to a point, by hand.
  const pt = [11, 20, 30];
  const rs = rotation.map((row) => row.map((v, j) => v * scale[j]));
  const out = [0, 1, 2].map((i) => rs[i][0] * pt[0] + rs[i][1] * pt[1] + rs[i][2] * pt[2] + position[i]);
  close(out, P.applyPlacement(p, pt), 1e-12, 'composed');
  // A manual move drawn ahead of its Apply is in the volume's frame: turned and scaled with it.
  const nudged = P.composeParts(p, [1, 0, 0]).position;
  close(nudged, [position[0], position[1] + 2, position[2]], 1e-12, 'nudge');
});

test('a mirror has a negative determinant; two mirrors do not', () => {
  assert.equal(P.determinant(P.normalizePlacement({ s: [1, 1, -1] })), -1);
  assert.equal(P.determinant(P.normalizePlacement({ s: [-1, 1, -1] })), 1);
  assert.match(P.placementText(P.normalizePlacement({ s: [1, 1, -1] })), /mirrored/);
});

test('an offset of before 2.89.0 is a translation, and the identity is the default', () => {
  assert.ok(P.isIdentity(P.IDENTITY) && P.isTranslation(P.IDENTITY));
  const offset = P.withTranslation(P.IDENTITY, [5, -0, 2]);
  assert.ok(P.isTranslation(offset) && !P.isIdentity(offset));
  assert.ok(Object.is(offset.t[1], 0));
  assert.deepEqual(P.placementMatrix(offset), [[1, 0, 0, 5], [0, 1, 0, 0], [0, 0, 1, 2], [0, 0, 0, 1]]);
  assert.equal(P.keptPlacement(P.IDENTITY), null);
  assert.ok(P.isIdentity(P.normalizePlacement({ anchor: [3, 3, 3], note: 'x' })));
});

test('a placement that cannot be used says why', () => {
  for (const [raw, said] of [
    [{ t: [1, 2] }, /Move takes three numbers/],
    [{ r: [0, 0, 'x'] }, /Turn takes three finite/],
    [{ s: [0, 1, 1] }, /scale must be between/],
    [{ r: [400, 0, 0] }, /within ±360/],
    [{ t: [2e6, 0, 0] }, /within ±1,000,000 µm/],
    [{ method: 'landmarks' }, /method takes typed/],
    [[1, 2, 3], /an object/],
  ]) {
    const { placement, problems } = P.readPlacement(raw);
    assert.equal(placement, null, JSON.stringify(raw));
    assert.match(problems.join('; '), said);
  }
});

test('translationOnto puts a soma on a soma with the turn and scale kept', () => {
  const p = P.normalizePlacement({ r: [0, 0, 90], s: [2, 2, 2], anchor: [1, 1, 1] });
  const t = P.translationOnto(p, [3, 1, 1], [100, 50, 0]);
  close(P.applyPlacement({ ...p, t }, [3, 1, 1]), [100, 50, 0], 1e-12, 'onto');
});

test('the scaled chip and the scale bar name each volume\'s native µm', () => {
  assert.equal(P.scaledChipText([{ name: 'RC1', placement: P.IDENTITY }]), '');
  const tall = P.normalizePlacement({ s: [1, 1, 1.4] });
  assert.equal(P.scaledChipText([{ name: 'RC1', placement: tall }]), 'scaled ×(1, 1, 1.4)');
  assert.equal(P.scaledChipText([{ name: 'RC1', placement: P.IDENTITY }, { name: 'Inferior', placement: tall }]),
    'scaled: Inferior ×(1, 1, 1.4)');
  // A bar across the screen along x: 10 world µm of a volume scaled ×2 in x is 5 of its own.
  const wide = P.normalizePlacement({ s: [2, 1, 1] });
  assert.equal(P.nativeLength(wide, 10, [1, 0, 0]), 5);
  assert.equal(P.nativeLength(wide, 10, [0, 1, 0]), 10);
  // Turned 90° about z, the volume's x runs up the screen: a bar along the screen's x is its y.
  const turned = P.normalizePlacement({ s: [2, 1, 1], r: [0, 0, 90] });
  assert.ok(Math.abs(P.nativeLength(turned, 10, [1, 0, 0]) - 10) < 1e-9);
  assert.equal(P.nativeLength(P.IDENTITY, 10, [1, 0, 0]), 10);
});

test('a person\'s own placement counts only on a volume they may place (2.92.0)', () => {
  const own = { t: [100, 0, 0], s: [1, 1, 1], r: [0, 0, 0], anchor: [0, 0, 0], matrix: [] };
  const volumes = [{ name: 'RC1', may_place: false, placement: own },
    { name: 'RC2', may_place: false, placement: null }, { name: 'i', placement: null }];
  const mine = P.rememberChoice(P.rememberChoice({}, 'RC1', { t: [5, 0, 0] }), 'RC2', { s: [1, 1, 2] });
  assert.equal(P.mayPlace(volumes, 'RC1'), false);
  // Without it, the volume's own placement for everyone, else its own frame.
  assert.equal(P.effectivePlacement(volumes, mine, 'RC1').from, 'volume');
  assert.deepEqual(P.effectivePlacement(volumes, mine, 'RC1').placement.t, [100, 0, 0]);
  assert.equal(P.effectivePlacement(volumes, mine, 'RC2').from, 'identity');
  // A volume listed without the field, or not listed, may not be placed either.
  assert.equal(P.mayPlace(volumes, 'i'), false);
  assert.equal(P.mayPlace(volumes, 'nowhere'), false);
  assert.equal(P.mayPlace(null, 'RC1'), false);
  // With it, the person's own again.
  const granted = volumes.map((v) => ({ ...v, may_place: true }));
  assert.equal(P.effectivePlacement(granted, mine, 'RC1').from, 'mine');
  assert.deepEqual(P.effectivePlacement(granted, mine, 'RC2').placement.s, [1, 1, 2]);
});

test('mine over the volume\'s own over the identity, kept in this browser', () => {
  const volumes = [{ name: 'RC1', may_place: true, placement: { t: [100, 0, 0], s: [1, 1, 1], r: [0, 0, 0], anchor: [0, 0, 0], matrix: [] } },
    { name: 'RC2', may_place: true, placement: null }];
  assert.equal(P.effectivePlacement(volumes, {}, 'RC1').from, 'volume');
  assert.deepEqual(P.effectivePlacement(volumes, {}, 'RC1').placement.t, [100, 0, 0]);
  assert.equal(P.effectivePlacement(volumes, {}, 'RC2').from, 'identity');
  let mine = P.rememberChoice({}, 'RC1', P.IDENTITY);
  // The identity set by hand is a choice: it stands over the volume's own.
  assert.equal(P.effectivePlacement(volumes, mine, 'RC1').from, 'mine');
  assert.ok(P.isIdentity(P.effectivePlacement(volumes, mine, 'RC1').placement));
  mine = P.rememberChoice(mine, 'RC1', null);
  assert.equal(P.effectivePlacement(volumes, mine, 'RC1').from, 'volume');
  const storage = new MemoryStorage();
  assert.ok(P.writeChoices(storage, P.rememberChoice({}, 'RC2', { s: [1, 1, 2] })));
  assert.deepEqual(P.readChoices(storage).RC2.s, [1, 1, 2]);
  storage.setItem(P.STORE_KEY, '{"RC2": {"s": [0, 0, 0]}, "RC1": "x"}');
  assert.deepEqual(P.readChoices(storage), {});
  storage.setItem(P.STORE_KEY, 'not json');
  assert.deepEqual(P.readChoices(storage), {});
});

test('a saved scene gives its placements back, and an older one its offsets', () => {
  const now = P.savedPlacements({ volume_placements: { RC1: { r: [0, 0, 30] } }, volume_offsets: { RC1: [1, 2, 3] } });
  assert.deepEqual(now.RC1.r, [0, 0, 30]);
  const old = P.savedPlacements({ volume_offsets: { RC2: [10, 0, -5], bad: [1, 'x'] } });
  assert.deepEqual(Object.keys(old), ['RC2']);
  assert.deepEqual(old.RC2.t, [10, 0, -5]);
  assert.deepEqual(P.savedPlacements(null), {});
});

test('two placements that draw the same are the same', () => {
  assert.ok(P.samePlacement(null, P.IDENTITY));
  assert.ok(P.samePlacement(P.normalizePlacement({ t: [1, 0, 0], note: 'a' }), P.normalizePlacement({ t: [1, 0, 0] })));
  assert.ok(!P.samePlacement(P.normalizePlacement({ t: [1, 0, 0] }), P.IDENTITY));
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n     ${error.message}`);
  }
}
console.log(`${cases.length - failed} of ${cases.length} passed`);
process.exit(failed ? 1 : 0);
