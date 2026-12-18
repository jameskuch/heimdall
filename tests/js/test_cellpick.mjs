// The cell list's quick picks (static/js/cellpick.js, 2.166.0): invert, by volume, by label
// and isolate, on Shown or on Selected, never both.  The page's side -- real clicks on the
// fold, the switch and the picks -- is tools/check_app.py --only cellpick.
//
//     node tests/js/test_cellpick.mjs
//
// tests/unit/test_js.py runs it with the other suites.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const {
  PICK_KEY, TARGETS, keptPick, keepPick, onKeys, volumesOf, labelMatcher, labelOf, pickedKeys,
  inverted, applied, isolated, changes, pickText, pickTitle,
} = await import(pathToFileURL(path.join(jsDir, 'cellpick.js')).href);

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`ok - ${name}`); };

const store = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};
const cell = (source, id, label, visible = true) => ({ key: `${source}/${id}`, source, id, visible, summary: { label } });
// The same ID in two volumes: a pick by volume must keep them apart.
const records = [
  cell('RC1', 476, 'CBb3'), cell('RC1', 514, 'CBb3n', false), cell('RC1', 518, 'CBb4w'),
  cell('RC2', 476, 'GC ON'), cell('RC2', 9, '', false),
];
const all = records.map((r) => r.key);

test('closed and Shown by default; kept as chosen; nonsense read as the default', () => {
  const s = store();
  assert.deepEqual(keptPick(s), { open: false, target: 'shown' });
  keepPick(s, { open: true, target: 'selected' });
  assert.deepEqual(keptPick(s), { open: true, target: 'selected' });
  s.setItem(PICK_KEY, '{bad');
  assert.deepEqual(keptPick(s), { open: false, target: 'shown' });
  s.setItem(PICK_KEY, JSON.stringify({ open: 1, target: 'enabled' }));
  assert.deepEqual(keptPick(s), { open: false, target: 'shown' });
  assert.deepEqual(keptPick({ getItem() { throw new Error('refused'); } }), { open: false, target: 'shown' });
  assert.deepEqual(TARGETS, ['shown', 'selected']);
});

test('what is on: the eyes for Shown, the boxes for Selected, each on its own', () => {
  assert.deepEqual([...onKeys(records, 'shown', new Set())], ['RC1/476', 'RC1/518', 'RC2/476']);
  const selection = new Set(['RC1/514', 'RC2/9', 'gone/1']);
  assert.deepEqual([...onKeys(records, 'selected', selection)], ['RC1/514', 'RC2/9']);
});

test('volumes once each in the list order, with their counts', () => {
  assert.deepEqual(volumesOf(records), [{ source: 'RC1', count: 3 }, { source: 'RC2', count: 2 }]);
  assert.deepEqual(volumesOf([]), []);
});

test('a volume pick names its own cells only, never the same ID in another volume', () => {
  assert.deepEqual([...pickedKeys(records, { volume: 'RC2' })], ['RC2/476', 'RC2/9']);
  assert.deepEqual([...pickedKeys(records, { volume: 'RC1' })], ['RC1/476', 'RC1/514', 'RC1/518']);
});

test('a label term matches anywhere, ignoring case', () => {
  const m = labelMatcher('cbb3');
  assert.ok(m('CBb3') && m('CBb3n') && !m('CBb4w'));
  assert.equal(labelMatcher('   '), null);
  assert.equal(labelMatcher(null), null);
  assert.ok(!m(''), 'an unlabeled cell never matches');
});

test('* and ? match the whole label; commas and semicolons give alternatives', () => {
  const q = labelMatcher('CBb?');
  assert.ok(q('CBb3') && q('cbb4') && !q('CBb3n') && !q('xCBb3'));
  const star = labelMatcher('CBb*w');
  assert.ok(star('CBb4w') && !star('CBb3n'));
  const either = labelMatcher('GC ON; CBb4');
  assert.ok(either('GC ON') && either('CBb4w') && !either('CBb3'));
  const dots = labelMatcher('a.b*');
  assert.ok(dots('a.bc') && !dots('axbc'), 'a dot is a dot, not any character');
});

test('a label pick names the cells it matches; nothing typed names none', () => {
  assert.deepEqual([...pickedKeys(records, { pattern: 'CBb3' })], ['RC1/476', 'RC1/514']);
  assert.equal(pickedKeys(records, { pattern: '' }).size, 0);
  assert.equal(labelOf({ label: 'x' }), 'x');
  assert.equal(labelOf({}), '');
});

test('invert turns every cell over', () => {
  const on = new Set(['RC1/476', 'RC2/476']);
  assert.deepEqual([...inverted(all, on)], ['RC1/514', 'RC1/518', 'RC2/9']);
  assert.deepEqual([...inverted(all, new Set())], all);
});

test('Only, Add and Remove', () => {
  const on = new Set(['RC1/476', 'RC2/9']);
  const picked = new Set(['RC2/476', 'RC2/9']);
  assert.deepEqual([...applied(on, picked, 'only')], ['RC2/476', 'RC2/9']);
  assert.deepEqual([...applied(on, picked, 'add')].sort(), ['RC1/476', 'RC2/476', 'RC2/9']);
  assert.deepEqual([...applied(on, picked, 'remove')], ['RC1/476']);
  assert.ok(on.has('RC2/9'), 'the set it was given is left alone');
});

test('isolate: one cell on, and nothing for a cell not loaded', () => {
  assert.deepEqual([...isolated(all, 'RC2/476')], ['RC2/476']);
  assert.equal(isolated(all, 'RC3/476').size, 0);
});

test('changes: only the cells whose state differs, so nothing else is touched', () => {
  const before = new Set(['RC1/476', 'RC1/518']);
  const after = new Set(['RC1/518', 'RC2/9']);
  assert.deepEqual(changes(all, before, after), ['RC1/476', 'RC2/9']);
  assert.deepEqual(changes(all, before, new Set(before)), []);
});

test('many cells: 240 inverted, picked and isolated', () => {
  const many = Array.from({ length: 240 }, (_, i) => cell(i % 2 ? 'RC1' : 'RC2', i, i % 3 ? 'CBb3' : 'GC', i % 4 !== 0));
  const keys = many.map((r) => r.key);
  const shown = onKeys(many, 'shown', new Set());
  assert.equal(shown.size, 180);
  assert.equal(inverted(keys, shown).size, 60);
  assert.equal(pickedKeys(many, { volume: 'RC1' }).size, 120);
  assert.equal(pickedKeys(many, { pattern: 'gc' }).size, 80);
  assert.equal(changes(keys, shown, isolated(keys, keys[1])).length, 179);
});

test('the words', () => {
  assert.equal(pickText('shown', 12, 145), '12 of 145 shown');
  assert.equal(pickText('selected', 3, 145), '3 of 145 selected');
  assert.match(pickTitle('of RC1', 'only', 'shown'), /^Only the cells of RC1 shown in the render/);
  assert.match(pickTitle('labeled CBb3', 'remove', 'selected'), /no longer selected for Apply/);
});

console.log(`# ${passed} passed`);
