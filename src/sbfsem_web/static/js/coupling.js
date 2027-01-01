// Gap-junction coupling (2.112.0; the analysis plan's B6,
// docs/context/analysis-gaps-plan-2026-12-15.md): the Analyses tab's card for a
// volume's loaded cells and the cells they are coupled to.
//
// - Each loaded cell: its gap junctions (annotated, linked), the cells coupled to
//   it, and how many of those are of its own group (homologous coupling).
// - Partners by group: per loaded cell of a group, its partners of each group and
//   the gap junctions with them, and between loaded cells the pairs coupled.
// - The coupled pairs, and the clusters they make: the undirected coupling graph.
//   "Draw in Network" shows it on the Network tab with every other link type left out.
//
// The server counts (sbfsem.network.coupling); this module draws, and writes the
// .csv files from the rows it was sent. Its decisions are pure and exported, so
// node can test them.

import { loadLabelMap } from './composition.js';
import { explain, helpOn } from './helphover.js';
import { GROUP_BY } from './typeconnectivity.js';

export { GROUP_BY };

export const SETTINGS_KEY = 'sbfsem:coupling';

/** The card's choices in this browser, each checked against what the card offers. */
export function readCouplingSettings(storage) {
  let saved = {};
  try {
    const value = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? 'null');
    if (value && typeof value === 'object' && !Array.isArray(value)) saved = value;
  } catch { /* the defaults */ }
  return { groupBy: GROUP_BY.some(([k]) => k === saved.groupBy) ? saved.groupBy : 'class' };
}

export function writeCouplingSettings(storage, settings) {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify({ groupBy: settings.groupBy }));
    return true;
  } catch { return false; }
}

/** The request's options: the grouping and the label map of the cells' volume. */
export function couplingBody(settings, labelMap = {}) {
  return { group_by: settings.groupBy, label_map: labelMap };
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const num = (v, digits = 1) => (v == null || Number.isNaN(v) ? '—' : Number(v).toFixed(digits));
const sdText = (mean, sd) => (mean == null ? '—' : `${num(mean)}${sd == null ? '' : ` ± ${num(sd)}`}`);
const pct = (v) => (v == null || Number.isNaN(v) ? '—' : `${(100 * v).toFixed(v > 0 && v < 0.1 ? 1 : 0)} %`);

/** The answer in a line. */
export function summaryText(report, volume) {
  const cells = report.cells.length;
  const annotated = report.cells.reduce((sum, c) => sum + c.Annotated, 0);
  const linked = report.cells.reduce((sum, c) => sum + c.Linked, 0);
  const between = report.pairs.filter((p) => p.LoadedA && p.LoadedB).length;
  const junctions = report.pairs.reduce((sum, p) => sum + p.GapJunctions, 0);
  if (!annotated) {
    return `${plural(cells, 'loaded cell')} of ${volume}: no gap junction annotated.`;
  }
  return `${plural(cells, 'loaded cell')} of ${volume}: ${plural(annotated, 'gap junction')} annotated, `
    + `${linked} linked to another cell; ${plural(report.pairs.length, 'coupled pair')} `
    + `(${between} between loaded cells), ${plural(junctions, 'gap junction')} in all; `
    + `${plural(report.clusters.length, 'coupled cluster')}.`;
}

/** A loaded cell's coupling with its own group, as text. */
export function sameGroupText(cell) {
  if (!cell.Partners) return '—';
  return `${cell.SameGroupPartners} of ${cell.Partners} (${cell.SameGroupGapJunctions} of ${cell.GapJunctions} GJ)`;
}

/** Coupling between loaded cells of the two groups, as text. */
export function loadedPairsText(row) {
  if (!row.PairsTested) return '—';
  return `${row.PairsCoupled} of ${row.PairsTested} (${pct(row.CouplingProbability)})`;
}

/** A cluster in a line. */
export function clusterText(cluster) {
  return `Cluster ${cluster.Cluster}: ${plural(cluster.Cells, 'cell')}, ${cluster.Loaded} loaded `
    + `(${cluster.LoadedIDs}); ${plural(cluster.GapJunctions, 'gap junction')}; ${cluster.Groups}.`;
}

/**
 * One of the answer's tables as CSV text, its columns as the server named them and
 * the volume first on every row (ground rule 11): the same file the library writes.
 */
export function tableCsv(report, name) {
  const columns = report.columns?.[name] ?? [];
  const cell = (v) => {
    if (v == null) return '';
    const text = typeof v === 'number' && !Number.isInteger(v) ? String(Number(v.toPrecision(6))) : String(v);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const header = ['Volume', ...columns].join(',');
  const rows = (report[name] ?? []).map((r) => [report.source, ...columns.map((c) => (
    typeof r[c] === 'boolean' ? (r[c] ? 'True' : 'False') : r[c]))].map(cell).join(','));
  return `${[header, ...rows].join('\n')}\n`;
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

/**
 * Fill `card` with the gap-junction coupling of the loaded cells in `record`'s
 * volume: `loadedCells()` lists every loaded cell (`{ source, id }`);
 * `showNetwork(source)`, when given, draws the coupling on the Network tab.
 */
export async function fillCouplingCard(card, record, {
  api, volumeName, loadedCells = () => [], pick = null, showNetwork = null, storage = browserStorage(),
}) {
  const heading = card.firstElementChild;
  card.replaceChildren(heading);
  const volume = volumeName(record.source);
  const settings = readCouplingSettings(storage);
  const ids = [...new Set([record.id, ...loadedCells().filter((c) => c.source === record.source).map((c) => c.id)])];
  const again = () => fillCouplingCard(card, record, { api, volumeName, loadedCells, pick, showNetwork, storage });

  const tools = el('div', 'card-tools');
  const groupField = el('label', 'field', 'Group by ');
  const groupSelect = el('select');
  for (const [key, label, help] of GROUP_BY) {
    const option = el('option', '', label);
    option.value = key;
    option.title = help;
    groupSelect.append(option);
  }
  groupSelect.value = settings.groupBy;
  helpOn(groupSelect, GROUP_BY.find(([k]) => k === settings.groupBy)?.[2] ?? '');
  groupField.append(groupSelect);
  tools.append(groupField);
  if (showNetwork) {
    const draw = el('button', '', 'Draw in Network');
    draw.type = 'button';
    helpOn(draw, `The Network tab with ${volume}'s loaded cells and only their gap junctions: the coupling graph`);
    draw.addEventListener('click', () => showNetwork(record.source));
    tools.append(draw);
  }
  card.append(tools);
  groupSelect.addEventListener('change', () => {
    settings.groupBy = groupSelect.value;
    writeCouplingSettings(storage, settings);
    again();
  });

  const note = el('p', 'muted', `Asking Viking for the gap junctions of ${plural(ids.length, 'loaded cell')}…`);
  card.append(note);
  let report;
  const body = couplingBody(settings, loadLabelMap(storage, record.source));
  try {
    report = await api.coupling(record.source, ids, body);
  } catch (error) {
    note.textContent = error?.detail || error?.message || String(error);
    note.classList.add('error');
    return;
  }
  note.textContent = summaryText(report, volume);
  if (report.answered_from) card.append(el('p', 'error', 'Viking could not be reached: the partners are an older answer.'));
  if (report.labels_missing) card.append(el('p', 'error', 'The partners\' labels could not be had from Viking.'));
  for (const m of report.missing) card.append(el('p', 'error', `c${m.neuron_id} (${volume}) left out: ${m.error}`));

  // Each loaded cell.
  const cells = tableOf([['Cell', false], ['Label', false], ['Group', false], ['Gap junctions', true],
    ['Linked', true], ['Partners', true], ['With them', true], ['Own group', true], ['Cluster', true]], {
    'Gap junctions': 'Its gap-junction structures, linked to a partner or not',
    Linked: 'Of those, the ones linked to another cell',
    Partners: 'The cells coupled to it. One that is not loaded is known only through its gap junctions with the '
      + 'loaded cells',
    'With them': 'Its gap junctions with those cells. A gap junction is one link between a structure of each cell, '
      + 'counted once though both list it',
    'Own group': 'Partners of its own group, and their gap junctions (homologous coupling); only for a known '
      + 'class or label',
    Cluster: 'The coupled cluster it is in (below)',
  });
  for (const c of report.cells) {
    const tr = el('tr', 'loaded');
    const who = el('td', 'text');
    who.append(idButton(record.source, c.CellID, volume, pick));
    tr.append(who, el('td', 'text', c.Label), el('td', 'text', c.Group), el('td', '', String(c.Annotated)),
      el('td', '', String(c.Linked)), el('td', '', String(c.Partners)), el('td', '', String(c.GapJunctions)),
      el('td', '', sameGroupText(c)), el('td', '', c.Cluster ? String(c.Cluster) : '—'));
    if (c.Self) helpOn(tr, `${plural(c.Self, 'link')} between two of its own gap-junction structures (no coupling)`);
    cells.tBodies[0].append(tr);
  }
  card.append(scroll(cells));

  if (report.pairs.length) {
    card.append(el('h4', 'type-subhead', 'Partners by group'));
    const groups = tableOf([['Loaded', false], ['Partner group', false], ['Cells', true], ['Coupled', true],
      ['Partners per cell', true], ['GJ per cell', true], ['GJ per pair', true], ['Loaded pairs coupled', true]], {
      Loaded: 'The group of the loaded cells',
      Cells: 'Loaded cells of that group',
      Coupled: 'Of those, coupled to a cell of the partner group',
      'Partners per cell': 'Partner-group cells per loaded cell, zeros included: mean ± SD',
      'GJ per cell': 'Gap junctions with partner-group cells per loaded cell, zeros included: mean ± SD',
      'GJ per pair': 'Gap junctions per coupled pair: mean ± SD',
      'Loaded pairs coupled': 'Between loaded cells only: the pairs of one cell of each group that are coupled. '
        + 'Only between two loaded cells can one tell they are not.',
    });
    for (const g of report.groups) {
      if (!g.Cells) continue;
      const tr = el('tr');
      tr.append(el('td', 'text', g.Group), el('td', 'text', g.PartnerGroup), el('td', '', String(g.Cells)),
        el('td', '', String(g.CoupledCells)), el('td', '', sdText(g.Partners_mean, g.Partners_sd)),
        el('td', '', sdText(g.GapJunctions_mean, g.GapJunctions_sd)),
        el('td', '', sdText(g.PerPair_mean, g.PerPair_sd)), el('td', '', loadedPairsText(g)));
      groups.tBodies[0].append(tr);
    }
    card.append(scroll(groups));

    card.append(el('h4', 'type-subhead', 'Coupled pairs'));
    const pairs = tableOf([['Cell', false], ['Group', false], ['Partner', false], ['Label', false],
      ['Group', false], ['Gap junctions', true]]);
    for (const p of report.pairs.slice(0, 300)) {
      const tr = el('tr', p.SameGroup ? 'same-group' : '');
      const a = el('td', 'text');
      a.append(idButton(record.source, p.CellA, volume, pick));
      const b = el('td', 'text');
      b.append(idButton(record.source, p.CellB, volume, pick));
      if (p.LoadedB) b.append(el('span', 'muted', ' loaded'));
      const n = el('td', '', String(p.GapJunctions));
      if (p.Structures) helpOn(n, `The structures each link joins, in ${volume}: ${p.Structures}`);
      tr.append(a, el('td', 'text', p.GroupA), b, el('td', 'text', p.LabelB), el('td', 'text', p.GroupB), n);
      if (p.SameGroup) helpOn(tr, 'Both cells of one group: homologous coupling');
      pairs.tBodies[0].append(tr);
    }
    card.append(scroll(pairs));
    if (report.pairs.length > 300) card.append(el('p', 'muted', `${report.pairs.length - 300} more in Pairs .csv.`));

    card.append(explain(el('h4', 'type-subhead', 'Coupled clusters'), 'Cells joined by gap junctions, directly or '
      + 'through others. Partners not loaded are known only through the loaded cells, so a cluster is the least it can be.'));
    const list = el('ul', 'coupling-clusters');
    for (const c of report.clusters.slice(0, 50)) list.append(el('li', '', clusterText(c)));
    card.append(list);
  } else if (report.cells.some((c) => c.Annotated)) {
    card.append(el('p', 'muted', 'None of the loaded cells\' gap junctions is linked to another cell.'));
  }

  const files = el('div', 'actions');
  const failed = el('p', 'error');
  failed.hidden = true;
  for (const [name, label, help] of [
    ['cells', 'Cells .csv', 'Each loaded cell\'s gap junctions, partners and cluster'],
    ['pairs', 'Pairs .csv', 'Every coupled pair, with the structure IDs each link joins'],
    ['groups', 'Groups .csv', 'Partners by group, and the coupling between loaded cells'],
    ['clusters', 'Clusters .csv', 'The coupled clusters'],
  ]) {
    const link = el('a', 'muted', label);
    link.href = '#';
    helpOn(link, `${help}. ${volume}`);
    link.addEventListener('click', (event) => {
      event.preventDefault();
      saveText(tableCsv(report, name), `${record.source}-coupling-${ids.length}-cells-${name}.csv`);
    });
    files.append(link);
  }
  for (const [fmt, label, help] of [
    ['xlsx', 'All .xlsx', 'Every table, and what each column is'],
    ['net', 'Pajek .net', 'The coupling graph, undirected, weighted by gap junctions'],
  ]) {
    const link = el('a', 'muted', label);
    link.href = '#';
    helpOn(link, `${help}. ${volume}`);
    link.addEventListener('click', async (event) => {
      event.preventDefault();
      failed.hidden = true;
      try {
        await api.couplingFile(record.source, ids, fmt, body, `${record.source}-coupling-${ids.length}-cells.${fmt}`);
      } catch (error) {
        failed.textContent = `${label}: ${error?.detail || error?.message || String(error)}`;
        failed.hidden = false;
      }
    });
    files.append(link);
  }
  card.append(files, failed);
}
