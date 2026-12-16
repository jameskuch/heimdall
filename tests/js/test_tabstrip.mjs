// The tab row on one line (static/js/tabstrip.js, 2.85.0): which tabs fold into the »
// menu at a given width.  Settings goes first, then the work tabs from the last one
// back; the 3D render's tab and the tab being shown never fold.  The row in a
// page (its widths, the menu) is tools/check_app.py's.
//
//     node tests/js/test_tabstrip.mjs
//
// tests/unit/test_js.py runs it with the other suites.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const { tabsToFold, foldOrder } = await import(pathToFileURL(path.join(jsDir, 'tabstrip.js')).href);

// The row's units at 14 px system-ui, measured on the Mac (2026-12-15): the pair 3D render |
// GraphApp (the 3D render's tab alone since 2.154.0; the rule is the same), Render compare,
// Network, Connectivity, Stratification, Annotations, Analyses, Settings.
const WIDTHS = [182, 133, 80, 107, 109, 106, 87, 82];
const KEPT = 0;
const SETTINGS = 7;
const MORE = 31;
const GAP = 2;
const order = foldOrder(WIDTHS.length, { end: SETTINGS, never: [KEPT] });
const fold = (available, active = KEPT) => [...tabsToFold({
  widths: WIDTHS, order, available, more: MORE, gap: GAP, keep: new Set([active, KEPT]),
})].sort((a, b) => a - b);
const all = WIDTHS.reduce((a, b) => a + b, 0) + GAP * (WIDTHS.length - 1);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test('the fold order: Settings, then the work tabs from the last back, never the 3D render', () => {
  assert.deepEqual(order, [7, 6, 5, 4, 3, 2, 1]);
  assert.deepEqual(foldOrder(3), [2, 1, 0]);
});

test('everything fits: nothing folds and no » is needed', () => {
  assert.deepEqual(fold(all), []);
  assert.deepEqual(fold(all + 400), []);
});

test('a pixel short: Settings folds, and the » has room', () => {
  assert.deepEqual(fold(all - 1), [SETTINGS]);
});

test('the VM at 1190 px with the list open (864 px of row): Settings alone folds', () => {
  // Without Settings: 804 px of tabs, six gaps, a gap and the » = 849 px, which fits; as
  // the page showed at 1190 x 620.
  assert.deepEqual(fold(864), [SETTINGS]);
  assert.deepEqual(fold(848), [6, 7]);
});

test('the tab shown never folds: with Settings shown, Analyses folds in its place', () => {
  assert.deepEqual(fold(864, SETTINGS), [6]);
  assert.deepEqual(fold(760, SETTINGS), [5, 6]);
});

test('a very narrow row folds every tab but the 3D render and the one shown, and stops there', () => {
  assert.deepEqual(fold(100), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(fold(100, 3), [1, 2, 4, 5, 6, 7]);
});

test('what is left always fits with the », when it can', () => {
  for (let available = 300; available <= all; available += 7) {
    const folded = new Set(fold(available));
    const shown = WIDTHS.filter((_, i) => !folded.has(i));
    const span = shown.reduce((a, b) => a + b, 0) + GAP * (shown.length - 1) + (folded.size ? GAP + MORE : 0);
    assert.ok(span <= available, `${available}: ${span}`);
  }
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
