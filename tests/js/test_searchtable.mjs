// The Find table's rows, label menu, sort, cells to load and .csv
// (static/js/searchtable.js).  There is no JS runner in this repo: run it with
//
//     node tests/js/test_searchtable.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const {
  labelVariants, withLabel, typeText, sortMatches, nextSort, cellsToLoad, csvField,
  matchesCsv, csvFilename, labelOptions, CSV_HEADER, LABEL_COLUMNS, sortLabels, typesText, labelsCsv, agoText,
  labelsReadText,
} = await import(pathToFileURL(path.join(jsDir, 'searchtable.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

// Temporal Monkey's "ON BP" in small (2026-12-10: 583 matches, 36 labels, 5 child structures).
const row = (id, label, typeName, typeId, parentId = null) =>
  ({ id, label, type_name: typeName, type_id: typeId, parent_id: parentId });
const ROWS = [
  row(4120, 'ON BP S5', 'Cell', 1),
  row(103, 'ON BP', 'Cell', 1),
  row(3926, 'ON BP', 'Postsynapse', 35, 3134),
  row(3134, 'ON BP', 'Cell', 1),
  row(18380, 'truncated ON BP', 'Conventional', 34, 18094),
  row(500, 'ON BP S5', 'Cell', 1),
];

test('the labels come most common first, ties A to Z', () => {
  assert.deepEqual(labelVariants(ROWS), [
    { label: 'ON BP', count: 3 },
    { label: 'ON BP S5', count: 2 },
    { label: 'truncated ON BP', count: 1 },
  ]);
});

test('the Label menu starts with every label and names each one with its count', () => {
  assert.deepEqual(labelOptions(ROWS), [
    { value: '', text: 'All 3 labels (6)' },
    { value: 'ON BP', text: 'ON BP (3)' },
    { value: 'ON BP S5', text: 'ON BP S5 (2)' },
    { value: 'truncated ON BP', text: 'truncated ON BP (1)' },
  ]);
  assert.equal(labelOptions([ROWS[0]])[0].text, 'All 1 label (1)');
});

test('a picked label shows only its rows; none picked shows them all', () => {
  assert.deepEqual(withLabel(ROWS, 'ON BP S5').map((r) => r.id), [4120, 500]);
  assert.equal(withLabel(ROWS, null), ROWS);
});

test('a child structure names the cell it belongs to', () => {
  assert.equal(typeText(ROWS[1]), 'Cell');
  assert.equal(typeText(ROWS[2]), 'Postsynapse in 3134');
  assert.equal(typeText(row(7, 'x', '', 99)), 'Type 99');
  assert.equal(typeText(row(7, 'x', '', null)), '');
});

test('the table starts in ID order and sorts by any column, ties in ID order', () => {
  assert.deepEqual(sortMatches(ROWS).map((r) => r.id), [103, 500, 3134, 3926, 4120, 18380]);
  assert.deepEqual(sortMatches(ROWS, { key: 'id', dir: -1 }).map((r) => r.id),
    [18380, 4120, 3926, 3134, 500, 103]);
  assert.deepEqual(sortMatches(ROWS, { key: 'label', dir: 1 }).map((r) => r.id),
    [103, 3134, 3926, 500, 4120, 18380]);
  assert.deepEqual(sortMatches(ROWS, { key: 'type', dir: 1 }).map((r) => r.id),
    [103, 500, 3134, 4120, 18380, 3926]);
  // A sort is a copy: the search's own order is kept.
  assert.equal(ROWS[0].id, 4120);
});

test('a heading clicked again reverses; another heading sorts ascending', () => {
  assert.deepEqual(nextSort({ key: 'id', dir: 1 }, 'id'), { key: 'id', dir: -1 });
  assert.deepEqual(nextSort({ key: 'id', dir: -1 }, 'label'), { key: 'label', dir: 1 });
});

test('a child structure loads the cell it belongs to, each cell once', () => {
  assert.deepEqual(cellsToLoad(ROWS), [4120, 103, 3134, 18094, 500]);
});

test('a CSV field is quoted when it must be and never read as a formula', () => {
  assert.equal(csvField('ON BP'), 'ON BP');
  assert.equal(csvField('ON BP, S4'), '"ON BP, S4"');
  assert.equal(csvField('say "hi"'), '"say ""hi"""');
  assert.equal(csvField('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(csvField('-ON'), "'-ON");
  assert.equal(csvField(-5), '-5');
  assert.equal(csvField(null), '');
  assert.equal(csvField(undefined), '');
});

test('the .csv carries the volume with every ID, and a parent when there is one', () => {
  const text = matchesCsv(sortMatches(ROWS).slice(0, 4), 'Temporal');
  assert.deepEqual(text.split('\n'), [
    CSV_HEADER.join(','),
    'Temporal,103,ON BP,Cell,1,',
    'Temporal,500,ON BP S5,Cell,1,',
    'Temporal,3134,ON BP,Cell,1,',
    'Temporal,3926,ON BP,Postsynapse,35,3134',
    '',
  ]);
  assert.equal(CSV_HEADER.join(','), 'Volume,StructureID,Label,Type,TypeID,ParentID');
});

test('the .csv is named after the volume, the term and the label picked', () => {
  assert.equal(csvFilename('Temporal', 'ON BP'), 'Temporal-label-ON-BP.csv');
  assert.equal(csvFilename('Temporal', 'ON BP', 'ON BP S4/5'), 'Temporal-label-ON-BP-ON-BP-S4-5.csv');
  assert.equal(csvFilename('Inferior Monkey', '  '), 'Inferior-Monkey-label-blank.csv');
});

// -- every label in the volume (2.118.0) ------------------------------------------------------
const LABELS = [
  { label: 'ON BP', structures: 583, cells: 560, types: [['Cell', 560], ['Postsynapse', 23]] },
  { label: 'off bp', structures: 12, cells: 12, types: [['Cell', 12]] },
  { label: 'DB10', structures: 3, cells: 3, types: [['Cell', 3]] },
  { label: 'DB2', structures: 3, cells: 2, types: [['Cell', 2], ['', 1]] },
  { label: ' AC (NGS)', structures: 1, cells: 1, types: [['Cell', 1]] },
];
const labelsOf = (rows) => rows.map((r) => r.label);

test('the label list sorts by name, ignoring case, numbers in order, A to Z first', () => {
  assert.deepEqual(LABEL_COLUMNS.map((c) => c.key), ['label', 'structures', 'cells']);
  assert.deepEqual(labelsOf(sortLabels(LABELS)), [' AC (NGS)', 'DB2', 'DB10', 'off bp', 'ON BP']);
  assert.deepEqual(labelsOf(sortLabels(LABELS, { key: 'label', dir: -1 })), ['ON BP', 'off bp', 'DB10', 'DB2', ' AC (NGS)']);
  assert.deepEqual(labelsOf(LABELS), ['ON BP', 'off bp', 'DB10', 'DB2', ' AC (NGS)'], 'the rows given are left as they were');
});

test('by count, most first, equal counts A to Z', () => {
  assert.deepEqual(labelsOf(sortLabels(LABELS, { key: 'structures', dir: -1 })), ['ON BP', 'off bp', 'DB2', 'DB10', ' AC (NGS)']);
  assert.deepEqual(labelsOf(sortLabels(LABELS, { key: 'cells', dir: 1 })), [' AC (NGS)', 'DB2', 'DB10', 'off bp', 'ON BP']);
  assert.deepEqual(labelsOf(sortLabels(LABELS, { key: 'nonsense', dir: 1 })), labelsOf(sortLabels(LABELS)));
});

test('a label\'s structures by type, an untyped one said so', () => {
  assert.equal(typesText(LABELS[0]), 'Cell 560 · Postsynapse 23');
  assert.equal(typesText(LABELS[3]), 'Cell 2 · Untyped 1');
  assert.equal(typesText({ label: 'x' }), '');
});

test('the label list as .csv, with its volume, a label with a comma or quote kept whole', () => {
  const text = labelsCsv([LABELS[0], { label: 'A, "B"', structures: 2, cells: 1, types: [['Cell', 1], ['Vesicle', 1]] }],
    'Temporal Monkey');
  assert.equal(text, 'Volume,Label,Structures,Cells,Types\n'
    + 'Temporal Monkey,ON BP,583,560,Cell 560 · Postsynapse 23\n'
    + 'Temporal Monkey,"A, ""B""",2,1,Cell 1 · Vesicle 1\n');
});

test('how long ago, in words', () => {
  const now = Date.UTC(2026, 11, 16, 12);
  assert.equal(agoText(now - 20e3, now), 'just now');
  assert.equal(agoText(now + 5e3, now), 'just now', 'a clock a little ahead is not the future');
  assert.equal(agoText(now - 3 * 60e3, now), '3 min ago');
  assert.equal(agoText(now - 2 * 3600e3, now), '2 h ago');
  assert.equal(agoText(now - 86400e3, now), '1 day ago');
  assert.equal(agoText(now - 4 * 86400e3, now), '4 days ago');
});

test('the foot says how the list was read', () => {
  const now = Date.UTC(2026, 11, 16, 12);
  const t = now / 1000;
  const answer = (o) => ({ read: 'full', why: 'first', rows_read: 0, full_at: t - 120, checked_at: t, ...o });
  assert.match(labelsReadText(answer({}), now), /^read from Viking for the first time and kept on the server; /);
  assert.match(labelsReadText(answer({ why: 'asked' }), now), /^read whole from Viking again; /);
  assert.match(labelsReadText(answer({ why: 'count' }), now), /a labeled structure was deleted in Viking/);
  assert.equal(labelsReadText(answer({ read: 'changes', rows_read: 1 }), now),
    'Kept on the server and brought up to date: 1 structure changed in Viking since the last look '
    + '(the whole list was read 2 min ago)');
  assert.match(labelsReadText(answer({ read: 'changes', rows_read: 1200 }), now), /: 1,200 structures changed/);
  assert.equal(labelsReadText(answer({ read: 'kept', checked_at: t - 7200 }), now),
    'Viking did not answer, so this is the list as of 2 h ago');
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
console.log(`${cases.length - failed}/${cases.length} passed`);
process.exit(failed ? 1 : 0);
