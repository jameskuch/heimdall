// Two cards on the Analyses tab for analyses the library had and the page did
// not (docs/context/analysis-gaps-plan-2026-12-15.md, A9):
//
// - "Reciprocal synapses": the cell's outputs onto a partner with an input from
//   that partner close by (MATLAB's ReciprocalSynapses; 0.5 µm after Tsukamoto
//   & Omi 2016), and the partners it both gives synapses to and takes them from.
// - "Network of the loaded cells": the network the Network tab draws, in
//   numbers: its size and density, each cell's in and out degree and weight,
//   and the files MATLAB wrote (Pajek .net) with the degree, adjacency and edge
//   tables.
//
// The decisions are pure and exported, so node can test them.

import { explain, helpOn } from './helphover.js';

/** The pairs table's headings and what each says on hover. */
export const PAIR_HEADINGS = [
  ['Partner', 'The cell this one both sends a synapse to and receives one from.'],
  ['Label', 'The partner\'s label in Viking.'],
  ['Output', 'The synapse this cell makes onto the partner: its type and Structure ID.'],
  ['Input', 'The synapse the partner makes onto this cell: its type and Structure ID.'],
  ['Apart (µm)', 'How far the two synapses are from each other in 3-D: between the nearest pair of their annotations\' '
    + 'centers. Pairs farther apart than the distance set above are not listed.'],
];

/** The search radius the card starts at, µm (Tsukamoto & Omi 2016). */
export const DEFAULT_RADIUS_UM = 0.5;

/** A radius typed in the box, µm, kept within what the server takes; the default when it is not a number. */
export function radiusFrom(text) {
  const value = Number(text);
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_RADIUS_UM;
  return Math.min(value, 10);
}

/** The reciprocal pairs as CSV text, the volume named on every row (ground rule 11). */
export function reciprocalCsv(report) {
  const rows = [['Volume', 'CellID', 'PartnerID', 'PartnerLabel', 'OutputSynapseID', 'OutputType',
    'OutputLocationID', 'InputSynapseID', 'InputType', 'InputLocationID', 'Distance_um']];
  for (const p of report.pairs) {
    rows.push([report.source, report.neuron_id, p.partner_id, p.partner_label, p.output_synapse_id,
      p.output_type, p.output_location_id ?? '', p.input_synapse_id, p.input_type,
      p.input_location_id ?? '', p.distance_um]);
  }
  const cell = (v) => {
    const text = String(v ?? '');
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return `${rows.map((r) => r.map(cell).join(',')).join('\n')}\n`;
}

/** The reciprocal report in a line. */
export function reciprocalSummary(report) {
  const both = report.partners_both_ways.length;
  const near = report.n_reciprocal_partners;
  const pairs = report.pairs.length;
  if (!both) return `c${report.neuron_id} gives synapses to no partner it also takes synapses from.`;
  return `${both} partner cell${both === 1 ? '' : 's'} both receive${both === 1 ? 's' : ''} synapses from `
    + `c${report.neuron_id} and give${both === 1 ? 's' : ''} it synapses; ${near} of them within `
    + `${report.search_radius_um} µm (${pairs} pair${pairs === 1 ? '' : 's'} of an output and an input).`;
}

/** The loaded cells of one volume, the selected cell first. */
export function cellsOfVolume(cells, source, firstId) {
  const mine = cells.filter((c) => c.source === source).map((c) => c.id);
  return [...new Set([firstId, ...mine])];
}

/** The network's summary in a line. */
export function networkSummary(report) {
  const s = report.summary;
  const n = report.loaded.length;
  return `${n} loaded cell${n === 1 ? '' : 's'} and their partners: ${s.n_nodes} cells, ${s.n_edges} `
    + `directed connections between cells, ${s.n_components} piece${s.n_components === 1 ? '' : 's'}; `
    + `density ${Number(s.density).toFixed(3)}, mean degree ${Number(s.mean_degree).toFixed(1)}.`;
}

/** The degree table's rows: the loaded cells first, then the partners by degree. */
export function degreeRows(report, { limit = 25 } = {}) {
  const loaded = report.degrees.filter((d) => d.Loaded);
  const others = report.degrees.filter((d) => !d.Loaded);
  return { rows: [...loaded, ...others.slice(0, limit)], hidden: Math.max(0, others.length - limit) };
}

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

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

/** Fill `card` (its first child the heading) with the reciprocal synapses of `record`. */
export async function fillReciprocalCard(card, record, { api, volumeName, pick = null, radiusUm = DEFAULT_RADIUS_UM }) {
  const heading = card.firstElementChild;
  card.replaceChildren(heading);
  const volume = volumeName(record.source);
  const tools = el('div', 'card-tools');
  const field = el('label', 'field', 'Within ');
  const input = el('input');
  input.type = 'number';
  input.min = '0.05';
  input.max = '10';
  input.step = '0.05';
  input.style.width = '5em';
  input.value = String(radiusUm);
  helpOn(field, 'How near an input from the partner must be to an output onto it, µm: the least distance '
    + 'between the two synapses\' annotations. 0.5 µm after Tsukamoto & Omi (2016), as MATLAB\'s '
    + 'ReciprocalSynapses.');
  field.append(input, document.createTextNode(' µm'));
  tools.append(field);
  card.append(tools);
  input.addEventListener('change', () => fillReciprocalCard(card, record, {
    api, volumeName, pick, radiusUm: radiusFrom(input.value),
  }));
  const note = el('p', 'muted', 'Asking Viking for every partner…');
  card.append(note);
  let report;
  try {
    report = await api.reciprocal(record.source, record.id, radiusUm);
  } catch (error) {
    note.textContent = error?.detail || error?.message || String(error);
    note.classList.add('error');
    return;
  }
  note.textContent = reciprocalSummary(report);
  if (report.answered_from) card.append(el('p', 'error', 'Viking could not be reached: the partners are an older answer.'));
  if (!report.pairs.length) return;
  const table = el('table', 'metrics');
  const head = el('tr');
  for (const [label, help] of PAIR_HEADINGS) {
    head.append(explain(el('th', label === 'Apart (µm)' ? '' : 'text', label), help));
  }
  table.append(el('thead'));
  table.tHead.append(head);
  const tbody = el('tbody');
  for (const p of report.pairs) {
    const tr = el('tr');
    const who = el('td', 'text');
    who.append(idButton(record.source, p.partner_id, volume, pick));
    const out = el('td', 'text', `${p.output_type} ${p.output_synapse_id}`);
    out.title = p.output_location_id ? `Location ${p.output_location_id} (${volume})` : '';
    const inn = el('td', 'text', `${p.input_type} ${p.input_synapse_id}`);
    inn.title = p.input_location_id ? `Location ${p.input_location_id} (${volume})` : '';
    tr.append(who, el('td', 'text', p.partner_label), out, inn, el('td', '', p.distance_um.toFixed(3)));
    tbody.append(tr);
  }
  table.append(tbody);
  const scroll = el('div', 'report-scroll');
  scroll.append(table);
  const files = el('div', 'actions');
  const link = el('a', 'muted', 'Pairs .csv');
  link.href = '#';
  helpOn(link, `Every pair, with its Location IDs, ${volume} c${record.id}`);
  link.addEventListener('click', (event) => {
    event.preventDefault();
    saveText(reciprocalCsv(report), `c${record.id}-${record.source}-reciprocal-synapses.csv`);
  });
  files.append(link);
  card.append(scroll, files);
}

/**
 * Fill `card` with the network of the loaded cells in `record`'s volume:
 * `loadedCells()` lists every loaded cell (`{ source, id }`).
 */
export async function fillNetworkNumbersCard(card, record, { api, volumeName, loadedCells, pick = null }) {
  const heading = card.firstElementChild;
  card.replaceChildren(heading);
  const volume = volumeName(record.source);
  const ids = cellsOfVolume(loadedCells(), record.source, record.id);
  const note = el('p', 'muted', 'Asking Viking for every loaded cell\'s partners…');
  card.append(note);
  let report;
  try {
    report = await api.networkNumbers(record.source, ids);
  } catch (error) {
    note.textContent = error?.detail || error?.message || String(error);
    note.classList.add('error');
    return;
  }
  note.textContent = networkSummary(report);
  const { rows, hidden } = degreeRows(report);
  const table = el('table', 'metrics');
  const head = el('tr');
  const only = '. A partner not loaded counts only its synapses with the loaded cells';
  for (const [label, help] of [['Cell', ''], ['Label', ''], ['In', 'Partner cells that synapse onto it'],
    ['Out', 'Partner cells it synapses onto'], ['In syn.', 'Synapses onto it'], ['Out syn.', 'Synapses it makes'],
    ['Degree', 'In + out']]) {
    const th = el('th', label === 'Cell' || label === 'Label' ? 'text' : '', label);
    if (help) explain(th, help + only);
    head.append(th);
  }
  table.append(el('thead'));
  table.tHead.append(head);
  const tbody = el('tbody');
  for (const d of rows) {
    const tr = el('tr', d.Loaded ? 'loaded' : '');
    const who = el('td', 'text');
    who.append(idButton(record.source, d.NeuronID, volume, pick));
    if (d.Loaded) helpOn(who, 'Loaded: every synapse counts');
    tr.append(who, el('td', 'text', d.Label || ''), el('td', '', String(d.InDegree)),
      el('td', '', String(d.OutDegree)), el('td', '', String(d.InWeight)), el('td', '', String(d.OutWeight)),
      el('td', '', String(d.Degree)));
    tbody.append(tr);
  }
  table.append(tbody);
  const scroll = el('div', 'report-scroll');
  scroll.append(table);
  card.append(scroll);
  if (hidden) card.append(el('p', 'muted', `${hidden} more partner cells in the degrees .csv.`));
  const files = el('div', 'actions');
  const failed = el('p', 'error');
  failed.hidden = true;
  for (const [fmt, label, help] of [
    ['degrees.csv', 'Degrees .csv', 'Every cell\'s in and out degree and weight, labeled'],
    ['adjacency.csv', 'Adjacency .csv', 'Synapses from the row\'s cell to the column\'s'],
    ['edges.csv', 'Edges .csv', 'One row per connected pair of cells: synapses and their types'],
    ['net', 'Pajek .net', 'The network for Pajek, as MATLAB\'s pajekNET wrote it'],
  ]) {
    const link = el('a', 'muted', label);
    link.href = '#';
    helpOn(link, `${help}. ${volume}, ${ids.length} loaded cell${ids.length === 1 ? '' : 's'}`);
    const ext = fmt.split('.').pop();
    const filename = `${record.source}-network-${ids.length}-cells-${fmt.replace('.csv', '')}.${ext}`;
    link.addEventListener('click', async (event) => {
      event.preventDefault();
      failed.hidden = true;
      try { await api.networkFile(record.source, ids, fmt, filename); } catch (error) {
        failed.textContent = `${label}: ${error?.detail || error?.message || String(error)}`;
        failed.hidden = false;
      }
    });
    files.append(link);
  }
  card.append(files, failed);
}
