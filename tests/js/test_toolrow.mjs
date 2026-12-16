// Toolbars that stay one row (static/js/toolrow.js, 2.90.0; the layout audit's R5): which
// items fold into the ⋯ menu at a width, in what order, and what never folds.  The rows
// themselves, moving their items into the menu and back, are tools/check_app.py's.
//
//     node tests/js/test_toolrow.mjs
//
// tests/unit/test_js.py runs it with the other suites.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const { foldOrderOf, itemsToFold, pressKeepsMenu } = await import(pathToFileURL(path.join(jsDir, 'toolrow.js')).href);

// The 3D render's toolbar as measured at 1190 x 620 (px): Display & context, Render options
// with ⧉ and the technique, the divider, Axes, View cube, Pivot, Orthographic, Undo, Redo,
// Reset view, the seven viewpoints, Snapshot, Video…; and the ranks index.html gives them.
const WIDTHS = [128, 268, 1, 52, 82, 55, 104, 52, 50, 83, 260, 78, 63];
const RANKS = [null, null, null, 4, 5, 7, 3, 9, 8, 10, 1, 6, 2];
const GAP = 10;
const MORE = 34;
const span = (shown) => shown.reduce((sum, i) => sum + WIDTHS[i], 0) + GAP * (shown.length - 1);
const ALL = span(WIDTHS.map((_, i) => i));
const fold = (available, widths = WIDTHS) => [...itemsToFold({ widths, ranks: RANKS, available, more: MORE, gap: GAP })]
  .sort((a, b) => a - b);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test('a press on a select\'s in-page list leaves the ⋯ menu open; any other press outside does not', () => {
  const at = (inList) => ({ closest: (sel) => (sel === '.sel-pop' && inList ? {} : null) });
  assert.equal(pressKeepsMenu(at(true)), true);
  assert.equal(pressKeepsMenu(at(false)), false);
  assert.equal(pressKeepsMenu(null), false);
  assert.equal(pressKeepsMenu({}), false);       // a text node or the document: no closest
});

test('the order: lowest rank first, the items without one never', () => {
  assert.deepEqual(foldOrderOf(RANKS), [10, 12, 6, 3, 4, 11, 5, 8, 7, 9]);
});

test('equal ranks fold from the row\'s end back', () => {
  assert.deepEqual(foldOrderOf([4, null, 4, 1]), [3, 2, 0]);
  assert.deepEqual(foldOrderOf(['x', null, 2].map((r) => (typeof r === 'number' ? r : null))), [2]);
});

test('everything fits: nothing folds and no ⋯ is needed', () => {
  assert.deepEqual(fold(ALL), []);
  assert.deepEqual(fold(ALL + 500), []);
});

test('a pixel short: the viewpoints fold first, and the ⋯ has room', () => {
  assert.deepEqual(fold(ALL - 1), [10]);
});

test('folding stops as soon as what is left fits beside the ⋯', () => {
  for (let available = 500; available <= ALL; available += 7) {
    const folded = new Set(fold(available));
    const shown = WIDTHS.map((_, i) => i).filter((i) => !folded.has(i));
    const foldable = shown.filter((i) => RANKS[i] != null);
    if (!folded.size) { assert.ok(span(shown) <= available); continue; }
    // What is shown fits with the ⋯ unless only the items that never fold are left.
    if (foldable.length) assert.ok(span(shown) + GAP + MORE <= available, `at ${available}`);
    // And no item folded that could have stayed: putting back the last one folded overflows.
    const order = foldOrderOf(RANKS).filter((i) => folded.has(i));
    const last = order[order.length - 1];
    const back = [...shown, last].sort((a, b) => a - b);
    const more = order.length > 1 ? GAP + MORE : 0;
    assert.ok(span(back) + more > available, `at ${available}, ${last} could have stayed`);
  }
});

test('the 1190 px row with the cell list open (about 860 px): the least used go, Reset view stays', () => {
  const folded = fold(860);
  assert.ok(folded.includes(10) && folded.includes(12), 'viewpoints and Video… fold');
  for (const i of [0, 1, 2, 9]) assert.ok(!folded.includes(i), `${i} stays`);
});

test('a row too narrow for anything: every foldable item goes, the rest stays', () => {
  assert.deepEqual(fold(100), [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test('an item not shown (0 px) is neither counted nor folded', () => {
  const widths = [...WIDTHS];
  widths[0] = 0;   // hidden by its page
  widths[1] = 0;
  const shown = WIDTHS.map((_, i) => i).filter((i) => i > 1);
  assert.deepEqual(fold(span(shown), widths), []);
  assert.ok(!fold(300, widths).includes(0));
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
