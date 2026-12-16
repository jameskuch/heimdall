// The Analyses tab's "Branches and field shape" card (2.95.0; the analysis plan's
// A3, A7 and A8, docs/context/analysis-gaps-plan-2026-12-15.md): the skeleton
// cut into segments between branch points, their centrifugal and Strahler
// orders, Sholl's count, the soma's shape and volume, each primary dendrite's
// diameter just past the soma, and the shape of the dendritic field and of each
// kind of synapse's, with the axon left out where a person says it starts.
//
// Where the axon starts is kept in this browser per cell (`sbfsem:axon-starts`,
// keyed by volume and cell: an ID travels with its volume), and the Morphology
// card's field numbers leave it out too.  The decisions are pure and exported,
// so node can test them; `fillBranchesCard` is the page.

/** Where each cell's axon starts: `{ "<source>:<id>": [Location IDs] }`. */
export const AXON_KEY = 'sbfsem:axon-starts';
/** The card's Sholl step and mode, for every cell. */
export const SETTINGS_KEY = 'sbfsem:branches';
export const DEFAULT_STEP_UM = 5;
export const MAX_AXON_STARTS = 50;
export const SHOLL_MODES = [
  ['plane', 'Circles in the section plane'],
  ['sphere', 'Spheres in 3-D'],
];
/** How many segments the card lists; the .csv has every one. */
export const SEGMENT_ROWS = 300;

/** Location IDs typed or pasted: whole positive numbers, each once, at most MAX_AXON_STARTS. */
export function parseAxonIds(text) {
  const ids = [];
  for (const part of String(text ?? '').split(/[^0-9]+/)) {
    if (!part) continue;
    const id = Number(part);
    if (Number.isSafeInteger(id) && id > 0 && !ids.includes(id)) ids.push(id);
  }
  return ids.slice(0, MAX_AXON_STARTS);
}

const cellKey = (source, id) => `${source}:${id}`;

function readJSON(storage, key) {
  try {
    const value = JSON.parse(storage?.getItem(key) ?? 'null');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

function writeJSON(storage, key, value) {
  try {
    if (Object.keys(value).length) storage?.setItem(key, JSON.stringify(value));
    else storage?.removeItem(key);
  } catch { /* a full or refused store keeps the choice for this page only */ }
}

/** Where `source`'s cell `id` has its axon start, as kept in this browser. */
export function readAxon(storage, source, id) {
  const all = readJSON(storage, AXON_KEY);
  const ids = all[cellKey(source, id)];
  return Array.isArray(ids) ? parseAxonIds(ids.join(',')) : [];
}

/** Keep (or with no IDs forget) where a cell's axon starts. */
export function writeAxon(storage, source, id, ids) {
  const all = readJSON(storage, AXON_KEY);
  const clean = parseAxonIds((ids ?? []).join(','));
  if (clean.length) all[cellKey(source, id)] = clean;
  else delete all[cellKey(source, id)];
  writeJSON(storage, AXON_KEY, all);
  return clean;
}

/** The `axon` query value: the IDs joined by commas, or '' for none. */
export const axonParam = (ids) => (ids ?? []).join(',');

/** A Sholl step typed in the box, µm, within what the server takes; the default when it is not a number. */
export function stepFrom(text) {
  const value = Number(text);
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_STEP_UM;
  return Math.min(100, Math.max(0.5, value));
}

/** The card's settings, as kept in this browser. */
export function readSettings(storage) {
  const saved = readJSON(storage, SETTINGS_KEY);
  return {
    step: stepFrom(saved.step ?? DEFAULT_STEP_UM),
    mode: SHOLL_MODES.some(([m]) => m === saved.mode) ? saved.mode : 'plane',
  };
}

export function writeSettings(storage, settings) {
  const value = {};
  if (settings.step !== DEFAULT_STEP_UM) value.step = settings.step;
  if (settings.mode !== 'plane') value.mode = settings.mode;
  writeJSON(storage, SETTINGS_KEY, value);
}

/** The query for the branches route. */
export function branchesQuery({ axon = [], step = DEFAULT_STEP_UM, mode = 'plane', figures = true, tables = true } = {}) {
  const query = {};
  const ids = axonParam(axon);
  if (ids) query.axon = ids;
  if (step !== DEFAULT_STEP_UM) query.sholl_step_um = step;
  if (mode !== 'plane') query.sholl_mode = mode;
  if (!figures) query.figures = false;
  if (!tables) query.tables = false;
  return query;
}

const num = (v, digits = 2) => (v === null || v === undefined || Number.isNaN(v) ? '—'
  : Number(v).toFixed(digits));

/**
 * The card's summary as `[label, value, help]` rows: the soma, the primary
 * dendrites, the branching, Sholl and the field.
 */
export function summaryRows(body) {
  const s = body.summary;
  const soma = body.soma;
  const f = body.field;
  const axonNote = body.axon?.length ? ', the axon left out' : '';
  const plane = body.sholl_mode === 'plane';
  return [
    ['Soma', `${num(soma.major_um, 1)} × ${num(soma.minor_um, 1)} µm, ${num(soma.area_um2, 1)} µm²`,
      `The largest cell-body annotation (Location ${soma.location_id})`
      + (soma.traced ? ', its traced outline: the diameters of the ellipse with the same area moments'
        : ': a circle, so both diameters are twice its radius') + '.'],
    ['Soma volume', `${num(soma.volume_um3, 0)} µm³ over ${soma.n_sections} sections (${num(soma.height_um, 1)} µm)`,
      'The stack of annotations linked to the largest whose centers lie within its radius in XY and that are '
      + 'at least a third as wide: each section\'s area (a traced outline\'s, or its circle\'s) times the section '
      + `thickness. ${soma.n_annotations} annotations.`],
    ['Primary dendrites', `${s.n_primary_dendrites}${s.n_primary_stubs ? ` (+${s.n_primary_stubs} stub${s.n_primary_stubs === 1 ? '' : 's'})` : ''}`,
      'Processes leaving the soma, the axon left out. A stub (all of it shorter than 1.5 µm) is listed but not counted.'],
    ['Primary dendrite diameter', `${num(s.primary_diameter_um)} µm (median)`,
      'Each primary dendrite\'s median diameter 0.5 to 1.5 µm past where it leaves the soma, sampled every 0.1 µm '
      + 'and interpolated between annotations (Patterson et al. 2019); the median of those. A soma that tapers into '
      + 'its dendrite gives a wide first reading: the table below names each one\'s first annotation.'],
    ['Segments', `${s.n_segments} · ${s.n_branch_ends} end at a branch`,
      'The skeleton between the soma, branch points and tips, the axon left out.'],
    ['Branch order (max)', `${s.max_branch_order} from the soma · Strahler ${s.max_strahler}`,
      'Centrifugal order: 1 for a primary dendrite\'s first segment, one more past each branch point. Strahler: 1 at '
      + 'a tip; a segment ending at a branch takes its children\'s highest, plus 1 when two or more share it.'],
    ['Tips', `${s.n_tips_terminal} Terminal · ${s.n_tips_off_edge} OffEdge · ${s.n_tips_open} open`
      + (s.n_loop_ends ? ` · ${s.n_loop_ends} at a loop` : ''),
      'How the segments end that do not branch: tagged Terminal or OffEdge in Viking, or untagged (open: not '
      + 'finished, or not said to be). A loop in Viking is broken by the soma\'s shortest-path tree.'],
    ['Mean tortuosity', num(s.mean_tortuosity),
      'Each segment\'s length over the straight distance from its start to its end, in the section plane; their mean.'],
    ['Sholl peak', s.sholl_peak ? `${s.sholl_peak} at ${num(s.sholl_critical_radius_um, 0)} µm · reaches ${num(s.sholl_enclosing_radius_um, 0)} µm` : '—',
      `How many times the processes cross ${plane ? 'circles in the section plane' : 'spheres'} ${body.sholl_step_um} µm `
      + `apart around the soma${axonNote}; the most, the radius where it is first reached, and the last one crossed.`],
    ['Ramification index', num(s.sholl_ramification_index),
      'The Sholl peak over the number of primary dendrites (Schoenen).'],
    ['Dendritic field', `${num(f.equivalent_diameter_um, 1)} µm across · ${num(f.area_um2, 0)} µm²`,
      `The convex hull in the section plane of every cell-body annotation${axonNote}: the diameter of the circle `
      + 'with its area.'],
    ['Field shape', `${num(f.major_um, 1)} × ${num(f.minor_um, 1)} µm · elongation ${num(f.elongation)}`,
      'The ellipse with the hull\'s area moments: its diameters, and major over minor (1 is round).'],
    ['Not reached', s.n_not_reached ? `${s.n_not_reached} annotations, ${num(s.not_reached_um, 1)} µm of cable` : 'none',
      'Annotations no link joins to the soma (unlinked fragments in Viking): in no segment, but in the field and Sholl.'],
  ];
}

/** The segment table's rows (as text), at most `limit`, and how many more the .csv holds. */
export function segmentRows(body, { limit = SEGMENT_ROWS } = {}) {
  const rows = body.segments.slice(0, limit).map((s) => [
    String(s.segment_id), s.parent_segment_id ? String(s.parent_segment_id) : '—', String(s.order),
    String(s.strahler), String(s.start_location_id), String(s.end_location_id),
    s.axon ? `${s.end_kind} · axon` : s.end_kind, num(s.length_um), num(s.length_xy_um),
    num(s.tortuosity), num(s.mean_diameter_um),
  ]);
  return { rows, hidden: Math.max(0, body.segments.length - limit) };
}

/** The Morphology card's numbers from a summary-only answer. */
export function morphologyNumbers(body) {
  const s = body?.summary ?? {};
  return {
    soma_major_um: s.soma_major_um ?? null, soma_minor_um: s.soma_minor_um ?? null,
    soma_volume_um3: s.soma_volume_um3 ?? null,
    n_primary_dendrites: s.n_primary_dendrites ?? null,
    primary_diameter_um: s.primary_diameter_um ?? null,
    n_segments: s.n_segments ?? null, max_branch_order: s.max_branch_order ?? null,
    max_strahler: s.max_strahler ?? null, sholl_peak: s.sholl_peak ?? null,
    sholl_critical_radius_um: s.sholl_critical_radius_um ?? null,
    field_elongation: s.field_elongation ?? null,
    dendritic_cable_um: s.dendritic_cable_um ?? null,
    input_density_per_um: s.input_density_per_um ?? null,
    output_density_per_um: s.output_density_per_um ?? null,
    axon: body?.axon ?? [],
  };
}

// -- the page ------------------------------------------------------------------
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

function browserStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

function table(headings, rows, { textColumns = [] } = {}) {
  const t = el('table', 'metrics');
  const head = el('tr');
  headings.forEach((label, k) => head.append(el('th', textColumns.includes(k) ? 'text' : '', label)));
  t.append(el('thead'));
  t.tHead.append(head);
  const body = el('tbody');
  for (const row of rows) {
    const tr = el('tr');
    row.forEach((value, k) => tr.append(el('td', textColumns.includes(k) ? 'text' : '', value)));
    body.append(tr);
  }
  t.append(body);
  const scroll = el('div', 'report-scroll');
  scroll.append(t);
  return scroll;
}

/**
 * Fill `card` (its first child the heading) for `record`.  `chosenLocation()`
 * gives the Location ID of the annotation chosen in the 3D view on this cell, or
 * null; `onAxonChange(ids)` runs after the axon's start is set or cleared.
 */
export async function fillBranchesCard(card, record, {
  api, volumeName, chosenLocation = null, storage = browserStorage(), onAxonChange = null,
}) {
  const heading = card.firstElementChild;
  card.replaceChildren(heading);
  const volume = volumeName(record.source);
  const settings = readSettings(storage);
  const axon = readAxon(storage, record.source, record.id);
  const again = () => fillBranchesCard(card, record, { api, volumeName, chosenLocation, storage, onAxonChange });

  // -- the controls -----------------------------------------------------------
  const tools = el('div', 'card-tools');
  const modeField = el('label', 'field', 'Sholl ');
  const modeSelect = el('select');
  for (const [value, label] of SHOLL_MODES) {
    const option = el('option', '', label);
    option.value = value;
    option.selected = value === settings.mode;
    modeSelect.append(option);
  }
  modeField.title = 'Circles in the section plane count crossings as the retina is seen en face (the usual '
    + 'choice); spheres count them in 3-D.';
  modeField.append(modeSelect);
  const stepField = el('label', 'field', ' every ');
  const stepInput = el('input');
  stepInput.type = 'number';
  stepInput.min = '0.5';
  stepInput.max = '100';
  stepInput.step = '0.5';
  stepInput.style.width = '5em';
  stepInput.value = String(settings.step);
  stepField.title = 'How far apart the circles (or spheres) are, µm.';
  stepField.append(stepInput, document.createTextNode(' µm'));
  const axonField = el('label', 'field', 'Axon starts at ');
  const axonInput = el('input');
  axonInput.type = 'text';
  axonInput.size = 16;
  axonInput.spellcheck = false;
  axonInput.placeholder = 'Location ID';
  axonInput.value = axon.join(', ');
  axonField.title = `The Location ID (${volume}) of the axon's first annotation past the soma: it and everything `
    + 'beyond it, away from the soma, is left out of the summary, Sholl and the field, here and on the Morphology '
    + 'card. Kept in this browser for this cell. An axon Viking holds as a child structure is never counted.';
  axonField.append(axonInput);
  const useChosen = el('button', '', 'Use chosen');
  useChosen.type = 'button';
  useChosen.title = 'The annotation chosen in the 3D view (click one of this cell there first)';
  const clear = el('button', '', 'Clear');
  clear.type = 'button';
  clear.hidden = !axon.length;
  tools.append(modeField, stepField, axonField, useChosen, clear);
  card.append(tools);

  const setAxon = (ids) => {
    writeAxon(storage, record.source, record.id, ids);
    if (onAxonChange) onAxonChange(ids);
    again();
  };
  modeSelect.addEventListener('change', () => {
    writeSettings(storage, { ...settings, mode: modeSelect.value });
    again();
  });
  stepInput.addEventListener('change', () => {
    writeSettings(storage, { ...settings, step: stepFrom(stepInput.value) });
    again();
  });
  axonInput.addEventListener('change', () => setAxon(parseAxonIds(axonInput.value)));
  clear.addEventListener('click', () => setAxon([]));
  useChosen.addEventListener('click', () => {
    const id = chosenLocation ? chosenLocation() : null;
    if (!id) {
      useChosen.title = 'No annotation of this cell is chosen in the 3D view: click one there, then come back';
      useChosen.classList.add('error');
      return;
    }
    setAxon([...axon.filter((a) => a !== id), id]);
  });

  // -- the answer -------------------------------------------------------------
  const note = el('p', 'muted', 'Measuring the branches…');
  card.append(note);
  const query = branchesQuery({ axon, step: settings.step, mode: settings.mode });
  let body;
  try {
    body = await api.branches(record.source, record.id, query);
  } catch (error) {
    note.textContent = error?.detail || error?.message || String(error);
    note.classList.add('error');
    return;
  }
  note.remove();
  if (body.axon_not_found.length) {
    card.append(el('p', 'error', `Not an annotation of c${record.id} in ${volume}: `
      + `${body.axon_not_found.join(', ')}. Nothing was left out for ${body.axon_not_found.length === 1 ? 'it' : 'them'}.`));
  }
  if (body.axon.length && body.n_axon_annotations) {
    card.append(el('p', 'muted', `The axon: ${body.n_axon_annotations} annotations from Location `
      + `${body.axon.join(', ')} on, left out of the numbers and drawn gray.`));
  }

  const summary = el('table');
  const tbody = el('tbody');
  for (const [label, value, help] of summaryRows(body)) {
    const tr = el('tr');
    const th = el('td', 'help', label);
    th.dataset.help = help;
    const td = el('td', '', value);
    td.dataset.help = help;
    tr.append(th, td);
    tbody.append(tr);
  }
  summary.append(tbody);
  card.append(summary);

  const figures = el('div', 'distance-figures');
  for (const [png, alt] of [[body.sholl_png, 'Sholl curve'],
    [body.topdown_png, `c${record.id} seen from +Z, each segment colored by its order`],
    [body.lengths_png, 'Segment length by branch order']]) {
    if (!png) continue;
    const img = el('img');
    img.src = `data:image/png;base64,${png}`;
    img.alt = alt;
    figures.append(img);
  }
  card.append(figures);

  // -- tables -----------------------------------------------------------------
  if (body.primaries.length) {
    card.append(el('h4', '', 'Primary dendrites'));
    card.append(table(
      ['#', 'First annotation', 'Diameter (µm)', 'Segments', 'Tips', 'Cable (µm)', 'Max order', ''],
      body.primaries.map((p) => [String(p.primary_id), String(p.first_location_id),
        p.diameter_um == null ? '—' : num(p.diameter_um), String(p.segments), String(p.tips),
        num(p.cable_um, 1), String(p.max_order), p.axon ? 'axon' : (p.stub ? 'stub' : '')]),
      { textColumns: [7] }));
  }
  if (body.by_order.length) {
    card.append(el('h4', '', 'By branch order'));
    card.append(table(['Order', 'Segments', 'Mean length (µm)', 'Median (µm)', 'Total (µm)', 'Mean diameter (µm)'],
      body.by_order.map((o) => [String(o.order), String(o.segments), num(o.mean_length_um),
        num(o.median_length_um), num(o.total_length_um, 1), num(o.mean_diameter_um)])));
  }
  if (body.synapse_fields.length) {
    card.append(el('h4', '', 'Synapse fields'));
    card.append(table(['Synapses', 'n', 'Area (µm²)', 'Across (µm)', 'Elongation', '% of the dendritic field'],
      body.synapse_fields.map((f) => [f.field, String(f.synapses), num(f.area_um2, 1),
        num(f.equivalent_diameter_um, 1), num(f.elongation), num(f.of_dendritic_field_pct, 1)]),
      { textColumns: [0] }));
  }
  if (body.segments.length) {
    const { rows, hidden } = segmentRows(body);
    const details = el('details');
    details.append(el('summary', '', `Segments (${body.segments.length})`));
    details.append(table(['Segment', 'Parent', 'Order', 'Strahler', 'From', 'To', 'Ends', 'Length (µm)',
      'In plane (µm)', 'Tortuosity', 'Mean diameter (µm)'], rows, { textColumns: [6] }));
    if (hidden) details.append(el('p', 'muted', `${hidden} more in the .csv.`));
    card.append(details);
  }

  // -- files ------------------------------------------------------------------
  const files = el('div', 'actions');
  const failed = el('p', 'error');
  failed.hidden = true;
  const fileQuery = branchesQuery({ axon, step: settings.step, mode: settings.mode });
  delete fileQuery.figures;
  delete fileQuery.tables;
  for (const [fmt, label, help] of [
    ['csv', 'Segments .csv', 'Every segment, the volume named on every row'],
    ['xlsx', 'Every table .xlsx', 'Summary, segments, by order, primary dendrites, Sholl, soma, field, synapse fields, and what each column means'],
    ['sholl.svg', 'Sholl .svg', 'The Sholl curve (also .png and .pdf from the API)'],
    ['topdown.svg', 'Top-down .svg', 'The skeleton by order with the field\'s hull'],
    ['lengths.svg', 'Lengths .svg', 'Segment length by branch order'],
  ]) {
    const link = el('a', 'muted', label);
    link.href = '#';
    link.title = `${help}. ${volume} c${record.id}`;
    const stem = fmt === 'csv' || fmt === 'xlsx' ? 'branches' : `branches-${fmt.split('.')[0]}`;
    const filename = `c${record.id}-${record.source}-${stem}.${fmt.split('.').pop()}`;
    link.addEventListener('click', async (event) => {
      event.preventDefault();
      failed.hidden = true;
      try { await api.branchesFile(record.source, record.id, fmt, fileQuery, filename); } catch (error) {
        failed.textContent = `${label}: ${error?.detail || error?.message || String(error)}`;
        failed.hidden = false;
      }
    });
    files.append(link);
  }
  card.append(files, failed);
}
