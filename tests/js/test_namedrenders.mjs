// Renders kept for one cell under names (static/js/namedrenders.js, 2.114.0): the
// store per volume and ID, saving, replacing, renaming and deleting, and the Render
// dropdown's choices.
//
//     node tests/js/test_namedrenders.mjs
//
// Dependency free, no DOM.  tests/unit/test_js.py runs it with the other suites.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(here, '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const nr = await load('namedrenders.js');
const { DEFAULT_RENDER, normalizeRender } = await load('renderoptions.js');

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

/** A localStorage stand-in; `broken` throws on writes as a private window's does. */
function store({ broken = false } = {}) {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { if (broken) throw new Error('QuotaExceededError'); data.set(k, String(v)); },
    data,
  };
}

const voxel = (size) => normalizeRender({ ...DEFAULT_RENDER, method: 'cylinder', pathway: 'voxel2', voxel2_um: size });
const poisson = normalizeRender({ ...DEFAULT_RENDER, method: 'poisson', pathway: 'original' });

test('a named render is kept per volume and ID, in the order saved', () => {
  const s = store();
  assert.deepEqual(nr.namedRenders(s, 'RPC1', 262), []);
  assert.deepEqual(nr.saveNamed(s, 'RPC1', 262, 'fine soma', voxel(0.1), { now: 0 }), { ok: true, replaced: false });
  assert.deepEqual(nr.saveNamed(s, 'RPC1', 262, '  export ', poisson), { ok: true, replaced: false });
  const list = nr.namedRenders(s, 'RPC1', 262);
  assert.deepEqual(list.map((e) => e.name), ['fine soma', 'export']);
  assert.equal(list[0].options.voxel2_um, 0.1);
  assert.equal(list[0].saved, '1970-01-01T00:00:00.000Z');
  assert.equal(list[1].options.method, 'poisson');
  // An ID is numbered per volume (CLAUDE.md rule 11).
  assert.deepEqual(nr.namedRenders(s, 'NeitzInferiorMonkey', 262), []);
});

test('a name is trimmed, its spaces made one, cut to its length, and needed', () => {
  assert.equal(nr.cleanName('  fine   soma\n'), 'fine soma');
  assert.equal(nr.cleanName('x'.repeat(200)).length, nr.MAX_NAME);
  assert.equal(nr.cleanName(null), '');
  const s = store();
  assert.deepEqual(nr.saveNamed(s, 'RPC1', 262, '   ', poisson), { ok: false, why: 'name' });
  assert.equal(s.data.size, 0, 'nothing written');
});

test('saving under a name already kept replaces it in place, case ignored', () => {
  const s = store();
  nr.saveNamed(s, 'RPC1', 262, 'fine soma', voxel(0.1));
  nr.saveNamed(s, 'RPC1', 262, 'export', poisson);
  assert.deepEqual(nr.saveNamed(s, 'RPC1', 262, 'Fine Soma', voxel(0.05)), { ok: true, replaced: true });
  const list = nr.namedRenders(s, 'RPC1', 262);
  assert.deepEqual(list.map((e) => e.name), ['Fine Soma', 'export']);
  assert.equal(list[0].options.voxel2_um, 0.05);
});

test('a cell keeps so many renders, and a browser that will not keep them says so', () => {
  const s = store();
  for (let i = 0; i < nr.MAX_PER_CELL; i += 1) assert.ok(nr.saveNamed(s, 'RPC1', 262, `r${i}`, poisson).ok);
  assert.deepEqual(nr.saveNamed(s, 'RPC1', 262, 'one more', poisson), { ok: false, why: 'full' });
  assert.ok(nr.saveNamed(s, 'RPC1', 262, 'r3', voxel(0.2)).ok, 'replacing one is not one more');
  assert.ok(nr.saveNamed(s, 'RPC1', 263, 'another cell', poisson).ok, 'the count is per cell');
  assert.deepEqual(nr.saveNamed(store({ broken: true }), 'RPC1', 262, 'x', poisson), { ok: false, why: 'storage' });
  assert.deepEqual(nr.namedRenders(null, 'RPC1', 262), [], 'no storage reads as none');
});

test('rename keeps its place and refuses a name another render has', () => {
  const s = store();
  nr.saveNamed(s, 'RPC1', 262, 'fine soma', voxel(0.1));
  nr.saveNamed(s, 'RPC1', 262, 'export', poisson);
  assert.deepEqual(nr.renameNamed(s, 'RPC1', 262, 'fine soma', 'EXPORT'), { ok: false, why: 'taken' });
  assert.deepEqual(nr.renameNamed(s, 'RPC1', 262, 'gone', 'x'), { ok: false, why: 'missing' });
  assert.deepEqual(nr.renameNamed(s, 'RPC1', 262, 'fine soma', ' '), { ok: false, why: 'name' });
  assert.deepEqual(nr.renameNamed(s, 'RPC1', 262, 'FINE SOMA', 'soma 0.1'), { ok: true });
  assert.deepEqual(nr.renameNamed(s, 'RPC1', 262, 'export', 'Export'), { ok: true }, 'its own name in other case');
  assert.deepEqual(nr.namedRenders(s, 'RPC1', 262).map((e) => e.name), ['soma 0.1', 'Export']);
});

test('delete forgets one render, and the cell once it has none', () => {
  const s = store();
  nr.saveNamed(s, 'RPC1', 262, 'fine soma', voxel(0.1));
  nr.saveNamed(s, 'RPC1', 262, 'export', poisson);
  assert.equal(nr.deleteNamed(s, 'RPC1', 262, 'nothing'), false);
  assert.equal(nr.deleteNamed(s, 'RPC1', 262, 'Fine soma'), true);
  assert.deepEqual(nr.namedRenders(s, 'RPC1', 262).map((e) => e.name), ['export']);
  assert.equal(nr.deleteNamed(s, 'RPC1', 262, 'export'), true);
  assert.deepEqual(JSON.parse(s.data.get(nr.NAMED_KEY)), {});
});

test('a damaged store, or an entry that is not one, reads as nothing', () => {
  const s = store();
  s.setItem(nr.NAMED_KEY, '{not json');
  assert.deepEqual(nr.namedRenders(s, 'RPC1', 262), []);
  s.setItem(nr.NAMED_KEY, JSON.stringify({ 'RPC1:262': [null, { name: '' }, { name: 'ok', options: { method: 'poisson' } }, { name: 'x' }] }));
  assert.deepEqual(nr.namedRenders(s, 'RPC1', 262).map((e) => e.name), ['ok']);
  assert.equal(nr.namedRenders(s, 'RPC1', 262)[0].options.method, 'poisson');
});

test('the choices: default, the remembered one when it differs, the named ones, and which is drawn', () => {
  const base = voxel(0);                        // automatic detail
  const named = [{ name: 'fine soma', options: voxel(0.1), saved: '2026-12-16T07:00:00.000Z' },
    { name: 'export', options: poisson, saved: null }];
  let r = nr.renderChoices({ render: voxel(0.1), base, remembered: poisson, named, defaultTitle: 'startup' });
  assert.deepEqual(r.choices.map((c) => c.id), ['default', 'remembered', 'named:0', 'named:1']);
  assert.deepEqual(r.choices.map((c) => c.group), ['cell', 'cell', 'named', 'named']);
  assert.equal(r.choices[0].title, 'startup');
  assert.equal(r.choices[2].title, 'Saved 2026-12-16');
  assert.equal(r.now, 'named:0');
  assert.equal(r.unsaved, null);
  // The first that matches: the remembered render before a named one with the same options.
  r = nr.renderChoices({ render: poisson, base, remembered: poisson, named });
  assert.equal(r.now, 'remembered');
  // A remembered render that is the default is not offered twice.
  r = nr.renderChoices({ render: base, base, remembered: voxel(0), named: [] });
  assert.deepEqual(r.choices.map((c) => c.id), ['default']);
  assert.equal(r.now, 'default');
  // Drawn with none of them: unsaved, saying what differs from the default.
  r = nr.renderChoices({ render: voxel(0.2), base, named });
  assert.equal(r.now, null);
  assert.ok(r.unsaved.length > 0);
});

test('a render matches on what it draws, not on options its technique does not use', () => {
  // Fit α is Screened Poisson's: a Voxel remesh with another Fit α draws the same surface.
  const a = voxel(0.1);
  const b = normalizeRender({ ...a, poisson_weight: 16 });
  assert.ok(nr.drawnWith(a, b));
  assert.ok(!nr.drawnWith(a, voxel(0.2)));
});

test('Render compare offers a layer the remembered and named renders, not the default', () => {
  const base = voxel(0);
  const named = [{ name: 'fine soma', options: voxel(0.1), saved: '2026-12-16T07:00:00.000Z' },
    { name: 'export', options: poisson, saved: null }];
  const { choices } = nr.renderChoices({ render: base, base, remembered: voxel(0.3), named });
  const saved = nr.savedForLayer(choices);
  assert.deepEqual(saved.map((s) => s.id), ['remembered', 'named:fine soma', 'named:export']);
  assert.deepEqual(saved.map((s) => s.label), ['Remembered', 'fine soma', 'export']);
  assert.equal(saved[1].title, 'Saved 2026-12-16');
  assert.equal(saved[2].options.method, 'poisson');
  // No remembered render that differs, nothing named: nothing to offer.
  assert.deepEqual(nr.savedForLayer(nr.renderChoices({ render: base, base, named: [] }).choices), []);
  assert.deepEqual(nr.savedForLayer(null), []);
});

test('a layer is named after the first saved render it draws the same as', () => {
  const saved = [{ id: 'named:a', label: 'a', options: voxel(0.1) }, { id: 'named:b', label: 'b', options: poisson }];
  // A pane's options carry its view fields too; they do not count.
  assert.equal(nr.savedMatch(saved, { ...voxel(0.1), flat_shading: true })?.id, 'named:a');
  assert.equal(nr.savedMatch(saved, normalizeRender({ ...poisson, voxel_smooth_um: 1.5 }))?.id, 'named:b');
  assert.equal(nr.savedMatch(saved, voxel(0.2)), null);
  assert.equal(nr.savedMatch([], voxel(0.1)), null);
  assert.equal(nr.savedMatch(saved, null), null);
});

test('a render needs MeshLab under Screened Poisson or a MeshLab Finish', () => {
  assert.equal(nr.renderRequires(poisson), 'meshlab');
  assert.equal(nr.renderRequires(normalizeRender({ ...voxel(0.1), meshlab: 'qem' })), 'meshlab');
  assert.equal(nr.renderRequires(voxel(0.1)), null);
  assert.equal(nr.renderRequires(null), null);
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n     ${error.message.split('\n').join('\n     ')}`);
  }
}
console.log(`${cases.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
