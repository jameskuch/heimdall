// The Analyses tab's index, group headings and Cell box (static/js/analysesindex.js,
// 2.108.0): which entries are ready for how many cells, the headings' words, the
// choices with their volumes, and that the index names every card app.js makes.
// Run with
//
//     node tests/js/test_analysesindex.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const T = await import(pathToFileURL(path.join(jsDir, 'analysesindex.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test('every entry has a unique name, a label, a group of the index and a help line', () => {
  const names = T.ANALYSES.map((a) => a.name);
  assert.equal(new Set(names).size, names.length);
  const groups = new Set(T.GROUPS.map((g) => g.key));
  for (const entry of T.ANALYSES) {
    assert.ok(entry.label && entry.help, entry.name);
    assert.ok(groups.has(entry.group), entry.name);
    if (entry.within) assert.ok(names.includes(entry.within), `${entry.name} is within ${entry.within}`);
  }
});

test('the index names every card app.js makes, and app.js makes every card it names', () => {
  // A new card without an entry would be missing from the index, the one place that
  // lists them all; an entry without a card would be a button that goes nowhere.
  const app = fs.readFileSync(path.join(jsDir, 'app.js'), 'utf8');
  const made = new Set([...app.matchAll(/name: '(an-[a-z]+)'/g)].map((m) => m[1]));
  const listed = new Set(T.ANALYSES.filter((a) => !a.within).map((a) => a.name));
  assert.deepEqual([...made].sort(), [...listed].sort());
});

test('the cards of one cell come first, then those of the loaded cells', () => {
  const groups = T.ANALYSES.map((a) => a.group);
  assert.equal(groups.lastIndexOf('cell') < groups.indexOf('loaded'), true);
});

test('with one cell, Loaded cells and Compare groups wait for a second; the rest are ready', () => {
  const entries = T.indexEntries(1);
  const off = entries.filter((e) => !e.ready).map((e) => e.name);
  assert.deepEqual(off, ['an-loaded', 'an-compare']);
  assert.match(entries.find((e) => e.name === 'an-compare').why, /2 or more/);
  assert.ok(T.indexEntries(4).every((e) => e.ready));
  assert.ok(T.indexEntries(0).every((e) => !e.ready && e.why));
});

test('the headings name the focused cell with its volume, and what the loaded cells cover', () => {
  const focused = { id: 4555, volume: 'Inferior Monkey' };
  const same = T.groupHeadings({ focused, count: 4, sameVolume: 4 });
  assert.equal(same.cell.title, 'This cell: c4555 (Inferior Monkey)');
  assert.equal(same.loaded.title, 'Loaded cells: 4');
  assert.equal(same.loaded.help, 'About all 4 loaded cells, not only c4555.');
  const mixed = T.groupHeadings({ focused, count: 3, sameVolume: 1 });
  assert.match(mixed.loaded.help, /compares all 3, from every volume/);
  assert.match(mixed.loaded.help, /the 1 loaded cell of Inferior Monkey\.$/);
  const one = T.groupHeadings({ focused, count: 1, sameVolume: 1 });
  assert.match(one.loaded.note, /need two or more/);
  assert.equal(same.loaded.note, '');   // nothing to do: nothing on the page
});

test('the Cell box offers each loaded cell with its label and its volume', () => {
  const records = [
    { key: 'a', id: 4555, source: 'inf', label: 'M2 ipRGC (SSP)' },
    { key: 'b', id: 4555, source: 'rc2', label: '' },
  ];
  const names = { inf: 'Inferior Monkey', rc2: 'RC2' };
  assert.deepEqual(T.cellChoices(records, (s) => names[s]), [
    { value: 'a', text: 'c4555 — M2 ipRGC (SSP) · Inferior Monkey' },
    { value: 'b', text: 'c4555 · RC2' },
  ]);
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
console.log(`${cases.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
