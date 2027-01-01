// The "Input composition" card on the Analyses tab: what the cell's inputs,
// outputs and other contacts connect to, by partner class, label, cell,
// synapse type, a person's own groups or IPL stratum, as counts and shares
// (sbfsem.analysis.composition).  The number papers report for nearly every
// cell ("21 % of the inputs were from bipolar cells"), asked for in the
// literature review of 2026-12-15 (docs/context/analysis-gaps-plan-2026-12-15.md, A1).
//
// Partner classes are read from Viking's free-text labels; the card's label map
// says what a label means ("S-ON" is a bipolar cell), kept in this browser per
// volume.  The decisions are pure and exported, so node can test them; the card
// itself is `fillCompositionCard`.

import { loadColors, loadGroupsText, normalizeHex, parseGroups, storeColors } from './synapsedistance.js';
import { pText } from './comparegroups.js';
import { explain, helpOn } from './helphover.js';

/** The groupings, as the server names them, with what the page calls them and what each counts. */
export const GROUPINGS = [
  ['class', 'Partner class',
    'GC, AC, BC, HC or PR read from the partner\'s label, or the class your label map gives it. Each '
    + 'synapse counts once per partner (a ribbon dyad onto two cells is two contacts).'],
  ['label', 'Partner label', 'The partner\'s Viking label as it is. Each synapse counts once per partner.'],
  ['partner', 'Partner cell', 'Each partner cell on its own: the numbers of MATLAB\'s plotLinkedNeurons.'],
  ['type', 'Synapse type', 'The synapse\'s Viking type. Each synapse counts once.'],
  ['stratum', 'IPL stratum',
    'S1 to S5, 20 % of the IPL each from the INL, at the synapse\'s depth. Each synapse counts once. '
    + 'Needs the volume\'s IPL boundary markers.'],
  ['group', 'My groups',
    'The groups pasted into the Synapse distance card for this cell: a synapse ID puts that synapse in '
    + 'a group, a partner cell ID every synapse with it. Groups may overlap.'],
];

/** What each side holds, in the page's words. */
export const SIDES = {
  input: ['Inputs', 'the cell is postsynaptic: every …Post type'],
  output: ['Outputs', 'the cell is presynaptic: every …Pre type'],
  other: ['Other contacts', 'no side: gap junctions, touches, desmosomes'],
  glial: ['Glial contacts', 'a Glial Adjacency and the synapse it lies against: on a glial cell its '
    + 'Glial Adjacencies with the neurons, on a neuron its synapses with the glial cells; never inputs or outputs'],
};

/** The two shares a bar and a figure can show. */
export const SHARES = [
  ['share_pct', 'of all', 'Each group\'s share of every contact on the side, the unknown ones (gray) included'],
  ['share_of_identified_pct', 'of identified',
    'Each group\'s share of the contacts whose group is known: the partners with no class, no label or '
    + 'no link left out, as most papers report it'],
];

/** The groups that are not a known class, label, partner, group or stratum. */
export const UNKNOWN = ['(unclassified)', '(no label)', '(in no group)', '(outside the IPL)', '(no depth)',
  '(not linked)'];

/** Where this browser keeps the label maps (per volume) and the card's choices. */
export const LABEL_MAP_KEY = 'sbfsem:partner-classes';
export const SETTINGS_KEY = 'sbfsem:composition';
/** At most this many labels in a map, as the server takes them. */
export const MAX_LABELS = 2000;

export const DEFAULT_SETTINGS = Object.freeze({ groupBy: 'class', share: 'share_pct' });

function readStore(storage, key) {
  try {
    const value = JSON.parse(storage?.getItem(key) ?? 'null');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

function writeStore(storage, key, value) {
  if (!storage) return false;
  try { storage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

/** A label as the server matches it: spacing collapsed, case ignored. */
export function labelKey(label) {
  return String(label ?? '').split(/\s+/).filter(Boolean).join(' ').toLowerCase();
}

/** The card's choices in this browser, each checked against what the card offers. */
export function loadSettings(storage) {
  const saved = readStore(storage, SETTINGS_KEY);
  return {
    groupBy: GROUPINGS.some(([k]) => k === saved.groupBy) ? saved.groupBy : DEFAULT_SETTINGS.groupBy,
    share: SHARES.some(([k]) => k === saved.share) ? saved.share : DEFAULT_SETTINGS.share,
  };
}

export function storeSettings(storage, settings) {
  return writeStore(storage, SETTINGS_KEY, { groupBy: settings.groupBy, share: settings.share });
}

/** The label map kept for a volume: label as typed -> class ('' says: no class). */
export function loadLabelMap(storage, source) {
  const mine = readStore(storage, LABEL_MAP_KEY)[source];
  if (!mine || typeof mine !== 'object') return {};
  return Object.fromEntries(Object.entries(mine)
    .filter(([label, klass]) => labelKey(label) && typeof klass === 'string'));
}

/**
 * Change a volume's label map: label -> class, '' for "this label names no class",
 * or null to forget the label (its words decide again).  A label differing only
 * in case or spacing replaces the one kept.
 */
export function storeLabelMap(storage, source, changes) {
  const all = readStore(storage, LABEL_MAP_KEY);
  const mine = { ...(all[source] && typeof all[source] === 'object' ? all[source] : {}) };
  for (const [label, value] of Object.entries(changes)) {
    const key = labelKey(label);
    if (!key) continue;
    for (const old of Object.keys(mine)) if (labelKey(old) === key) delete mine[old];
    if (value != null) mine[String(label).trim()] = String(value).split(/\s+/).filter(Boolean).join(' ');
  }
  if (Object.keys(mine).length) all[source] = mine; else delete all[source];
  return writeStore(storage, LABEL_MAP_KEY, all);
}

/** A label map as text to copy: one label and its class per line, a tab between. */
export function labelMapText(map) {
  return Object.entries(map)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, klass]) => `${label}\t${klass}`).join('\n');
}

/**
 * A label map pasted from a spreadsheet or typed: one label per line, then a tab
 * (or a colon, or `=`) and its class.  A first line `Label<tab>Class` is a header.
 * Returns `{ map, problems }`; a class naming one of the unknown groups is a problem.
 */
export function parseLabelMap(text) {
  const map = {};
  const problems = [];
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  lines.forEach((line, k) => {
    if (!line.trim()) return;
    const cut = line.includes('\t') ? line.indexOf('\t') : line.search(/[:=]/);
    if (cut < 0) { problems.push(`Line ${k + 1}: no class after "${line.trim().slice(0, 40)}".`); return; }
    const label = line.slice(0, cut).trim();
    const klass = line.slice(cut + 1).trim();
    if (k === 0 && label.toLowerCase() === 'label' && klass.toLowerCase() === 'class') return;
    if (!label) { problems.push(`Line ${k + 1}: no label.`); return; }
    if (UNKNOWN.includes(klass)) { problems.push(`Line ${k + 1}: "${klass}" is kept for partners with no class.`); return; }
    map[label] = klass;
  });
  if (Object.keys(map).length > MAX_LABELS) problems.push(`${Object.keys(map).length} labels: at most ${MAX_LABELS}.`);
  return { map, problems };
}

/** The POST body of the card's requests. */
export function compositionBody(settings, {
  labelMap = {}, groups = [], colors = {}, iplMethod = 'column', side = 'input',
} = {}) {
  return {
    group_by: settings.groupBy,
    ipl_method: iplMethod,
    label_map: labelMap,
    groups: settings.groupBy === 'group' ? groups.map(({ name, ids }) => ({ name, ids })) : [],
    colors,
    side,
    share: settings.share === 'share_of_identified_pct' ? 'ShareOfIdentified_pct' : 'Share_pct',
  };
}

/** A count and a share in words: `12 (34.5 %)`. */
export function countText(n, pct) {
  return pct == null || Number.isNaN(pct) ? String(n) : `${n} (${pct.toFixed(1)} %)`;
}

/**
 * The stacked bar of one side: a segment per group with a share above 0, in the
 * groups' order, each `{ group, pct, color, n }`.  Under `share_of_identified_pct`
 * the unknown groups have no share and are left out.
 */
export function barSegments(side, share) {
  const unit = side.unit === 'synapse' ? 'synapses' : 'contacts';
  return side.groups
    .map((g) => ({ group: g.group, pct: g[share], color: g.color || '#7f7f7f', n: g[unit] }))
    .filter((s) => s.pct != null && s.pct > 0);
}

/** One side in a line: what is counted, how many partners, how much is known. */
export function sideSummary(side) {
  const unit = side.unit === 'synapse' ? 'synapse' : 'contact';
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const parts = [`${plural(side.n_synapses, 'synapse')}`];
  if (unit === 'contact' && side.n_contacts !== side.n_synapses) {
    parts[0] += ` (${plural(side.n_contacts, 'contact')}: a synapse once per partner)`;
  }
  parts.push(`${plural(side.n_partners, 'partner cell')}`);
  if (side.n_total) {
    const known = (100 * side.n_identified) / side.n_total;
    parts.push(`${side.n_identified} of ${side.n_total} ${unit}s identified (${known.toFixed(0)} %)`);
  }
  if (side.n_unlinked) parts.push(`${plural(side.n_unlinked, 'synapse')} linked to nothing in Viking`);
  return `${parts.join(' · ')}.`;
}

/** A group's synapse types in a line: `RibbonPost 3 · ConvPost 5`, most first. */
export function byTypeText(byType) {
  return Object.entries(byType ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([type, n]) => `${type} ${n}`).join(' · ');
}

/** The body of a comparison of the loaded cells: each with its volume, and each volume's label map. */
export function compareBody(cells, settings, { side = 'input', labelMaps = {}, colors = {}, iplMethod = 'column' } = {}) {
  const groupBy = ['class', 'label', 'type', 'stratum'].includes(settings.groupBy) ? settings.groupBy : 'class';
  const volumes = [...new Set(cells.map((c) => c.source))];
  return {
    cells: cells.map((c) => ({ source: c.source, id: c.id })),
    side,
    group_by: groupBy,
    ipl_method: iplMethod,
    share: settings.share === 'share_pct' ? 'Share_pct' : 'ShareOfIdentified_pct',
    label_maps: Object.fromEntries(volumes.map((v) => [v, labelMaps[v] ?? {}])
      .filter(([, map]) => Object.keys(map).length)),
    colors,
  };
}

/**
 * The comparison's rows for the table: group, each cell's share, mean ± SD, median,
 * pooled.  A group no cell has a share of (an unknown group, under the share of
 * the identified) is left out.
 */
export function compareRows(report) {
  const pct = (v) => (v == null || Number.isNaN(v) ? '—' : v.toFixed(1));
  return report.rows.filter((r) => r.values.some((v) => v != null)).map((r) => [
    r.group, ...r.values.map(pct),
    r.mean_pct == null ? '—' : `${pct(r.mean_pct)}${r.sd_pct == null ? '' : ` ± ${pct(r.sd_pct)}`}`,
    pct(r.median_pct), pct(r.pooled_pct),
  ]);
}

/**
 * The comparison's test on the counts (2.104.0), in words, or '' when there is none:
 * whether the cells' counts split differently across the groups.
 */
export function countTestText(test) {
  if (!test) return '';
  if (!test.test) return `No test on the counts: it ${test.note || 'needs two cells with counts'}.`;
  const unit = test.unit === 'synapse' ? 'synapses' : 'contacts';
  const fixed = (v, d) => (v == null || Number.isNaN(v) ? '—' : Number(v).toFixed(d));
  const stat = test.statistic_name === 'odds ratio'
    ? `odds ratio ${fixed(test.statistic, 2)}`
    : `χ² = ${fixed(test.statistic, 2)}, df ${test.df}`;
  return `${test.test} on the cells' ${unit}${test.identified_only ? ' (identified groups only)' : ''}: `
    + `${stat}, p ${pText(test.p).startsWith('<') ? pText(test.p) : `= ${pText(test.p)}`}, `
    + `Cramér's V ${fixed(test.effect_size, 2)}, n = ${test.n}`
    + `${test.note ? `; ${test.note}` : ''}. The ${unit} of one cell are not independent, so this says these `
    + 'cells differ, not that their types do: with 3 or more cells of each type, compare their shares with the '
    + 'cell as the unit (Loaded cells → Compare groups).';
}

// -- the card ----------------------------------------------------------------
/** The label map's headings and what each says on hover. */
export const LABEL_HEADINGS = [
  ['Label', 'The partners\' label in Viking.'],
  ['Contacts', 'Synapses and other contacts between this cell and partners with this label, each counted once for every such partner.'],
  ['Partners', 'How many cells with this label it has contacts with.'],
  ['Words say', 'The class read from the words in the label: GC (ganglion), AC (amacrine), BC (bipolar), HC (horizontal) or '
    + 'PR (photoreceptor). A dash means the words name none.'],
  ['Your class', 'Type a class here to use it instead of what the words say.'],
  ['Counted as', 'The class used in the tables above: yours if you typed one, otherwise what the words say.'],
];

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

/** The comparison's last three headings. */
const COMPARE_HELP = {
  'Mean ± SD': 'Of the cells\' shares, each cell once; the SD is over n − 1',
  Median: 'The middle of the cells\' shares, each cell once',
  Pooled: 'Every cell\'s count together, as a paper pooling synapses reports it',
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

function bar(segments) {
  const holder = el('div', 'composition-bar');
  holder.setAttribute('role', 'img');
  holder.setAttribute('aria-label', segments.map((s) => `${s.group} ${s.pct.toFixed(1)} %`).join(', '));
  for (const s of segments) {
    const seg = el('div');
    seg.style.width = `${s.pct}%`;
    seg.style.background = s.color;
    seg.title = `${s.group}: ${s.n} (${s.pct.toFixed(1)} %)`;
    holder.append(seg);
  }
  return holder;
}

/**
 * Fill `card` (an element whose first child is its heading) for `record`.
 * `pick(source, id)` puts a partner in the Structure ID box; `loadedCells()`
 * lists the loaded cells (`{ source, id, label }`) for the comparison;
 * `iplMethod()` is how the page measures IPL depth.
 */
export async function fillCompositionCard(card, record, {
  api, volumeName, pick = null, loadedCells = () => [], iplMethod = () => 'column',
  storage = browserStorage(),
}) {
  const heading = card.firstElementChild;
  card.replaceChildren(heading);
  const settings = loadSettings(storage);
  const volume = volumeName(record.source);
  const again = () => fillCompositionCard(card, record, { api, volumeName, pick, loadedCells, iplMethod, storage });

  // -- the controls -------------------------------------------------------------
  const tools = el('div', 'card-tools');
  const groupField = el('label', 'field', 'Group by ');
  const groupSelect = select(GROUPINGS, settings.groupBy);
  const groupingHelp = GROUPINGS.find(([k]) => k === settings.groupBy)?.[2] ?? '';
  groupField.dataset.help = groupingHelp;
  groupField.append(groupSelect);
  const shareField = el('label', 'field', 'Bars show the share ');
  const shareSelect = select(SHARES, settings.share, SHARES.find(([k]) => k === settings.share)?.[2]);
  shareField.append(shareSelect);
  tools.append(groupField, shareField);
  card.append(tools);
  for (const control of [groupSelect, shareSelect]) {
    control.addEventListener('change', () => {
      settings.groupBy = groupSelect.value;
      settings.share = shareSelect.value;
      storeSettings(storage, settings);
      again();
    });
  }

  let groups = [];
  if (settings.groupBy === 'group') {
    groups = parseGroups(loadGroupsText(storage, record.source, record.id)).groups;
    if (!groups.length) {
      card.append(el('p', 'muted', `No groups for c${record.id} yet: paste them in the Synapse distance card `
        + '(Group by: My groups), then come back.'));
      return;
    }
  }

  // -- the answer ------------------------------------------------------------------
  const labelMap = loadLabelMap(storage, record.source);
  const colors = loadColors(storage, record.source);
  const body = (side) => compositionBody(settings, { labelMap, groups, colors, iplMethod: iplMethod(), side });
  const note = el('p', 'muted', 'Counting, and asking Viking for every partner and label…');
  card.append(note);
  let report;
  try {
    report = await api.composition(record.source, record.id, body('input'));
  } catch (error) {
    note.textContent = error?.detail || error?.message || String(error);
    note.classList.add('error');
    return;
  }
  note.remove();
  if (report.answered_from) {
    card.append(el('p', 'error', 'Viking could not be reached: the partners and labels are an older answer.'));
  }
  if (report.labels_missing) card.append(el('p', 'error', 'The partners\' labels could not be had from Viking.'));
  if (report.ids_not_found?.length) {
    card.append(el('p', 'error', `Not found on c${record.id}: ${report.ids_not_found.slice(0, 20).join(', ')}`
      + ' (each ID should be a synapse\'s own ID or a partner cell\'s, in this volume).'));
  }

  const setColor = (group, value) => { storeColors(storage, record.source, { [group]: value }); again(); };
  const share = settings.share;
  const depthHelp = report.has_depth
    ? `IPL depth measured ${report.ipl_method === 'normal' ? 'along the layers\' normals' : 'along Z (column)'}, `
      + 'as Settings says; 0 % at the INL, 100 % at the GCL.' : '';
  if (depthHelp) groupField.dataset.help = [groupingHelp, depthHelp].filter(Boolean).join('\n\n');
  const sides = report.sides.filter((s) => s.n_contacts);
  const grid = el('div', 'composition-sides');
  for (const side of sides) {
    const [title, what] = SIDES[side.side];
    const box = el('section');
    const h = el('h4', '', `${title}`);
    explain(h, what);
    box.append(h, el('p', 'muted', sideSummary(side)), bar(barSegments(side, share)));
    const table = el('table', 'metrics');
    const head = el('tr');
    const unitWord = side.unit === 'synapse' ? 'Synapses' : 'Contacts';
    for (const [label, help, kind] of [['', ''], ['Group', settings.groupBy === 'stratum' ? depthHelp : '', 'text'], [unitWord, side.unit === 'synapse'
      ? 'Synapses in the group' : 'A synapse once per partner: a ribbon dyad is in two groups'],
    ['% of all', 'Of every one on this side'], ['% of identified', 'Of those whose group is known'],
    ['Partners', 'Distinct partner cells'], ['By type', 'The count per Viking synapse type', 'text']]) {
      const th = el('th', kind ?? '', label);
      if (help) explain(th, help);
      head.append(th);
    }
    table.append(el('thead'));
    table.tHead.append(head);
    const tbody = el('tbody');
    for (const g of side.groups) {
      const tr = el('tr');
      const swatchCell = el('td', 'distance-color');
      const swatch = el('input');
      swatch.type = 'color';
      swatch.value = normalizeHex(g.color) ?? '#7f7f7f';
      helpOn(swatch, `The color of ${g.group} here and in the Synapse distance card (kept in this browser for ${volume})`);
      swatch.setAttribute('aria-label', `Color of ${g.group}`);
      swatch.addEventListener('change', () => setColor(g.group, swatch.value));
      swatchCell.append(swatch);
      const name = el('td', 'text');
      if (g.partner_id != null && pick) {
        const btn = el('button', 'cx-id', `c${g.partner_id}`);
        btn.type = 'button';
        helpOn(btn, `Put c${g.partner_id} (${volume}) in the Structure ID box`);
        btn.addEventListener('click', () => pick(record.source, g.partner_id));
        name.append(btn, document.createTextNode(g.partner_label ? ` ${g.partner_label}` : ''));
      } else {
        name.textContent = g.group;
        if (!g.identified) name.classList.add('muted');
      }
      const n = side.unit === 'synapse' ? g.synapses : g.contacts;
      const pctCell = (v) => el('td', '', v == null ? '—' : v.toFixed(1));
      tr.append(swatchCell, name, el('td', '', String(n)), pctCell(g.share_pct),
        pctCell(g.share_of_identified_pct), el('td', '', String(g.partners)),
        el('td', 'text muted', byTypeText(g.by_type)));
      tbody.append(tr);
    }
    table.append(tbody);
    const scroll = el('div', 'report-scroll');
    scroll.append(table);
    box.append(scroll);
    grid.append(box);
  }
  card.append(grid);
  const empty = report.sides.filter((s) => !s.n_contacts).map((s) => SIDES[s.side][0].toLowerCase());
  if (empty.length) card.append(el('p', 'muted', `No ${empty.join(' and no ')}.`));
  if (settings.groupBy === 'stratum' && !report.has_depth) {
    card.append(el('p', 'muted', `${volume} has no IPL boundary markers: no depth or stratum.`));
  }

  // -- the label map -------------------------------------------------------------
  if (report.labels.length) {
    const details = el('details', 'report-details');
    const mapped = report.labels.filter((x) => x.mapped != null).length;
    details.append(el('summary', 'muted', `Partner labels and their classes (${report.labels.length} labels`
      + `${mapped ? `, ${mapped} in your map` : ''})`));
    details.append(el('p', 'muted', 'A class typed here is kept in this browser for every cell of '
      + `${volume}, and wins over what the label's words say. Labels match without regard to case or `
      + 'spacing. Leave a box empty for the words\' reading; type "-" for "this label names no class".'));
    const table = el('table', 'metrics');
    const head = el('tr');
    for (const [label, help] of LABEL_HEADINGS) {
      head.append(explain(el('th', ['Contacts', 'Partners'].includes(label) ? '' : 'text', label), help));
    }
    table.append(el('thead'));
    table.tHead.append(head);
    const tbody = el('tbody');
    for (const x of report.labels) {
      const tr = el('tr');
      const input = el('input');
      input.type = 'text';
      input.size = 14;
      input.value = x.mapped == null ? '' : (x.mapped || '-');
      input.placeholder = x.from_words || '(unclassified)';
      input.setAttribute('aria-label', `Class of the label ${x.label}`);
      input.addEventListener('change', () => {
        const value = input.value.trim();
        storeLabelMap(storage, record.source, { [x.label]: value === '' ? null : (value === '-' ? '' : value) });
        again();
      });
      const cell = el('td');
      cell.append(input);
      const counted = el('td', 'text', x.counted);
      if (UNKNOWN.includes(x.counted)) counted.classList.add('muted');
      tr.append(el('td', 'text', x.label), el('td', '', String(x.contacts)), el('td', '', String(x.partners)),
        el('td', 'text muted', x.from_words || '—'), cell, counted);
      tbody.append(tr);
    }
    table.append(tbody);
    const scroll = el('div', 'report-scroll');
    scroll.append(table);
    details.append(scroll);

    const row = el('div', 'actions');
    const copy = el('button', '', 'Copy map');
    copy.type = 'button';
    helpOn(copy, `The label map for ${volume} as text (a label, a tab, its class), to paste in a spreadsheet or another browser`);
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(labelMapText(labelMap)); copy.textContent = 'Copied'; } catch {
        copy.textContent = 'Copy failed';
      }
    });
    const pasteBtn = el('button', '', 'Paste map…');
    pasteBtn.type = 'button';
    const forget = el('button', '', 'Forget map');
    forget.type = 'button';
    forget.disabled = !Object.keys(labelMap).length;
    helpOn(forget, `Forget every class typed for ${volume}: the labels' words decide again`);
    forget.addEventListener('click', () => {
      storeLabelMap(storage, record.source, Object.fromEntries(Object.keys(labelMap).map((k) => [k, null])));
      again();
    });
    row.append(copy, pasteBtn, forget);
    details.append(row);
    const pastePanel = el('div');
    pastePanel.hidden = true;
    const box = el('textarea');
    box.rows = 5;
    box.spellcheck = false;
    box.placeholder = 'S-ON\tBC\nDB4\tON BC\nwf AC\tAC';
    const read = el('p', 'muted');
    const apply = el('button', 'primary', 'Add to the map');
    apply.type = 'button';
    box.addEventListener('input', () => {
      const parsed = parseLabelMap(box.value);
      read.textContent = `${Object.keys(parsed.map).length} labels read. ${parsed.problems.join(' ')}`;
    });
    apply.addEventListener('click', () => {
      const parsed = parseLabelMap(box.value);
      if (parsed.problems.length) { read.textContent = parsed.problems.join(' '); read.classList.add('error'); return; }
      storeLabelMap(storage, record.source, parsed.map);
      again();
    });
    pasteBtn.addEventListener('click', () => { pastePanel.hidden = !pastePanel.hidden; if (!pastePanel.hidden) box.focus(); });
    pastePanel.append(box, read, apply);
    details.append(pastePanel);
    details.open = Boolean(mapped) && report.group_by === 'class';
    card.append(details);
  }

  // -- the loaded cells side by side -------------------------------------------------
  const cells = loadedCells();
  if (cells.length > 1) {
    const details = el('details', 'report-details');
    details.append(el('summary', 'muted', `Compare the ${cells.length} loaded cells`));
    const row = el('div', 'card-tools');
    const sideField = el('label', 'field', 'Side ');
    const sideSelect = select(Object.entries(SIDES).map(([k, [label, what]]) => [k, label, what]), 'input');
    sideField.append(sideSelect);
    const run = el('button', 'primary', 'Compare');
    run.type = 'button';
    helpOn(run, 'Each loaded cell\'s shares by the grouping above (partner class, label, type or stratum; '
      + 'My groups and Partner cell compare as partner class), with each volume\'s label map. Viking is '
      + 'asked for every cell\'s partners.');
    row.append(sideField, run);
    details.append(row);
    const out = el('div');
    details.append(out);
    const compare = () => {
      const labelMaps = Object.fromEntries([...new Set(cells.map((c) => c.source))]
        .map((v) => [v, loadLabelMap(storage, v)]));
      return compareBody(cells, settings, { side: sideSelect.value, labelMaps, colors, iplMethod: iplMethod() });
    };
    run.addEventListener('click', async () => {
      out.replaceChildren(el('p', 'muted', 'Asking Viking for every cell\'s partners…'));
      let result;
      try {
        result = await api.compositionCells(compare());
      } catch (error) {
        out.replaceChildren(el('p', 'error', error?.detail || error?.message || String(error)));
        return;
      }
      const shown = result.cells.filter((c) => !c.error);
      const table = el('table', 'metrics');
      const head = el('tr');
      const shareWord = result.share === 'share_pct' ? 'of all' : 'of identified';
      for (const label of ['Group', ...shown.map((c) => `${volumeName(c.source)} c${c.neuron_id}`),
        'Mean ± SD', 'Median', 'Pooled']) {
        const th = el('th', label === 'Group' ? 'text' : '', label);
        if (COMPARE_HELP[label]) explain(th, COMPARE_HELP[label]);
        head.append(th);
      }
      table.append(el('thead'));
      table.tHead.append(head);
      const tbody = el('tbody');
      for (const values of compareRows(result)) {
        const tr = el('tr');
        values.forEach((v, k) => tr.append(el('td', k === 0 ? 'text' : '', v)));
        tbody.append(tr);
      }
      table.append(tbody);
      const scroll = el('div', 'report-scroll');
      scroll.append(table);
      const lines = [el('p', 'muted', `Shares (%) ${shareWord}, the ${result.unit || 'contact'} counted; `
        + `n = ${shown.length} cells.`)];
      const tested = countTestText(result.test);
      if (tested) lines.push(el('p', 'muted', tested));
      for (const c of result.cells.filter((x) => x.error)) {
        lines.push(el('p', 'error', `${volumeName(c.source)} c${c.neuron_id} left out: ${c.error}`));
      }
      const files = el('div', 'actions');
      for (const fmt of ['csv', 'xlsx']) {
        const link = el('a', 'muted', `.${fmt}`);
        link.href = '#';
        link.addEventListener('click', async (event) => {
          event.preventDefault();
          try {
            await api.compositionCellsFile(fmt, compare(), `composition-${sideSelect.value}-${cells.length}-cells.${fmt}`);
          } catch (error) { lines[0].textContent = error?.detail || error?.message || String(error); }
        });
        files.append(link);
      }
      out.replaceChildren(scroll, ...lines, files);
    });
    card.append(details);
  }

  // -- downloads -------------------------------------------------------------------------
  const downloads = el('div', 'actions');
  const failed = el('p', 'error');
  failed.hidden = true;
  const files = [
    ['csv', 'Table .csv', 'input', 'Every side\'s groups, counts and shares'],
    ['xlsx', 'Table .xlsx', 'input', 'A sheet per side, the counts by synapse type, every synapse and partner '
      + 'with its class, depth and stratum, your label map, and an About sheet defining each column'],
  ];
  for (const side of sides.filter((s) => s.n_contacts)) {
    const word = SIDES[side.side][0];
    files.push([`bar.png`, `${word}: bar .png`, side.side], [`bar.svg`, '.svg', side.side],
      [`pie.png`, 'pie .png', side.side], [`pie.svg`, '.svg', side.side]);
  }
  for (const [fmt, label, side, help] of files) {
    const link = el('a', 'muted', label);
    link.href = '#';
    const ext = fmt.split('.').pop();
    const stem = fmt.includes('.') ? `${side}-composition-${fmt.split('.')[0]}` : 'composition';
    const filename = `c${record.id}-${record.source}-${stem}.${ext}`;
    helpOn(link, `${help ? `${help}. ` : ''}${volume} c${record.id}`);
    link.addEventListener('click', async (event) => {
      event.preventDefault();
      failed.hidden = true;
      try {
        await api.compositionFile(record.source, record.id, fmt, body(side), filename);
      } catch (error) {
        failed.textContent = `${label}: ${error?.detail || error?.message || String(error)}`;
        failed.hidden = false;
      }
    });
    downloads.append(link);
  }
  card.append(downloads, failed);
}
