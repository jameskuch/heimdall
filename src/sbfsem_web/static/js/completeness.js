// The Completeness and Synapse check cards of the Analyses tab (2.136.0; the analysis
// plan's D4 and D2), and the data snapshot's request (D6).  Pure but the two fill…Card.
//
// Completeness: how the cell's tips end (Viking's Terminal and OffEdge tags, or open),
// and what each synapse is attached to: a partner with its soma in the volume, one
// without, or nothing.  Synapse check: the synapses to look at again, with thresholds
// the lab chooses, kept in this browser.

import { explain } from './helphover.js';

export const SETTINGS_KEY = 'sbfsem:synapse-check';
export const CHECK_DEFAULTS = Object.freeze({ minSections: 2, maxGapUm: 1, duplicateUm: 0.1 });
const LIMITS = { minSections: [1, 20, true], maxGapUm: [0.01, 50, false], duplicateUm: [0.001, 5, false] };

export const TIP_KINDS = [
  ['Terminal', 'Tagged Terminal in Viking: the process really ends here'],
  ['OffEdge', 'Tagged OffEdge in Viking: it leaves the volume or the traced region'],
  ['open', 'Untagged: not finished, or not said to be'],
];
export const CHECK_KINDS = [
  ['one-section', 'Too few sections', 'Drawn in fewer sections than asked', 'in too few sections'],
  ['far', 'Far from the cell', 'None of its annotations near the cell\'s own', 'far from the cell'],
  ['duplicate', 'Duplicate', 'Another synapse to the same partner at the same place', 'duplicated'],
  ['unlinked', 'Unlinked', 'Linked to no partner', 'unlinked'],
];
export const SIDES = [['input', 'Inputs'], ['output', 'Outputs'], ['other', 'Other contacts'],
  ['glial', 'Glial contacts'], ['all', 'All']];

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A number for a table: whole past 10, else three figures; '—' for none. */
export function num(v, digits = 3) {
  if (v == null || !Number.isFinite(Number(v))) return '—';
  const x = Number(v);
  return Math.abs(x) >= 10 ** digits ? x.toFixed(0) : String(Number(x.toPrecision(digits)));
}

export const pct = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : `${Number(v).toFixed(0)} %`);

function clamp(value, [lo, hi, integer]) {
  const x = Number(value);
  if (!Number.isFinite(x) || x < lo || x > hi || (integer && !Number.isInteger(x))) return null;
  return x;
}

/** The thresholds kept in this browser, each within its range (else the default). */
export function readCheckSettings(storage) {
  let saved = {};
  try {
    const parsed = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? 'null');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) saved = parsed;
  } catch { /* a damaged entry reads as none */ }
  const out = {};
  for (const [key, range] of Object.entries(LIMITS)) out[key] = clamp(saved[key], range) ?? CHECK_DEFAULTS[key];
  return out;
}

export function writeCheckSettings(storage, settings) {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify(readCheckSettings({ getItem: () => JSON.stringify(settings) })));
    return true;
  } catch { return false; }
}

/** The thresholds as the route's query. */
export const checkQuery = (s) => ({ min_sections: s.minSections, max_gap_um: s.maxGapUm, duplicate_um: s.duplicateUm });

/** "374 synapses; 12 to look at again: 5 in too few sections, …", or that none are. */
export function checkSummary(report) {
  const counts = report.counts ?? {};
  const parts = CHECK_KINDS.filter(([k]) => counts[k]).map(([k, , , words]) => `${counts[k]} ${words}`);
  const head = plural(report.synapses ?? 0, 'synapse');
  if (!report.flagged) return `${head}; none to look at again with these thresholds.`;
  return `${head}; ${report.flagged} to look at again: ${parts.join(', ')}.`;
}

/** The attachment table's rows, sides with no synapses left out but All. */
export function attachmentRows(rows) {
  return SIDES.map(([side, label]) => [label, (rows ?? []).find((r) => r.Side === side)])
    .filter(([, r]) => r && (r.Synapses > 0 || r.Side === 'all'));
}

/** The snapshot's cells: the loaded cells (`{ source, id, settings }`), the focused first. */
export function snapshotCells(cells, focused) {
  const key = (c) => `${c.source}:${c.id}`;
  const out = [];
  const seen = new Set();
  for (const c of [focused, ...cells]) {
    if (!c || seen.has(key(c))) continue;
    seen.add(key(c));
    out.push({ source: c.source, id: Number(c.id), ...(c.settings ? { settings: c.settings } : {}) });
  }
  return out;
}

// -- the page -------------------------------------------------------------------------
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

function browserStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

/** A row's Location ID: a click shows that annotation in the 3D view (`select(row)`). */
function locationButton(row, select) {
  const id = row.LocationID;
  if (!select) return document.createTextNode(String(id));
  const btn = el('button', 'cx-id', String(id));
  btn.type = 'button';
  btn.title = `Show annotation ${id} in the 3D view`;
  btn.addEventListener('click', async () => {
    const shown = await select(row);
    if (shown === false) btn.title = `Annotation ${id}: its cell is no longer loaded`;
  });
  return btn;
}

function tableOf(headers, rows) {
  const table = el('table', 'metrics');
  const head = el('tr');
  for (const [label, numeric, help] of headers) {
    const th = el('th', numeric ? '' : 'text', label);
    if (help) explain(th, help);
    head.append(th);
  }
  const thead = el('thead');
  thead.append(head);
  const tbody = el('tbody');
  for (const cells of rows) {
    const tr = el('tr');
    cells.forEach((value, i) => {
      const td = el('td', headers[i][1] ? '' : 'text');
      if (value instanceof Node) td.append(value); else td.textContent = value;
      tr.append(td);
    });
    tbody.append(tr);
  }
  table.append(thead, tbody);
  return table;
}

function fileLinks(files, save, failed) {
  const row = el('div', 'actions');
  for (const [label, help, fetchFile] of files) {
    const link = el('a', 'muted', label);
    link.href = '#';
    link.title = help;
    link.addEventListener('click', async (event) => {
      event.preventDefault();
      failed.hidden = true;
      try { await save(fetchFile); } catch (error) {
        failed.textContent = `${label}: ${error?.detail || error?.message || String(error)}`;
        failed.hidden = false;
      }
    });
    row.append(link);
  }
  return row;
}

/** Fill the Completeness card for `record`. */
export async function fillCompletenessCard(card, record, { api, volumeName = (s) => s, select = null }) {
  card.replaceChildren(card.firstElementChild);
  const volume = volumeName(record.source);
  const report = await api.completeness(record.source, record.id);
  const s = report.summary;
  card.append(el('p', '', s.tips
    ? `c${record.id} (${volume}) has ${s.edge}.`
    : `c${record.id} (${volume}) has no tips: no annotation is linked to fewer than two others.`));
  card.append(tableOf([['Tips', false, 'A tip is an annotation linked to one other or none; the soma (an annotation '
    + '5 µm across or more) is not one. A tip tagged both Terminal and OffEdge counts as OffEdge.'], ['Count', true, 'How many tips end this way. Terminal: tagged in Viking as a real ending. OffEdge: tagged as leaving the '
    + 'volume. open: neither tag, so the tracing may be unfinished.'], ['Share', true, 'The count as a share of all the tips.']],
    [...TIP_KINDS.map(([kind]) => [kind, String(s[`tips_${kind.toLowerCase()}`] ?? 0),
      pct(s[`tips_${kind.toLowerCase()}_pct`])]), ['All', String(s.tips), s.tips ? '100 %' : '—']]));
  if (s.tagged_not_tips) {
    card.append(el('p', 'muted', `${plural(s.tagged_not_tips, 'annotation')} tagged Terminal or OffEdge `
      + `${s.tagged_not_tips === 1 ? 'is' : 'are'} not a tip.`));
  }

  const open = (report.tips ?? []).filter((t) => t.Kind === 'open');
  if (open.length) {
    const list = el('details', 'completeness-open');
    list.append(el('summary', '', `The ${plural(open.length, 'open tip')} (select one in the 3D view)`));
    const ids = el('p', 'id-list');
    for (const t of open.slice(0, 500)) ids.append(locationButton(t, select), ' ');
    if (open.length > 500) ids.append(el('span', 'muted', `and ${open.length - 500} more in Tips .csv`));
    list.append(ids);
    card.append(list);
  }

  card.append(el('h4', 'type-subhead', 'Attachment'));
  if (!report.from_viking) {
    card.append(el('p', 'muted', `${volume} is not a Viking volume: its synapses' partners are not known here.`));
  } else {
    card.append(tableOf([
      ['Synapses', false, ''], ['n', true, 'Each synapse once; one with several partners counts as the best attached of them'],
      ['Partner with soma', true, [report.attachments?.soma, 'A partner has its soma in the volume when its largest '
        + `annotation is at least ${s.min_soma_um} µm across (asked of Viking now).`].filter(Boolean).join('. ')],
      ['Partner without', true, report.attachments?.['no-soma'] ?? ''],
      ['Unlinked', true, report.attachments?.none ?? ''],
      ['Partners', true, 'Partner cells, and how many have their soma in the volume'],
    ], attachmentRows(report.attachment).map(([label, r]) => [label, String(r.Synapses),
      `${r.WithSoma} (${pct(r.WithSoma_pct)})`, `${r.WithoutSoma} (${pct(r.WithoutSoma_pct)})`,
      `${r.Unlinked} (${pct(r.Unlinked_pct)})`, `${r.Partners} (${r.PartnersWithSoma} with soma)`])));
  }
  const failed = el('p', 'error');
  failed.hidden = true;
  const stem = `c${record.id}-${record.source}-completeness`;
  card.append(fileLinks([
    ['Tips .csv', `Every tip, its kind and place; ${volume}`,
      () => api.completenessFile(record.source, record.id, 'tips.csv', `${stem}-tips.csv`)],
    ['Synapses .csv', `Each synapse's attachment and partners; ${volume}`,
      () => api.completenessFile(record.source, record.id, 'synapses.csv', `${stem}-synapses.csv`)],
    ['All .xlsx', `Summary, Tips, Attachment, Synapses and About; ${volume}`,
      () => api.completenessFile(record.source, record.id, 'xlsx', `${stem}.xlsx`)],
  ], (get) => get(), failed), failed);
}

/** Fill the Synapse check card for `record`: the thresholds, Run, and the list. */
export async function fillSynapseCheckCard(card, record, {
  api, volumeName = (s) => s, select = null, storage = browserStorage(),
}) {
  card.replaceChildren(card.firstElementChild);
  const volume = volumeName(record.source);
  let settings = readCheckSettings(storage);
  let shownKind = 'all';
  let report = null;
  const tools = el('div', 'card-tools synapse-check-tools');
  const inputs = {};
  for (const [key, label, help, step] of [
    ['minSections', 'At least sections', 'A synapse drawn in fewer sections is listed (the papers ask for 2)', '1'],
    ['maxGapUm', 'Within µm of the cell', 'A synapse none of whose annotations is this near the cell\'s own is listed', '0.1'],
    ['duplicateUm', 'Duplicates within µm', 'Two synapses to the same partner this close are listed', '0.05'],
  ]) {
    const field = el('label', 'field', label);
    const input = el('input');
    input.type = 'number';
    input.step = step;
    input.min = String(LIMITS[key][0]);
    input.max = String(LIMITS[key][1]);
    input.value = String(settings[key]);
    input.title = help;
    field.title = help;
    field.append(input);
    inputs[key] = input;
    tools.append(field);
  }
  const run = el('button', '', 'Check');
  run.type = 'button';
  tools.append(run);
  const status = el('p', '');
  const results = el('div', 'synapse-check-results');
  card.append(tools, status, results);

  function draw() {
    results.replaceChildren();
    if (!report) return;
    status.textContent = checkSummary(report);
    if (!report.rows.length) return;
    const filter = el('label', 'field', 'Show ');
    const pick = el('select');
    for (const [k, label] of [['all', 'Every problem'], ...CHECK_KINDS]) {
      if (k !== 'all' && !report.counts[k]) continue;
      const option = el('option', '', k === 'all' ? label : `${label} (${report.counts[k]})`);
      option.value = k;
      pick.append(option);
    }
    pick.value = shownKind;
    pick.addEventListener('change', () => { shownKind = pick.value; draw(); });
    filter.append(pick);
    results.append(filter);
    const names = Object.fromEntries(CHECK_KINDS.map(([k, label]) => [k, label]));
    const rows = report.rows.filter((r) => shownKind === 'all' || r.Kind === shownKind);
    const holder = el('div', 'report-scroll');
    holder.append(tableOf([
      ['Problem', false, ''], ['Synapse', false, 'Its Structure ID'], ['Location', false, 'Its annotation: select it'],
      ['Type', false, ''], ['Label details', false, 'How its type was reached: labelled in Viking, '
        + 'inferred from pre (from the presynaptic structure its links agree on), or unlabelled'],
      ['Partner', false, ''], ['Detail', false, ''], ['Section', true, ''],
    ], rows.slice(0, 1000).map((r) => [names[r.Kind] ?? r.Kind, String(r.SynapseID),
      locationButton(r, select), r.SynapseName || r.SynapseType, r.LabelDetails || '—',
      r.PartnerIDs || '—', r.Problem,
      String(r.Section)])));
    results.append(holder);
    if (rows.length > 1000) results.append(el('p', 'muted', `The first 1000 of ${rows.length}; every row is in the .csv.`));
    const failed = el('p', 'error');
    failed.hidden = true;
    results.append(fileLinks([
      ['Synapse check .csv', `Every row, with positions in µm; ${volume}`,
        () => api.synapseCheckFile(record.source, record.id, checkQuery(settings),
          `c${record.id}-${record.source}-synapse-check.csv`)],
    ], (get) => get(), failed), failed);
  }

  async function check() {
    const next = {};
    for (const [key, input] of Object.entries(inputs)) next[key] = clamp(input.value, LIMITS[key]);
    const wrong = Object.entries(next).find(([, v]) => v == null);
    if (wrong) {
      const [lo, hi] = LIMITS[wrong[0]];
      status.textContent = `${inputs[wrong[0]].parentElement.firstChild.textContent} must be from ${lo} to ${hi}.`;
      status.className = 'error';
      return;
    }
    settings = next;
    writeCheckSettings(storage, settings);
    status.className = '';
    status.textContent = 'Checking…';
    run.disabled = true;
    try {
      report = await api.synapseCheck(record.source, record.id, checkQuery(settings));
      draw();
    } catch (error) {
      status.textContent = error?.detail || error?.message || String(error);
      status.className = 'error';
    } finally {
      run.disabled = false;
    }
  }
  run.addEventListener('click', check);
  for (const input of Object.values(inputs)) {
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter') check(); });
  }
  await check();
}
