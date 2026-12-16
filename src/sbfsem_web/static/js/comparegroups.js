// Compare groups (2.104.0; the analysis plan's A4, docs/context/analysis-gaps-plan-2026-12-15.md):
// the Loaded cells card's drawer puts the loaded cells in groups (the group typed on each row,
// their labels or their volumes), and the server describes each chosen measure per group and
// tests the groups against each other (sbfsem/analysis/compare_stats.py), the cell the unit.
// The Synapse distance card shows the same two tables for its groups of synapses
// (`comparisonTables`).
//
// Pure but `fillCompareGroups` and `comparisonTables`, so node tests it
// (tests/js/test_comparegroups.mjs).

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
});

function readJSON(storage, key) {
  try { return JSON.parse(storage?.getItem(key) ?? 'null'); } catch { return null; }
}

function writeJSON(storage, key, value) {
  try { storage?.setItem(key, JSON.stringify(value)); } catch { /* full or blocked */ }
}

/** The drawer's choices as this browser keeps them, each checked against what can be chosen. */
export function readCompareSettings(storage, known = DEFAULT_MEASURES) {
  const saved = readJSON(storage, SETTINGS_KEY) ?? {};
  const out = { ...DEFAULT_SETTINGS, measures: DEFAULT_MEASURES.filter((m) => known.includes(m)) };
  if (GROUP_BY.some(([k]) => k === saved.groupBy)) out.groupBy = saved.groupBy;
  if (TEST_CHOICES.some(([k]) => k === saved.test)) out.test = saved.test;
  if (Array.isArray(saved.measures)) out.measures = saved.measures.filter((m) => known.includes(m));
  out.open = saved.open === true;
  out.distanceOpen = saved.distanceOpen === true;
  return out;
}

export function writeCompareSettings(storage, settings) {
  writeJSON(storage, SETTINGS_KEY, {
    groupBy: settings.groupBy, test: settings.test, measures: [...settings.measures],
    open: settings.open === true, distanceOpen: settings.distanceOpen === true,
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

/** A row's group under `groupBy`, '' when it has none. `row` is `{ source, id, label, volume }`. */
export function groupName(row, groupBy, cellGroups = {}) {
  if (groupBy === 'label') return String(row.label ?? '').trim();
  if (groupBy === 'volume') return String(row.volume ?? row.source ?? '');
  return cellGroups[cellKey(row.source, row.id)] ?? '';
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
    const why = groupBy === 'label' ? 'no label' : 'no group typed';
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
  ['Measure'], ['Comparison', 'Group A vs group B: differences and effect sizes are A minus B'],
  ['n'], ['Statistic'], ['p'], ['p (Holm)', 'Adjusted across this table for this test: the p to read when several measures or pairs are tested'],
  ['Effect size [95 % CI]', 'Bootstrapped interval; none when a group has under 3'],
  ['Difference A − B [95 % CI]'],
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
    if (help) th.title = help;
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
  chooser.title = TEST_CHOICES.find(([k]) => k === test)?.[2] ?? '';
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
      if (r.note) tr.title = r.note;
      return tr;
    }), { textColumns }));
  } else {
    box.append(el('p', 'muted', 'No test: it needs two groups with values.'));
  }
  box.append(table(drop(SUMMARY_HEADINGS), summaryRows(body, labelOf).map((r) => {
    const tr = rowOf(drop(r.cells), textColumns);
    if (r.members) tr.title = r.members;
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
  if (help) summary.title = help;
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

/**
 * The Loaded cells card's drawer: fill `node` (a <details>) for the cells `rows`
 * (`{ source, id, label, volume, ... }`, the card's rows) and the `measures` that can
 * be compared (`[{ name, label, get }]`).  Returns `{ redraw }`, for when a row's
 * group is typed; the drawer asks the server only while it is open.
 */
export function fillCompareGroups(node, rows, { api, measures, storage = browserStorage() }) {
  const known = measures.map((m) => m.name);
  const labelOf = (name) => measures.find((m) => m.name === name)?.label ?? name;
  let run = 0;
  const draw = async () => {
    const mine = ++run;
    const settings = readCompareSettings(storage, known);
    const summary = node.querySelector(':scope > summary');
    node.replaceChildren(summary);
    const save = (patch) => { writeCompareSettings(storage, { ...settings, ...patch }); draw(); };

    const controls = el('div', 'card-tools');
    const by = el('label', 'field', 'Group by ');
    by.append(select(GROUP_BY, settings.groupBy, (value) => save({ groupBy: value })));
    by.title = GROUP_BY.find(([k]) => k === settings.groupBy)?.[2] ?? '';
    controls.append(by);
    node.append(controls);

    const chips = el('div', 'compare-measures');
    chips.append(el('span', 'muted', 'Measures: '));
    for (const m of measures) {
      const chip = el('label', 'chip');
      const box = el('input');
      box.type = 'checkbox';
      box.checked = settings.measures.includes(m.name);
      box.addEventListener('change', () => save({
        measures: box.checked ? [...settings.measures, m.name] : settings.measures.filter((n) => n !== m.name),
      }));
      chip.title = m.help ?? m.name;
      chip.append(box, document.createTextNode(` ${m.label}`));
      chips.append(chip);
    }
    node.append(chips);

    const assigned = assignGroups(rows, settings.groupBy, readCellGroups(storage));
    node.append(el('p', 'muted', groupsText(assigned, settings.groupBy) || 'No cell is in a group.'));
    const chosen = measures.filter((m) => settings.measures.includes(m.name));
    if (!chosen.length) {
      node.append(el('p', 'muted', 'Pick at least one measure.'));
      return;
    }
    if (!enoughGroups(assigned, chosen)) {
      node.append(el('p', 'muted', settings.groupBy === 'mine'
        ? 'Type a group in at least two rows\' Group column (two different names), or group by label or volume.'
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
    const failed = el('p', 'error');
    failed.hidden = true;
    for (const [fmt, table, label, help] of [
      ['csv', 'tests', 'Tests .csv', 'Every test of every measure and pair, with statistics, p, Holm\'s p, effect sizes and intervals'],
      ['csv', 'summary', 'Groups .csv', 'Each measure\'s groups: n, mean, SD, SEM, CV, median, quartiles, intervals and the cells'],
      ['xlsx', '', 'Both .xlsx', 'Both tables and an About sheet: what each test, effect size and interval is'],
    ]) {
      const link = el('a', 'muted', label);
      link.href = '#';
      link.title = help;
      link.addEventListener('click', async (event) => {
        event.preventDefault();
        failed.hidden = true;
        try {
          await api.compareGroupsFile(fmt, body, table,
            fmt === 'csv' ? `compare-groups-${table}.csv` : 'compare-groups.xlsx');
        } catch (error) {
          failed.textContent = `${label}: ${error?.detail || error?.message || String(error)}`;
          failed.hidden = false;
        }
      });
      downloads.append(link);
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
