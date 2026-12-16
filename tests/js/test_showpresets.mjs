// Show presets (static/js/showpresets.js, 2.126.0): keys 1 to 5, what each shows of a
// cell's surface, annotations and skeleton, and which one the cells show.
//
//     node tests/js/test_showpresets.mjs
//
// Dependency free, no DOM.  tests/unit/test_js.py runs it with the other suites.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(here, '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const sp = await import(pathToFileURL(path.join(jsDir, 'showpresets.js')).href);
const { DEFAULT_DISPLAY } = await import(pathToFileURL(path.join(jsDir, 'state.js')).href).catch(() => ({}));

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test('keys 1 to 5 go from the skeleton alone up to all three and back to the surface', () => {
  const shown = sp.SHOW_PRESETS.map((p) => [p.key, p.showSurface, p.showDiscs, p.showSkeleton]);
  assert.deepEqual(shown, [
    ['1', false, false, true],
    ['2', false, true, true],
    ['3', true, true, true],
    ['4', true, true, false],
    ['5', true, false, false],
  ]);
  assert.equal(new Set(sp.SHOW_PRESETS.map((p) => p.label)).size, 5);
});

test('a key with a modifier, another key or nothing names no preset', () => {
  assert.equal(sp.presetForKey({ key: '2' }).label, 'Skeleton and annotations');
  for (const e of [{ key: '2', metaKey: true }, { key: '2', ctrlKey: true }, { key: '2', altKey: true },
    { key: '6' }, { key: '0' }, { key: '@' }, { key: 'Digit1' }, null]) {
    assert.equal(sp.presetForKey(e), null, JSON.stringify(e));
  }
});

test('a preset sets the three layers and nothing else', () => {
  assert.deepEqual(sp.presetChanges(sp.SHOW_PRESETS[0]),
    { showSurface: false, showDiscs: false, showSkeleton: true });
  assert.deepEqual(sp.PRESET_LAYERS, ['showSurface', 'showDiscs', 'showSkeleton']);
});

test('the preset shown is the one every cell shows, else none', () => {
  const [one, two, , four, five] = sp.SHOW_PRESETS;
  const d = (s, a, k) => ({ showSurface: s, showDiscs: a, showSkeleton: k, showSynapses: true });
  assert.equal(sp.presetShown([d(false, false, true), d(false, false, true)]), one);
  assert.equal(sp.presetShown([d(false, true, true)]), two);
  assert.equal(sp.presetShown([d(true, true, false), d(true, false, false)]), null, 'cells differ');
  assert.equal(sp.presetShown([]), null);
  assert.equal(sp.presetShown([d(false, false, false)]), null, 'nothing of the three: no preset');
  // A missing key reads as the display's default: the surface on, the rest off.
  assert.equal(sp.presetShown([{}]), five);
  if (DEFAULT_DISPLAY) {
    assert.equal(sp.presetShown([DEFAULT_DISPLAY]), five, 'state.js agrees');
  }
  assert.equal(sp.presetShown([{ showDiscs: true }]), four);
});

test('the status line names the preset, the count and the Undo', () => {
  assert.equal(sp.presetStatus(sp.SHOW_PRESETS[0], 1), '1 · Skeleton, on 1 cell (Undo: ⌘Z)');
  assert.equal(sp.presetStatus(sp.SHOW_PRESETS[3], 4), '4 · Surface and annotations, on 4 cells (Undo: ⌘Z)');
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
