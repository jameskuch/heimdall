// Mosaic (2.128.0; the analysis plan's C1, docs/context/analysis-gaps-plan-2026-12-15.md):
// the Analyses tab's card for how a population of one type tiles the retina.
//
// - The cells: the loaded cells of a volume, or every cell a label search finds there
//   (Find's search, cells only). The server loads those itself, without adding them
//   to the page, as a job the card follows.
// - Each cell at its soma: the density, nearest neighbors and the regularity index
//   against random patterns in the same window, the Voronoi domains, the density
//   recovery profile with Rodieck's edge correction, and the fields' coverage.
// - The window the cells were sampled from: the somata's hull grown (Ripley–Rasson),
//   the fields' hull, or corners typed in µm. The volume's edges are left out
//   explicitly.
//
// The server computes (sbfsem.analysis.mosaic) and draws the figures; this module
// draws the tables. Its decisions are pure and exported, so node can test them.

import { readAxon } from './branches.js';
import { explain, explainCard, explainFigure, helpOn } from './helphover.js';

export const SETTINGS_KEY = 'sbfsem:mosaic';

/** The cells a mosaic places: [key, label, help]. */
export const CELLS_FROM = [
  ['loaded', 'The loaded cells', 'The cells loaded from this volume'],
  ['label', 'A label search', 'Every cell of this volume whose label matches, as Find searches, cells only: '
    + 'the server loads them for the mosaic alone'],
  ['sent', 'Sent from Advanced Find', 'The cells Advanced Find\'s Send to Mosaic sent for this volume: the server '
    + 'loads them for the mosaic alone'],
];

/** The most cells Advanced Find may send (the server's mosaic limit). */
export const MAX_SENT = 500;

/** The windows: [key, label, help]. */
export const WINDOWS = [
  ['somata', 'Somata\'s hull, grown', 'The convex hull of the somata, grown about its center by √(n / (n − m)), '
    + 'm its corners (Ripley and Rasson 1977): the hull of points is smaller than the region they came from'],
  ['fields', 'Fields\' hull', 'The convex hull of the cells\' fields and somata: wherever any of them was traced'],
  ['polygon', 'Corners you give', 'A polygon in µm in the volume\'s frame, as the pick readout shows positions: '
    + 'the region the cells were looked for in'],
];

export const MAX_CORNERS = 500;

const DEFAULTS = Object.freeze({
  from: 'loaded', window: 'somata', corners: '', binUm: '', bins: '', samples: 1000, labels: {},
});

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The card's choices in this browser, each checked against what the card offers. */
export function readMosaicSettings(storage) {
  let saved = {};
  try {
    const value = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? 'null');
    if (value && typeof value === 'object' && !Array.isArray(value)) saved = value;
  } catch { /* the defaults */ }
  const pick = (list, value, fallback) => (list.some(([k]) => k === value) ? value : fallback);
  const samples = Number(saved.samples);
  const labels = {};
  if (saved.labels && typeof saved.labels === 'object' && !Array.isArray(saved.labels)) {
    for (const [source, value] of Object.entries(saved.labels)) {
      if (value && typeof value.label === 'string') {
        labels[source] = { label: value.label.slice(0, 200), exact: value.exact === true };
      }
    }
  }
  const sent = {};
  if (saved.sent && typeof saved.sent === 'object' && !Array.isArray(saved.sent)) {
    for (const [source, value] of Object.entries(saved.sent)) {
      const ids = Array.isArray(value?.ids) ? value.ids.filter((i) => Number.isInteger(i) && i > 0).slice(0, MAX_SENT) : [];
      if (ids.length) sent[source] = { ids, note: typeof value.note === 'string' ? value.note.slice(0, 300) : '' };
    }
  }
  return {
    sent,
    from: pick(CELLS_FROM, saved.from, DEFAULTS.from),
    window: pick(WINDOWS, saved.window, DEFAULTS.window),
    corners: typeof saved.corners === 'string' ? saved.corners.slice(0, 20000) : '',
    binUm: typeof saved.binUm === 'string' ? saved.binUm.slice(0, 12) : '',
    bins: typeof saved.bins === 'string' ? saved.bins.slice(0, 6) : '',
    samples: Number.isInteger(samples) && samples >= 1 && samples <= 10000 ? samples : DEFAULTS.samples,
    labels,
  };
}

export function writeMosaicSettings(storage, settings) {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify({
      from: settings.from, window: settings.window, corners: settings.corners, binUm: settings.binUm,
      bins: settings.bins, samples: settings.samples, labels: settings.labels, sent: settings.sent || {},
    }));
    return true;
  } catch { return false; }
}

/**
 * Advanced Find's Send to Mosaic (2.190.0): the cells `ids` of `source` become the Mosaic card's
 * cells for that volume (at most MAX_SENT), with a line saying where they came from.  Returns the
 * settings as kept.
 */
export function sendToMosaic(storage, source, ids, note = '') {
  const settings = readMosaicSettings(storage);
  const clean = [...new Set(ids.map(Number).filter((i) => Number.isInteger(i) && i > 0))].slice(0, MAX_SENT);
  settings.sent = { ...settings.sent, [source]: { ids: clean, note: String(note).slice(0, 300) } };
  settings.from = 'sent';
  writeMosaicSettings(storage, settings);
  return settings;
}

/**
 * A window's corners from what a person typed: x and y in µm, a corner per line or
 * separated by semicolons, x and y by a comma or a space. Throws, saying why, on
 * anything else.
 */
export function parseCorners(text) {
  const corners = String(text ?? '').split(/[\n;]+/).map((s) => s.trim()).filter(Boolean).map((line, i) => {
    const parts = line.replace(/[()[\]]/g, ' ').split(/[\s,]+/).filter(Boolean);
    const xy = parts.map(Number);
    if (xy.length !== 2 || !xy.every(Number.isFinite)) {
      throw new Error(`Corner ${i + 1} ("${line}") is not x and y in µm`);
    }
    return xy;
  });
  if (corners.length < 3) throw new Error('A window needs at least three corners');
  if (corners.length > MAX_CORNERS) throw new Error(`A window has at most ${MAX_CORNERS} corners`);
  return corners;
}

function positive(text, what, { integer = false, max = Infinity } = {}) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  const v = Number(t);
  if (!Number.isFinite(v) || v <= 0 || v > max || (integer && !Number.isInteger(v))) {
    throw new Error(`${what} must be ${integer ? 'a whole number' : 'a number'} above 0${
      Number.isFinite(max) ? ` and at most ${max}` : ''}, or blank for the automatic one`);
  }
  return v;
}

/**
 * The request: the cells (`ids`, or the label search), each cell's axon starts kept in
 * this browser, the window and the profile's bins. Throws, saying why, on a choice that
 * cannot be sent.
 */
export function mosaicBody(settings, { source, ids = [], label = '', exact = false, axonOf = () => [] }) {
  const body = { source, window: settings.window, samples: settings.samples };
  if (settings.from === 'label') {
    const text = String(label ?? '').trim();
    if (!text) throw new Error('Type the label to search for');
    body.label = text;
    body.exact = exact === true;
  } else {
    if (ids.length < 3) throw new Error(`A mosaic needs at least three cells; ${plural(ids.length, 'cell')} ${settings.from === 'sent' ? 'sent' : 'loaded here'}`);
    body.cells = ids;
    const axon = {};
    for (const id of ids) {
      const starts = axonOf(id);
      if (starts.length) axon[String(id)] = starts;
    }
    if (Object.keys(axon).length) body.axon = axon;
  }
  if (settings.window === 'polygon') body.corners = parseCorners(settings.corners);
  const bin = positive(settings.binUm, 'The profile\'s bin', { max: 1000 });
  const bins = positive(settings.bins, 'The number of bins', { integer: true, max: 200 });
  if (bin != null) body.bin_width_um = bin;
  if (bins != null) body.num_bins = bins;
  return body;
}

/** Where the server's job has got to, in words. */
export function progressText(job) {
  const p = job?.progress;
  if (job?.status === 'queued') return 'Waiting for the server…';
  if (!p) return 'Starting…';
  const of = p.total ? ` ${p.done ?? 0} of ${p.total}` : '';
  if (p.stage === 'loading cells') return `Loading cells:${of}`;
  if (p.stage === 'random patterns') return `Random patterns:${of}`;
  if (p.stage === 'measuring the mosaic') return 'Measuring the mosaic…';
  return `${p.stage}${of}`;
}

/** A number to `digits` significant figures (whole above that), or a dash. */
export function num(v, digits = 3) {
  if (v == null || v === '' || !Number.isFinite(Number(v))) return '—';
  const x = Number(v);
  if (Math.abs(x) >= 10 ** digits) return String(Math.round(x));
  return String(Number(x.toPrecision(digits)));
}

/** The answer in a line. */
export function summaryText(report, volume) {
  const s = report.summary;
  const from = report.label ? `labeled ${JSON.stringify(report.label)}${report.exact ? ' exactly' : ''}` : 'loaded';
  const regular = s.nnri_p != null && s.nnri_p < 0.05 ? 'more regular than random' : 'not more regular than random';
  return `${plural(s.cells, 'cell')} ${from} in ${volume}: ${num(s.density_per_mm2, 4)} per mm², `
    + `nearest neighbor ${num(s.nnd_mean_um)} ± ${num(s.nnd_sd_um)} µm, regularity index ${num(s.nnri)} (${regular}).`;
}

/** Why cells are missing from the mosaic, one line each kind. */
export function leftOutLines(report, volume) {
  const lines = [];
  const groups = new Map();
  for (const c of report.left_out ?? []) {
    const why = c.Why.startsWith('no soma here') ? 'no soma in the volume (its largest annotation under 5 µm across)' : c.Why;
    if (!groups.has(why)) groups.set(why, []);
    groups.get(why).push(c.CellID);
  }
  for (const [why, ids] of groups) {
    lines.push(`${plural(ids.length, 'cell')} left out, ${why}: ${ids.slice(0, 40).map((i) => `c${i}`).join(', ')}`
      + `${ids.length > 40 ? ', …' : ''}`);
  }
  for (const m of report.missing ?? []) lines.push(`c${m.CellID} (${volume}) could not be read: ${m.Why}`);
  if (report.skipped_types) {
    lines.push(`${plural(report.skipped_types, 'structure')} of another type than Cell matched the label and were left out.`);
  }
  return lines;
}

/** The files a finished mosaic offers: [name, label, help]. */
export const FILES = [
  ['cells.csv', 'Cells .csv', 'Each cell: its soma, nearest neighbor, Voronoi domain and field, then the cells left out'],
  ['profile.csv', 'Profile .csv', 'The density recovery profile, a row per bin'],
  ['xlsx', 'All .xlsx', 'Summary, cells, profile, the random patterns, and what each column is'],
  ['map.svg', 'Map .svg', 'The somata, fields and Voronoi domains, top down'],
  ['profile.svg', 'Profile .svg', 'The density recovery profile'],
];

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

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

function select(options, value, onChange) {
  const node = el('select');
  for (const [key, label, help] of options) {
    const option = el('option', '', label);
    option.value = key;
    if (help) option.title = help;
    node.append(option);
  }
  node.value = value;
  helpOn(node, options.find(([k]) => k === value)?.[2] ?? '');
  node.addEventListener('change', () => onChange(node.value));
  return node;
}

/**
 * Fill `card` with the mosaic of a volume's cells: `loadedCells()` lists every loaded
 * cell (`{ source, id, label }`). A label search waits for Run; the loaded cells run at
 * once when there are three or more.
 */
export async function fillMosaicCard(card, record, {
  api, volumeName, loadedCells = () => [], pick = null, storage = browserStorage(),
}) {
  const heading = card.firstElementChild;
  card.replaceChildren(heading);
  const volume = volumeName(record.source);
  const settings = readMosaicSettings(storage);
  const loadedIds = [...new Set(loadedCells().filter((c) => c.source === record.source).map((c) => c.id))].sort((a, b) => a - b);
  const sent = settings.sent[record.source] ?? { ids: [], note: '' };
  let ids = settings.from === 'sent' ? sent.ids : loadedIds;
  const saved = settings.labels[record.source] ?? { label: record.summary?.label || '', exact: true };
  const save = () => writeMosaicSettings(storage, settings);

  explainCard(card, 'How one type of cell tiles the retina: each cell at its soma, the density, the '
    + 'nearest neighbors and regularity against random points in the same window, the Voronoi domains, the '
    + 'density recovery profile with Rodieck\'s edge correction, and the fields\' coverage.');

  const tools = el('div', 'card-tools mosaic-tools');
  const fromField = el('label', 'field', 'Cells ');
  const fromSelect = select(CELLS_FROM.filter(([k]) => k !== 'sent' || sent.ids.length)
    .map(([k, l, h]) => [k, k === 'loaded' ? `${l} (${loadedIds.length})` : k === 'sent' ? `${l} (${sent.ids.length})` : l, h]),
  settings.from === 'sent' && !sent.ids.length ? 'loaded' : settings.from,
  (v) => { settings.from = v; ids = v === 'sent' ? sent.ids : loadedIds; save(); shown(); });
  if (settings.from === 'sent' && !sent.ids.length) { settings.from = 'loaded'; ids = loadedIds; }
  fromField.append(fromSelect);
  const labelField = el('label', 'field', 'Label ');
  const labelInput = el('input');
  labelInput.type = 'text';
  labelInput.maxLength = 200;
  labelInput.size = 18;
  labelInput.value = saved.label;
  helpOn(labelInput, `The label to search ${volume} for, as Find searches`);
  labelField.append(labelInput);
  const exactField = el('label', 'field');
  const exactBox = el('input');
  exactBox.type = 'checkbox';
  exactBox.checked = saved.exact;
  helpOn(exactField, 'The whole label, not a label that contains it ("GAC Aii" leaves out "GAC Aii?")');
  exactField.append(exactBox, ' exactly');
  const keepLabel = () => {
    settings.labels[record.source] = { label: labelInput.value.slice(0, 200), exact: exactBox.checked };
    save();
  };
  labelInput.addEventListener('change', keepLabel);
  exactBox.addEventListener('change', keepLabel);

  const windowField = el('label', 'field', 'Window ');
  windowField.append(select(WINDOWS, settings.window, (v) => { settings.window = v; save(); shown(); }));
  const cornersField = el('label', 'field mosaic-corners', 'Corners (µm) ');
  const cornersInput = el('textarea');
  cornersInput.rows = 3;
  cornersInput.cols = 28;
  cornersInput.placeholder = 'x, y per line: 0, 0\n250, 0\n250, 250';
  cornersInput.value = settings.corners;
  helpOn(cornersInput, 'The window\'s corners in µm, x and y, one corner per line, in order around it');
  cornersInput.addEventListener('change', () => { settings.corners = cornersInput.value; save(); });
  cornersField.append(cornersInput);

  const numberField = (label, key, help, width = 5) => {
    const field = el('label', 'field', `${label} `);
    const input = el('input');
    input.type = 'text';
    input.size = width;
    input.placeholder = 'auto';
    input.value = settings[key];
    helpOn(field, help);
    input.addEventListener('change', () => { settings[key] = input.value.trim(); save(); });
    field.append(input);
    return field;
  };
  const binField = numberField('Profile bin µm', 'binUm', 'The density recovery profile\'s bin width; blank: a fifth '
    + 'of the hexagonal spacing at this density, rounded down to 1, 2 or 5 times a power of ten');
  const binsField = numberField('Bins', 'bins', 'How many bins; blank: enough to reach 2.5 hexagonal spacings', 3);
  const samplesField = el('label', 'field', 'Random patterns ');
  helpOn(samplesField, 'How many random patterns of as many cells, in the same window, each regularity index is '
    + 'compared with');
  samplesField.append(select([[100, '100'], [1000, '1,000'], [10000, '10,000']].map(([v, l]) => [String(v), l]),
    String([100, 1000, 10000].includes(settings.samples) ? settings.samples : 1000),
    (v) => { settings.samples = Number(v); save(); }));
  const run = el('button', '', 'Run');
  run.type = 'button';
  helpOn(run, 'Place the cells and measure the mosaic');
  tools.append(fromField, labelField, exactField, windowField, cornersField, binField, binsField, samplesField, run);
  card.append(tools);

  const status = el('p', 'muted');
  const results = el('div', 'mosaic-results');
  card.append(status, results);

  function shown() {
    const byLabel = settings.from === 'label';
    labelField.hidden = !byLabel;
    exactField.hidden = !byLabel;
    cornersField.hidden = settings.window !== 'polygon';
    status.classList.remove('error');
    status.textContent = byLabel
      ? `Run finds every cell of ${volume} with the label and loads it on the server: the first time a few `
        + 'seconds a cell, at once after.'
      : settings.from === 'sent'
        ? `${plural(ids.length, 'cell')} sent from Advanced Find${sent.note ? ` (${sent.note})` : ''}: the server loads `
          + 'each for the mosaic, the first time a few seconds a cell.'
        : (ids.length < 3 ? `Load at least three cells of ${volume}, or search a label.` : '');
  }

  let running = null;
  async function start() {
    if (running) running.abort();
    const controller = new AbortController();
    running = controller;
    let body;
    try {
      body = mosaicBody(settings, {
        source: record.source, ids, label: labelInput.value, exact: exactBox.checked,
        axonOf: (id) => readAxon(storage, record.source, id),
      });
    } catch (error) {
      status.textContent = error.message;
      status.classList.add('error');
      return;
    }
    results.replaceChildren();
    status.classList.remove('error');
    status.textContent = 'Starting…';
    run.textContent = 'Stop';
    let report;
    let jobId = null;
    try {
      ({ report, jobId } = await api.mosaic(body, {
        signal: controller.signal,
        onStatus: (job) => { if (running === controller) status.textContent = progressText(job); },
      }));
    } catch (error) {
      if (running === controller) {
        status.textContent = controller.signal.aborted ? 'Stopped.' : (error?.detail || error?.message || String(error));
        if (!controller.signal.aborted) status.classList.add('error');
      }
      return;
    } finally {
      if (running === controller) { running = null; run.textContent = 'Run'; }
    }
    draw(report, jobId);
  }
  run.addEventListener('click', () => {
    if (running) { running.abort(); running = null; run.textContent = 'Run'; status.textContent = 'Stopped.'; return; }
    start();
  });

  function draw(report, jobId) {
    status.textContent = summaryText(report, volume);
    for (const line of leftOutLines(report, volume)) results.append(el('p', 'muted', line));

    const table = el('table', 'metrics mosaic-summary');
    const body = el('tbody');
    for (const [what, value, about] of report.rows) {
      const tr = el('tr');
      const name = el('th', 'text', what);
      if (about) explain(name, about);
      tr.append(name, el('td', 'text', value));
      body.append(tr);
    }
    table.append(body);
    results.append(table);

    const figures = el('div', 'distance-figures');
    for (const [png, alt, help] of [[report.map_png, 'The somata, fields and Voronoi domains, top down',
      'The cells from above, X across and Y up, in µm. Each red dot is a soma; a hollow one is nearer the window\'s edge than '
        + 'its nearest neighbor. Blue is each cell\'s dendritic field. The gray lines bound each cell\'s Voronoi domain, the '
        + 'area nearer its soma than any other; dashed where the edge cuts it.'],
    [report.profile_png, 'The density recovery profile',
      'How many cells of the type lie at each distance from one of them (Rodieck 1991). A dip near zero is the space cells '
        + 'keep between each other. The dashed line is the mean density; the dotted one the effective radius, how far that '
        + 'dip reaches.']]) {
      const img = el('img');
      img.src = `data:image/png;base64,${png}`;
      img.alt = alt;
      explainFigure(img, help);
      figures.append(img);
    }
    results.append(figures);

    results.append(el('h4', 'type-subhead', 'Cells'));
    const cells = el('table', 'metrics');
    const head = el('tr');
    for (const [label, numeric, help] of [
      ['Cell', false, ''], ['Label', false, ''], ['Soma X µm', true, 'The center of its largest cell-body annotation'],
      ['Soma Y µm', true, ''], ['Nearest µm', true, 'The distance to its nearest neighbor\'s soma'],
      ['Nearest', false, 'Its nearest neighbor'],
      ['Edge', false, 'Nearer the window\'s edge than to its nearest neighbor: its nearest neighbor is not counted'],
      ['Domain µm²', true, 'Its Voronoi domain\'s area; none where the window\'s edge cuts it'],
      ['Field ⌀ µm', true, 'The circle of its field\'s area (the axon left out where you said it starts)'],
    ]) {
      const th = el('th', numeric ? '' : 'text', label);
      if (help) explain(th, help);
      head.append(th);
    }
    const thead = el('thead');
    thead.append(head);
    const tbody = el('tbody');
    for (const c of report.cells) {
      const tr = el('tr', c.NearEdge ? 'muted' : '');
      const who = el('td', 'text');
      who.append(idButton(record.source, c.CellID, volume, pick));
      const near = el('td', 'text');
      near.append(idButton(record.source, c.NearestCellID, volume, pick));
      tr.append(who, el('td', 'text', c.Label), el('td', '', num(c.SomaX_um, 4)), el('td', '', num(c.SomaY_um, 4)),
        el('td', '', num(c.NearestNeighbor_um)), near, el('td', 'text', c.NearEdge ? 'near' : ''),
        el('td', '', c.DomainCut ? '—' : num(c.DomainArea_um2)), el('td', '', num(c.FieldDiameter_um)));
      tbody.append(tr);
    }
    cells.append(thead, tbody);
    const holder = el('div', 'report-scroll');
    holder.append(cells);
    results.append(holder);

    const files = el('div', 'actions');
    const failed = el('p', 'error');
    failed.hidden = true;
    for (const [name, label, help] of FILES) {
      const link = el('a', 'muted', label);
      link.href = '#';
      helpOn(link, `${help}. ${volume}; kept on the server for ten minutes after the run`);
      link.addEventListener('click', async (event) => {
        event.preventDefault();
        failed.hidden = true;
        try {
          await api.mosaicFile(jobId, name, `${record.source}-mosaic-${name.replace('xlsx', 'all.xlsx')}`);
        } catch (error) {
          failed.textContent = `${label}: ${error?.detail || error?.message || String(error)}`;
          failed.hidden = false;
        }
      });
      files.append(link);
    }
    results.append(files, failed);
  }

  shown();
  if (settings.from !== 'label' && ids.length >= 3) await start();
}
