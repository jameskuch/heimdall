// The Analyses tab's "Synapse density and direction" card (2.97.0; the analysis
// plan's A2 and A6, docs/context/analysis-gaps-plan-2026-12-15.md): synapses per
// µm of dendrite by group, binned by path distance from the soma and by IPL
// depth, top-down maps of the cable and the synapses, and each synapse's
// direction from the cell's soma or each partner's, with the Rayleigh test.
//
// Pure but `fillDensityCard`, so node tests it (tests/js/test_density.mjs). The
// grouping, the label map and the colors are the Input composition card's, the
// groups the Synapse distance card's, the axon the Branches card's.

import { GROUPINGS, SIDES, loadLabelMap } from './composition.js';
import { loadColors, loadGroupsText, normalizeHex, parseGroups, storeColors } from './synapsedistance.js';
import { readAxon } from './branches.js';
import { pText } from './comparegroups.js';
import { explain, explainFigure, helpOn } from './helphover.js';

/** Where this browser keeps the card's choices. */
export const SETTINGS_KEY = 'sbfsem:density';
/** The row and the line every synapse on the side is counted in (the server's name). */
export const ALL = 'All synapses';
/** Whose soma a direction is measured from. */
export const DIRECTION_FROM = [
  ['cell', 'this cell\'s soma', 'The angle from this cell\'s soma (its largest annotation) to each synapse.'],
  ['partner', 'each partner\'s soma',
    'The angle from each partner\'s soma to the synapse, as Patterson et al. (2022) measured starburst '
    + 'inputs onto a direction-selective ganglion cell. The partners must be loaded; one whose largest '
    + 'annotation is narrower than the soma width below is a piece of dendrite and is left out.'],
];
/** The polar histograms' bins: each divides the circle. */
export const ANGLE_BINS = [10, 15, 20, 30, 45, 60, 90];

export const DEFAULT_SETTINGS = Object.freeze({
  side: 'input', groupBy: 'class', from: 'cell', step: 5, depthStep: 5, mapBin: 5, smoothing: 1,
  mapGroup: ALL, angleBin: 30, minSoma: 5,
});

/** Each number setting's range, as the server checks it. */
const RANGES = {
  step: [0.5, 100], depthStep: [1, 50], mapBin: [0.5, 100], smoothing: [0, 100], minSoma: [0, 50],
};

function readJSON(storage, key) {
  try { return JSON.parse(storage?.getItem(key) ?? 'null'); } catch { return null; }
}

/** A number in its range, or the default. */
function clamp(key, value) {
  const n = Number(value);
  const [lo, hi] = RANGES[key];
  return Number.isFinite(n) && n >= lo && n <= hi ? n : DEFAULT_SETTINGS[key];
}

/** The card's choices as this browser keeps them, each checked. */
export function readSettings(storage) {
  const saved = readJSON(storage, SETTINGS_KEY) ?? {};
  const out = { ...DEFAULT_SETTINGS };
  if (SIDES[saved.side]) out.side = saved.side;
  if (GROUPINGS.some(([k]) => k === saved.groupBy)) out.groupBy = saved.groupBy;
  if (DIRECTION_FROM.some(([k]) => k === saved.from)) out.from = saved.from;
  for (const key of Object.keys(RANGES)) if (key in saved) out[key] = clamp(key, saved[key]);
  if (ANGLE_BINS.includes(Number(saved.angleBin))) out.angleBin = Number(saved.angleBin);
  if (typeof saved.mapGroup === 'string' && saved.mapGroup.length <= 200) out.mapGroup = saved.mapGroup;
  return out;
}

export function writeSettings(storage, settings) {
  try { storage?.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* full or blocked */ }
}

/** The POST body of the card's requests. */
export function densityBody(settings, {
  labelMap = {}, groups = [], colors = {}, iplMethod = 'column', axon = [], figures = true,
} = {}) {
  return {
    side: settings.side,
    group_by: settings.groupBy,
    ipl_method: iplMethod,
    label_map: labelMap,
    groups: settings.groupBy === 'group' ? groups.map(({ name, ids }) => ({ name, ids })) : [],
    colors,
    axon: (axon ?? []).join(','),
    placement: 'segment',
    step_um: settings.step,
    depth_step_pct: settings.depthStep,
    map_bin_um: settings.mapBin,
    map_smoothing: settings.smoothing,
    map_group: settings.mapGroup,
    direction_from: settings.from,
    angle_bin_deg: settings.angleBin,
    min_soma_um: settings.minSoma,
    figures,
  };
}

const num = (v, digits = 2) => (v === null || v === undefined || Number.isNaN(v) ? '—' : Number(v).toFixed(digits));

// A p value as a paper prints it: shared with Compare groups (2.104.0).
export { pText };

/** The cable in words. */
export function cableText(body) {
  const c = body.cable;
  const parts = [`${num(c.dendritic_um, 1)} µm of dendrite`];
  if (c.axon_um > 0) parts.push(`${num(c.axon_um, 1)} µm of axon left out`);
  parts.push(`${num(c.soma_um, 1)} µm in the soma`);
  if (c.not_reached_um > 0) parts.push(`${num(c.not_reached_um, 1)} µm the soma does not reach along links (no path distance)`);
  return `${parts.join('; ')}; ${num(c.whole_um, 1)} µm in all.`;
}

/** The density table's rows: group, its count, where they are, and the densities. */
export function densityRows(body) {
  return body.groups.map((g) => ({
    group: g.group, color: g.color, identified: g.identified, all: g.group === ALL,
    cells: [String(g.count), String(g.dendrite), String(g.soma), String(g.axon),
      num(g.per_100um, 2), num(g.per_um_whole_cable == null ? null : g.per_um_whole_cable * 100, 2)],
  }));
}

/** The Rayleigh table's rows; a group with no direction is left out. */
export function rayleighRows(body) {
  return body.directions.filter((d) => d.n > 0 || d.partners_missing?.length || d.partners_without_soma?.length)
    .map((d) => ({
      group: d.group, color: d.color, missing: d.partners_missing ?? [], noSoma: d.partners_without_soma ?? [],
      cells: [String(d.n), num(d.mean_angle_deg, 1), num(d.r, 3), num(d.z, 2), pText(d.p),
        num(d.angular_deviation_deg, 1)],
    }));
}

/** The groups a map can show: every synapse, then each identified group with some on the dendrites. */
export function mapGroups(body) {
  return [ALL, ...body.groups.filter((g) => g.identified && g.group !== ALL && g.dendrite > 0).map((g) => g.group)];
}

/** What the partner-based directions leave out, in words, or ''. */
export function partnersText(body) {
  if (body.direction_from !== 'partner') return '';
  const missing = body.partners_missing.length;
  const noSoma = body.partners_without_soma.length;
  const have = body.n_partners - missing - noSoma;
  const out = [`${have} of ${body.n_partners} partners have a soma to measure from`];
  if (missing) out.push(`${missing} ${missing === 1 ? 'is' : 'are'} not loaded`);
  if (noSoma) out.push(`${noSoma} loaded ${noSoma === 1 ? 'is a piece' : 'are pieces'} of dendrite (largest annotation under ${num(body.min_soma_um, 1)} µm across)`);
  return `${out.join('; ')}.`;
}

// -- the card ----------------------------------------------------------------------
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

function numberField(label, value, { min, max, step, unit, help, onChange }) {
  const field = el('label', 'field', `${label} `);
  const input = el('input');
  Object.assign(input, { type: 'number', min: String(min), max: String(max), step: String(step) });
  input.style.width = '4.5em';
  input.value = String(value);
  helpOn(field, help);
  field.append(input);
  if (unit) field.append(document.createTextNode(` ${unit}`));
  input.addEventListener('change', () => onChange(input.value));
  return field;
}

function table(headings, rows, { textColumns = [] } = {}) {
  const out = el('table', 'metrics');
  const head = el('tr');
  headings.forEach(([label, help], k) => {
    const th = el('th', textColumns.includes(k) ? 'text' : '', label);
    if (help) explain(th, help);
    head.append(th);
  });
  out.append(el('thead'));
  out.tHead.append(head);
  out.append(el('tbody'));
  for (const row of rows) out.tBodies[0].append(row);
  const scroll = el('div', 'report-scroll');
  scroll.append(out);
  return scroll;
}

export async function fillDensityCard(card, record, {
  api, volumeName, iplMethod = () => 'column', storage = browserStorage(), loadPartners = null,
}) {
  const heading = card.firstElementChild;
  card.replaceChildren(heading);
  const volume = volumeName(record.source);
  const settings = readSettings(storage);
  const again = () => fillDensityCard(card, record, { api, volumeName, iplMethod, storage, loadPartners });
  const change = (key, value) => {
    writeSettings(storage, { ...settings, [key]: value });
    again();
  };

  // -- the controls -----------------------------------------------------------
  const tools = el('div', 'card-tools');
  const sideField = el('label', 'field', 'Side ');
  sideField.append(select(Object.entries(SIDES).map(([k, [title, what]]) => [k, title, what]),
    settings.side, (v) => change('side', v)));
  const groupField = el('label', 'field', 'Group by ');
  helpOn(groupField, GROUPINGS.find(([k]) => k === settings.groupBy)?.[2] ?? '');
  groupField.append(select(GROUPINGS, settings.groupBy, (v) => change('groupBy', v)));
  const fromField = el('label', 'field', 'Directions from ');
  helpOn(fromField, DIRECTION_FROM.find(([k]) => k === settings.from)?.[2] ?? '');
  fromField.append(select(DIRECTION_FROM, settings.from, (v) => change('from', v)));
  tools.append(sideField, groupField, fromField);
  card.append(tools);

  const more = el('details', 'report-details');
  more.append(el('summary', 'muted', 'Bins, map and direction settings'));
  const moreTools = el('div', 'card-tools');
  moreTools.append(
    numberField('Path bins', settings.step, { min: 0.5, max: 100, step: 0.5, unit: 'µm',
      help: 'The path-distance bins along links from the soma\'s center, µm.', onChange: (v) => change('step', clamp('step', v)) }),
    numberField('Depth bins', settings.depthStep, { min: 1, max: 50, step: 1, unit: '%',
      help: 'The IPL depth bins, percent of the IPL (0 % at the INL).', onChange: (v) => change('depthStep', clamp('depthStep', v)) }),
    numberField('Map bins', settings.mapBin, { min: 0.5, max: 100, step: 0.5, unit: 'µm',
      help: 'The maps\' square bins, µm. Patterson et al. (2024) used 9.7 µm for a 150 µm field\'s synapses, '
        + 'and about 4.5 µm for a 57 µm parasol field\'s.', onChange: (v) => change('mapBin', clamp('mapBin', v)) }),
    numberField('Smoothing λ', settings.smoothing, { min: 0, max: 100, step: 0.5, unit: '',
      help: 'Eilers and Goeman\'s smoother\'s λ: 0 is the plain histogram; 1 is Patterson et al.\'s (2024).',
      onChange: (v) => change('smoothing', clamp('smoothing', v)) }),
  );
  const angleField = el('label', 'field', 'Angle bins ');
  helpOn(angleField, 'The polar histograms\' bins, degrees.');
  angleField.append(select(ANGLE_BINS.map((d) => [d, `${d}°`]), settings.angleBin,
    (v) => change('angleBin', Number(v))));
  moreTools.append(angleField, numberField('Soma at least', settings.minSoma, {
    min: 0, max: 50, step: 0.5, unit: 'µm across',
    help: 'A partner whose largest annotation is narrower than this is a piece of dendrite, with no soma to '
      + 'measure a direction from. Of c10912\'s 41 starburst partners in Inferior Monkey, the 7 with a soma '
      + 'were 7.8 to 9.6 µm across and the rest at most 2.0 µm.',
    onChange: (v) => change('minSoma', clamp('minSoma', v)) }));
  more.append(moreTools);
  card.append(more);

  let groups = [];
  if (settings.groupBy === 'group') {
    groups = parseGroups(loadGroupsText(storage, record.source, record.id)).groups;
    if (!groups.length) {
      card.append(el('p', 'muted', `No groups for c${record.id} yet: paste them in the Synapse distance card `
        + '(Group by: My groups), then come back.'));
      return;
    }
  }

  // -- the answer -------------------------------------------------------------
  const axon = readAxon(storage, record.source, record.id);
  const colors = loadColors(storage, record.source);
  const bodyOf = (figures) => densityBody(settings, {
    labelMap: loadLabelMap(storage, record.source), groups, colors, iplMethod: iplMethod(), axon, figures,
  });
  const note = el('p', 'muted', 'Placing every synapse and measuring the cable…');
  card.append(note);
  let body;
  try {
    body = await api.density(record.source, record.id, bodyOf(true));
  } catch (error) {
    note.textContent = error?.detail || error?.message || String(error);
    note.classList.add('error');
    return;
  }
  note.remove();
  if (body.axon.length) {
    card.append(el('p', 'muted', `The axon, from Location ${body.axon.join(', ')} on as the Branches card `
      + 'sets it, is left out of the cable and of the densities and directions.'));
  }
  if (body.axon_not_found.length) {
    card.append(el('p', 'error', `The Branches card's axon start ${body.axon_not_found.join(', ')} is not an `
      + `annotation of c${record.id} in ${volume}: nothing is left out for it.`));
  }
  for (const warning of body.warnings) card.append(el('p', 'error', warning));
  card.append(el('p', 'muted', `Cable: ${cableText(body)}`));

  // The density per group.
  const unitWord = body.unit === 'synapse' ? 'Synapses' : 'Contacts';
  const rows = densityRows(body).map((row) => {
    const tr = el('tr');
    const swatchCell = el('td', 'distance-color');
    if (!row.all) {
      const swatch = el('input');
      swatch.type = 'color';
      swatch.value = normalizeHex(row.color) ?? '#7f7f7f';
      helpOn(swatch, `The color of ${row.group} here, in Input composition and in Synapse distance (kept in this browser for ${volume})`);
      swatch.setAttribute('aria-label', `Color of ${row.group}`);
      swatch.addEventListener('change', () => { storeColors(storage, record.source, { [row.group]: swatch.value }); again(); });
      swatchCell.append(swatch);
    }
    const name = el('td', 'text', row.group);
    if (!row.identified) name.classList.add('muted');
    if (row.all) name.style.fontWeight = '600';
    tr.append(swatchCell, name, ...row.cells.map((c) => el('td', '', c)));
    return tr;
  });
  card.append(el('h4', '', `${SIDES[body.side][0]} per 100 µm of dendrite`));
  card.append(table([['', ''], ['Group', ''],
    [unitWord, body.unit === 'synapse' ? 'Synapses in the group' : 'A synapse once per partner'],
    ['On dendrites', 'Placed on a dendrite\'s link'], ['On the soma', 'Placed on a soma annotation or a link inside it'],
    ['On the axon', 'Placed past where the Branches card says the axon starts'],
    ['Per 100 µm', 'Those on the dendrites per 100 µm of dendritic cable'],
    ['Per 100 µm, all cable', 'Every one per 100 µm of the whole cable, soma and axon included']],
  rows, { textColumns: [1] }));

  // The figures.
  const figures = el('div', 'distance-figures');
  const most = 'The groups with the most synapses are drawn, and all of them together in black.';
  for (const [png, alt, help] of [
    [body.distance_png, 'Dendritic cable and synapses per µm by path distance from the soma',
      'Across: distance from the soma along the skeleton. The gray bars are how much dendrite lies at each distance; the '
        + `lines are synapses per µm of that dendrite. ${most} A gap is a distance with too little dendrite to say.`],
    [body.depth_png, 'Dendritic cable and synapses per µm by IPL depth',
      'Down: depth in the inner plexiform layer, 0 % at the INL and 100 % at the GCL. Left, how much dendrite lies at each '
        + `depth; right, synapses per µm of that dendrite. ${most} A gap is a depth with too little dendrite to say.`],
    [body.map_png, 'Top-down maps of the dendritic cable and the synapses on it',
      'The cell from above, X across and Y up, cut into squares and smoothed. Left, µm of dendrite in each square; right, '
        + 'synapses in each square (choose which below). The red circle is the soma\'s center.'],
    [body.polar_png, 'Each synapse\'s direction, a polar histogram per group',
      `Which way the synapses lie from ${body.direction_from === 'cell' ? 'the cell\'s soma' : 'each partner\'s soma'}, seen `
        + 'from above: 0° is +X, 90° is +Y, and a longer wedge is more synapses. The red arrow points in the mean direction, '
        + 'longer when they agree more. A dashed outline, where drawn, is what synapses spread evenly along the dendrites '
        + 'would give. p is the Rayleigh test\'s: small means they favor one direction.'],
  ]) {
    if (!png) continue;
    const img = el('img');
    img.src = `data:image/png;base64,${png}`;
    img.alt = alt;
    explainFigure(img, help);
    figures.append(img);
  }
  card.append(figures);
  if (!body.has_depth) card.append(el('p', 'muted', `${volume} has no IPL boundary markers: no density by depth.`));
  const mapField = el('label', 'field', 'The synapse map shows ');
  helpOn(mapField, 'Which synapses the right-hand map counts: every one on the side, or one group\'s.');
  const shown = mapGroups(body);
  mapField.append(select(shown.map((g) => [g, g]), shown.includes(settings.mapGroup) ? settings.mapGroup : ALL,
    (v) => change('mapGroup', v)));
  card.append(mapField);

  // The directions.
  card.append(el('h4', '', `Direction from ${body.direction_from === 'cell' ? `c${record.id}'s soma` : 'each partner\'s soma'}`));
  const partners = partnersText(body);
  if (partners) card.append(el('p', 'muted', partners));
  const directionRows = rayleighRows(body).map((row) => {
    const tr = el('tr');
    const name = el('td', 'text', row.group);
    if (row.group === ALL) name.style.fontWeight = '600';
    const extra = el('td', 'text muted');
    if (row.missing.length && loadPartners) {
      const button = el('button', '', `Load ${row.missing.length}`);
      button.type = 'button';
      helpOn(button, `Load ${row.group === ALL ? 'every partner' : `${row.group}'s partners`} not loaded `
        + `(${volume}: ${row.missing.slice(0, 12).map((p) => `c${p}`).join(', ')}${row.missing.length > 12 ? ', …' : ''})`);
      button.addEventListener('click', async () => {
        button.disabled = true;
        button.textContent = 'Loading…';
        try { await loadPartners(row.missing); } finally { again(); }
      });
      extra.append(button);
    } else if (row.missing.length) {
      extra.append(document.createTextNode(`${row.missing.length} not loaded`));
    }
    if (row.noSoma.length) extra.append(document.createTextNode(` ${row.noSoma.length} with no soma`));
    tr.append(name, ...row.cells.map((c) => el('td', '', c)), extra);
    return tr;
  });
  if (body.direction_from === 'cell' && body.cable_r != null) {
    const tr = el('tr');
    const name = el('td', 'text muted', 'Dendritic cable');
    explain(name, 'The dendrites\' own directions from the soma, weighted by length: what the synapses would show if '
      + 'they were spread evenly along the dendrites. A field not centered on the soma leans one way, and its '
      + 'synapses with it: compare the groups\' mean angle and R with these.');
    tr.append(name, el('td', 'muted', 'µm'), el('td', 'muted', num(body.cable_mean_angle_deg, 1)),
      el('td', 'muted', num(body.cable_r, 3)), el('td', '', ''), el('td', '', ''), el('td', '', ''), el('td', '', ''));
    directionRows.push(tr);
  }
  card.append(table([['Group', ''], ['n', 'Angles measured'],
    ['Mean angle (°)', '0° along +X, 90° along +Y: up in the figures (Viking draws +Y down)'],
    ['R', 'The mean resultant length: 0 spread evenly, 1 all one way'],
    ['Z', 'Rayleigh\'s Z = n R²'], ['p', 'The Rayleigh test of uniformity (CircStat\'s circ_rtest)'],
    ['Spread (°)', 'The angular deviation, √(2(1 − R)) in degrees'], ['', '']],
  directionRows, { textColumns: [0, 7] }));

  // -- files ------------------------------------------------------------------
  const files = el('div', 'actions');
  const failed = el('p', 'error');
  failed.hidden = true;
  const fileBody = bodyOf(false);
  for (const [fmt, label, help] of [
    ['csv', 'Density .csv', 'The density per group, the volume named on every row'],
    ['synapses.csv', 'Synapses .csv', 'Every synapse (or contact) with its group, place, path distance, depth and angle'],
    ['xlsx', 'Every table .xlsx', 'Density, by distance, by depth, Rayleigh, synapses, and what each column means'],
    ['distance.svg', 'By distance .svg', 'Cable and density by path distance'],
    ['depth.svg', 'By depth .svg', 'Cable and density by IPL depth'],
    ['map.svg', 'Maps .svg', 'The cable and synapse maps'],
    ['polar.svg', 'Directions .svg', 'The polar histograms'],
  ]) {
    if (fmt === 'depth.svg' && !body.has_depth) continue;
    const link = el('a', 'muted', label);
    link.href = '#';
    helpOn(link, `${help}. ${volume} c${record.id}`);
    const kind = fmt.split('.').slice(0, -1).join('.');
    const stem = fmt === 'csv' || fmt === 'xlsx' ? `${settings.side}-density` : `${settings.side}-density-${kind}`;
    const filename = `c${record.id}-${record.source}-${stem}.${fmt.split('.').pop()}`;
    link.addEventListener('click', async (event) => {
      event.preventDefault();
      failed.hidden = true;
      try { await api.densityFile(record.source, record.id, fmt, fileBody, filename); } catch (error) {
        failed.textContent = `${label}: ${error?.detail || error?.message || String(error)}`;
        failed.hidden = false;
      }
    });
    files.append(link);
  }
  card.append(files, failed);
}
