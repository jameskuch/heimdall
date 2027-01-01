// Connectivity by type (2.107.0; the analysis plan's B1 to B3,
// docs/context/analysis-gaps-plan-2026-12-15.md): the Analyses tab's card for a
// volume's loaded cells and their partners.
//
// - The type matrix: presynaptic group (rows) onto postsynaptic group (columns),
//   showing synapses, connections, synapses per connection, the connection
//   probability between loaded cells, the input fraction, convergence or
//   divergence; a click on a cell gives its numbers, the histogram of synapses per
//   connection and the connections themselves.
// - A threshold: the synapses a connection needs. Moving it asks the server for the
//   tables again from the connections the page holds, not Viking.
// - Shared partners: the partner cells two or more loaded cells share, inputs or
//   outputs, of one group or any, with each pair's Jaccard index.
//
// The server counts (sbfsem.network.type_connectivity); this module draws. Its
// decisions are pure and exported, so node can test them.

import { loadLabelMap } from './composition.js';
import { explain, helpOn } from './helphover.js';

export const SETTINGS_KEY = 'sbfsem:type-connectivity';

/** How cells are grouped, as the server takes it. */
export const GROUP_BY = [
  ['class', 'class', 'The class the label\'s words name (GC, AC, BC, HC, PR), or the class your label map '
    + 'on the Input composition card gives the label. The loaded cells\' own labels are read the same way.'],
  ['label', 'label', 'Each Viking label as written: labels written differently for one type are separate groups.'],
];

const pct = (v) => (v == null || Number.isNaN(v) ? '—' : `${v === 0 ? '0' : (100 * v).toFixed(v < 0.1 ? 1 : 0)} %`);
const num = (v, digits = 1) => (v == null || Number.isNaN(v) ? '—' : Number(v).toFixed(digits));
const sdText = (mean, sd, digits = 1, fmt = num) => (mean == null ? '—'
  : `${fmt(mean, digits)}${sd == null ? '' : ` ± ${fmt(sd, digits)}`}`);

/** What the matrix can show: key, menu label, help, the pair's value and its text. */
export const METRICS = [
  { key: 'synapses', label: 'Synapses', value: (p) => p.synapses, text: (p) => (p.synapses ? String(p.synapses) : ''),
    help: 'Synapses from the row\'s cells onto the column\'s, over every connection that touches a loaded cell.' },
  { key: 'connections', label: 'Connections', value: (p) => p.connections,
    text: (p) => (p.connections ? String(p.connections) : ''),
    help: 'Connected pairs of cells, the row\'s onto the column\'s, that touch a loaded cell.' },
  { key: 'per_connection', label: 'Synapses per connection', value: (p) => p.synapses_per_connection_mean,
    text: (p) => (p.connections ? num(p.synapses_per_connection_mean) : ''),
    help: 'The mean synapses per connection, over those connections.' },
  { key: 'probability', label: 'Connection probability', value: (p) => p.connection_probability,
    text: (p) => (p.pairs_tested ? pct(p.connection_probability) : ''),
    help: 'Of the ordered pairs of distinct loaded cells, a row cell then a column cell, the share that are '
      + 'connected. Only between two loaded cells can one tell that they are not connected.' },
  { key: 'input_fraction', label: 'Input fraction', value: (p) => p.input_fraction_mean,
    text: (p) => (p.input_fraction_n ? pct(p.input_fraction_mean) : ''),
    help: 'Over the loaded column cells: the share of each one\'s input (every input synapse, linked or not) '
      + 'from row cells, the mean.' },
  { key: 'convergence', label: 'Convergence', value: (p) => p.convergence_mean,
    text: (p) => (p.convergence_n ? num(p.convergence_mean) : ''),
    help: 'Over the loaded column cells: how many row cells each receives connections from, the mean.' },
  { key: 'divergence', label: 'Divergence', value: (p) => p.divergence_mean,
    text: (p) => (p.divergence_n ? num(p.divergence_mean) : ''),
    help: 'Over the loaded row cells: how many column cells each makes connections onto, the mean.' },
];

export const SIDES = [
  ['input', 'inputs', 'The cells presynaptic to the loaded cells'],
  ['output', 'outputs', 'The cells the loaded cells are presynaptic to'],
];

/** Which partners the shared table lists: those of two or more loaded cells, or every one. */
export const LISTED = [
  ['2', 'shared by two or more', 'The partners at least two loaded cells have'],
  ['1', 'every partner', 'Every partner of any loaded cell, with each cell\'s synapses'],
];

export const DEFAULT_SETTINGS = Object.freeze({
  groupBy: 'class', metric: 'synapses', threshold: 1, sharedSide: 'input', sharedGroup: '', sharedMin: 2,
});

/** The card's choices in this browser, each checked against what the card offers. */
export function readTypeSettings(storage) {
  let saved = {};
  try {
    const value = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? 'null');
    if (value && typeof value === 'object' && !Array.isArray(value)) saved = value;
  } catch { /* the defaults */ }
  const threshold = Math.round(Number(saved.threshold));
  return {
    groupBy: GROUP_BY.some(([k]) => k === saved.groupBy) ? saved.groupBy : DEFAULT_SETTINGS.groupBy,
    metric: METRICS.some((m) => m.key === saved.metric) ? saved.metric : DEFAULT_SETTINGS.metric,
    threshold: Number.isFinite(threshold) && threshold >= 1 ? Math.min(threshold, 1000) : 1,
    sharedSide: SIDES.some(([k]) => k === saved.sharedSide) ? saved.sharedSide : DEFAULT_SETTINGS.sharedSide,
    sharedGroup: typeof saved.sharedGroup === 'string' ? saved.sharedGroup.slice(0, 200) : '',
    sharedMin: saved.sharedMin === 1 ? 1 : 2,
  };
}

export function writeTypeSettings(storage, settings) {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify({
      groupBy: settings.groupBy, metric: settings.metric, threshold: settings.threshold,
      sharedSide: settings.sharedSide, sharedGroup: settings.sharedGroup, sharedMin: settings.sharedMin,
    }));
    return true;
  } catch { return false; }
}

/** The request for the loaded cells `ids` of `source`. */
export function typeBody(settings, labelMap = {}) {
  return {
    group_by: settings.groupBy, label_map: labelMap, threshold: settings.threshold,
    shared_side: settings.sharedSide, shared_group: settings.sharedGroup, shared_min_cells: settings.sharedMin,
  };
}

/** The request for the tables again, from what the first answer gave. */
export function tablesBody(report, settings, table = 'pairs') {
  return {
    source: report.source, group_by: report.group_by,
    cells: report.cells.filter((c) => !c.error), connections: report.connections,
    threshold: settings.threshold, shared_side: settings.sharedSide, shared_group: settings.sharedGroup,
    shared_min_cells: settings.sharedMin, table,
  };
}

/** The threshold slider's top: the most synapses any connection has, at least 2 and at most 20. */
export function thresholdMax(report) {
  const most = Math.max(0, ...report.connections.map((c) => c.synapses));
  return Math.min(20, Math.max(2, most));
}

/**
 * The matrix: the groups as rows (presynaptic) and columns (postsynaptic) that
 * have a pair, in the server's order, and each pair's value and text.
 */
export function matrixLayout(tables, metricKey) {
  const metric = METRICS.find((m) => m.key === metricKey) ?? METRICS[0];
  const byKey = new Map(tables.pairs.map((p) => [`${p.pre_group}\u0000${p.post_group}`, p]));
  const pre = new Set(tables.pairs.map((p) => p.pre_group));
  const post = new Set(tables.pairs.map((p) => p.post_group));
  const order = tables.groups.length ? tables.groups : [...new Set([...pre, ...post])];
  const rows = order.filter((g) => pre.has(g));
  const cols = order.filter((g) => post.has(g));
  let max = 0;
  const cell = (row, col) => {
    const pair = byKey.get(`${row}\u0000${col}`) ?? null;
    if (!pair) return { pair: null, value: null, text: '' };
    const value = metric.value(pair);
    return { pair, value: value == null || Number.isNaN(value) ? null : value, text: metric.text(pair) };
  };
  const cells = rows.map((row) => cols.map((col) => {
    const c = cell(row, col);
    if (c.text && c.value != null) max = Math.max(max, c.value);
    return c;
  }));
  return { metric, rows, cols, cells, max };
}

/** A pair's numbers in words, at the threshold. */
export function pairText(pair, threshold) {
  const at = threshold > 1 ? ` (connections of at least ${threshold} synapses)` : '';
  const lines = [`${pair.pre_group} onto ${pair.post_group}${at}: ${pair.connections} connection`
    + `${pair.connections === 1 ? '' : 's'}, ${pair.synapses} synapse${pair.synapses === 1 ? '' : 's'}.`];
  if (pair.connections) {
    lines.push(`Synapses per connection ${sdText(pair.synapses_per_connection_mean, pair.synapses_per_connection_sd)}`
      + ` (median ${num(pair.synapses_per_connection_median)}, most ${num(pair.synapses_per_connection_max, 0)}).`);
  }
  lines.push(pair.pairs_tested
    ? `Connection probability ${pct(pair.connection_probability)}: ${pair.pairs_connected} of ${pair.pairs_tested} `
      + 'ordered pairs of loaded cells.'
    : 'Connection probability: no pair of loaded cells to tell from.');
  if (pair.input_fraction_n) {
    lines.push(`Input fraction ${sdText(pair.input_fraction_mean, pair.input_fraction_sd, null, pct)} of each loaded `
      + `${pair.post_group} cell's input (n = ${pair.input_fraction_n}).`);
  }
  if (pair.convergence_n) {
    lines.push(`Convergence ${sdText(pair.convergence_mean, pair.convergence_sd)} ${pair.pre_group} cells onto each `
      + `loaded ${pair.post_group} cell (n = ${pair.convergence_n}).`);
  }
  if (pair.divergence_n) {
    lines.push(`Divergence ${sdText(pair.divergence_mean, pair.divergence_sd)} ${pair.post_group} cells from each `
      + `loaded ${pair.pre_group} cell (n = ${pair.divergence_n}).`);
  }
  return lines;
}

/** The connections of one pair at the threshold, the most synapses first. */
export function pairConnections(connections, preGroup, postGroup, threshold) {
  return connections
    .filter((c) => c.pre_group === preGroup && c.post_group === postGroup && c.synapses >= threshold)
    .sort((a, b) => b.synapses - a.synapses || a.pre_id - b.pre_id || a.post_id - b.post_id);
}

/**
 * How many of `connections` have each number of synapses, from the threshold to
 * the most: `{ synapses, label, count }`. Past `bins` rows, the last pools the
 * rest (`label` "16+").
 */
export function histogram(connections, threshold, bins = 15) {
  if (!connections.length) return [];
  const most = Math.max(...connections.map((c) => c.synapses));
  const last = most - threshold + 1 > bins ? threshold + bins - 1 : most;
  const counts = new Map();
  for (const c of connections) {
    const k = Math.min(c.synapses, last);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const out = [];
  for (let k = threshold; k <= last; k += 1) {
    out.push({ synapses: k, label: k === last && last < most ? `${k}+` : String(k), count: counts.get(k) ?? 0 });
  }
  return out;
}

/**
 * Every partner on the shared side, in a line: how many, how many two or more loaded
 * cells share, and each one's synapses with the loaded cells together (the number a
 * paper pooling a few cells reports).
 */
export function partnersText(tables) {
  const s = tables.partners;
  if (!s || !s.n) return '';
  const who = tables.shared_group ? `${tables.shared_group} cells` : 'partner cells';
  const side = tables.shared_side === 'input' ? 'presynaptic to' : 'postsynaptic to';
  const k = tables.threshold;
  return `${s.n} ${who} ${side} the loaded cells${k > 1 ? ` with at least ${k} synapses` : ''}, `
    + `${s.shared} of them to two or more. Synapses of each with the loaded cells together: `
    + `${sdText(s.synapses_mean, s.synapses_sd, 2)} (median ${num(s.synapses_median)}, most ${num(s.synapses_max, 0)}).`;
}

/** The answer in a line. */
export function summaryText(report, volume) {
  const cells = report.cells.filter((c) => !c.error);
  const n = report.connections.length;
  const synapses = report.connections.reduce((s, c) => s + c.synapses, 0);
  const between = report.connections.filter((c) => c.pre_loaded && c.post_loaded).length;
  return `${cells.length} loaded cell${cells.length === 1 ? '' : 's'} of ${volume}: ${n} connection`
    + `${n === 1 ? '' : 's'} touch${n === 1 ? 'es' : ''} them (${synapses} synapses), ${between} between two loaded cells.`;
}

// ColorBrewer Blues, light to dark, as the Connectivity tab's matrix.
const RAMP = ['#deebf7', '#c6dbef', '#9ecae1', '#6baed6', '#4292c6', '#2171b5', '#08519c', '#08306b'];

/** The background for a value of `t` of the largest (0 to 1), and whether its text should be light. */
export function rampColor(t) {
  const x = Math.min(1, Math.max(0, t)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(x));
  const f = x - i;
  const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
  const a = rgb(RAMP[i]);
  const b = rgb(RAMP[i + 1]);
  const c = a.map((v, k) => Math.round(v + (b[k] - v) * f));
  return { background: `rgb(${c[0]}, ${c[1]}, ${c[2]})`, light: t > 0.55 };
}

// -- the card ------------------------------------------------------------------------
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

function select(entries, value, title) {
  const node = el('select');
  for (const [key, label, help] of entries) {
    const option = el('option', '', label);
    option.value = key;
    if (help) option.title = help;
    node.append(option);
  }
  node.value = value;
  if (title) helpOn(node, title);
  return node;
}

function browserStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

function idButton(source, id, volume, pick) {
  if (!pick) return document.createTextNode(`c${id}`);
  const btn = el('button', 'cx-id', `c${id}`);
  btn.type = 'button';
  helpOn(btn, `Put c${id} (${volume}) in the Structure ID box`);
  btn.addEventListener('click', () => pick(source, id));
  return btn;
}

function tableOf(headings, help = {}) {
  const table = el('table', 'metrics');
  const head = el('tr');
  for (const [label, numeric] of headings) {
    const th = el('th', numeric ? '' : 'text', label);
    if (help[label]) explain(th, help[label]);
    head.append(th);
  }
  table.append(el('thead'), el('tbody'));
  table.tHead.append(head);
  return table;
}

function scroll(node) {
  const holder = el('div', 'report-scroll');
  holder.append(node);
  return holder;
}

/**
 * Fill `card` with the connectivity by type of the loaded cells in `record`'s
 * volume: `loadedCells()` lists every loaded cell (`{ source, id }`).
 */
export async function fillTypeConnectivityCard(card, record, {
  api, volumeName, loadedCells = () => [], pick = null, storage = browserStorage(),
}) {
  const heading = card.firstElementChild;
  card.replaceChildren(heading);
  const volume = volumeName(record.source);
  const settings = readTypeSettings(storage);
  const ids = [...new Set([record.id, ...loadedCells().filter((c) => c.source === record.source).map((c) => c.id)])];
  const again = () => fillTypeConnectivityCard(card, record, { api, volumeName, loadedCells, pick, storage });

  const tools = el('div', 'card-tools');
  const groupField = el('label', 'field', 'Group by ');
  const groupSelect = select(GROUP_BY, settings.groupBy, GROUP_BY.find(([k]) => k === settings.groupBy)?.[2]);
  groupField.append(groupSelect);
  const metricField = el('label', 'field', 'Show ');
  const metricSelect = select(METRICS.map((m) => [m.key, m.label, m.help]), settings.metric);
  metricField.append(metricSelect);
  const thresholdField = el('label', 'field type-threshold');
  const slider = el('input');
  slider.type = 'range';
  slider.min = '1';
  slider.step = '1';
  slider.setAttribute('aria-label', 'Synapses a connection needs');
  const thresholdText = el('span');
  helpOn(thresholdField, 'A connection needs at least this many synapses. One synapse may be an annotation '
    + 'error; watch how the numbers move as it rises. The input a fraction divides by stays every input.');
  thresholdField.append('A connection needs ', slider, ' ', thresholdText);
  tools.append(groupField, metricField, thresholdField);
  card.append(tools);
  groupSelect.addEventListener('change', () => {
    settings.groupBy = groupSelect.value;
    writeTypeSettings(storage, settings);
    again();
  });

  const note = el('p', 'muted', `Asking Viking for the partners of ${ids.length} loaded cell${ids.length === 1 ? '' : 's'}…`);
  card.append(note);
  let report;
  try {
    report = await api.typeConnectivity(record.source, ids, typeBody(settings, loadLabelMap(storage, record.source)));
  } catch (error) {
    note.textContent = error?.detail || error?.message || String(error);
    note.classList.add('error');
    return;
  }
  note.textContent = summaryText(report, volume);
  if (report.answered_from) card.append(el('p', 'error', 'Viking could not be reached: the partners are an older answer.'));
  if (report.labels_missing) card.append(el('p', 'error', 'The partners\' labels could not be had from Viking.'));
  for (const c of report.cells.filter((x) => x.error)) {
    card.append(el('p', 'error', `c${c.neuron_id} (${volume}) left out: ${c.error}`));
  }
  explain(note, 'Every number is about connections that touch a loaded cell: a partner that is not '
    + 'loaded is known only through its synapses with the loaded cells.');
  const top = thresholdMax(report);
  slider.max = String(top);
  settings.threshold = Math.min(settings.threshold, top);
  slider.value = String(settings.threshold);
  const showThreshold = () => {
    const k = Number(slider.value);
    thresholdText.textContent = `${k === 1 ? '1 synapse' : `at least ${k} synapses`}`;
  };
  showThreshold();

  const matrixHolder = el('div');
  const detail = el('div', 'type-detail');
  const sharedHolder = el('div');
  const failed = el('p', 'error');
  failed.hidden = true;
  card.append(matrixHolder, detail, sharedHolder);
  let tables = report.tables;
  let chosen = null;
  const cellsShown = report.cells.filter((c) => !c.error);

  const drawDetail = () => {
    detail.replaceChildren();
    if (!chosen) return;
    const pair = tables.pairs.find((p) => p.pre_group === chosen[0] && p.post_group === chosen[1]);
    if (!pair) { chosen = null; return; }
    for (const line of pairText(pair, tables.threshold)) detail.append(el('p', '', line));
    const list = pairConnections(report.connections, pair.pre_group, pair.post_group, tables.threshold);
    const bins = histogram(list, tables.threshold);
    if (bins.length) {
      const most = Math.max(...bins.map((b) => b.count));
      const hist = el('div', 'type-histogram');
      hist.setAttribute('role', 'img');
      hist.setAttribute('aria-label', `Connections by synapses: ${bins.map((b) => `${b.label}: ${b.count}`).join(', ')}`);
      hist.append(el('div', 'muted', 'Connections by synapses per connection'));
      for (const b of bins) {
        const row = el('div', 'type-hist-row');
        const barBox = el('span', 'type-hist-bar');
        const fill = el('span');
        fill.style.width = `${most ? (100 * b.count) / most : 0}%`;
        barBox.append(fill);
        row.append(el('span', 'type-hist-k', b.label), barBox, el('span', 'type-hist-n', String(b.count)));
        hist.append(row);
      }
      detail.append(hist);
    }
    if (list.length) {
      const table = tableOf([['From', false], ['Label', false], ['Onto', false], ['Label', false],
        ['Synapses', true], ['Of its input', true], ['Types', false]],
      { 'Of its input': 'The connection\'s share of the target\'s input, when the target is loaded' });
      for (const c of list.slice(0, 200)) {
        const tr = el('tr');
        const from = el('td', 'text');
        from.append(idButton(record.source, c.pre_id, volume, pick));
        const onto = el('td', 'text');
        onto.append(idButton(record.source, c.post_id, volume, pick));
        tr.append(from, el('td', 'text', c.pre_label), onto, el('td', 'text', c.post_label),
          el('td', '', String(c.synapses)), el('td', '', c.input_fraction == null ? '—' : pct(c.input_fraction)),
          el('td', 'text', c.types));
        if (c.pre_loaded || c.post_loaded) helpOn(tr, `Counted on ${c.counted_on === 'post' ? 'the target' : 'the source'}`);
        table.tBodies[0].append(tr);
      }
      detail.append(scroll(table));
      if (list.length > 200) detail.append(el('p', 'muted', `${list.length - 200} more in Connections .csv.`));
    }
  };

  const drawMatrix = () => {
    matrixHolder.replaceChildren();
    const layout = matrixLayout(tables, settings.metric);
    if (!layout.rows.length) {
      matrixHolder.append(el('p', 'muted', 'No connection touches the loaded cells.'));
      return;
    }
    const table = el('table', 'metrics type-matrix');
    const head = el('tr');
    const corner = el('th', 'text', 'From ↓ · onto →');
    const measured = `${layout.metric.label}: ${layout.metric.help}`;
    explain(corner, `Rows are presynaptic, columns postsynaptic.\n\n${measured}`);
    metricField.dataset.help = measured;
    head.append(corner);
    for (const col of layout.cols) head.append(el('th', '', col));
    table.append(el('thead'), el('tbody'));
    table.tHead.append(head);
    layout.rows.forEach((row, i) => {
      const tr = el('tr');
      tr.append(el('th', 'text', row));
      layout.cols.forEach((col, j) => {
        const c = layout.cells[i][j];
        const td = el('td', c.text ? 'type-cell' : '', c.text);
        if (c.text && c.value != null && layout.max > 0) {
          const shade = rampColor(c.value / layout.max);
          td.style.background = shade.background;
          td.style.color = shade.light ? '#fff' : '#111';
        }
        if (c.pair) {
          td.tabIndex = 0;
          td.title = `${row} onto ${col}: ${pairText(c.pair, tables.threshold).join(' ')}`;
          const open = () => { chosen = [row, col]; drawDetail(); drawMatrix(); };
          td.addEventListener('click', open);
          td.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } });
          if (chosen && chosen[0] === row && chosen[1] === col) td.classList.add('chosen');
        }
        tr.append(td);
      });
      table.tBodies[0].append(tr);
    });
    matrixHolder.append(scroll(table));
    if (!chosen) matrixHolder.append(el('p', 'muted', 'Click a cell for its numbers and connections.'));
  };

  const drawShared = () => {
    sharedHolder.replaceChildren();
    const h = el('h4', 'type-subhead', 'Shared partners');
    sharedHolder.append(h);
    const row = el('div', 'card-tools');
    const sideField = el('label', 'field', 'Partners on the side of ');
    const sideSelect = select(SIDES, settings.sharedSide);
    sideField.append(sideSelect);
    const groupOf = el('label', 'field', 'of ');
    const groups = [['', 'every group', 'Partners of any group']]
      .concat(tables.groups.map((g) => [g, g, '']));
    const partnerSelect = select(groups, tables.shared_group);
    groupOf.append(partnerSelect);
    const listedField = el('label', 'field', 'listed: ');
    const listedSelect = select(LISTED, String(tables.shared_min_cells ?? 2));
    listedField.append(listedSelect);
    row.append(sideField, groupOf, listedField);
    sharedHolder.append(row);
    const line = partnersText(tables);
    if (line) sharedHolder.append(el('p', 'type-partners', line));
    for (const control of [sideSelect, partnerSelect, listedSelect]) {
      control.addEventListener('change', () => {
        settings.sharedSide = sideSelect.value;
        settings.sharedGroup = partnerSelect.value;
        settings.sharedMin = Number(listedSelect.value) === 1 ? 1 : 2;
        writeTypeSettings(storage, settings);
        refresh();
      });
    }
    if (cellsShown.length < 2 && tables.shared_min_cells !== 1) {
      sharedHolder.append(el('p', 'muted', 'Load a second cell of this volume to see the partners they share.'));
      return;
    }
    const sideWord = tables.shared_side === 'input' ? 'presynaptic to' : 'postsynaptic to';
    const listedWord = tables.shared_min_cells === 1 ? 'any of the loaded cells' : 'at least two loaded cells';
    if (!tables.shared.length) {
      sharedHolder.append(el('p', 'muted', `No partner cell is ${sideWord} ${listedWord} at this threshold.`));
    } else {
      const head = [['Partner', false], ['Label', false], ['Group', false], ['Shared by', true],
        ...tables.cells.map((id) => [`c${id}`, true])];
      const table = tableOf(head, { 'Shared by': 'How many loaded cells have this partner' });
      for (const s of tables.shared.slice(0, 300)) {
        const tr = el('tr', s.partner_loaded ? 'loaded' : '');
        const who = el('td', 'text');
        who.append(idButton(record.source, s.partner_id, volume, pick));
        tr.append(who, el('td', 'text', s.partner_label), el('td', 'text', s.partner_group),
          el('td', '', String(s.shared_by)), ...s.counts.map((n) => el('td', '', n ? String(n) : '')));
        table.tBodies[0].append(tr);
      }
      sharedHolder.append(el('p', 'muted', `Partner cells ${sideWord} ${listedWord}`
        + `${tables.shared_group ? `, of ${tables.shared_group}` : ''}: each loaded cell's synapses with each.`),
      scroll(table));
      if (tables.shared.length > 300) sharedHolder.append(el('p', 'muted', `${tables.shared.length - 300} more in Shared .csv.`));
    }
    if (cellsShown.length < 2) return;
    const jt = tableOf([['Cell', false], ['Cell', false], ['Shared', true], ['In all', true], ['Jaccard', true]],
      { Jaccard: 'The partner cells the two share over all the partner cells either has', 'In all': 'The union' });
    for (const j of tables.jaccard) {
      const tr = el('tr');
      const a = el('td', 'text');
      a.append(idButton(record.source, j.cell_a, volume, pick));
      const b = el('td', 'text');
      b.append(idButton(record.source, j.cell_b, volume, pick));
      tr.append(a, b, el('td', '', String(j.shared)), el('td', '', String(j.union)),
        el('td', '', j.jaccard == null ? '—' : j.jaccard.toFixed(2)));
      jt.tBodies[0].append(tr);
    }
    sharedHolder.append(scroll(jt));
  };

  const files = el('div', 'actions');
  for (const [table, label, help] of [
    ['pairs', 'Type pairs .csv', 'Every type pair\'s numbers at this threshold'],
    ['connections', 'Connections .csv', 'Every connection at this threshold, with its synapses and input fraction'],
    ['shared', 'Shared .csv', 'The shared partners as shown'],
    ['jaccard', 'Jaccard .csv', 'Each pair of loaded cells\' shared partners and index'],
    ['xlsx', 'All .xlsx', 'Every table, the cells, and what each column is'],
  ]) {
    const link = el('a', 'muted', label);
    link.href = '#';
    helpOn(link, `${help}. ${volume}`);
    link.addEventListener('click', async (event) => {
      event.preventDefault();
      failed.hidden = true;
      const fmt = table === 'xlsx' ? 'xlsx' : 'csv';
      const name = `${record.source}-type-connectivity-${settings.threshold}${fmt === 'csv' ? `-${table}.csv` : '.xlsx'}`;
      try {
        await api.typeTablesFile(fmt, tablesBody(report, settings, fmt === 'csv' ? table : 'pairs'), name);
      } catch (error) {
        failed.textContent = `${label}: ${error?.detail || error?.message || String(error)}`;
        failed.hidden = false;
      }
    });
    files.append(link);
  }

  let asking = 0;
  const refresh = async () => {
    const mine = ++asking;
    try {
      const answer = await api.typeTables(tablesBody(report, settings));
      if (mine !== asking) return;
      tables = answer;
      failed.hidden = true;
    } catch (error) {
      if (mine !== asking) return;
      failed.textContent = error?.detail || error?.message || String(error);
      failed.hidden = false;
      return;
    }
    drawMatrix();
    drawDetail();
    drawShared();
  };
  metricSelect.addEventListener('change', () => {
    settings.metric = metricSelect.value;
    writeTypeSettings(storage, settings);
    drawMatrix();
  });
  slider.addEventListener('input', showThreshold);
  slider.addEventListener('change', () => {
    settings.threshold = Number(slider.value);
    writeTypeSettings(storage, settings);
    refresh();
  });

  const about = el('details', 'about');
  about.append(el('summary', '', 'How these are counted'));
  for (const line of [
    'A connection is a presynaptic cell and a postsynaptic cell with at least one chemical synapse between them '
      + '(the …Pre and …Post types; gap junctions, touches and desmosomes are not counted here), at least one '
      + 'of them loaded. Its synapses are counted as contacts (a synapse once per partner) on the target when the '
      + 'target is loaded, and on the source otherwise. A cell\'s synapses onto itself are no connection.',
    'Groups are the classes or labels of the Input composition card, with its label map for this volume; the '
      + 'loaded cells\' own labels are read the same way.',
    ...METRICS.map((m) => `${m.label}: ${m.help}`),
    'Shared partners and the Jaccard index count partner cells with at least the threshold\'s synapses.',
  ]) about.append(el('p', 'muted', line));

  drawMatrix();
  drawShared();
  card.append(files, failed, about);
  if (settings.threshold !== report.tables.threshold) refresh();
}
