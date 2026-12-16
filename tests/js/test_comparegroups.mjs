// Compare groups' pure parts (static/js/comparegroups.js, 2.104.0).
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CELL_GROUPS_KEY, DEFAULT_MEASURES, MAX_CELL_GROUPS, SETTINGS_KEY, assignGroups, compareBody,
  differenceText, effectText, enoughGroups, fmtNum, groupName, groupsText, memberName, pText,
  readCellGroups, readCompareSettings, setCellGroup, shownTests, statText, summaryRows, testRows,
  writeCompareSettings,
} from '../../src/sbfsem_web/static/js/comparegroups.js';
import { pText as densityP } from '../../src/sbfsem_web/static/js/density.js';

const store = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), data };
};

const ROWS = [
  { source: 'NeitzInferiorMonkey', volume: 'Inferior', id: 5035, label: 'ON parasol', length: 410 },
  { source: 'NeitzInferiorMonkey', volume: 'Inferior', id: 5063, label: 'ON parasol', length: 455 },
  { source: 'NeitzInferiorMonkey', volume: 'Inferior', id: 7889, label: 'smooth', length: 1210 },
  { source: 'NeitzTemporalMonkey', volume: 'Temporal', id: 5035, label: '', length: null },
];

test('the settings are checked against what can be chosen', () => {
  const s = store();
  assert.deepEqual(readCompareSettings(s).measures, [...DEFAULT_MEASURES]);
  s.setItem(SETTINGS_KEY, JSON.stringify({ groupBy: 'colour', test: 'ANOVA', measures: ['n_tips', 'nope'], open: 'yes' }));
  const read = readCompareSettings(s, ['n_tips', 'dendritic_length_um']);
  assert.equal(read.groupBy, 'mine');
  assert.equal(read.test, 'Mann–Whitney U');
  assert.deepEqual(read.measures, ['n_tips']);
  assert.equal(read.open, false);
  writeCompareSettings(s, { ...read, groupBy: 'label', test: 'Welch\'s t', open: true, distanceOpen: true });
  const again = readCompareSettings(s, ['n_tips']);
  assert.equal(again.groupBy, 'label');
  assert.equal(again.test, 'Welch\'s t');
  assert.equal(again.open, true);
  assert.equal(again.distanceOpen, true);
  s.setItem(SETTINGS_KEY, '{broken');
  assert.equal(readCompareSettings(s).groupBy, 'mine');
});

test('a cell\'s group is kept with its volume, and a blank forgets it', () => {
  const s = store();
  setCellGroup(s, 'NeitzInferiorMonkey', 5035, '  ON parasol ');
  setCellGroup(s, 'NeitzTemporalMonkey', 5035, 'smooth');
  assert.deepEqual(readCellGroups(s), {
    'NeitzInferiorMonkey:5035': 'ON parasol', 'NeitzTemporalMonkey:5035': 'smooth',
  });
  setCellGroup(s, 'NeitzTemporalMonkey', 5035, '   ');
  assert.deepEqual(Object.keys(readCellGroups(s)), ['NeitzInferiorMonkey:5035']);
  s.setItem(CELL_GROUPS_KEY, JSON.stringify({ 'bad key': 'x', 'V:12': 7, 'V:13': 'ok' }));
  assert.deepEqual(readCellGroups(s), { 'V:13': 'ok' });
  for (let k = 0; k < MAX_CELL_GROUPS + 5; k += 1) setCellGroup(s, 'V', k, 'g');
  const kept = readCellGroups(s);
  assert.equal(Object.keys(kept).length, MAX_CELL_GROUPS);
  assert.ok(`V:${MAX_CELL_GROUPS + 4}` in kept && !('V:0' in kept));
});

test('groups by what was typed, by label or by volume; the rest left out', () => {
  const typed = { 'NeitzInferiorMonkey:5035': 'A', 'NeitzInferiorMonkey:7889': 'B', 'NeitzTemporalMonkey:5035': 'A' };
  assert.equal(groupName(ROWS[3], 'mine', typed), 'A');
  assert.equal(groupName(ROWS[1], 'mine', typed), '');
  const mine = assignGroups(ROWS, 'mine', typed);
  assert.deepEqual(mine.groups.map((g) => [g.name, g.rows.length]), [['A', 2], ['B', 1]]);
  assert.deepEqual(mine.left.map((r) => r.id), [5063]);
  const byLabel = assignGroups(ROWS, 'label');
  assert.deepEqual(byLabel.groups.map((g) => g.name), ['ON parasol', 'smooth']);
  assert.equal(byLabel.left.length, 1);
  assert.deepEqual(assignGroups(ROWS, 'volume').groups.map((g) => g.name), ['Inferior', 'Temporal']);
  // The same ID in two volumes stays two cells, each named with its volume.
  assert.equal(memberName(ROWS[3]), 'c5035 (Temporal)');
  assert.match(groupsText(mine, 'mine'), /^A \(2\): c5035 \(Inferior\), c5035 \(Temporal\) · B \(1\)/);
  assert.match(groupsText(byLabel, 'label'), /left out \(no label\): c5035 \(Temporal\)$/);
  const numbered = assignGroups([{ ...ROWS[0], label: 'type 10' }, { ...ROWS[1], label: 'type 9' }], 'label');
  assert.deepEqual(numbered.groups.map((g) => g.name), ['type 9', 'type 10']);
});

test('the body names every value\'s cell, a missing number as null', () => {
  const measures = [{ name: 'dendritic_length_um', get: (r) => r.length }];
  const assigned = assignGroups(ROWS, 'volume');
  const body = compareBody(measures, assigned, { nBoot: 500 });
  assert.equal(body.unit, 'cell');
  assert.equal(body.n_boot, 500);
  const temporal = body.measures[0].groups[1];
  assert.deepEqual(temporal, { name: 'Temporal', values: [null], members: ['c5035 (Temporal)'] });
  assert.deepEqual(body.measures[0].groups[0].values, [410, 455, 1210]);
  // Temporal has no number: one group with values, nothing to test.
  assert.equal(enoughGroups(assigned, measures), false);
  assert.equal(enoughGroups(assignGroups(ROWS, 'label'), measures), true);
});

const RESULT = {
  unit: 'cell', n_boot: 10000, seed: 0, warnings: ['smooth: 2 cells (fewer than 3)'], about: ['Holm…'],
  summary: [
    { measure: 'field_um', group: 'parasol', n: 5, mean: 56.94, sd: 2.06, cv_pct: 3.62, median: 58.2, q1: 55.4, q3: 58.3,
      mean_ci_low: 55.2, mean_ci_high: 58.44, members: 'c5035 (Inferior), c5063 (Inferior)' },
    { measure: 'field_um', group: 'smooth', n: 2, mean: 152.9, sd: 12.59, cv_pct: 8.23, median: 152.9, q1: 148.45, q3: 157.35,
      mean_ci_low: null, mean_ci_high: null, members: '' },
    { measure: 'field_um', group: 'none', n: 0, mean: null, sd: null, cv_pct: null, median: null, q1: null, q3: null,
      mean_ci_low: null, mean_ci_high: null, members: '' },
  ],
  tests: [
    { measure: 'field_um', comparison: 'parasol vs smooth', n_a: 5, n_b: 2, test: 'Mann–Whitney U', statistic_name: 'U',
      statistic: 0, df: null, p: 0.0952, p_holm: 0.0952, effect_name: 'Cliff\'s δ', effect_size: -1,
      effect_ci_low: null, effect_ci_high: null, difference_name: 'median', difference: -94.7,
      difference_ci_low: null, difference_ci_high: null, note: '' },
    { measure: 'field_um', comparison: 'parasol vs smooth', n_a: 5, n_b: 2, test: 'Welch\'s t', statistic_name: 't',
      statistic: -10.72, df: 1.0215, p: 0.0565, p_holm: 0.0565, effect_name: 'Hedges\' g', effect_size: -13.64,
      effect_ci_low: -20.1, effect_ci_high: -9.3, difference_name: 'mean', difference: -95.96,
      difference_ci_low: -105.9, difference_ci_high: -86.1, note: '' },
    { measure: 'field_um', comparison: 'all 3 groups', n_a: 9, n_b: 0, test: 'Kruskal–Wallis', statistic_name: 'H',
      statistic: 7.2, df: 2, p: 0.027, p_holm: 0.027, effect_name: 'ε²', effect_size: 0.9,
      effect_ci_low: null, effect_ci_high: null, difference_name: '', difference: null, note: '' },
  ],
};

test('the tables: the chosen test and Kruskal–Wallis, the groups with their intervals', () => {
  assert.deepEqual(shownTests(RESULT, 'Welch\'s t').map((t) => t.test), ['Welch\'s t', 'Kruskal–Wallis']);
  const rows = testRows(RESULT, 'Mann–Whitney U', (n) => (n === 'field_um' ? 'Field (µm)' : n));
  assert.deepEqual(rows[0].cells, ['Field (µm)', 'parasol vs smooth', '5 · 2', 'U = 0', '0.095', '0.095',
    'Cliff\'s δ -1', 'median -94.70']);
  assert.equal(rows[0].significant, false);
  assert.deepEqual(rows[1].cells.slice(1, 3), ['all 3 groups (Kruskal–Wallis)', '9']);
  assert.equal(rows[1].significant, true);
  const welch = testRows(RESULT, 'Welch\'s t')[0];
  assert.equal(welch.cells[3], 't = -10.72, df 1.0');
  assert.equal(welch.cells[6], 'Hedges\' g -13.64 [-20.10, -9.30]');
  assert.equal(welch.cells[7], 'mean -95.96 [-105.9, -86.10]');
  const groups = summaryRows(RESULT);
  assert.deepEqual(groups[0].cells, ['field_um', 'parasol', '5', '56.94 ± 2.06', '3.6 %', '58.20 [55.40, 58.30]',
    '[55.20, 58.44]']);
  assert.equal(groups[1].cells[6], '—');
  assert.equal(groups[2].empty, true);
  assert.equal(groups[2].cells[3], '—');
});

test('numbers and p values as a paper prints them', () => {
  assert.equal(fmtNum(1234.56), '1235');
  assert.equal(fmtNum(123.456), '123.5');
  assert.equal(fmtNum(1.2345), '1.23');
  assert.equal(fmtNum(0.012345), '0.012');
  assert.equal(fmtNum(0), '0');
  assert.equal(fmtNum(2), '2', 'a whole number (a U, a count) has no decimals');
  assert.equal(fmtNum(null), '—');
  assert.equal(pText(0.00001), '< 0.0001');
  assert.equal(pText(0.0005), '5.0e-4');
  assert.equal(pText(0.0123), '0.012');
  assert.equal(densityP, pText, 'the density card prints p the same way');
  assert.equal(statText({ statistic: null }), '—');
  assert.equal(statText({ statistic_name: 'H', statistic: 7.2, df: 2 }), 'H = 7.20, df 2');
  assert.equal(statText({ statistic_name: 'U', statistic: 2, df: null }), 'U = 2');
  assert.equal(effectText({ effect_size: null }), '—');
  assert.equal(differenceText({ difference_name: '', difference: 3 }), '');
});
