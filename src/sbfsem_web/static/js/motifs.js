// Motifs (2.115.0; the analysis plan's B4, docs/context/analysis-gaps-plan-2026-12-15.md):
// the Analyses tab's card for the wiring among a volume's loaded cells.
//
// - The triad census and the reciprocal pairs among the loaded cells, against random
//   networks drawn with each cell's group and connections kept (Milo et al. 2002) or
//   with each group pair's connection rate kept (Song et al. 2005). The comparison is
//   offered only when every loaded cell has enough of its synapses linked to a
//   partner, and three cells or more are loaded; "Compare anyway" draws it regardless.
// - The feed-forward triads (a onto b, b onto c, a onto c) among the loaded cells.
// - Reciprocal pairs with any partner, loaded or not, and the reciprocity by group pair.
// - Each loaded cell's output synapses by the partners each has (PartnersOfSynapse):
//   a ribbon's dyads and triads.
//
// The server counts (sbfsem.network.motifs). The first answer carries every connection
// that touches a loaded cell; another threshold, null or number of random networks
// sends them back (/api/connectivity/motifs/tables), so Viking is asked once. This
// module's decisions are pure and exported, so node can test them.

import { loadLabelMap } from './composition.js';
import { tableCsv } from './coupling.js';
import { explain, helpOn } from './helphover.js';
import { GROUP_BY } from './typeconnectivity.js';

export { GROUP_BY, tableCsv };

export const SETTINGS_KEY = 'sbfsem:motifs';

/** The random networks the loaded cells are compared with: key, label, what it keeps. */
export const NULLS = [
  ['swap', 'Same connections per cell', 'Each random network swaps the targets of two connections whose targets '
    + 'are of one group: every loaded cell keeps its connections in and out, and the groups at the two ends of '
    + 'every connection stay as they are (Milo et al. 2002).'],
  ['pairs', 'Same rate per group pair', 'Each ordered pair of loaded cells is connected at random with the rate '
    + 'the loaded cells of its two groups have (Song et al. 2005): the number of connections varies.'],
];

/** The numbers of random networks offered. */
export const SAMPLES = [200, 1000, 5000, 10000];

export const DEFAULT_SETTINGS = { groupBy: 'class', threshold: 1, null: 'swap', samples: 1000, minLinked: 50 };

const clampInt = (v, lo, hi, fallback) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= lo && n <= hi ? n : fallback;
};

/** The card's choices in this browser, each checked against what the card offers. */
export function readMotifSettings(storage) {
  let saved = {};
  try {
    const value = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? 'null');
    if (value && typeof value === 'object' && !Array.isArray(value)) saved = value;
  } catch { /* the defaults */ }
  const d = DEFAULT_SETTINGS;
  return {
    groupBy: GROUP_BY.some(([k]) => k === saved.groupBy) ? saved.groupBy : d.groupBy,
    threshold: clampInt(saved.threshold, 1, 1000, d.threshold),
    null: NULLS.some(([k]) => k === saved.null) ? saved.null : d.null,
    samples: SAMPLES.includes(saved.samples) ? saved.samples : d.samples,
    minLinked: clampInt(saved.minLinked, 0, 100, d.minLinked),
  };
}

export function writeMotifSettings(storage, settings) {
  try {
    const { groupBy, threshold, samples, minLinked } = settings;
    storage?.setItem(SETTINGS_KEY, JSON.stringify({ groupBy, threshold, null: settings.null, samples, minLinked }));
    return true;
  } catch { return false; }
}

/** The request's options (the grouping, the label map of the cells' volume, the comparison). */
export function motifsBody(settings, labelMap = {}, force = false) {
  return {
    group_by: settings.groupBy, label_map: labelMap, threshold: settings.threshold, null: settings.null,
    samples: settings.samples, min_linked: settings.minLinked / 100, force,
  };
}

/** The body that asks for the tables again from what the page holds: nothing asked of Viking. */
export function tablesBody(report, settings, force = false) {
  return {
    source: report.source, group_by: report.group_by, cells: report.cells, connections: report.connections,
    threshold: settings.threshold, null: settings.null, samples: settings.samples,
    min_linked: settings.minLinked / 100, force,
  };
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const num = (v, digits = 1) => (v == null || Number.isNaN(v) ? '—' : Number(v).toFixed(digits));
const pct = (v) => (v == null || Number.isNaN(v) ? '—' : `${(100 * v).toFixed(v > 0 && v < 0.1 ? 1 : 0)} %`);

/** A p value as text: two significant digits, and "< 0.001" below. */
export function pText(p) {
  if (p == null || Number.isNaN(p)) return '—';
  if (p < 0.001) return '< 0.001';
  return String(Number(p.toPrecision(2)));
}

const motifRow = (report, key) => report.motifs.find((m) => m.Motif === key);

/** The answer in a line. */
export function summaryText(report, volume) {
  const cells = report.cells.length;
  const connections = motifRow(report, 'connections')?.Observed ?? 0;
  const reciprocal = motifRow(report, 'reciprocal')?.Observed ?? 0;
  const feedForward = report.feed_forward.filter((t) => t.Triad === '030T').length;
  const at = report.threshold > 1 ? ` of ${report.threshold} synapses or more` : '';
  return `${plural(cells, 'loaded cell')} of ${volume}: ${plural(connections, 'connection')}${at} among them, `
    + `${plural(reciprocal, 'reciprocal pair')}, ${plural(feedForward, 'feed-forward triad')}; `
    + `${plural(report.reciprocal.length, 'reciprocal pair')} with any partner.`;
}

/**
 * Whether the comparison was drawn and on what: `{ kind, text }`, kind `compared`,
 * `forced` (drawn though the set is not ready), `held` (not drawn; "Compare anyway"
 * can) or `none` (nothing to compare: fewer than two cells or no connection).
 */
export function readinessText(report) {
  const nullLabel = NULLS.find(([k]) => k === report.null)?.[1] ?? report.null;
  const drawn = `${report.samples.toLocaleString('en-US')} random networks (${nullLabel.toLowerCase()})`;
  const fewer = report.samples < report.samples_asked
    ? `, fewer than the ${report.samples_asked.toLocaleString('en-US')} asked so the triads counted stay within bounds`
    : '';
  if (report.compared && report.ready) return { kind: 'compared', text: `Compared with ${drawn}${fewer}.` };
  if (report.compared) {
    return { kind: 'forced', text: `Compared with ${drawn}${fewer}, though the loaded set is not reconstructed `
      + `enough: ${report.why.join('; ')}. Read the comparison as a description of these cells, not of the circuit.` };
  }
  const connections = motifRow(report, 'connections')?.Observed ?? 0;
  if (report.cells.length < 2 || !connections) {
    return { kind: 'none', text: `Nothing to compare: ${report.why.join('; ') || 'no connection among the loaded cells'}.` };
  }
  return { kind: 'held', text: `Not compared with random networks: ${report.why.join('; ')}.` };
}

/** A pattern as the server writes it ("a→b, b→c, a→c") as its connections. */
export function patternEdges(pattern) {
  return String(pattern ?? '').split(',').map((s) => s.trim())
    .map((s) => /^([abc])→([abc])$/.exec(s)).filter(Boolean).map((m) => [m[1], m[2]]);
}

const NODE = { a: [18, 6], b: [6, 26], c: [30, 26] };

/**
 * A motif's picture as SVG text: its cells as dots (a at the top, b and c below; two for
 * a dyad) and each connection an arrow. Built only from the letters a, b and c.
 */
export function motifSvg(pattern, { triad = true } = {}) {
  const edges = patternEdges(pattern);
  const nodes = triad ? ['a', 'b', 'c'] : ['a', 'b'];
  const at = triad ? NODE : { a: [6, 16], b: [30, 16] };
  const both = new Set(edges.map(([f, t]) => `${f}${t}`));
  const lines = edges.map(([from, to]) => {
    const [x1, y1] = at[from];
    const [x2, y2] = at[to];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
    // A reciprocal pair's two arrows sit side by side.
    const off = both.has(`${to}${from}`) ? 1.8 : 0;
    const [ox, oy] = [-uy * off, ux * off];
    const p = (d, side = 0) => [x1 + ux * d + ox - uy * side, y1 + uy * d + oy + ux * side]
      .map((v) => v.toFixed(1));
    const [sx, sy] = p(4);
    const [ex, ey] = p(len - 4);
    const head = [p(len - 4), p(len - 7.5, 2), p(len - 7.5, -2)].map(([x, y]) => `${x},${y}`).join(' ');
    return `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}"/><polygon points="${head}"/>`;
  });
  const dots = nodes.map((n) => `<circle cx="${at[n][0]}" cy="${at[n][1]}" r="2.6"/>`);
  return '<svg class="motif-pic" viewBox="0 0 36 32" width="36" height="32" aria-hidden="true">'
    + `${lines.join('')}${dots.join('')}</svg>`;
}

/**
 * Whether the random networks were drawn and every one came out the same: with few cells,
 * few connections or groups that leave no swap to make, the comparison can say nothing.
 */
export function allAlike(report) {
  return Boolean(report.compared) && report.motifs.every((m) => m.NullSD == null || m.NullSD === 0);
}

/** Whether a motif row stands out from the random networks after Holm's correction. */
export function standsOut(row, alpha = 0.05) {
  return row.PHolm != null && row.PHolm < alpha;
}

/** The motif rows the card shows: the dyads, then each triad that occurs or that the random networks make. */
export function shownMotifs(report) {
  return report.motifs.filter((m) => !/^\d/.test(m.Motif) || m.Motif === '003' || m.Observed > 0
    || (m.NullMean ?? 0) >= 0.05);
}

/** Observed against the random networks, in words, for a row's hover. */
export function motifHover(row) {
  if (row.NullMean == null) return `${row.Name}: ${row.Observed} among the loaded cells (not compared)`;
  const ratio = row.Ratio == null ? '' : `, ${num(row.Ratio, 2)} times as many`;
  return `${row.Name}: ${row.Observed} among the loaded cells; ${num(row.NullMean, 2)} ± ${num(row.NullSD, 2)} `
    + `in the random networks${ratio}. More often in ${pText(row.PHigh)} of them, fewer in ${pText(row.PLow)}.`;
}

/** A loaded cell's synapses linked to a partner, as text. */
export function linkedText(cell) {
  if (!cell.Synapses) return '—';
  return `${cell.SynapsesLinked} of ${cell.Synapses} (${pct(cell.Linked)})`;
}

/** A synapse-partner row's dyads and triads, in a line. */
export function partnerCountsText(row) {
  const linked = row.Synapses - row.Unlinked;
  if (!linked) return 'none linked';
  return [['OnePartner', 'one partner'], ['TwoPartners', 'two'], ['ThreePartners', 'three'], ['FourOrMore', 'four or more']]
    .filter(([k]) => row[k]).map(([k, label]) => `${row[k]} with ${label}`).join(', ');
}

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

function browserStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

function saveText(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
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

function field(label, control, help) {
  const wrap = el('label', 'field', `${label} `);
  helpOn(wrap, help);
  wrap.append(control);
  return wrap;
}

function selectOf(options, value) {
  const select = el('select');
  for (const [key, label, help] of options) {
    const option = el('option', '', label);
    option.value = String(key);
    if (help) option.title = help;
    select.append(option);
  }
  select.value = String(value);
  return select;
}

function numberInput(value, min, max, step = 1) {
  const input = el('input');
  Object.assign(input, { type: 'number', min: String(min), max: String(max), step: String(step), value: String(value) });
  input.style.width = '4.5em';
  return input;
}

/**
 * Fill `card` with the motifs among the loaded cells of `record`'s volume:
 * `loadedCells()` lists every loaded cell (`{ source, id }`).
 */
export async function fillMotifsCard(card, record, {
  api, volumeName, loadedCells = () => [], pick = null, storage = browserStorage(),
}) {
  const heading = card.firstElementChild;
  card.replaceChildren(heading);
  const volume = volumeName(record.source);
  const settings = readMotifSettings(storage);
  const ids = [...new Set([record.id, ...loadedCells().filter((c) => c.source === record.source).map((c) => c.id)])];
  const again = () => fillMotifsCard(card, record, { api, volumeName, loadedCells, pick, storage });
  let force = false;
  let first = null;
  let shown = null;
  let asking = 0;

  const tools = el('div', 'card-tools');
  const groupSelect = selectOf(GROUP_BY, settings.groupBy);
  const threshold = numberInput(settings.threshold, 1, 1000);
  const nullSelect = selectOf(NULLS, settings.null);
  const samples = selectOf(SAMPLES.map((n) => [n, n.toLocaleString('en-US')]), settings.samples);
  const minLinked = numberInput(settings.minLinked, 0, 100, 5);
  tools.append(
    field('Group by', groupSelect, 'Group the cells by class or by label: the random networks keep each cell\'s group'),
    field('Synapses ≥', threshold, 'The synapses a connection needs to count, one way: 1 counts every connection'),
    field('Random networks', nullSelect, NULLS.find(([k]) => k === settings.null)?.[2] ?? ''),
    field('×', samples, 'How many random networks to draw. More give finer p values and take longer.'),
    field('Linked ≥', minLinked, 'The share of each loaded cell\'s synapses that must be linked to a partner '
      + 'before the comparison is offered, in percent'),
  );
  card.append(tools);
  const note = el('p', 'muted', `Asking Viking for the connections of ${plural(ids.length, 'loaded cell')}…`);
  const out = el('div');
  card.append(note, out);

  const labelMap = loadLabelMap(storage, record.source);
  const draw = (report) => {
    shown = report;
    note.classList.remove('error');
    note.textContent = summaryText(report, volume);
    out.replaceChildren();
    drawReport(out, report, first, { record, volume, pick, ids, api, settings,
      compareAnyway: () => { force = true; retable(); } });
  };
  const retable = async () => {
    if (!first) return;
    const mine = ++asking;
    note.classList.remove('error');
    note.textContent = settings.samples >= 5000 ? 'Drawing the random networks…' : 'Counting…';
    let report;
    try {
      report = await api.motifTables(tablesBody(first, settings, force));
    } catch (error) {
      if (mine !== asking) return;
      note.textContent = error?.detail || error?.message || String(error);
      note.classList.add('error');
      return;
    }
    if (mine !== asking) return;
    draw({ ...report, synapse_partners: first.synapse_partners, partner_sets: first.partner_sets,
      connections: first.connections });
  };
  const changed = (refetch) => {
    settings.groupBy = groupSelect.value;
    settings.threshold = clampInt(Number(threshold.value), 1, 1000, settings.threshold);
    threshold.value = String(settings.threshold);
    settings.null = nullSelect.value;
    helpOn(nullSelect.parentElement, NULLS.find(([k]) => k === settings.null)?.[2] ?? '');
    settings.samples = Number(samples.value);
    settings.minLinked = clampInt(Number(minLinked.value), 0, 100, settings.minLinked);
    minLinked.value = String(settings.minLinked);
    writeMotifSettings(storage, settings);
    if (refetch) again(); else retable();
  };
  groupSelect.addEventListener('change', () => changed(true));
  for (const control of [threshold, nullSelect, samples, minLinked]) {
    control.addEventListener('change', () => changed(false));
  }

  try {
    first = await api.motifs(record.source, ids, motifsBody(settings, labelMap));
  } catch (error) {
    note.textContent = error?.detail || error?.message || String(error);
    note.classList.add('error');
    return;
  }
  if (first.answered_from) card.insertBefore(el('p', 'error', 'Viking could not be reached: the partners are an older answer.'), out);
  if (first.labels_missing) card.insertBefore(el('p', 'error', 'The partners\' labels could not be had from Viking.'), out);
  for (const m of first.missing) card.insertBefore(el('p', 'error', `c${m.neuron_id} (${volume}) left out: ${m.error}`), out);
  draw(first);

  const files = el('div', 'actions');
  const failed = el('p', 'error');
  failed.hidden = true;
  for (const [name, label, help] of [
    ['motifs', 'Motifs .csv', 'The dyads and triads among the loaded cells, and the random networks\' counts'],
    ['cells', 'Cells .csv', 'Each loaded cell: synapses linked, connections among the loaded cells, partners'],
    ['feed_forward', 'Feed-forward .csv', 'Every ordered triad of loaded cells with a onto b, b onto c and a onto c'],
    ['reciprocal', 'Reciprocal .csv', 'Every reciprocal pair with a loaded cell, partners not loaded included'],
    ['synapse_partners', 'Output partners .csv', 'Each loaded cell\'s output synapses by how many partners each has'],
  ]) {
    const link = el('a', 'muted', label);
    link.href = '#';
    helpOn(link, `${help}. ${volume}`);
    link.addEventListener('click', (event) => {
      event.preventDefault();
      saveText(tableCsv(shown, name), `${record.source}-motifs-${ids.length}-cells-${name}.csv`);
    });
    files.append(link);
  }
  const book = el('a', 'muted', 'All .xlsx');
  book.href = '#';
  helpOn(book, `Every table, and what each column is. ${volume}`);
  book.addEventListener('click', async (event) => {
    event.preventDefault();
    failed.hidden = true;
    try {
      await api.motifTablesFile('xlsx', {
        ...tablesBody(first, settings, force), synapse_partners: first.synapse_partners,
        partner_sets: first.partner_sets,
      }, `${record.source}-motifs-${ids.length}-cells.xlsx`);
    } catch (error) {
      failed.textContent = `All .xlsx: ${error?.detail || error?.message || String(error)}`;
      failed.hidden = false;
    }
  });
  files.append(book);
  card.append(files, failed);
}

function drawReport(out, report, first, { record, volume, pick, compareAnyway }) {
  const ready = readinessText(report);
  const line = el('p', ready.kind === 'compared' ? 'muted' : 'motif-warn', ready.text);
  line.dataset.readiness = ready.kind;
  out.append(line);
  if (ready.kind === 'held') {
    const go = el('button', '', 'Compare anyway');
    go.type = 'button';
    helpOn(go, 'Draw the random networks regardless. With partners missing, the counts describe these cells, '
      + 'not the circuit they are part of.');
    go.addEventListener('click', compareAnyway);
    out.append(go);
  }

  // The motifs among the loaded cells.
  out.append(explain(el('h4', 'type-subhead', 'Motifs among the loaded cells'),
    'Only connections between loaded cells count here: a partner that '
    + 'is not loaded is not in the network, so a motif through it is missed, and the random networks keep what '
    + 'the loaded cells have.\n\nLarge reconstructions found reciprocal pairs and some triads more often than such '
    + 'random networks; how often depends on what the random networks keep (Song et al. 2005; Milo et al. 2002).'));
  const motifs = tableOf([['', false], ['Motif', false], ['', false], ['Loaded cells', true], ['Random', true],
    ['Ratio', true], ['z', true], ['p (Holm)', true]], {
    Motif: 'The triad\'s code in Holland and Leinhardt\'s census (MAN: mutual, asymmetric, null pairs)',
    'Loaded cells': 'How often it occurs among the loaded cells: pairs for the first three rows, triples for the rest',
    Random: 'Its mean ± SD in the random networks',
    Ratio: 'The loaded cells\' count over the random networks\' mean',
    z: '(count − mean) / SD; blank when the random networks never vary',
    'p (Holm)': 'Two-sided, from the share of random networks at least as extreme, Holm-corrected across the rows',
  });
  motifs.classList.add('motif-table');
  for (const m of shownMotifs(report)) {
    const tr = el('tr', standsOut(m) ? 'motif-out' : '');
    helpOn(tr, motifHover(m));
    const pic = el('td', 'text');
    pic.innerHTML = motifSvg(m.Pattern, { triad: /^\d/.test(m.Motif) });
    const random = m.NullMean == null ? '—' : `${num(m.NullMean, 2)} ± ${num(m.NullSD, 2)}`;
    tr.append(pic, el('td', 'text', /^\d/.test(m.Motif) ? m.Motif : ''), el('td', 'text', m.Name),
      el('td', '', String(m.Observed)), el('td', '', random), el('td', '', num(m.Ratio, 2)),
      el('td', '', num(m.Z, 2)), el('td', '', pText(m.PHolm)));
    motifs.tBodies[0].append(tr);
  }
  out.append(scroll(motifs));
  if (allAlike(report)) {
    out.append(el('p', 'motif-warn', report.null === 'swap'
      ? 'Every random network came out the same as the loaded cells: no swap of targets between connections whose '
        + 'targets are of one group changes them. Load more cells, group by class rather than label, or choose '
        + 'Same rate per group pair.'
      : 'Every random network came out the same: with these cells, every group pair is connected always or never.'));
  }

  // Each loaded cell.
  out.append(el('h4', 'type-subhead', 'Loaded cells'));
  const cells = tableOf([['Cell', false], ['Label', false], ['Group', false], ['Synapses linked', true],
    ['From loaded', true], ['Onto loaded', true], ['Partners', true], ['Reciprocal', true]], {
    'Synapses linked': 'Its synapses (both sides, gap junctions left out) linked to a partner; the comparison '
      + 'needs the share set in Linked ≥',
    'From loaded': 'Loaded cells with a connection onto it',
    'Onto loaded': 'Loaded cells it has a connection onto',
    Partners: 'Every cell it has a connection with, loaded or not',
    Reciprocal: 'Partners, loaded or not, it has a connection with each way',
  });
  for (const c of report.cells) {
    const tr = el('tr', 'loaded');
    const who = el('td', 'text');
    who.append(idButton(record.source, c.CellID, volume, pick));
    const linked = el('td', '', linkedText(c));
    if (c.Linked != null && c.Linked < report.min_linked) linked.classList.add('motif-low');
    tr.append(who, el('td', 'text', c.Label), el('td', 'text', c.Group), linked,
      el('td', '', String(c.FromLoaded)), el('td', '', String(c.OntoLoaded)), el('td', '', String(c.Partners)),
      el('td', '', String(c.ReciprocalPartners)));
    cells.tBodies[0].append(tr);
  }
  out.append(scroll(cells));

  // Feed-forward triads.
  if (report.feed_forward_groups.length) {
    out.append(el('h4', 'type-subhead', 'Feed-forward triads'));
    const groups = tableOf([['A', false], ['B', false], ['C', false], ['Triads', true], ['Exact', true]], {
      Triads: 'Ordered triples of loaded cells with A onto B, B onto C and A onto C',
      Exact: 'Of those, the ones with no other connection among the three (the census\'s 030T)',
    });
    for (const g of report.feed_forward_groups) {
      const tr = el('tr');
      tr.append(el('td', 'text', g.GroupA), el('td', 'text', g.GroupB), el('td', 'text', g.GroupC),
        el('td', '', String(g.FeedForward)), el('td', '', String(g.Exact)));
      groups.tBodies[0].append(tr);
    }
    out.append(scroll(groups));
    const list = tableOf([['A', false], ['B', false], ['C', false], ['A→B', true], ['B→C', true], ['A→C', true],
      ['Triad', false]], { Triad: 'The triad\'s census code: 030T has no other connection among the three' });
    for (const t of report.feed_forward.slice(0, 100)) {
      const tr = el('tr');
      for (const end of ['A', 'B', 'C']) {
        const td = el('td', 'text');
        td.append(idButton(record.source, t[`Cell${end}`], volume, pick), el('span', 'muted', ` ${t[`Group${end}`]}`));
        tr.append(td);
      }
      tr.append(el('td', '', String(t.SynapsesAB)), el('td', '', String(t.SynapsesBC)),
        el('td', '', String(t.SynapsesAC)), el('td', 'text', t.Triad));
      list.tBodies[0].append(tr);
    }
    out.append(scroll(list));
    if (report.feed_forward.length > 100) out.append(el('p', 'muted', `${report.feed_forward.length - 100} more in Feed-forward .csv.`));
  }

  // Reciprocal pairs with any partner.
  out.append(el('h4', 'type-subhead', 'Reciprocal pairs'));
  if (!report.reciprocal.length) {
    out.append(el('p', 'muted', 'No loaded cell has a connection each way with any partner.'));
  } else {
    const groups = tableOf([['Group', false], ['Partner group', false], ['Connected', true], ['Reciprocal', true],
      ['Reciprocity', true]], {
      Connected: 'Pairs of a loaded cell and a partner of the group with a connection either way',
      Reciprocal: 'Of those, the pairs with a connection each way',
      Reciprocity: 'Reciprocal over connected. A partner not loaded shows only its connections with the '
        + 'loaded cells, so this is the least it can be.',
    });
    for (const g of report.reciprocity) {
      const tr = el('tr');
      tr.append(el('td', 'text', g.GroupA), el('td', 'text', g.GroupB), el('td', '', String(g.ConnectedPairs)),
        el('td', '', String(g.ReciprocalPairs)), el('td', '', pct(g.Reciprocity)));
      groups.tBodies[0].append(tr);
    }
    out.append(scroll(groups));
    const pairs = tableOf([['Cell', false], ['Group', false], ['Partner', false], ['Label', false], ['Group', false],
      ['Onto it', true], ['Back', true]], {
      'Onto it': 'Synapses from the cell onto the partner, and their types on hover',
      Back: 'Synapses from the partner onto the cell, and their types on hover',
    });
    for (const p of report.reciprocal.slice(0, 300)) {
      const tr = el('tr');
      const a = el('td', 'text');
      a.append(idButton(record.source, p.CellA, volume, pick));
      const b = el('td', 'text');
      b.append(idButton(record.source, p.CellB, volume, pick));
      if (p.LoadedB) b.append(el('span', 'muted', ' loaded'));
      const ab = el('td', '', String(p.SynapsesAB));
      ab.title = p.TypesAB;
      const ba = el('td', '', String(p.SynapsesBA));
      ba.title = p.TypesBA;
      tr.append(a, el('td', 'text', p.GroupA), b, el('td', 'text', p.LabelB), el('td', 'text', p.GroupB), ab, ba);
      pairs.tBodies[0].append(tr);
    }
    out.append(scroll(pairs));
    if (report.reciprocal.length > 300) out.append(el('p', 'muted', `${report.reciprocal.length - 300} more in Reciprocal .csv.`));
  }

  // Output synapses by their partners (from the first answer; the threshold does not change them).
  const outputs = (first ?? report).synapse_partners;
  if (outputs.length) {
    out.append(explain(el('h4', 'type-subhead', 'Output synapses by partners'),
      'Each synapse\'s partners are the cells Viking links its structure to, so a partner not traced counts as none.'));
    const table = tableOf([['Cell', false], ['Synapse', false], ['Synapses', true], ['Not linked', true],
      ['Partners each', false], ['Mean', true]], {
      'Not linked': 'Output synapses linked to no partner',
      'Partners each': 'How many partners each linked synapse has: a ribbon onto two is a dyad, onto three a triad',
      Mean: 'Partners per linked synapse',
    });
    for (const r of outputs) {
      const tr = el('tr');
      const who = el('td', 'text');
      who.append(idButton(record.source, r.CellID, volume, pick), el('span', 'muted', ` ${r.Label}`));
      tr.append(who, el('td', 'text', r.SynapseName), el('td', '', String(r.Synapses)),
        el('td', '', String(r.Unlinked)), el('td', 'text', partnerCountsText(r)), el('td', '', num(r.PartnersMean, 2)));
      table.tBodies[0].append(tr);
    }
    out.append(scroll(table));
    const sets = (first ?? report).partner_sets.filter((s) => s.PartnersOfSynapse > 1);
    if (sets.length) {
      const list = tableOf([['Cell', false], ['Synapse', false], ['Partners', false], ['Synapses', true], ['Share', true]], {
        Partners: 'The groups of a synapse\'s partners, together',
        Share: 'Of the cell\'s linked synapses of that name',
      });
      for (const s of sets.slice(0, 100)) {
        const tr = el('tr');
        const who = el('td', 'text');
        who.append(idButton(record.source, s.CellID, volume, pick));
        tr.append(who, el('td', 'text', s.SynapseName), el('td', 'text', s.Partners), el('td', '', String(s.Synapses)),
          el('td', '', pct(s.Share)));
        list.tBodies[0].append(tr);
      }
      out.append(scroll(list));
    }
  }
}
