// The Save on server and Open on server windows' list (static/js/filebrowser.js, 2.98.0): the
// folder bar, the sort and its ties, what is kept on this computer, and the names the server
// takes.  Run it with
//
//     node tests/js/test_filebrowser.mjs
//
// It prints one line per case and exits non-zero if any failed.  tests/unit/test_js.py runs it.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(here, '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const fb = await import(pathToFileURL(path.join(jsDir, 'filebrowser.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

class MemoryStorage {
  constructor() { this.items = new Map(); }
  getItem(k) { return this.items.has(k) ? this.items.get(k) : null; }
  setItem(k, v) { this.items.set(k, String(v)); }
}

test('paths: joined, their parent, and the bar from the top', () => {
  assert.equal(fb.joinPath('', 'a'), 'a');
  assert.equal(fb.joinPath('a/b', 'c'), 'a/b/c');
  assert.equal(fb.parentOf('a/b/c'), 'a/b');
  assert.equal(fb.parentOf('a'), '');
  assert.equal(fb.parentOf(''), '');
  assert.deepEqual(fb.crumbsOf('Lab/RC2'), [
    { name: 'Saves', path: '' }, { name: 'Lab', path: 'Lab' }, { name: 'RC2', path: 'Lab/RC2' }]);
  assert.deepEqual(fb.crumbsOf(''), [{ name: 'Saves', path: '' }]);
});

const rows = [
  { kind: 'workspace', name: 'b run', created: '2026-12-01T00:00:00+00:00', modified: '2026-12-05T00:00:00+00:00', bytes: 10 },
  { kind: 'compare', name: 'a cmp', created: '2026-12-03T00:00:00+00:00', modified: '2026-12-03T00:00:00+00:00', bytes: 900 },
  { kind: 'folder', name: 'zeta', created: '2026-11-01T00:00:00+00:00', modified: '2026-11-01T00:00:00+00:00', bytes: 0 },
  { kind: 'workspace', name: 'c run', created: '2026-12-03T00:00:00+00:00', modified: '2026-12-04T00:00:00+00:00', bytes: 20 },
  { kind: 'folder', name: 'Alpha', created: '2026-12-09T00:00:00+00:00', modified: '2026-12-09T00:00:00+00:00', bytes: 0 },
  { kind: 'workspace', name: 'run 10', created: '2026-12-02T00:00:00+00:00', modified: '2026-12-02T00:00:00+00:00', bytes: 5 },
  { kind: 'workspace', name: 'run 9', created: '2026-12-02T00:00:00+00:00', modified: '2026-12-02T00:00:00+00:00', bytes: 5 },
];
const names = (list) => list.map((r) => r.name);

test('folders come first, and names sort as people read them (9 before 10, case aside)', () => {
  assert.deepEqual(names(fb.sortRows(rows)), ['Alpha', 'zeta', 'a cmp', 'b run', 'c run', 'run 9', 'run 10']);
});

test('a click on a column sorts by it, the column before sorts its ties, and a second click turns it', () => {
  let sort = fb.nextSort(fb.DEFAULT_SORT, 'created');
  assert.deepEqual(sort, [{ key: 'created', dir: -1 }, { key: 'name', dir: 1 }], 'dates newest first, then by name');
  assert.deepEqual(names(fb.sortRows(rows, sort)), ['Alpha', 'zeta', 'a cmp', 'c run', 'run 9', 'run 10', 'b run']);
  sort = fb.nextSort(sort, 'created');
  assert.deepEqual(sort[0], { key: 'created', dir: 1 }, 'the same column again: oldest first');
  sort = fb.nextSort(sort, 'name');
  assert.deepEqual(sort, [{ key: 'name', dir: 1 }, { key: 'created', dir: 1 }]);
  assert.deepEqual(fb.nextSort(sort, 'nonsense'), sort, 'a column that is not one changes nothing');
  assert.deepEqual(names(fb.sortRows(rows, [{ key: 'bytes', dir: -1 }])).slice(2), ['a cmp', 'c run', 'b run', 'run 9', 'run 10']);
});

test('the listing the server gives is one list of rows', () => {
  const got = fb.rowsOf({ folders: [{ name: 'f', files: 2, folders: 1 }], files: [{ name: 'x', kind: 'compare' }] });
  assert.deepEqual(got.map((r) => [r.name, r.kind]), [['f', 'folder'], ['x', 'compare']]);
  assert.deepEqual(fb.rowsOf(null), []);
  assert.equal(fb.folderText({ files: 2, folders: 1 }), '1 folder, 2 items');
  assert.equal(fb.folderText({ files: 0, folders: 0 }), '0 items');
  assert.equal(fb.folderText({ files: 1, folders: 0 }), '1 item');
});

test('sizes and dates as the list shows them', () => {
  assert.equal(fb.sizeText(100), '1 kB');
  assert.equal(fb.sizeText(5 * 1024 * 1024), '5.0 MB');
  assert.equal(fb.sizeText(200 * 1024 * 1024), '200 MB');
  assert.equal(fb.sizeText(3 * 1024 ** 3), '3.0 GB');
  assert.equal(fb.whenText('not a date'), '—');
});

test('the size kept from another screen is fitted to this one, never under the smallest', () => {
  assert.deepEqual(fb.clampSize({ w: 2000, h: 1500 }, { w: 1000, h: 800 }), { w: 960, h: 736 });
  assert.deepEqual(fb.clampSize({ w: 100, h: 100 }, { w: 1440, h: 900 }), fb.MIN_SIZE);
  assert.deepEqual(fb.clampSize({ w: 700.4, h: 500.6 }, { w: 1440, h: 900 }), { w: 700, h: 501 });
  assert.equal(fb.clampSize(null, { w: 1, h: 1 }), null);
  assert.equal(fb.clampSize({ w: NaN, h: 3 }, { w: 1, h: 1 }), null);
});

test('what this computer keeps: the size, the sort and each window\'s folder, and nothing unreadable', () => {
  const store = new MemoryStorage();
  assert.deepEqual(fb.readPrefs(store), { size: null, sort: fb.DEFAULT_SORT, folders: {} });
  fb.writePrefs(store, { size: { w: 800, h: 600 }, sort: [{ key: 'created', dir: -1 }], folders: { save: 'Lab/RC2' } });
  assert.deepEqual(fb.readPrefs(store), { size: { w: 800, h: 600 }, sort: [{ key: 'created', dir: -1 }],
    folders: { save: 'Lab/RC2' } });
  store.setItem(fb.FILE_DIALOG_KEY, '{"sort": [{"key": "evil", "dir": 7}], "folders": {"open": 3}, "size": "big"}');
  assert.deepEqual(fb.readPrefs(store), { size: null, sort: fb.DEFAULT_SORT, folders: {} });
  store.setItem(fb.FILE_DIALOG_KEY, 'not json');
  assert.deepEqual(fb.readPrefs(store).sort, fb.DEFAULT_SORT);
  assert.equal(fb.writePrefs({ setItem() { throw new Error('full'); } }, {}), false);
});

test('names: the ones the server takes, and one made from any text', () => {
  assert.equal(fb.nameProblem('c1178 run-2_b.v1'), null);
  for (const bad of ['', '  ', '.hidden', 'a/b', 'ends.', 'x'.repeat(64), 'naïve']) {
    assert.ok(fb.nameProblem(bad), bad);
  }
  assert.equal(fb.safeName('c1178 RC2 compare 3 panes 2026-12-15 0930'), 'c1178 RC2 compare 3 panes 2026-12-15 0930');
  assert.equal(fb.safeName('  ./naïve: c1/2 '), 'naive c1 2');
  assert.equal(fb.safeName('***'), 'saved');
  assert.equal(fb.nameProblem(fb.safeName('x'.repeat(90) + '.')), null);
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n     ${error.stack.split('\n').slice(0, 3).join('\n     ')}`);
  }
}
console.log(`${cases.length - failed} of ${cases.length} passed`);
process.exit(failed ? 1 : 0);
