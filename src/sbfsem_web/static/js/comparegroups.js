// Compare groups (2.104.0; the analysis plan's A4, docs/context/analysis-gaps-plan-2026-12-15.md):
// the Loaded cells card's drawer puts the loaded cells in groups (the group typed on each row,
// their labels or their volumes), and the server describes each chosen measure per group and
// tests the groups against each other (sbfsem/analysis/compare_stats.py), the cell the unit.
// The Synapse distance card shows the same two tables for its groups of synapses
// (`comparisonTables`).
//
// 2.117.0 (the analysis plan's C2, per-type summaries across cells): the cells grouped by
// class too (each cell's own label through its volume's label map, read by the server:
// POST /api/labels/classes), the shares of inputs and outputs by partner class as measures
// (Input composition's numbers), the Loaded cells table a row per group (`groupTable`),
// and every measure per group as a workbook (POST /api/stats/summary.xlsx,
// sbfsem/analysis/groups.py).
//
// Pure but `fillCompareGroups` and `comparisonTables`, so node tests it
// (tests/js/test_comparegroups.mjs).

import { explain, helpOn } from './helphover.js';

// It imports nothing, so the cards that use it (synapsedistance.js, density.js) make no cycle.

/** Where this browser keeps the drawer's choices, and the group typed on each cell's row. */
export const SETTINGS_KEY = 'sbfsem:compare-groups';
export const CELL_GROUPS_KEY = 'sbfsem:cell-groups';
/** At most this many cells' groups kept, the latest first to stay. */
export const MAX_CELL_GROUPS = 2000;
/** A group's name, as the server takes it. */
export const MAX_GROUP_NAME = 200;

export const GROUP_BY = [
  ['mine', 'my groups', 'The group typed in each row\'s Group column; a row left blank is left out. '
    + 'Kept in this browser, per volume and cell.'],
  ['label', 'label', 'Each cell\'s Viking label as written: the cells with the same label are a group.'],
  ['volume', 'volume', 'Each cell\'s volume: the cells of one volume are a group.'],
  ['class', 'class', 'Each cell\'s class or type: what the Input composition card\'s label map names its '
    + 'label in its volume, else the class its label\'s words name (GC, AC, BC, HC, PR). A cell whose '
    + 'label names none is left out: name it in the label map to bring it in.'],
];

/** The Loaded cells table: a row per cell, or a row per group of the drawer's grouping. */
export const ROWS_BY = [
  ['cells', 'each cell', 'A row per loaded cell'],
  ['groups', 'each group', 'A row per group of Compare groups\' Group by: each measure\'s mean ± SD over '
    + 'the group\'s cells; hover a number for n and the CV'],
];

export const TEST_CHOICES = [
  ['Mann–Whitney U', 'Mann–Whitney U', 'Whether one group\'s values tend to be larger, assuming nothing about '
    + 'their distribution. Effect size: Cliff\'s δ, P(A > B) − P(A < B), from −1 to 1. Difference: of the medians.'],
  ['Welch\'s t', 'Welch\'s t', 'Whether the means differ, without assuming the groups vary alike. '
    + 'Effect size: Hedges\' g, the difference of means over the pooled SD, corrected for small samples. '
    + 'Difference: of the means.'],
  ['Kolmogorov–Smirnov', 'Kolmogorov–Smirnov', 'Whether the distributions differ in any way: D is the '
    + 'largest gap between their cumulative distributions, and its own effect size.'],
];

/** The measures compared until the person picks others. */
export const DEFAULT_MEASURES = Object.freeze([
  'equivalent_diameter_um', 'dendritic_length_um', 'n_branch_points', 'inputs_per_um_dendrite',
]);
export const DEFAULT_SETTINGS = Object.freeze({
  groupBy: 'mine', test: 'Mann–Whitney U', measures: DEFAULT_MEASURES, open: false, distanceOpen: false,
  rows: 'cells', shares: false,
});
/** A composition share's measure name: `in:<class>` or `out:<class>`. */
export const SHARE_MEASURE = /^(in|out):./;
/** The most cells whose compositions are compared at once (the server's limit). */
export const MAX_SHARE_CELLS = 50;

function readJSON(storage, key) {
  try { return JSON.parse(storage?.getItem(key) ?? 'null'); } catch { return null; }
}

function writeJSON(storage, key, value) {
  try { storage?.setItem(key, JSON.stringify(value)); } catch { /* full or blocked */ }
}

/**
 * The drawer's choices as this browser keeps them, each checked against what can be
 * chosen: `known` is the measures' names, or a test of a name (a composition share
 * is kept while its numbers are not loaded).
 */
export function readCompareSettings(storage, known = DEFAULT_MEASURES) {
  const isKnown = typeof known === 'function' ? known : (m) => known.includes(m);
  const saved = readJSON(storage, SETTINGS_KEY) ?? {};
  const out = { ...DEFAULT_SETTINGS, measures: DEFAULT_MEASURES.filter(isKnown) };
  if (GROUP_BY.some(([k]) => k === saved.groupBy)) out.groupBy = saved.groupBy;
  if (TEST_CHOICES.some(([k]) => k === saved.test)) out.test = saved.test;
  if (Array.isArray(saved.measures)) out.measures = saved.measures.filter((m) => typeof m === 'string' && isKnown(m));
  if (ROWS_BY.some(([k]) => k === saved.rows)) out.rows = saved.rows;
  out.open = saved.open === true;
  out.distanceOpen = saved.distanceOpen === true;
  out.shares = saved.shares === true;
  return out;
}

export function writeCompareSettings(storage, settings) {
  writeJSON(storage, SETTINGS_KEY, {
    groupBy: settings.groupBy, test: settings.test, measures: [...settings.measures],
    open: settings.open === true, distanceOpen: settings.distanceOpen === true,
    rows: settings.rows === 'groups' ? 'groups' : 'cells', shares: settings.shares === true,
  });
}

const cellKey = (source, id) => `${source}:${id}`;

/** Each cell's typed group, `{ "<volume>:<id>": name }`: an ID always with its volume. */
export function readCellGroups(storage) {
  const saved = readJSON(storage, CELL_GROUPS_KEY);
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
  return Object.fromEntries(Object.entries(saved)
    .filter(([k, v]) => /^.+:\d+$/.test(k) && typeof v === 'string' && v.trim())
    .map(([k, v]) => [k, v.trim().slice(0, MAX_GROUP_NAME)]));
}

/** Set (or, blank, forget) a cell's group; the newest kept when there are too many. */
export function setCellGroup(storage, source, id, name) {
  const groups = readCellGroups(storage);
  const key = cellKey(source, id);
  delete groups[key];
  const text = String(name ?? '').trim().slice(0, MAX_GROUP_NAME);
  if (text) groups[key] = text;
  const entries = Object.entries(groups);
  const kept = Object.fromEntries(entries.slice(Math.max(0, entries.length - MAX_CELL_GROUPS)));
  writeJSON(storage, CELL_GROUPS_KEY, kept);
  return kept;
}

/**
 * A row's group under `groupBy`, '' when it has none. `row` is `{ source, id, label, volume }`,
 * and `cell_class` once `resolveClasses` has read its class: "(no label)" and
 * "(unclassified)" are no class.
 */
export function groupName(row, groupBy, cellGroups = {}) {
  if (groupBy === 'label') return String(row.label ?? '').trim();
  if (groupBy === 'volume') return String(row.volume ?? row.source ?? '');
  if (groupBy === 'class') {
    const name = String(row.cell_class ?? '').trim();
    return name.startsWith('(') ? '' : name;
  }
  return cellGroups[cellKey(row.source, row.id)] ?? '';
}

/** The body of POST /api/labels/classes: each volume's labels, and its label map when it has one. */
export function classesBody(rows, labelMapFor = () => ({})) {
  const labels = {};
  for (const row of rows) {
    (labels[row.source] ??= new Set()).add(String(row.label ?? ''));
  }
  const maps = {};
  for (const source of Object.keys(labels)) {
    const map = labelMapFor(source) ?? {};
    if (Object.keys(map).length) maps[source] = map;
  }
  return { labels: Object.fromEntries(Object.entries(labels).map(([k, v]) => [k, [...v]])), label_maps: maps };
}

const classCache = new Map();  // the body as text -> the server's answer (a promise)

/**
 * Each row's class (`row.cell_class`) under its volume's label map, asked of the
 * server once per set of labels and maps; nothing is read from Viking.
 */
export async function resolveClasses(rows, { api, labelMapFor = () => ({}) } = {}) {
  if (!rows.length) return rows;
  const body = classesBody(rows, labelMapFor);
  const key = JSON.stringify(body);
  if (!classCache.has(key)) {
    if (classCache.size > 20) classCache.clear();
    classCache.set(key, api.labelClasses(body).catch((error) => { classCache.delete(key); throw error; }));
  }
  const { classes } = await classCache.get(key);
  for (const row of rows) row.cell_class = classes?.[row.source]?.[String(row.label ?? '')] ?? '';
  return rows;
}

/** How a cell is named in a group's member list: its ID and its volume. */
export const memberName = (row) => `c${row.id} (${row.volume ?? row.source})`;

/**
 * The rows in groups: `{ groups: [{ name, rows }], left: rows }`, the groups in
 * alphabetical order (numbers as numbers), the rows with no group left out.
 */
export function assignGroups(rows, groupBy, cellGroups = {}) {
  const byName = new Map();
  const left = [];
  for (const row of rows) {
    const name = groupName(row, groupBy, cellGroups);
    if (!name) { left.push(row); continue; }
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(row);
  }
  const names = [...byName.keys()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return { groups: names.map((name) => ({ name, rows: byName.get(name) })), left };
}

/** The groups in words: each with its cells, then what was left out. */
export function groupsText(assigned, groupBy) {
  const parts = assigned.groups.map((g) => `${g.name} (${g.rows.length}): ${g.rows.map(memberName).join(', ')}`);
  if (assigned.left.length) {
    const why = { label: 'no label', class: 'no class' }[groupBy] ?? 'no group typed';
    parts.push(`left out (${why}): ${assigned.left.map(memberName).join(', ')}`);
  }
  return parts.join(' · ');
}

/** A p value as a paper prints it. */
export function pText(p) {
  if (p === null || p === undefined || Number.isNaN(p)) return '—';
  if (p < 0.0001) return '< 0.0001';
  return p < 0.001 ? p.toExponential(1) : p.toFixed(3);
}

const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * The POST body of /api/stats/compare: for each chosen measure (`{ name, get }`,
 * `get(row)` its number), each group's values and who each is.
 */
export function compareBody(measures, assigned, { nBoot = 10000 } = {}) {
  return {
    unit: 'cell',
    n_boot: nBoot,
    measures: measures.map((m) => ({
      name: m.name,
      groups: assigned.groups.map((g) => ({
        name: g.name,
        values: g.rows.map((row) => finite(m.get(row))),
        members: g.rows.map(memberName),
      })),
    })),
  };
}

// -- composition shares as measures (2.117.0) --------------------------------------

/** The body of POST /api/composition/cells for the shares of one side, by partner class. */
export function sharesBody(rows, side, labelMapFor = () => ({})) {
  const volumes = [...new Set(rows.map((r) => r.source))];
  return {
    cells: rows.map((r) => ({ source: r.source, id: r.id })),
    side,
    group_by: 'class',
    ipl_method: 'column',
    share: 'ShareOfIdentified_pct',
    label_maps: Object.fromEntries(volumes.map((v) => [v, labelMapFor(v) ?? {}])
      .filter(([, map]) => Object.keys(map).length)),
    colors: {},
  };
}

/**
 * The composition comparisons (`{ input, output }`, /api/composition/cells' answers) as
 * measures: each identified partner class a share of the identified, per cell, in %.
 */
export function shareMeasures(reports) {
  const out = [];
  for (const [side, prefix, words] of [['input', 'in', 'Inputs from'], ['output', 'out', 'Outputs onto']]) {
    const report = reports?.[side];
    if (!report) continue;
    const position = new Map((report.cells ?? []).map((c, k) => [cellKey(c.source, c.neuron_id), k]));
    for (const r of report.rows ?? []) {
      if (!r.identified || !r.values?.some((v) => v !== null && v !== undefined)) continue;
      out.push({
        name: `${prefix}:${r.group}`,
        label: `${words} ${r.group} (%)`,
        family: 'Composition',
        help: `${words} ${r.group}: its share of the cell's identified ${side === 'input' ? 'inputs' : 'outputs'}, `
          + 'each synapse once per partner (Input composition, by partner class, under this browser\'s label map)',
        get: (row) => {
          const k = position.get(cellKey(row.source, row.id));
          return k === undefined ? null : (r.values[k] ?? null);
        },
      });
    }
  }
  return out;
}

const shareCache = new Map();  // the two bodies as text -> { input, output } (a promise)

/** Both sides' compositions of `rows`, asked once per set of cells and label maps. */
export async function loadShares(rows, { api, labelMapFor = () => ({}) } = {}) {
  const bodies = { input: sharesBody(rows, 'input', labelMapFor), output: sharesBody(rows, 'output', labelMapFor) };
  const key = JSON.stringify(bodies);
  if (!shareCache.has(key)) {
    if (shareCache.size > 8) shareCache.clear();
    shareCache.set(key, Promise.all([api.compositionCells(bodies.input), api.compositionCells(bodies.output)])
      .then(([input, output]) => ({ input, output }))
      .catch((error) => { shareCache.delete(key); throw error; }));
  }
  return shareCache.get(key);
}

// -- per-group summaries (2.117.0) ---------------------------------------------------

/** One group's numbers as the workbook gives them: n, mean, SD (n − 1), CV in %. */
export function describe(values) {
  const v = values.map(finite).filter((x) => x !== null);
  const n = v.length;
  if (!n) return { n: 0, mean: null, sd: null, cv: null };
  const mean = v.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : null;
  return { n, mean, sd, cv: sd === null || mean === 0 ? null : (100 * sd) / Math.abs(mean) };
}

/**
 * The Loaded cells table a row per group: `[{ name, cells, volumes, stats: { key: describe } }]`
 * for `columns` (`[{ key, get? }]`), the groups in `assignGroups`' order.
 */
export function groupTable(assigned, columns) {
  return assigned.groups.map((g) => ({
    name: g.name,
    cells: g.rows.length,
    volumes: [...new Set(g.rows.map((r) => r.volume ?? r.source))].join(', '),
    stats: Object.fromEntries(columns.map((c) => [c.key, describe(g.rows.map((r) => (c.get ? c.get(r) : r[c.key])))])),
  }));
}

/** A group's number in a cell of that table: "mean ± SD", the SD to the mean's decimals, or "—". */
export function groupCellText({ n, mean, sd }) {
  if (!n) return '—';
  const shown = fmtNum(mean);
  if (sd === null) return shown;
  const decimals = /^-?\d+$/.test(shown) ? 0 : (shown.split('.')[1] ?? '').replace(/e.*/, '').length;
  return `${shown} ± ${/e/.test(shown) ? fmtNum(sd) : sd.toFixed(decimals)}`;
}

/** Its hover: the cells with a value and the CV. */
export function groupCellTitle({ n, cv }, cells) {
  return `n = ${n} of ${cells} cell${cells === 1 ? '' : 's'}${cv === null ? '' : ` · CV ${cv.toFixed(1)} %`}`;
}

/**
 * The body of POST /api/stats/summary.{csv,xlsx}: every cell with its group under
 * `groupBy` (blank: in none) and every measure's number.
 */
export function summaryBody(rows, measures, groupBy, cellGroups = {}) {
  return {
    group_by: groupBy,
    measures: measures.map((m) => ({ name: m.name, label: m.label ?? '', family: m.family ?? 'Morphology' })),
    cells: rows.map((row) => ({
      volume: row.source, id: Number(row.id), label: String(row.label ?? '').slice(0, 200),
      group: groupName(row, groupBy, cellGroups).slice(0, MAX_GROUP_NAME),
      values: Object.fromEntries(measures.map((m) => [m.name, finite(m.get(row))])),
    })),
  };
}

/** Whether at least two groups have a value of some measure: there is something to test. */
export function enoughGroups(assigned, measures) {
  return measures.some((m) => assigned.groups.filter((g) => g.rows.some((row) => finite(m.get(row)) !== null)).length >= 2);
}

/** A number with as many digits as its size needs. */
export function fmtNum(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  if (Number.isInteger(v)) return String(v);
  const a = Math.abs(v);
  if (a >= 1000) return v.toFixed(0);
  if (a >= 100) return v.toFixed(1);
  if (a >= 1) return v.toFixed(2);
  if (a === 0) return '0';
  return v.toPrecision(2);
}

const interval = (low, high) => (low === null || high === null || low === undefined || high === undefined
  ? '' : ` [${fmtNum(low)}, ${fmtNum(high)}]`);

/** The statistic as a paper prints it: "U = 3", "t = −2.10, df 5.3", "H = 7.20, df 2". */
export function statText(row) {
  if (row.statistic === null || row.statistic === undefined) return '—';
  const df = row.df === null || row.df === undefined ? ''
    : `, df ${Number.isInteger(row.df) ? row.df : row.df.toFixed(1)}`;
  return `${row.statistic_name} = ${fmtNum(row.statistic)}${df}`;
}

/** The effect size with its interval, named. */
export function effectText(row) {
  if (row.effect_size === null || row.effect_size === undefined) return '—';
  return `${row.effect_name} ${fmtNum(row.effect_size)}${interval(row.effect_ci_low, row.effect_ci_high)}`;
}

/** The difference A − B (of means or medians) with its interval, or ''. */
export function differenceText(row) {
  if (!row.difference_name || row.difference === null || row.difference === undefined) return '';
  return `${row.difference_name} ${fmtNum(row.difference)}${interval(row.difference_ci_low, row.difference_ci_high)}`;
}

/** The test rows shown for the chosen test: its rows, and Kruskal–Wallis's whatever is chosen. */
export function shownTests(body, test) {
  return (body?.tests ?? []).filter((t) => t.test === test || t.test === 'Kruskal–Wallis');
}

/** A small p: Holm's below 0.05. */
const significant = (row) => row.p_holm !== null && row.p_holm !== undefined && row.p_holm < 0.05;

/** The tests table's rows: `{ cells, significant, note }`. */
export function testRows(body, test, labelOf = (name) => name) {
  return shownTests(body, test).map((t) => ({
    significant: significant(t),
    note: t.note ?? '',
    cells: [
      labelOf(t.measure),
      t.test === 'Kruskal–Wallis' ? `${t.comparison} (Kruskal–Wallis)` : t.comparison,
      t.test === 'Kruskal–Wallis' ? String(t.n_a) : `${t.n_a} · ${t.n_b}`,
      statText(t), pText(t.p), pText(t.p_holm), effectText(t), differenceText(t) || '—',
    ],
  }));
}

/** The groups table's rows: each measure's each group. */
export function summaryRows(body, labelOf = (name) => name) {
  return (body?.summary ?? []).map((s) => ({
    empty: !s.n,
    members: s.members ?? '',
    cells: [
      labelOf(s.measure), s.group, String(s.n),
      s.n ? `${fmtNum(s.mean)}${s.sd === null || s.sd === undefined ? '' : ` ± ${fmtNum(s.sd)}`}` : '—',
      s.cv_pct === null || s.cv_pct === undefined ? '—' : `${s.cv_pct.toFixed(1)} %`,
      s.n ? `${fmtNum(s.median)} [${fmtNum(s.q1)}, ${fmtNum(s.q3)}]` : '—',
      s.mean_ci_low === null || s.mean_ci_low === undefined ? '—' : interval(s.mean_ci_low, s.mean_ci_high).trim(),
    ],
  }));
}

export const SUMMARY_HEADINGS = [
  ['Measure'], ['Group'], ['n', 'Values with a number: a cell without one is left out of this measure'],
  ['Mean ± SD', 'SD with n − 1'], ['CV', 'SD over the mean'], ['Median [Q1, Q3]', 'The quartiles'],
  ['Mean 95 % CI', 'Percentile bootstrap; none for a group under 3'],
];
export const TEST_HEADINGS = [
  ['Measure', 'What was measured on each cell or synapse'], ['Comparison', 'Group A vs group B: differences and effect sizes are A minus B'],
  ['n', 'Values compared: group A · group B, or every group together for Kruskal–Wallis'],
  ['Statistic', 'The number the test computes from the values, by its usual letter, with its degrees of freedom (df) where it has them'],
  ['p', 'How likely a difference at least this large would be if the groups did not differ, for this test alone'], ['p (Holm)', 'Adjusted across this table for this test: the p to read when several measures or pairs are tested'],
  ['Effect size [95 % CI]', 'Bootstrapped interval; none when a group has under 3'],
  ['Difference A − B [95 % CI]', 'Group A\'s mean or median minus group B\'s, in the measure\'s own unit. '
    + 'If the interval includes 0, the groups may not differ'],
];

// -- the DOM -----------------------------------------------------------------------
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

function browserStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

function select(entries, value, onChange) {
  const box = el('select');
  for (const [key, label, help] of entries) {
    const option = el('option', '', label);
    option.value = String(key);
    option.selected = String(key) === String(value);
    if (help) option.title = help;
    box.append(option);
  }
  box.addEventListener('change', () => onChange(box.value));
  return box;
}

function table(headings, rows, { textColumns = [] } = {}) {
  const out = el('table', 'metrics compare-groups');
  const head = el('tr');
  headings.forEach(([label, help], k) => {
    const th = el('th', textColumns.includes(k) ? 'text' : '', label);
    if (help) explain(th, help);
    head.append(th);
  });
  out.append(el('thead'));
  out.tHead.append(head);
  const body = el('tbody');
  for (const row of rows) body.append(row);
  out.append(body);
  const scroll = el('div', 'report-scroll');
  scroll.append(out);
  return scroll;
}

function rowOf(cells, textColumns) {
  const tr = el('tr');
  cells.forEach((value, k) => tr.append(el('td', textColumns.includes(k) ? 'text' : '', value)));
  return tr;
}

/**
 * The two tables of a comparison (groups, then the tests of `test`), its warnings
 * and how it is computed, as one element.  `onTest(test)` is called when the
 * person picks another test.
 */
export function comparisonTables(body, { test = DEFAULT_SETTINGS.test, labelOf = (n) => n, onTest = null } = {}) {
  const box = el('div', 'compare-results');
  for (const warning of body.warnings ?? []) box.append(el('p', 'error', warning));
  // One measure (the Synapse distance card's): named once, not on every row.
  const measures = new Set((body.summary ?? []).map((s) => s.measure));
  const single = measures.size === 1;
  const drop = (list) => (single ? list.slice(1) : list);
  const textColumns = single ? [0] : [0, 1];
  const pick = el('label', 'field', 'Test ');
  const chooser = select(TEST_CHOICES, test, (value) => onTest?.(value));
  helpOn(chooser, TEST_CHOICES.find(([k]) => k === test)?.[2] ?? '');
  pick.append(chooser);
  const tools = el('div', 'card-tools');
  tools.append(pick, el('span', 'muted', `n counts ${body.unit === 'synapse' ? 'synapses of this cell' : 'cells'}`
    + ` · ${Number(body.n_boot).toLocaleString('en-US')} bootstrap resamples, seed ${body.seed}`));
  box.append(tools);
  if (single) box.append(el('p', 'muted', labelOf([...measures][0])));
  const tests = testRows(body, test, labelOf);
  if (tests.length) {
    const holm = TEST_HEADINGS.findIndex(([label]) => label === 'p (Holm)') - (single ? 1 : 0);
    box.append(table(drop(TEST_HEADINGS), tests.map((r) => {
      const tr = rowOf(drop(r.cells), textColumns);
      tr.cells[holm]?.classList.add('holm');
      if (r.significant) tr.classList.add('significant');
      if (r.note) helpOn(tr, r.note);
      return tr;
    }), { textColumns }));
  } else {
    box.append(el('p', 'muted', 'No test: it needs two groups with values.'));
  }
  box.append(table(drop(SUMMARY_HEADINGS), summaryRows(body, labelOf).map((r) => {
    const tr = rowOf(drop(r.cells), textColumns);
    if (r.members) helpOn(tr, r.members);
    if (r.empty) tr.classList.add('muted');
    return tr;
  }), { textColumns }));
  const how = el('details', 'how');
  how.append(el('summary', '', 'How these are computed'));
  for (const line of body.about ?? []) how.append(el('p', '', line));
  box.append(how);
  return box;
}

/**
 * A drawer of `body`'s tables (the Synapse distance card's groups of synapses),
 * opened or closed as it was last and showing the test last chosen, in this browser.
 */
export function comparisonDrawer(body, { storage = browserStorage(), labelOf = (n) => n, title = 'Compare groups',
  help = '' } = {}) {
  const drawer = el('details', 'compare-groups');
  const summary = el('summary', '', title);
  if (help) helpOn(summary, help);
  drawer.append(summary);
  drawer.open = readCompareSettings(storage).distanceOpen;
  const draw = () => {
    const settings = readCompareSettings(storage);
    drawer.replaceChildren(summary, comparisonTables(body, {
      test: settings.test, labelOf,
      onTest: (test) => { writeCompareSettings(storage, { ...readCompareSettings(storage), test }); draw(); },
    }));
  };
  drawer.addEventListener('toggle', () => {
    const settings = readCompareSettings(storage);
    if (settings.distanceOpen !== drawer.open) writeCompareSettings(storage, { ...settings, distanceOpen: drawer.open });
  });
  draw();
  return drawer;
}

/** A download link that calls `fetch()` and shows its failure in `failed`. */
function downloadLink(label, help, failed, fetch) {
  const link = el('a', 'muted', label);
  link.href = '#';
  helpOn(link, help);
  link.addEventListener('click', async (event) => {
    event.preventDefault();
    failed.hidden = true;
    try {
      await fetch();
    } catch (error) {
      failed.textContent = `${label}: ${error?.detail || error?.message || String(error)}`;
      failed.hidden = false;
    }
  });
  return link;
}

/**
 * The Loaded cells card's drawer: fill `node` (a <details>) for the cells `rows`
 * (`{ source, id, label, volume, ... }`, the card's rows) and the `measures` that can
 * be compared (`[{ name, label, get }]`).  Returns `{ redraw }`, for when a row's
 * group is typed; the drawer asks the server only while it is open (the classes of the
 * cells' labels, which read nothing from Viking, also while it is shut).
 * `labelMapFor(source)` is the Input composition card's label map of a volume;
 * `onSettings()` is called after the person changes a choice here.
 */
export function fillCompareGroups(node, rows, { api, measures, storage = browserStorage(), labelMapFor = () => ({}),
  onSettings = null }) {
  const base = measures.map((m) => m.name);
  const known = (name) => base.includes(name) || SHARE_MEASURE.test(name);
  let run = 0;
  const draw = async () => {
    const mine = ++run;
    const settings = readCompareSettings(storage, known);
    const summary = node.querySelector(':scope > summary');
    node.replaceChildren(summary);
    const save = (patch) => { writeCompareSettings(storage, { ...settings, ...patch }); onSettings?.(); draw(); };
    const failed = el('p', 'error');
    failed.hidden = true;

    const controls = el('div', 'card-tools');
    const by = el('label', 'field', 'Group by ');
    by.append(select(GROUP_BY, settings.groupBy, (value) => save({ groupBy: value })));
    helpOn(by, GROUP_BY.find(([k]) => k === settings.groupBy)?.[2] ?? '');
    const shares = el('label', 'chip');
    const sharesBox = el('input');
    sharesBox.type = 'checkbox';
    sharesBox.checked = settings.shares;
    sharesBox.addEventListener('change', () => save({ shares: sharesBox.checked }));
    helpOn(shares, 'Add each cell\'s shares of inputs from and outputs onto each partner class as measures: '
      + 'Input composition\'s numbers, under this browser\'s label map. Asks Viking for every loaded cell\'s '
      + `synapses and partners (at most ${MAX_SHARE_CELLS} cells).`);
    shares.append(sharesBox, document.createTextNode(' Composition shares'));
    controls.append(by, shares);
    node.append(controls);

    if (settings.groupBy === 'class') {
      try {
        await resolveClasses(rows, { api, labelMapFor });
      } catch (error) {
        if (mine !== run) return;
        node.append(el('p', 'error', `The cells' classes could not be read: ${error?.detail || error?.message || String(error)}`));
        return;
      }
      if (mine !== run) return;
    }

    let all = measures;
    let sharesNote = '';
    if (settings.shares && node.open) {
      if (rows.length > MAX_SHARE_CELLS) {
        sharesNote = `Composition shares: at most ${MAX_SHARE_CELLS} cells at once; ${rows.length} are loaded.`;
      } else {
        const status = el('p', 'muted', 'Reading the cells\' compositions…');
        node.append(status);
        try {
          all = [...measures, ...shareMeasures(await loadShares(rows, { api, labelMapFor }))];
        } catch (error) {
          sharesNote = `Composition shares could not be read: ${error?.detail || error?.message || String(error)}`;
        }
        if (mine !== run) return;
        status.remove();
      }
    }
    if (sharesNote) node.append(el('p', 'error', sharesNote));
    const labelOf = (name) => all.find((m) => m.name === name)?.label ?? name;

    const chips = el('div', 'compare-measures');
    for (const [family, list] of [['Measures: ', all.filter((m) => !SHARE_MEASURE.test(m.name))],
      ['Composition: ', all.filter((m) => SHARE_MEASURE.test(m.name))]]) {
      if (!list.length) continue;
      const line = el('div', 'compare-measure-line');
      line.append(el('span', 'muted', family));
      for (const m of list) {
        const chip = el('label', 'chip');
        const box = el('input');
        box.type = 'checkbox';
        box.checked = settings.measures.includes(m.name);
        box.addEventListener('change', () => save({
          measures: box.checked ? [...settings.measures, m.name] : settings.measures.filter((n) => n !== m.name),
        }));
        helpOn(chip, m.help ?? m.name);
        chip.append(box, document.createTextNode(` ${m.label}`));
        line.append(chip);
      }
      chips.append(line);
    }
    node.append(chips);

    const cellGroups = readCellGroups(storage);
    const assigned = assignGroups(rows, settings.groupBy, cellGroups);
    node.append(el('p', 'muted', groupsText(assigned, settings.groupBy) || 'No cell is in a group.'));
    if (assigned.groups.length) {
      // Every measure per group (C2), whether or not two groups can be tested.
      const every = el('div', 'actions');
      every.append(el('span', 'muted', 'Every measure per group: '));
      const sum = () => summaryBody(rows, all, settings.groupBy, cellGroups);
      every.append(
        downloadLink('Summary .xlsx', 'Every measure of every cell, per group: a row per group (mean, SD, CV, n), '
          + 'a row per measure and group (n, mean, SD, SEM, CV, median, quartiles, range, the cells), a row per cell, '
          + 'and an About sheet with each volume\'s place in the retina', failed,
        () => api.groupSummaryFile('xlsx', sum(), 'by_group', `summary-by-${settings.groupBy}.xlsx`)),
        downloadLink('By group .csv', 'A row per group: each measure\'s mean, SD, CV and n', failed,
          () => api.groupSummaryFile('csv', sum(), 'by_group', `summary-by-${settings.groupBy}.csv`)),
      );
      node.append(every, failed);
    }
    const chosen = all.filter((m) => settings.measures.includes(m.name));
    if (!chosen.length) {
      node.append(el('p', 'muted', 'Pick at least one measure.'));
      return;
    }
    if (!enoughGroups(assigned, chosen)) {
      node.append(el('p', 'muted', settings.groupBy === 'mine'
        ? 'Type a group in at least two rows\' Group column (two different names), or group by label, volume or class.'
        : 'Two groups with a value are needed to compare.'));
      return;
    }
    if (!node.open) return;
    const body = compareBody(chosen, assigned);
    const status = el('p', 'muted', 'Comparing…');
    node.append(status);
    let result;
    try {
      result = await api.compareGroups(body);
    } catch (error) {
      if (mine !== run) return;
      status.className = 'error';
      status.textContent = `The comparison failed: ${error?.detail || error?.message || String(error)}`;
      return;
    }
    if (mine !== run) return;
    status.remove();
    node.append(comparisonTables(result, { test: settings.test, labelOf, onTest: (test) => save({ test }) }));
    const downloads = el('div', 'actions');
    for (const [fmt, table, label, help] of [
      ['csv', 'tests', 'Tests .csv', 'Every test of every measure and pair, with statistics, p, Holm\'s p, effect sizes and intervals'],
      ['csv', 'summary', 'Groups .csv', 'Each measure\'s groups: n, mean, SD, SEM, CV, median, quartiles, intervals and the cells'],
      ['xlsx', '', 'Both .xlsx', 'Both tables and an About sheet: what each test, effect size and interval is'],
    ]) {
      downloads.append(downloadLink(label, help, failed, () => api.compareGroupsFile(fmt, body, table,
        fmt === 'csv' ? `compare-groups-${table}.csv` : 'compare-groups.xlsx')));
    }
    node.append(downloads, failed);
  };
  if (!node.dataset.compareWired) {
    node.dataset.compareWired = '1';
    // Opened or closed as it was last, in this browser.
    node.open = readCompareSettings(storage, known).open;
    node.addEventListener('toggle', () => {
      const settings = readCompareSettings(storage, known);
      if (settings.open !== node.open) writeCompareSettings(storage, { ...settings, open: node.open });
      if (node.open) draw();
    });
  }
  draw();
  return { redraw: draw };
}
