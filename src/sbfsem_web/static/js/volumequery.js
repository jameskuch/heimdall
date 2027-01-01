// Advanced Find (2.190.0; Settings → Volume Query 2.183.0 until then, James's request of 2026-12-17):

import { helpNow, helpOn, helpSign } from './helphover.js';
// the cells of one or more Viking volumes (and, since 2.206.0, webKnossos volumes: the cells traced on the
// server and the IDs a search names, what a segmentation cannot answer greyed out) found by how they were annotated (the share of closed curves,
// say 95 % or more), how complete they look, how active they are, where they lie, how large they are,
// what they connect to, and how near they lie to a cell you name (Near a cell: soma to soma, across
// the retina or in 3-D, and inside its field).  Every field is optional: with none filled in a search
// lists every cell of the volumes chosen with every measure.  The server builds each volume's table
// from Viking's whole-volume groupings and keeps it while Viking says nothing changed
// (sbfsem/analysis/volume_query.py, POST /api/volume-query-job).
//
// This module's pure half (the form, the query it makes, the quick searches, the saved searches,
// the cells' text and sorting, what to load or send) runs under node; VolumeQueryPanel draws it as
// the Advanced Find tab: the search on the left, what it found on the right.

/** Where this browser keeps the form as it was last left, and the named queries. */
export const FORM_KEY = 'sbfsem:volume-query';
export const SAVED_KEY = 'sbfsem:volume-queries';

/** Label and notes matching, in words. */
export const TEXT_MODES = Object.freeze({
  contains: 'contains', exact: 'is exactly', words: 'contains any of (a, b, …)', regex: 'matches the pattern',
  labeled: 'has any label', unlabeled: 'has no label',
});

/** The categories a query may choose among, and their values. */
export const CHOICES = Object.freeze({
  Edge: ['whole', 'cut off'],
  Region: ['center', 'middle', 'periphery'],
  SomaLayer: ['INL', 'IPL', 'GCL', 'no soma', 'no markers', 'outside markers'],
  HasSoma: [true, false],
  Verified: [true, false],
  Measured: [true, false],
  Mark: ['Complete', 'Incomplete', 'Not one cell'],
});

/** What decides each value of a choice, where the column's own help does not say. */
export const CHOICE_HELP = Object.freeze({
  Edge: 'cut off: marked Off Edge in Viking, or its bounding box comes within the edge margin (below) of the volume\'s edge. '
    + 'whole: neither.',
  Region: 'How far the cell lies from the volume\'s center toward its edge, seen from above, by its soma or else the middle '
    + 'of its bounding box. center: the first third of the way; middle: the second; periphery: the last.',
  SomaLayer: 'Where the soma lies, from the volume\'s IPL boundary markers: INL above the inner plexiform layer, IPL within '
    + 'it, GCL below it. no soma: no annotation wide enough to be one. no markers: the volume has none. outside markers: '
    + 'the soma lies where the marked borders do not reach.',
});

/** What a heading of Averages by label says: `key` is the server's column (`label_summary`). */
export function summaryHelp(key, columns) {
  const own = {
    Volume: 'The volume the cells are in.',
    Label: 'The cells\' label in Viking. Capitals and spacing do not matter.',
    Cells: 'How many of the cells found have this label.',
    WithSoma_pct: 'The share of them with a soma. A webKnossos cell not traced here is left out.',
    CutOff_pct: 'The share of them cut off at the volume\'s edge: marked Off Edge, or within the edge margin of it.',
  }[key];
  if (own) return own;
  const column = columns.find((c) => c.key === key.slice(4));
  const what = column?.help ? ` ${column.label}: ${column.help}${column.unit ? ` (${column.unit})` : ''}.` : '';
  return `The mean over this label's cells, those without a value left out.${what}`;
}

/** A condition on one measure: between two values, or between two percentiles within its volume. */
export const CONDITION_WAYS = Object.freeze({ range: 'between', percentile: 'percentile within its volume' });

/**
 * What a search's poll says, in words for the status line: waiting for memory under the server's build
 * gate (a webKnossos Near a cell reserves its peak there, 2.207.0), queued, or its stage.  `job` is the
 * poll's answer (api.js pollJob), or a text.
 */
export function jobText(job) {
  if (!job || typeof job === 'string') return job || 'Working…';
  if (job.reconnecting) return 'No answer from the server, retrying…';
  if (job.status === 'queued') {
    if (job.waiting === 'memory') return 'Waiting for server memory: other builds or searches are using it…';
    if (job.waiting === 'machine') return 'Waiting for the server machine to have memory free…';
    return 'Queued on the server…';
  }
  const stage = job.progress?.stage;
  return stage ? `${stage.charAt(0).toUpperCase()}${stage.slice(1)}…` : 'Working…';
}

/** Near a cell, empty: no reference cell. */
export function emptyNear() {
  return { source: '', id: '', soma: true, within_um: '', in: 'xy', field: false, field_margin_um: '',
    closest: false, closest_um: '', min_um3: '' };
}

/**
 * The Near a cell form for a webKnossos segmentation (stage 2): the segments within reach in 3-D, so
 * closest approach on, in 3-D, no soma distance or field, the distance within `maxUm` (`defaultUm`
 * when blank).  Changes `near` in place and returns it.
 */
export function segmentationNear(near, { maxUm = 5, defaultUm = 2 } = {}) {
  near.closest = true;
  near.in = '3d';
  near.within_um = '';
  near.field = false;
  const um = number(near.closest_um);
  if (um == null || um > maxUm || um < 0) near.closest_um = String(Math.min(maxUm, defaultUm));
  return near;
}

/** The form a new query starts from. */
export function emptyForm(sources = []) {
  return {
    sources: [...sources], types: 'cells', ids: '', near: emptyNear(),
    label: { mode: 'contains', text: '', negate: false },
    notes: { mode: 'contains', text: '', negate: false },
    annotator: '', conditions: [], choices: {}, edge_margin_um: 2, complete: false,
    sort: [{ column: 'Score', desc: true }, { column: 'Annotations', desc: true }], columns: null,
  };
}

/**
 * Mostly complete cells (2.212.0, James: "I want to know cells numbers to render that might be complete"):
 * the order a search with it ticked takes unless the person chose another, and the columns it brings into
 * view (the webKnossos ones only when a webKnossos volume is searched).
 */
export const COMPLETE_SORT = Object.freeze([{ column: 'Likely_pct', desc: true },
  { column: 'CellVolume_um3', desc: true }, { column: 'Annotations', desc: true }]);
export const COMPLETE_SHOWN = Object.freeze(['Likely_pct', 'Confidence_pct', 'Mark', 'RankedBy', 'HasSoma', 'Soma_um',
  'Width_um', 'Depth_um']);
export const COMPLETE_SEGMENTATION_SHOWN = Object.freeze(['CellVolume_um3', 'Cut_pct']);

/** `shown` with Mostly complete cells' columns added after Volume and ID (each once, the person's own kept). */
export function withCompleteColumns(shown, { segmentation = false } = {}) {
  const add = [...COMPLETE_SHOWN, ...(segmentation ? COMPLETE_SEGMENTATION_SHOWN : [])];
  const out = (shown || []).filter((k) => !add.includes(k));
  const at = Math.max(out.indexOf('ID'), out.indexOf('Volume')) + 1;
  out.splice(at, 0, ...add);
  return out;
}

/** What a webKnossos volume's cell survey is, in words (`about.segmentation.survey` of an answer, or null). */
export function surveyText(volume, survey) {
  if (!survey) return `${volume}: no cell survey yet, so none of its segments can be ranked. Make it once (a few minutes `
    + 'on the server); it is kept until made again.';
  const n = (x) => Number(x || 0).toLocaleString('en-US');
  const when = String(survey.made || '').replace('T', ' ').slice(0, 16);
  return `${volume}: cell survey of ${when} UTC, the segmentation read at ${(survey.mag || []).join('-')} `
    + `(${(survey.voxel_nm || []).map((v) => Number(v).toFixed(0)).join(' × ')} nm): ${n(survey.segments)} segments, `
    + `${n(survey.rows)} of them large enough to list, ${n(survey.soma)} with one soma; made in ${durationText(survey.seconds)}.`;
}

/**
 * Quick queries: a name, what it finds, and the parts of the form it sets (the volumes and the
 * columns are left as they are).  Each is an ordinary query the person can change afterward.
 */
export const PRESETS = Object.freeze([
  { id: 'complete', name: 'Mostly complete cells', help: 'Cells likely to be whole, most likely first, in every volume chosen: '
    + 'each ranked as its source allows (see How the scores are worked out)',
  set: { complete: true, sort: COMPLETE_SORT.map((s) => ({ ...s })) } },
  { id: 'closed95', name: '≥ 95 % closed curve', help: 'Cells with 95 % or more of their annotations closed curves',
    set: { conditions: [{ column: 'ClosedCurve_pct', way: 'range', min: 95, max: null }] } },
  { id: 'finished', name: 'Looks finished', help: 'A soma, one linked piece, score 80 or more',
    set: { conditions: [{ column: 'Score', way: 'range', min: 80, max: null }, { column: 'Pieces', way: 'range', min: null, max: 1 }],
      choices: { HasSoma: [true] } } },
  { id: 'abandoned', name: 'Started, then left', help: 'Score under 40, at least 20 annotations, no edit for a year',
    set: { conditions: [{ column: 'Score', way: 'range', min: null, max: 40 },
      { column: 'Annotations', way: 'range', min: 20, max: null }, { column: 'DaysSinceEdit', way: 'range', min: 365, max: null }] } },
  { id: 'barely', name: 'Barely started', help: 'Five annotations or fewer',
    set: { conditions: [{ column: 'Annotations', way: 'range', min: 1, max: 5 }] } },
  { id: 'recent', name: 'Edited this month', help: 'Edited in the last 30 days, newest first',
    set: { conditions: [{ column: 'DaysSinceEdit', way: 'range', min: null, max: 30 }],
      sort: [{ column: 'DaysSinceEdit', desc: false }] } },
  { id: 'cutoff', name: 'Cut off at the edge', help: 'Marked Off Edge, or its box at the volume\'s edge',
    set: { choices: { Edge: ['cut off'] } } },
  { id: 'center', name: 'Whole, in the center', help: 'Not cut off, in the center third of the volume',
    set: { choices: { Edge: ['whole'], Region: ['center'] } } },
  { id: 'large', name: 'Large (top 10 %)', help: 'The widest tenth of the volume\'s cells',
    set: { conditions: [{ column: 'Width_um', way: 'percentile', min: 90, max: null }], sort: [{ column: 'Width_um', desc: true }] } },
  { id: 'small', name: 'Small (bottom 10 %)', help: 'The narrowest tenth of the volume\'s cells that have a soma',
    set: { conditions: [{ column: 'Width_um', way: 'percentile', min: null, max: 10 }], choices: { HasSoma: [true] },
      sort: [{ column: 'Width_um', desc: false }] } },
  { id: 'inl', name: 'Soma in the INL', help: 'From the volume\'s IPL boundary markers', set: { choices: { SomaLayer: ['INL'] } } },
  { id: 'gcl', name: 'Soma in the GCL', help: 'From the volume\'s IPL boundary markers', set: { choices: { SomaLayer: ['GCL'] } } },
  { id: 'displaced', name: 'Soma in the IPL', help: 'A displaced soma, or a marker fit to check', set: { choices: { SomaLayer: ['IPL'] } } },
  { id: 'unlabeled', name: 'Unlabeled, with a soma', help: 'Cells to name',
    set: { label: { mode: 'unlabeled', text: '', negate: false }, choices: { HasSoma: [true] } } },
  { id: 'nosynapses', name: 'Large, no synapses', help: 'At least 200 annotations and no synapse annotated',
    set: { conditions: [{ column: 'Annotations', way: 'range', min: 200, max: null }, { column: 'Synapses', way: 'range', min: null, max: 0 }] } },
  { id: 'unlinked', name: 'Synapses, no partners', help: 'Ten or more synapses, none linked to a partner',
    set: { conditions: [{ column: 'Synapses', way: 'range', min: 10, max: null }, { column: 'Partners', way: 'range', min: null, max: 0 }] } },
]);

/** The form with a quick query applied: what it sets replaces those parts, the rest is cleared. */
export function applyPreset(form, preset) {
  const fresh = emptyForm(form.sources);
  return { ...fresh, types: form.types, columns: form.columns, edge_margin_um: form.edge_margin_um,
    near: { ...emptyNear(), ...(form.near || {}) }, ...JSON.parse(JSON.stringify(preset.set)) };
}

const number = (v) => {
  if (v === '' || v == null) return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};

/** IDs typed as `123, 456 789`: the numbers, each once. */
export function parseIds(text) {
  return [...new Set(String(text || '').split(/[\s,;]+/).map((t) => Number(t.replace(/^c/i, '')))
    .filter((x) => Number.isInteger(x) && x > 0))];
}

/** The Near a cell part of the form as the server takes it (`near`), or null when it names no cell. */
export function nearFromForm(form) {
  const n = form?.near || {};
  const id = parseIds(n.id)[0];
  if (!id || !String(n.source || '').trim()) return null;
  const out = { source: String(n.source), id, in: n.in === '3d' ? '3d' : 'xy', soma: n.soma !== false, field: !!n.field };
  const within = number(n.within_um);
  if (out.soma && within != null) out.within_um = Math.max(0, within);
  const margin = number(n.field_margin_um);
  if (out.field && margin != null) out.field_margin_um = margin;
  if (n.closest) {   // closest approach (stage 2): needs a distance, CLOSEST_DEFAULT_UM when left blank
    out.closest = true;
    out.closest_um = Math.min(CLOSEST_MAX_UM, Math.max(0, number(n.closest_um) ?? CLOSEST_DEFAULT_UM));
  }
  const least = number(n.min_um3);   // a segmentation's: the least of a segment within reach
  if (least != null) out.min_um3 = Math.max(0, least);
  return out;
}

/** Closest approach: the distance searched when left blank, and the most (the server's `CLOSEST_MAX_UM`). */
export const CLOSEST_DEFAULT_UM = 10;
export const CLOSEST_MAX_UM = 100;

/**
 * The query the server runs (`sbfsem.analysis.volume_query.run_query`) from the form, with
 * nothing in it the form leaves empty: an empty form is an open query.  `columns` (the column
 * declarations) tells a date condition from a number.
 */
export function queryFromForm(form, columns = []) {
  const kinds = Object.fromEntries(columns.map((c) => [c.key, c.kind]));
  const q = {};
  if (form.types === 'all') q.types = [];
  const ids = parseIds(form.ids);
  if (ids.length) q.ids = ids;
  for (const key of ['label', 'notes']) {
    const spec = form[key] || {};
    const needsText = !['labeled', 'unlabeled'].includes(spec.mode);
    if (needsText && !String(spec.text || '').trim()) continue;
    q[key] = { mode: spec.mode || 'contains', text: String(spec.text || '').trim(), negate: !!spec.negate };
  }
  if (String(form.annotator || '').trim()) q.annotator = String(form.annotator).trim();
  for (const c of form.conditions || []) {
    if (!c.column) continue;
    const date = kinds[c.column] === 'date';
    const lo = date ? (c.min || null) : number(c.min);
    const hi = date ? (c.max || null) : number(c.max);
    if (lo == null && hi == null) continue;
    const part = c.way === 'percentile' ? 'percentiles' : 'ranges';
    q[part] = { ...(q[part] || {}), [c.column]: [lo, hi] };
  }
  for (const [key, values] of Object.entries(form.choices || {})) {
    if (values?.length) q.choices = { ...(q.choices || {}), [key]: [...values] };
  }
  const margin = number(form.edge_margin_um);
  if (margin != null && margin !== 2) q.edge_margin_um = Math.max(0, margin);
  const near = nearFromForm(form);
  if (near) q.near = near;
  if (form.complete && !near) q.complete = true;
  if (form.sort?.length) q.sort = form.sort.map((s) => ({ column: s.column, desc: !!s.desc }));
  // Mostly complete cells: most likely first, unless the person chose another order than the default.
  if (q.complete && (!form.sort?.length || form.sort[0].column === 'Score')) q.sort = COMPLETE_SORT.map((s) => ({ ...s }));
  // Near a cell: nearest first, unless the person chose another order than the default; by closest approach
  // when the search asks for it (every cell that comes close has one, not every one a soma).
  if (near && (!form.sort?.length || form.sort[0].column === 'Score')) {
    q.sort = [...(near.closest ? [{ column: 'Closest_um', desc: false }] : []), { column: 'Distance_um', desc: false }];
  }
  return q;
}

/** How many fields the form fills in: 0 is an open query. */
export function filledCount(form, columns = []) {
  const q = queryFromForm(form, columns);
  return ['ids', 'label', 'notes', 'annotator', 'near', 'complete'].filter((k) => k in q).length
    + Object.keys(q.ranges || {}).length + Object.keys(q.percentiles || {}).length
    + Object.keys(q.choices || {}).length + (q.types ? 1 : 0);
}

/** A form read back from storage: anything missing is the empty form's. */
export function cleanForm(raw, sources = []) {
  const base = emptyForm(sources);
  if (!raw || typeof raw !== 'object') return base;
  const out = { ...base, ...raw };
  out.sources = Array.isArray(raw.sources) ? raw.sources.filter((s) => typeof s === 'string') : base.sources;
  out.conditions = Array.isArray(raw.conditions) ? raw.conditions.filter((c) => c && typeof c.column === 'string') : [];
  out.choices = raw.choices && typeof raw.choices === 'object' ? raw.choices : {};
  out.label = { ...base.label, ...(raw.label || {}) };
  out.notes = { ...base.notes, ...(raw.notes || {}) };
  out.near = { ...emptyNear(), ...(raw.near && typeof raw.near === 'object' ? raw.near : {}) };
  out.sort = Array.isArray(raw.sort) && raw.sort.length ? raw.sort : base.sort;
  out.columns = Array.isArray(raw.columns) ? raw.columns : null;
  out.complete = raw.complete === true;
  return out;
}

const readJSON = (store, key) => {
  try { return JSON.parse(store?.getItem(key) ?? 'null'); } catch { return null; }
};

/** The named queries kept in this browser: `[{ name, form }]`, by name. */
export function readSaved(store) {
  const raw = readJSON(store, SAVED_KEY);
  return (Array.isArray(raw) ? raw : []).filter((q) => q && typeof q.name === 'string' && q.form)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Keep `form` under `name` (replacing one of that name); the list as it is now. */
export function saveNamed(store, name, form) {
  const clean = String(name || '').trim();
  if (!clean) return readSaved(store);
  const list = readSaved(store).filter((q) => q.name !== clean);
  list.push({ name: clean, form: JSON.parse(JSON.stringify(form)) });
  store?.setItem(SAVED_KEY, JSON.stringify(list));
  return readSaved(store);
}

/** Forget the query named `name`; the list as it is now. */
export function deleteNamed(store, name) {
  const list = readSaved(store).filter((q) => q.name !== name);
  store?.setItem(SAVED_KEY, JSON.stringify(list));
  return list;
}

/** A cell's text: numbers to their column's precision, dates to the minute (UTC), yes/no. */
export function cellText(value, column = {}) {
  if (value == null || value === '') return '';
  if (column.kind === 'bool') return value ? 'yes' : 'no';
  if (column.kind === 'date') return String(value).replace('T', ' ').slice(0, 16);
  if (column.kind === 'int') return String(Math.round(Number(value)));
  if (column.kind === 'num') {
    const x = Number(value);
    if (!Number.isFinite(x)) return '';
    const a = Math.abs(x);
    return a >= 100 ? x.toFixed(0) : a >= 10 ? x.toFixed(1) : x.toFixed(2);
  }
  return String(value);
}

/** Rows (arrays in `keys` order) sorted by `key`, blanks last either way; a copy. */
export function sortRows(rows, keys, key, desc = false) {
  const at = keys.indexOf(key);
  if (at < 0) return [...rows];
  const blank = (v) => v == null || v === '' || (typeof v === 'number' && !Number.isFinite(v));
  return [...rows].sort((a, b) => {
    const x = a[at];
    const y = b[at];
    if (blank(x) || blank(y)) return blank(x) - blank(y);
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    return desc ? -c : c;
  });
}

/** What a finished query found, in words. */
export function foundText(answer) {
  if (!answer) return '';
  const per = (answer.per_volume || []).map((v) => `${v.volume} ${v.matched.toLocaleString('en-US')} of `
    + `${v.cells.toLocaleString('en-US')}`).join('; ');
  const shown = answer.shown < answer.matched ? ` (the first ${answer.shown.toLocaleString('en-US')} shown; the `
    + 'files have them all)' : '';
  return `Found ${answer.matched.toLocaleString('en-US')} of ${answer.total.toLocaleString('en-US')}${per ? ` (${per})` : ''}${shown}.`;
}

/**
 * The marks a person may give a row (2.213.0): the lab's labels Advanced Find's Confidence is learned from,
 * `[mark, button text, the Mark column's word, help]`.
 */
export const MARKS = Object.freeze([
  ['complete', '✓', 'Complete', 'Mark it Complete: a whole cell, for everyone who may read its volume (again to clear)'],
  ['incomplete', '✗', 'Incomplete', 'Mark it Incomplete: not a whole cell, for everyone who may read its volume (again to clear)'],
  ['not_one_cell', '⊘', 'Not one cell', 'Mark it Not one cell: a merge of cells or a fragment of one, for everyone who may '
    + 'read its volume; Confidence counts it as not complete, and it is kept apart for the survey (again to clear)'],
]);

/** The mark a row's Mark word stands for (`complete`, `incomplete`, or null). */
export function markOf(word) {
  return MARKS.find(([, , w]) => w === word)?.[0] ?? null;
}

/**
 * A row's Confidence in words: the probability and its 90 % interval (`62 (48–75)`), or `Uncalibrated` when
 * too few cells of its volume and kind are marked; blank for a row with no score to calibrate.
 */
export function confidenceText(value, low, high, calibratedOn) {
  const x = Number(value);
  if (value == null || value === '' || !Number.isFinite(x)) return String(calibratedOn || '').startsWith('Uncalibrated') ? 'Uncalibrated' : '';
  const r = (v) => Math.round(Number(v));
  const band = Number.isFinite(Number(low)) && Number.isFinite(Number(high)) && low != null && high != null
    ? ` (${r(low)}–${r(high)})` : '';
  return `${r(x)}${band}`;
}

/**
 * What each volume's Confidence is worth, a line per volume with marks or a calibration: what it was learned
 * from, its held-out Brier score against always guessing the share marked complete, and the reliability of
 * the held-out probabilities (said → marked complete, n).
 */
export function calibrationText(answer) {
  const lines = [];
  for (const v of answer?.volumes || []) {
    const c = v.calibration;
    if (!c) continue;
    if (!c.calibrated) {
      lines.push(`${v.volume}: Confidence ${c.text.charAt(0).toLowerCase()}${c.text.slice(1)}${c.scope === 'volume'
        ? ` in it or in ${c.kind === 'webknossos' ? 'webKnossos' : 'Viking'} volumes together` : ''}. Mark rows ✓, ✗ or ⊘.`);
      continue;
    }
    const bins = (c.reliability || []).map((b) => `${Math.round(b.predicted_pct)} % → ${Math.round(b.observed_pct)} % (${b.n})`)
      .join(', ');
    lines.push(`${v.volume}: ${c.worth}${bins ? ` Held out, said → marked complete: ${bins}.` : ''} ${c.interval}.`);
  }
  return lines.join('\n');
}

/**
 * `answer` with a rescore's columns (`/api/volume-query-jobs/{id}/rescore`) put into its rows by volume and ID,
 * and its volumes' calibrations; a copy.  Rows the rescore did not carry keep what they had.
 */
export function mergeRescore(answer, update) {
  if (!answer || !update?.keys) return answer;
  const at = Object.fromEntries(answer.keys.map((k, i) => [k, i]));
  const uAt = Object.fromEntries(update.keys.map((k, i) => [k, i]));
  const fresh = new Map(update.rows.map((r) => [`${r[uAt.Source]}:${r[uAt.ID]}`, r]));
  const rows = answer.rows.map((r) => {
    const u = fresh.get(`${r[at.Source]}:${r[at.ID]}`);
    if (!u) return r;
    const out = [...r];
    for (const k of update.keys) if (k in at && k !== 'Source' && k !== 'ID') out[at[k]] = u[uAt[k]];
    return out;
  });
  const cal = new Map((update.volumes || []).map((v) => [v.source, v.calibration]));
  const volumes = (answer.volumes || []).map((v) => (cal.has(v.source) ? { ...v, calibration: cal.get(v.source) } : v));
  return { ...answer, rows, volumes };
}

/** Where each volume's table came from, in words. */
export function builtText(answer) {
  return (answer?.volumes || []).map((v) => (v.segmentation ? segmentationText(v)
    : `${v.volume}: ${v.reused ? 'kept' : `built in ${v.build_seconds} s`} from `
    + `Viking at ${String(v.built).replace('T', ' ').slice(0, 16)} UTC${v.has_boundaries ? '' : ', no IPL boundary markers'}`))
    .join('; ');
}

/** Whether a volume of the page's list (`/api/volumes`) is a webKnossos segmentation. */
export function isSegmentation(volume) {
  return (volume?.kind ?? 'viking') === 'webknossos';
}

/** What a webKnossos volume's table held, in words (`about.segmentation` of the answer). */
export function segmentationText(v) {
  const s = v.segmentation || {};
  const n = (x) => Number(x || 0).toLocaleString('en-US');
  const missing = s.missing?.length ? `; not in its segmentation: ${s.missing.slice(0, 10).map((i) => `c${i}`).join(', ')}`
    + `${s.missing.length > 10 ? ', …' : ''}` : '';
  const left = v.left_out?.length ? `. Its rows are left out by: ${v.left_out.join('; ')}` : '';
  return `${v.volume}: the ${n(s.traced)} cell${s.traced === 1 ? '' : 's'} traced on this server`
    + `${s.named ? ` and ${n(s.named)} named` : ''}${s.survey ? `, ranked by its cell survey of `
    + `${String(s.survey.made || '').slice(0, 10)}` : ''}, from webKnossos in ${v.build_seconds} s${missing}${left}`;
}

/**
 * What of the form a webKnossos volume's rows cannot answer (`seg`: the columns route's
 * `segmentation`), each as `"<field>: <why>"`, as the server's `segmentation_conflicts` says it.
 */
export function segmentationConflicts(form, columns = [], seg = null) {
  if (!seg) return [];
  const q = queryFromForm(form, columns);
  const label = (key) => columns.find((c) => c.key === key)?.label ?? key;
  const out = [];
  if (q.label) out.push(`Label: ${seg.text_fields.label}`);
  if (q.notes) out.push(`Notes: ${seg.text_fields.notes}`);
  if (q.annotator) out.push(`Annotator: ${seg.text_fields.annotator}`);
  for (const part of ['ranges', 'percentiles', 'choices']) {
    for (const key of Object.keys(q[part] || {})) {
      if (seg.unavailable[key]) out.push(`${label(key)}: ${seg.unavailable[key]}`);
    }
  }
  return [...new Set(out)];
}

/** The measured columns shown once a run of Measure exactly has measured something (2.184.0). */
export const MEASURED_SHOWN = Object.freeze(['ExactScore_pct', 'TipsOpen', 'CableLength_um', 'SkeletonProblems',
  'ArborDepth_pct', 'FieldArea_um2']);

/** `shown` with MEASURED_SHOWN added after Score, unless one of them is already chosen. */
export function withMeasuredColumns(shown) {
  const list = [...(shown || [])];
  if (MEASURED_SHOWN.some((k) => list.includes(k))) return list;
  const at = list.indexOf('Score');
  list.splice(at < 0 ? list.length : at + 1, 0, ...MEASURED_SHOWN);
  return list;
}

/** A length of time, in words: seconds, minutes or hours. */
export function durationText(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  if (s < 90) return `${Math.round(s)} s`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  return `${(s / 3600).toFixed(1)} h`;
}

/** What Measure exactly would do now, and what its last run did, in words. */
export function measureText(answer) {
  const m = answer?.measure;
  if (!m) return '';
  const parts = [];
  const run = answer.measure_run;
  if (run) {
    const failed = run.failed || [];
    parts.push(`Measured ${run.measured.toLocaleString('en-US')} of ${run.asked.toLocaleString('en-US')} in `
      + `${durationText(run.seconds)}${failed.length ? `; ${failed.length} could not be measured (${failed.slice(0, 3)
        .map((f) => `c${f.ID}: ${f.Why}`).join('; ')}${failed.length > 3 ? '; …' : ''})` : ''}.`);
  }
  const n = m.to_measure;
  if (!n) {
    parts.push(m.measured ? 'Every cell found is measured.' : 'No cell found to measure.');
  } else {
    const now = Math.min(n, m.cap);
    const [lo, hi] = m.estimate_s || [0, 0];
    const time = lo === hi ? durationText(lo) : `${durationText(lo)} to ${durationText(hi)}`;
    parts.push(`${n.toLocaleString('en-US')} cell${n === 1 ? '' : 's'} found not measured yet. Measure exactly loads `
      + `${n > m.cap ? `the first ${now.toLocaleString('en-US')} (at most ${m.cap} a run)` : (n === 1 ? 'it' : 'them')}, `
      + `${m.workers} at a time: about ${time}.`);
  }
  return parts.join(' ');
}

/** The columns a new form shows: the declarations' own choice. */
export function defaultColumns(columns) {
  return columns.filter((c) => c.shown).map((c) => c.key);
}

/** The Near cell columns shown once a search names a reference cell. */
export const NEAR_SHOWN = Object.freeze(['Distance_um', 'InField', 'DepthFromRef_pct', 'WithRef']);

/** The closest approach columns shown once a search asks for it. */
export const CLOSEST_SHOWN = Object.freeze(['Closest_um']);

/** A segmentation's Near a cell columns: it has no soma, field, depth or synapses to show. */
export const SEGMENTATION_NEAR_SHOWN = Object.freeze(['Closest_um', 'NearVolume_um3']);

/**
 * `shown` with NEAR_SHOWN put after Label (after ID when it has none), unless one is already chosen;
 * with `closest`, CLOSEST_SHOWN first among them, unless already chosen.
 */
export function withNearColumns(shown, { closest = false, segmentation = false } = {}) {
  const list = [...(shown || [])];
  const at = () => (list.indexOf('Label') >= 0 ? list.indexOf('Label') : list.indexOf('ID'));
  if (segmentation) {
    const missing = SEGMENTATION_NEAR_SHOWN.filter((k) => !list.includes(k));
    list.splice(at() < 0 ? list.length : at() + 1, 0, ...missing);
    return list;
  }
  if (!NEAR_SHOWN.some((k) => list.includes(k))) list.splice(at() < 0 ? list.length : at() + 1, 0, ...NEAR_SHOWN);
  if (closest && !CLOSEST_SHOWN.some((k) => list.includes(k))) list.splice(at() < 0 ? list.length : at() + 1, 0, ...CLOSEST_SHOWN);
  return list;
}

/** What a Near a cell search placed and left out, in words. */
export function nearText(answer) {
  const v = (answer?.volumes || []).find((x) => x.near);
  if (!v) return '';
  const n = v.near;
  const g = n.segmentation;
  if (g) {
    const count = (x) => Number(x || 0).toLocaleString('en-US');
    const voxel = (g.voxel_nm || []).join(' × ');
    return `Within ${g.within_um} µm of c${n.id} of ${v.volume} in 3-D: ${count(g.within)} segments, read from the `
      + `segmentation around it (${count(g.blocks)} blocks of ${voxel} nm voxels, ${g.kept ? 'kept from the last search'
        : `${g.seconds} s`}); ${count(g.small)} with under ${g.min_um3} µm³ of them within reach left out as fragments`
      + `${g.cut ? `, and ${count(g.cut)} past the ${count(g.listed)} with most` : ''}. Closest approach is from voxel to voxel, `
      + '0 where they touch.';
  }
  const left = n.no_soma ? ` ${n.no_soma.toLocaleString('en-US')} cells of ${v.volume} have no soma (no annotation `
    + '5 µm across): the soma distances and the field leave them out' + (n.closest ? '.' : '; closest approach does not.') : '';
  const c = n.closest;
  const close = c ? ` Closest approach: ${c.structures.toLocaleString('en-US')} structures within ${c.within_um} µm `
    + `${c.in_3d ? 'in 3-D' : 'across the retina'}, from ${c.annotations.toLocaleString('en-US')} annotations around it `
    + `(${c.seconds} s${c.kept ? ', kept from the last search' : ''}); each cell's annotations count, so cells without a soma `
    + 'are found too.' : '';
  return `Placed against c${n.id} of ${v.volume}${n.has_soma ? '' : ', which has no soma'}; somata placed ${n.frame}.${left}${close}`;
}

/** The rows of `answer` (arrays in its `keys` order) as `{ source, id, volume }`, in order. */
export function rowCells(answer, rows = answer?.rows || []) {
  const at = Object.fromEntries((answer?.keys || []).map((k, i) => [k, i]));
  return rows.map((r) => ({ source: r[at.Source], id: Number(r[at.ID]), volume: r[at.Volume] }));
}

/**
 * The `n` rows nearest the reference cell, nearest first: by closest approach when the answer has
 * one, else by the somata's Distance; none without either.
 */
export function nearestRows(answer, n) {
  const keys = answer?.keys || [];
  const by = ['Closest_um', 'Distance_um'].find((k) => keys.includes(k)
    && answer.rows.some((r) => Number.isFinite(r[keys.indexOf(k)])));
  if (!by) return [];
  const at = keys.indexOf(by);
  const placed = answer.rows.filter((r) => Number.isFinite(r[at]));
  return sortRows(placed, keys, by, false).slice(0, Math.max(0, Math.floor(n) || 0));
}

/** Adding to the 3D render: past ADD_CONFIRM cells it asks first, past ADD_MAX it refuses. */
export const ADD_CONFIRM = 25;
export const ADD_MAX = 200;

/**
 * What Send to Mosaic sends: `cells` (`{ source, id }`) of one volume, at most `max`.  Returns
 * `{ source, ids }`, or `{ error }` saying why not.
 */
export function mosaicPick(cells, max = 500) {
  const volumes = [...new Set(cells.map((c) => c.source))];
  if (!cells.length) return { error: 'Nothing to send: run a search first.' };
  if (volumes.length > 1) return { error: 'A mosaic is of one volume: tick the rows of one volume, or search one.' };
  const ids = [...new Set(cells.map((c) => c.id))];
  if (ids.length < 3) return { error: 'A mosaic needs at least three cells.' };
  if (ids.length > max) return { error: `A mosaic takes at most ${max} cells; ${ids.length} here. Tick the rows to send.` };
  return { source: volumes[0], ids };
}

/** The files a finished search offers: [name, label, help]. */
export const FILES = Object.freeze([
  ['cells.csv', 'Cells .csv', 'Every row found, every column you show, the volume beside each ID'],
  ['xlsx', 'Excel .xlsx', 'Cells, By label and About sheets: the query, where the numbers come from, every column'],
  ['labels.csv', 'Averages by label .csv', 'The averages by label'],
  ['json', 'JSON', 'The rows, the averages and the query, for a script'],
  ['ids.txt', 'IDs .txt', 'The IDs found, one a line, under their volume\'s name'],
]);

/** A group of the form's one-line summary: how many of its fields are set ('' for none). */
export function groupCount(form, group, columns = []) {
  const q = queryFromForm(form, columns);
  const n = {
    near: q.near ? 1 : 0,
    who: ['ids', 'label', 'notes', 'annotator'].filter((k) => k in q).length,
    measures: Object.keys(q.ranges || {}).length + Object.keys(q.percentiles || {}).length,
    where: Object.keys(q.choices || {}).length + ('edge_margin_um' in q ? 1 : 0),
  }[group] || 0;
  return n ? `${n} set` : '';
}

// -- the panel ------------------------------------------------------------------------------------

/** What the Mostly complete cells tick lists; how each source ranks its cells is added under it. */
const COMPLETE_HELP = 'Only the cells likely to be whole, most likely first, with their volume, each volume ranked as its '
  + 'source allows. Load one with + or Add to 3D render';

const NEAR_HELP = 'Cells whose soma lies near a cell you name, or inside its field, or that come close to it. Ticked '
  + 'together, every meaning must hold. Every result shows its depth against the reference cell\'s and their synapses.';
const SOMA_HELP = ' A cell is placed by its soma, its widest annotation 5 µm across or more: one without a soma in the '
  + 'volume is left out.';

function el(doc, tag, props = {}, children = []) {
  const node = doc.createElement(tag);
  let help = '';
  for (const [name, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (name === 'text') node.textContent = value;
    // `help` is the hover help (helphover.js); `title`, the browser's own tooltip, is for values and names.
    else if (name === 'help') help = String(value);
    else if (name === 'class') node.className = value;
    else if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value === true ? '' : String(value));
  }
  for (const child of [].concat(children)) {
    if (child != null) node.append(child);
  }
  // A button that shows only a sign is named by its help.
  if (help) (tag === 'button' && !props['aria-label'] && !/[\p{L}\p{N}]/u.test(node.textContent) ? helpSign : helpOn)(node, help);
  return node;
}

/**
 * The Advanced Find tab.  `api`: api.js's.  `volumes()`: the page's volume list (`/api/volumes`);
 * Viking's and webKnossos's are offered (Near a cell too: in a segmentation, the segments within reach of the cell).  `load(cells)`: add `[{ source, id }]` to the 3D render.
 * `focused()`: the 3D render's focused cell `{ source, id }` or null (Near a cell's "Focused cell").
 * `sendToMosaic(source, ids, note)`: hand cells to the Analyses tab's Mosaic card.  `storage`: where
 * the form and the named searches are kept (localStorage).  `onSummary(text)`: a line for the tab.
 */
export class VolumeQueryPanel {
  constructor({ api, volumes = () => [], load = null, focused = () => null, sendToMosaic = null, storage = null,
    onSummary = null, confirm = (text) => globalThis.confirm?.(text) ?? true, doc = globalThis.document }) {
    this.api = api;
    this.volumes = volumes;
    this.load = load;
    this.focused = focused;
    this.sendToMosaic = sendToMosaic;
    this.storage = storage;
    this.onSummary = onSummary;
    this.confirm = confirm;
    this.doc = doc;
    this.columns = [];
    this.scoreText = '';
    this.form = cleanForm(readJSON(storage, FORM_KEY));
    this.answer = null;
    this.jobId = null;
    this.running = null;
    this.view = { key: null, desc: false };
    this.picked = new Set();
  }

  _el(tag, props, children) { return el(this.doc, tag, props, children); }

  _keep() {
    try { this.storage?.setItem(FORM_KEY, JSON.stringify(this.form)); } catch { /* full or refused */ }
  }

  _vikingVolumes() {
    return (this.volumes() || []).filter((v) => (v.kind ?? 'viking') === 'viking' && v.is_odata !== false);
  }

  /** The volumes a search may choose: Viking's, and webKnossos segmentations (2.206.0). */
  _searchVolumes() {
    return (this.volumes() || []).filter((v) => ((v.kind ?? 'viking') === 'viking' && v.is_odata !== false)
      || isSegmentation(v));
  }

  /** The volumes Near a cell offers: Viking's, and webKnossos segmentations when the server says what they answer. */
  _nearVolumes() {
    return this.segmentation ? this._searchVolumes() : this._vikingVolumes();
  }

  /** Whether Near a cell's reference cell is in a webKnossos segmentation. */
  _nearSegmentation() {
    const v = this._nearVolumes().find((x) => x.name === this.form.near?.source);
    return !!v && isSegmentation(v) && !!this.segmentation;
  }

  /** The webKnossos volumes chosen, and whether every volume chosen is one. */
  _segmentationChosen() {
    const vols = this._searchVolumes().filter((v) => this.form.sources.includes(v.name));
    const seg = vols.filter(isSegmentation);
    return { any: seg.length > 0, only: seg.length > 0 && seg.length === vols.length, names: seg.map((v) => v.display_name) };
  }

  /**
   * Grey out what a webKnossos volume cannot answer when every volume chosen is one, each with its
   * reason as its tip; with Viking's volumes too, say which fields leave the webKnossos rows out.
   */
  _markUnavailable() {
    if (!this.fields) return;
    const seg = this.segmentation;
    const chosen = this._segmentationChosen();
    const only = !!seg && chosen.only;
    const why = (key) => (only ? seg.unavailable[key] || null : null);
    const mark = (node, reason) => {
      if (!node) return;
      node.classList.toggle('af-unavailable', !!reason);
      // Under the words the control has of its own; '' puts those back.
      if (reason || node.dataset.unavailable) helpNow(node, reason || '');
      if (!node.dataset.help) delete node.dataset.help;
      if (reason) node.dataset.unavailable = '1'; else delete node.dataset.unavailable;
    };
    for (const key of ['label', 'notes']) {
      const reason = only ? seg.text_fields[key] : null;
      const field = this.fields.querySelector(`.vq-${key}`)?.closest('.vq-field');
      mark(field, reason);
      for (const node of field?.querySelectorAll('select, input') || []) {
        node.disabled = !!reason || (node.classList.contains(`vq-${key}`)
          && ['labeled', 'unlabeled'].includes(this.form[key]?.mode));
      }
    }
    const annotator = this.fields.querySelector('.vq-annotator');
    if (annotator) {
      annotator.disabled = !!only;
      const reason = only ? seg.text_fields.annotator : '';
      mark(annotator.closest('.vq-field'), reason);
      helpNow(annotator, reason);   // the box has words of its own, which would cover the field's
    }
    for (const field of this.fields.querySelectorAll('[data-choice]')) {
      const reason = why(field.dataset.choice);
      mark(field, reason);
      for (const box of field.querySelectorAll('input')) box.disabled = !!reason;
    }
    for (const option of this.fields.querySelectorAll('.vq-cond-column option')) {
      option.disabled = !!why(option.value) && !option.selected;
    }
    for (const row of this.fields.querySelectorAll('.vq-condition')) mark(row, why(row.dataset.column));
    const conflicts = chosen.any ? segmentationConflicts(this.form, this.columns, seg) : [];
    // What such a volume lists is its name's hover (_drawVolumes); only a conflict stands on the page.
    this.segNote.hidden = !conflicts.length;
    this.segNote.textContent = conflicts.length ? `${chosen.names.join(', ')}: this search leaves `
      + `${only ? 'every' : 'its'} webKnossos row out: ${conflicts.join('; ')}.` : '';
  }

  /** A fold of the form: a title, what of it is set, and its body. */
  _group(key, title, body, { open = false, help = '' } = {}) {
    const count = this._el('span', { class: 'af-count' });
    const box = this._el('details', { class: `af-group af-${key}`, 'data-group': key, open: open || null }, [
      this._el('summary', { 'data-help': help || null }, [this._el('span', { class: `af-title${help ? ' explained' : ''}`, text: title }), count]), ...[].concat(body)]);
    this.counts[key] = count;
    return box;
  }

  build() {
    const e = this._el.bind(this);
    this.counts = {};
    this.root = e('div', { class: 'vq af', 'data-testid': 'volume-query' });

    // The left: what to search for.
    this.startSelect = e('select', { class: 'af-start', 'aria-label': 'Start from a quick or saved search',
      onchange: () => this._startFrom() });
    this.saveButton = e('button', { type: 'button', class: 'af-save', text: 'Save as…', help: 'Keep this search under a name, in this browser',
      onclick: () => this._saveAs() });
    this.deleteButton = e('button', { type: 'button', class: 'af-delete', text: 'Delete', help: 'Forget the saved search chosen',
      onclick: () => this._deleteSaved() });
    this.clearButton = e('button', { type: 'button', class: 'vq-clear', text: 'Clear',
      help: 'Every field emptied: an open search lists every cell of the volumes chosen',
      onclick: () => { this.form = { ...emptyForm(this.form.sources), columns: this.form.columns }; this._drawForm(); this._changed(); } });
    const startRow = e('div', { class: 'af-startrow' }, [this.startSelect, this.saveButton, this.deleteButton, this.clearButton]);

    this.volumeRow = e('div', { class: 'vq-volumes', role: 'group', 'aria-label': 'Volumes to search' });
    this.typeSelect = e('select', { class: 'vq-types', 'aria-label': 'Which structures',
      onchange: () => { this.form.types = this.typeSelect.value; this._changed(); } }, [
      e('option', { value: 'cells', text: 'Cells only' }), e('option', { value: 'all', text: 'Every type' })]);
    this.volumeNote = e('p', { class: 'af-note af-volume-note', hidden: true });
    this.segNote = e('p', { class: 'af-note af-warn af-seg-note', hidden: true });
    // Mostly complete cells (2.212.0): one tick, the same in a Viking and a webKnossos volume; each source's rule
    // is said under it.
    this.completeBox = e('input', { type: 'checkbox', class: 'af-complete', 'data-testid': 'af-complete',
      onchange: () => {
        this.form.complete = this.completeBox.checked;
        if (this.form.complete && (!this.form.sort?.length || this.form.sort[0].column === 'Score')) {
          this.form.sort = COMPLETE_SORT.map((x) => ({ ...x }));
        }
        this._changed();
      } });
    this.completeLabel = e('label', { class: 'af-complete-label',
      'data-help': COMPLETE_HELP },
    [this.completeBox, ' ', e('span', { class: 'explained', text: 'Mostly complete cells' })]);
    this.completeNote = e('div', { class: 'af-note af-complete-note', hidden: true });
    const volumes = e('div', { class: 'af-group af-volumes-group' }, [
      e('div', { class: 'af-title', text: 'Search' }), this.volumeRow,
      e('div', { class: 'af-line' }, [this.typeSelect, this.completeLabel]),
      this.completeNote, this.volumeNote, this.segNote]);

    this.nearBox = e('div', { class: 'af-near-body' });
    this.fields = e('div', { class: 'vq-fields' });

    this.runButton = e('button', { type: 'button', class: 'vq-run primary', text: 'Search', onclick: () => this.run() });
    this.stopButton = e('button', { type: 'button', class: 'vq-stop', text: 'Stop', hidden: true,
      onclick: () => this.running?.abort() });
    this.rebuild = e('input', { type: 'checkbox', class: 'vq-rebuild' });
    this.filled = e('span', { class: 'vq-filled' });
    const runRow = e('div', { class: 'af-runrow' }, [this.runButton, this.stopButton,
      e('label', { class: 'vq-rebuild-label', help: 'Ask Viking for everything again, though it reports nothing changed' },
        [this.rebuild, ' Build again']), this.filled]);

    this.formPane = e('div', { class: 'af-form' }, [startRow, volumes,
      this._group('near', 'Near a cell', this.nearBox, { open: !!nearFromForm(this.form),
        help: NEAR_HELP }),
      this.fields, runRow]);

    // The right: what was found.
    this.status = e('div', { class: 'vq-status', role: 'status' });
    this.found = e('div', { class: 'vq-found', role: 'status' });
    this.nearNote = e('div', { class: 'af-near-note' });
    this.built = e('div', { class: 'vq-built' });
    // What the Confidence column is worth, per volume (2.213.0).
    this.calibration = e('div', { class: 'af-note af-calibration', 'data-testid': 'af-calibration', hidden: true });
    this.surveyRow = e('div', { class: 'af-surveys', hidden: true });
    this.pickedText = e('span', { class: 'af-picked' });
    this.addButton = e('button', { type: 'button', class: 'af-add primary', text: 'Add to 3D render',
      help: 'Load the rows ticked, or every row shown when none is, into the 3D render', onclick: () => this._addPicked() });
    this.nearestCount = e('input', { type: 'number', min: '1', max: String(ADD_MAX), step: '1', class: 'af-nearest-n',
      'aria-label': 'How many of the nearest', value: '5' });
    this.nearestButton = e('button', { type: 'button', class: 'af-nearest', text: 'Load nearest',
      help: 'Load the cells nearest the reference cell into the 3D render: by closest approach when the search asked for it, '
        + 'else by their somata', onclick: () => this._loadNearest() });
    this.nearestGroup = e('span', { class: 'af-nearest-group', hidden: true }, [this.nearestButton, this.nearestCount]);
    this.mosaicButton = e('button', { type: 'button', class: 'af-mosaic', text: 'Send to Mosaic',
      help: 'Measure how these cells tile the retina: the rows ticked, or every row shown, on the Analyses tab\'s Mosaic card',
      onclick: () => this._sendMosaic() });
    this.downloadMenu = e('details', { class: 'af-menu af-download' }, [e('summary', { text: 'Download ▾' }),
      e('div', { class: 'af-menu-list', role: 'menu' }, FILES.map(([name, label, help]) => e('button', {
        type: 'button', role: 'menuitem', 'data-file': name, text: label, help,
        onclick: () => { this.downloadMenu.open = false; this._file(name); } })))]);
    this.columnsBox = e('details', { class: 'vq-columns af-menu' });
    this.actions = e('div', { class: 'af-actions', hidden: true }, [this.addButton, this.nearestGroup, this.mosaicButton,
      this.downloadMenu, this.columnsBox, this.pickedText]);
    this.files = this.actions;   // what earlier checks looked for: shown once there is an answer
    this.measureButton = e('button', { type: 'button', class: 'vq-measure-run', text: 'Measure exactly', hidden: true,
      help: 'Load the cells found that are not measured yet, measure their tips, cable, skeleton, arbor depth and '
        + 'field, and add the columns beside the quick ones', onclick: () => this.run({ measure: true }) });
    this.measureNote = e('span', { class: 'vq-measure-note' });
    this.measureRow = e('div', { class: 'vq-measure', hidden: true }, [this.measureButton, this.measureNote]);
    this.empty = e('p', { class: 'af-empty', text: 'Choose a volume and what to look for on the left, or start from a quick '
      + 'search, then Search. Every field is optional: an open search lists every cell.' });
    this.table = e('div', { class: 'vq-table-wrap' });
    this.summary = e('details', { class: 'vq-summary' });
    this.formula = e('p', { class: 'vq-formula' });
    this.resultsPane = e('div', { class: 'af-results' }, [this.status, this.found, this.nearNote, this.built, this.calibration, this.surveyRow,
      this.actions,
      this.measureRow, this.empty, this.table, this.summary,
      e('details', { class: 'af-formula' }, [e('summary', { text: 'How the scores are worked out' }), this.formula])]);

    this.root.append(this.formPane, this.resultsPane);
    this._drawVolumes();
    this._drawForm();
    this._drawStart();
    this.api.volumeQueryColumns?.().then((answer) => {
      this.columns = answer.columns || [];
      this.segmentation = answer.segmentation || null;
      this.completeText = answer.complete_text || '';
      this.scoreText = [answer.score_text, answer.exact_score_text, answer.segmentation?.survey].filter(Boolean).join(' ');
      this.formula.textContent = this.scoreText;
      if (!this.form.columns) this.form.columns = defaultColumns(this.columns);
      this._drawForm();
    }).catch((error) => { this.status.textContent = `The columns could not be read: ${error.message}`; });
    return [this.root];
  }

  /** The page's volume list changed. */
  refresh() { if (this.root) { this._drawVolumes(); this._drawNear(); } }

  summaryText() {
    const n = this.form.sources.length;
    return this.answer ? `${this.answer.matched.toLocaleString('en-US')} found` : n ? `${n} volume${n === 1 ? '' : 's'}` : 'no volume';
  }

  _changed() {
    this._keep();
    this.filled.textContent = this.columns.length
      ? (filledCount(this.form, this.columns) ? `${filledCount(this.form, this.columns)} field(s) set` : 'open search') : '';
    for (const [key, node] of Object.entries(this.counts || {})) node.textContent = groupCount(this.form, key, this.columns);
    const near = nearFromForm(this.form);
    const name = near && this._nearVolumes().find((v) => v.name === near.source)?.display_name;
    this.volumeNote.hidden = !near;
    this.volumeNote.textContent = near ? `Near a cell searches ${name || near.source} only: an ID is numbered per volume.` : '';
    this.volumeRow.classList.toggle('af-dimmed', !!near);
    this._drawComplete(near);
    this._markUnavailable();
    this.onSummary?.(this.summaryText());
  }

  /** The Mostly complete cells tick, its hover saying how each source chosen ranks its cells. */
  _drawComplete(near = nearFromForm(this.form)) {
    if (!this.completeBox) return;
    this.completeBox.checked = !!this.form.complete;
    this.completeBox.disabled = !!near;
    this.completeLabel.classList.toggle('af-unavailable', !!near);
    const chosen = this._segmentationChosen();
    // How each source chosen ranks its cells is the tick's hover; only what stops it stands on the page.
    const lines = [COMPLETE_HELP];
    if (!chosen.only && this.completeText) lines.push(`Viking: ${this.completeText}`);
    if (chosen.any && this.segmentation?.complete) lines.push(`webKnossos: ${this.segmentation.complete}`);
    this.completeLabel.dataset.help = lines.join('\n\n');
    const blocked = !!this.form.complete && !!near;
    this.completeNote.textContent = blocked ? 'Mostly complete cells searches whole volumes: clear Near a cell to use it.' : '';
    this.completeNote.hidden = !blocked;
  }

  /** A cell survey line and its button for each webKnossos volume an answer searched with Mostly complete cells. */
  _drawSurveys() {
    const a = this.answer;
    const seg = (a?.volumes || []).filter((v) => v.segmentation && (a.query_complete || !v.segmentation.survey));
    const shown = !!a && !!a.query_complete && seg.length > 0;
    this.surveyRow.hidden = !shown;
    if (!shown) { this.surveyRow.replaceChildren(); return; }
    this.surveyRow.replaceChildren(...seg.map((v) => {
      const survey = v.segmentation.survey;
      const button = this._el('button', { type: 'button', class: 'af-survey-run', 'data-source': v.source,
        text: survey ? 'Make it again' : 'Make the cell survey',
        help: 'Read the whole segmentation once at a coarse resolution and measure every large segment (a few minutes on '
          + 'the server, waiting for memory like a render); kept until made again',
        onclick: () => this.runSurvey(v.source, button) });
      return this._el('p', { class: 'af-survey', 'data-source': v.source }, [
        this._el('span', { class: 'af-survey-text', text: `${surveyText(v.volume, survey)} ` }), button]);
    }));
  }

  /** Make a webKnossos volume's cell survey, then search again. */
  async runSurvey(source, button = null) {
    if (this.surveying) return;
    const control = new AbortController();
    this.surveying = control;
    if (button) button.disabled = true;
    this.status.textContent = 'Making the cell survey…';
    try {
      const made = await this.api.cellSurvey(source, { signal: control.signal,
        onStatus: (job) => { this.status.textContent = `Cell survey: ${jobText(job)}`; } });
      this.status.textContent = `Cell survey made: ${Number(made?.rows || 0).toLocaleString('en-US')} segments listed.`;
      this.surveying = null;
      await this.run();
    } catch (error) {
      this.status.textContent = control.signal.aborted ? 'Stopped.' : `The cell survey failed: ${error.message}`;
    } finally {
      this.surveying = null;
      if (button) button.disabled = false;
    }
  }

  _drawVolumes() {
    const vols = this._searchVolumes();
    if (!this.form.sources.length && vols.length) this.form.sources = [vols[0].name];
    this.volumeRow.replaceChildren(...vols.map((v) => {
      const box = this._el('input', { type: 'checkbox', value: v.name, 'data-volume': v.name });
      box.checked = this.form.sources.includes(v.name);
      box.addEventListener('change', () => {
        this.form.sources = vols.map((x) => x.name).filter((name) =>
          (name === v.name ? box.checked : this.form.sources.includes(name)));
        this._changed();
      });
      return this._el('label', { class: `vq-chip${isSegmentation(v) ? ' af-seg-volume' : ''}`,
        'data-help': isSegmentation(v) ? (this.segmentation?.list || 'A webKnossos segmentation') : null }, [box, ` ${v.display_name}`]);
    }));
    this.typeSelect.value = this.form.types === 'all' ? 'all' : 'cells';
  }

  _drawNear() {
    const e = this._el.bind(this);
    const near = this.form.near;
    const vols = this._nearVolumes();
    const seg = this._nearSegmentation();
    // On the group's title: what it means and, where there is one, how a segmentation is searched.
    const segText = this.segmentation?.near && this._searchVolumes().some(isSegmentation)
      ? `webKnossos volumes: ${this.segmentation.near}.` : '';
    const title = this.root.querySelector('.af-near > summary');
    if (title) title.dataset.help = (seg ? [segText] : [NEAR_HELP, segText]).filter(Boolean).join('\n\n') || NEAR_HELP;
    if (seg) segmentationNear(near, { maxUm: this.segmentation?.near_max_um ?? 5 });
    if (!near.source && vols.length) near.source = this.form.sources[0] || vols[0].name;
    const volume = e('select', { class: 'af-near-volume', 'aria-label': 'The reference cell\'s volume',
      onchange: () => { near.source = volume.value; this._drawNear(); this._changed(); } },
    vols.map((v) => e('option', { value: v.name, text: v.display_name })));
    volume.value = near.source;
    const id = e('input', { type: 'text', class: 'af-near-id', 'aria-label': 'The reference cell\'s ID', placeholder: 'c1178',
      value: near.id, size: 8, oninput: () => { near.id = id.value; this._changed(); },
      onkeydown: (ev) => { if (ev.key === 'Enter') this.run(); } });
    const useFocused = e('button', { type: 'button', class: 'af-near-focused', text: 'Focused cell',
      help: 'The cell focused in the 3D render', onclick: () => {
        const cell = this.focused?.();
        if (!cell) { this.status.textContent = 'No cell is focused in the 3D render.'; return; }
        near.source = cell.source;
        near.id = String(cell.id);
        this._drawNear();
        this._changed();
      } });
    const somaBox = e('input', { type: 'checkbox', class: 'af-near-soma' });
    somaBox.checked = near.soma !== false;
    somaBox.addEventListener('change', () => { near.soma = somaBox.checked; this._changed(); });
    const within = e('input', { type: 'number', min: '0', step: 'any', class: 'af-near-within', 'aria-label': 'Within µm',
      placeholder: 'any', value: near.within_um, oninput: () => { near.within_um = within.value; this._changed(); },
      onkeydown: (ev) => { if (ev.key === 'Enter') this.run(); } });
    const way = e('select', { class: 'af-near-in', 'aria-label': 'Measured',
      help: 'Across the retina: X and Y only, as seen from above. In 3-D: the sections\' depth too. For every distance below',
      onchange: () => { near.in = way.value; this._changed(); } },
    [e('option', { value: 'xy', text: 'across the retina' }), e('option', { value: '3d', text: 'in 3-D' })]);
    way.value = near.in === '3d' ? '3d' : 'xy';
    const fieldBox = e('input', { type: 'checkbox', class: 'af-near-field' });
    fieldBox.checked = !!near.field;
    fieldBox.addEventListener('change', () => { near.field = fieldBox.checked; this._changed(); });
    const margin = e('input', { type: 'number', step: 'any', class: 'af-near-margin', 'aria-label': 'Field margin µm',
      placeholder: '0', value: near.field_margin_um, oninput: () => { near.field_margin_um = margin.value; this._changed(); } });
    const closestBox = e('input', { type: 'checkbox', class: 'af-near-closest' });
    closestBox.checked = !!near.closest;
    closestBox.addEventListener('change', () => { near.closest = closestBox.checked; this._changed(); });
    const closestUm = e('input', { type: 'number', min: '0', max: String(CLOSEST_MAX_UM), step: 'any', class: 'af-near-closest-um',
      'aria-label': 'Closest approach within µm', placeholder: String(CLOSEST_DEFAULT_UM), value: near.closest_um,
      oninput: () => { near.closest_um = closestUm.value; this._changed(); },
      onkeydown: (ev) => { if (ev.key === 'Enter') this.run(); } });
    const clear = e('button', { type: 'button', class: 'af-near-clear', text: '✕', help: 'No reference cell',
      onclick: () => { this.form.near = { ...emptyNear(), source: near.source }; this._drawNear(); this._changed(); } });
    if (seg) {   // a segmentation: the segments within reach in 3-D, and the least of each to count
      const why = this.segmentation?.unavailable || {};
      const maxUm = this.segmentation?.near_max_um ?? 5;
      way.disabled = true;
      helpOn(way, 'A segmentation is read within reach of the cell, in 3-D: across the retina would read every section above and below it');
      for (const [box, input] of [[somaBox, within], [fieldBox, margin]]) { box.disabled = true; input.disabled = true; }
      closestBox.disabled = true;
      closestUm.max = String(maxUm);
      closestUm.placeholder = '2';
      const least = e('input', { type: 'number', min: '0', step: 'any', class: 'af-near-min',
        'aria-label': 'The least of a segment within reach, µm³', placeholder: String(this.segmentation?.near_min_um3 ?? 0.5),
        value: near.min_um3, oninput: () => { near.min_um3 = least.value; this._changed(); },
        onkeydown: (ev) => { if (ev.key === 'Enter') this.run(); } });
      const grey = (text, reason) => e('label', { class: 'af-line af-unavailable', 'data-help': reason, 'data-unavailable': '1' }, text);
      this.nearBox.replaceChildren(
        e('div', { class: 'af-line' }, [e('span', { class: 'vq-name', text: 'Cell' }), volume, id, useFocused, clear]),
        e('label', { class: 'af-line' }, [e('span', { class: 'vq-name', text: 'Measured' }), way]),
        grey([somaBox, ' Soma within ', within, ' µm of its soma'], why.Distance_um),
        grey([fieldBox, ' Soma inside its field, or within ', margin, ' µm'], why.InField),
        e('label', { class: 'af-line', 'data-help': `Any of its voxels within this distance of any of the reference cell's, in 3-D (at most ${maxUm} µm). `
          + 'The segmentation around the cell is read: about 15 s for a small cell within 2 µm, a minute or two within 5 µm, kept for the next search' },
        [closestBox, ' Comes within ', closestUm, ' µm of it (closest approach)']),
        e('label', { class: 'af-line', 'data-help': 'A segmentation is mostly fragments: a segment counts when at least this much of it lies within reach' },
          [' At least ', least, ' µm³ of it within reach']));
      return;
    }
    this.nearBox.replaceChildren(
      e('div', { class: 'af-line' }, [e('span', { class: 'vq-name', text: 'Cell' }), volume, id, useFocused, clear]),
      e('label', { class: 'af-line' }, [e('span', { class: 'vq-name', text: 'Measured' }), way]),
      e('label', { class: 'af-line', 'data-help': 'Its soma within this distance of the reference cell\'s soma (blank: any distance; '
        + `the Distance column is filled either way).${SOMA_HELP}` },
      [somaBox, ' Soma within ', within, ' µm of its soma']),
      e('label', { class: 'af-line', 'data-help': 'Its soma inside the reference cell\'s field, the convex hull of its annotations seen '
        + `from above, or within this many µm outside it.${SOMA_HELP}` },
      [fieldBox, ' Soma inside its field, or within ', margin, ' µm']),
      e('label', { class: 'af-line', 'data-help': 'Any of its annotations within this distance of any of the reference cell\'s, edge to '
        + `edge, each a disc in its section (at most ${CLOSEST_MAX_UM} µm), so cells without a soma are found too. Viking is asked for the annotations around the `
        + 'reference cell: seconds for a small cell, a minute or more for a large one, kept for the next search' },
      [closestBox, ' Comes within ', closestUm, ' µm of it (closest approach)']));
  }

  _drawStart() {
    const saved = readSaved(this.storage);
    const e = this._el.bind(this);
    this.startSelect.replaceChildren(e('option', { value: '', text: 'Start from…' }),
      e('optgroup', { label: 'Quick searches' }, PRESETS.map((p) => e('option', { value: `preset:${p.id}`, text: p.name, title: p.help }))),
      e('optgroup', { label: saved.length ? 'Saved' : 'Saved (none yet)' }, saved.map((q) => e('option', { value: `saved:${q.name}`, text: q.name }))));
    this.deleteButton.disabled = !saved.length;
  }

  _startFrom() {
    const value = this.startSelect.value;
    if (value.startsWith('preset:')) {
      const preset = PRESETS.find((p) => p.id === value.slice(7));
      if (preset) {
        this.form = applyPreset(this.form, preset);
        this._drawForm();
        this._changed();
        this.run();
      }
      this.startSelect.value = '';
    } else if (value.startsWith('saved:')) {
      const hit = readSaved(this.storage).find((q) => q.name === value.slice(6));
      if (!hit) return;
      this.form = cleanForm(hit.form);
      this._drawVolumes();
      this._drawForm();
      this._changed();
    }
  }

  _saveAs() {
    const now = this.startSelect.value.startsWith('saved:') ? this.startSelect.value.slice(6) : '';
    const name = globalThis.prompt?.('Save this search as:', now);
    if (!name) return;
    saveNamed(this.storage, name, this.form);
    this._drawStart();
    this.startSelect.value = `saved:${name.trim()}`;
  }

  _deleteSaved() {
    const value = this.startSelect.value;
    if (!value.startsWith('saved:')) { this.status.textContent = 'Choose a saved search under Start from… first.'; return; }
    deleteNamed(this.storage, value.slice(6));
    this._drawStart();
  }

  _numericColumns() { return this.columns.filter((c) => ['num', 'int', 'date'].includes(c.kind)); }

  _drawForm() {
    if (!this.fields) return;
    const e = this._el.bind(this);
    const text = (key, title) => {
      const spec = this.form[key];
      const mode = e('select', { 'aria-label': `${title}: how`, class: `vq-${key}-mode`,
        onchange: () => { spec.mode = mode.value; input.disabled = ['labeled', 'unlabeled'].includes(mode.value); this._changed(); } },
      Object.entries(TEXT_MODES).filter(([m]) => key === 'label' || !['labeled', 'unlabeled'].includes(m))
        .map(([m, words]) => e('option', { value: m, text: words })));
      mode.value = spec.mode;
      const input = e('input', { type: 'text', class: `vq-${key}`, 'aria-label': title, placeholder: key === 'label'
        ? 'ON BC, sbRGC, …' : 'text in the notes', value: spec.text,
      oninput: () => { spec.text = input.value; this._changed(); },
      onkeydown: (ev) => { if (ev.key === 'Enter') this.run(); } });
      input.disabled = ['labeled', 'unlabeled'].includes(spec.mode);
      const not = e('input', { type: 'checkbox', onchange: () => { spec.negate = not.checked; this._changed(); } });
      not.checked = !!spec.negate;
      return e('div', { class: 'vq-field' }, [e('span', { class: 'vq-name', text: title }), mode, input,
        e('label', { class: 'vq-not', help: 'The cells that do not match' }, [not, ' not'])]);
    };
    const plain = (key, title, placeholder, help) => {
      const input = e('input', { type: 'text', class: `vq-${key}`, 'aria-label': title, placeholder, help,
        value: this.form[key] ?? '', oninput: () => { this.form[key] = input.value; this._changed(); },
        onkeydown: (ev) => { if (ev.key === 'Enter') this.run(); } });
      return e('div', { class: 'vq-field' }, [e('span', { class: 'vq-name', text: title }), input]);
    };
    const was = Object.fromEntries([...this.fields.querySelectorAll('details[data-group]')].map((d) => [d.dataset.group, d.open]));
    const q = queryFromForm(this.form, this.columns);
    const identity = this._group('who', 'Name and label', [
      text('label', 'Label'), text('notes', 'Notes'),
      plain('annotator', 'Annotator', 'a name', 'Anyone who last wrote one of its annotations, or made it'),
      plain('ids', 'IDs', '123, c456', 'Only these Structure IDs, in each volume chosen')],
    { open: was.who ?? ['ids', 'label', 'notes', 'annotator'].some((k) => k in q) });

    const numeric = this._numericColumns();
    const conditions = e('div', { class: 'vq-conditions' });
    const drawConditions = () => {
      conditions.replaceChildren(...this.form.conditions.map((c, i) => {
        const col = e('select', { 'aria-label': 'Measure', class: 'vq-cond-column',
          onchange: () => { c.column = col.value; c.min = null; c.max = null; drawConditions(); this._changed(); } },
        [...new Set(numeric.map((m) => m.group))].map((g) => e('optgroup', { label: g }, numeric.filter((m) => m.group === g)
          .map((m) => e('option', { value: m.key, text: `${m.label}${m.unit ? ` (${m.unit})` : ''}` })))));
        col.value = c.column;
        const kind = numeric.find((m) => m.key === c.column)?.kind;
        const way = e('select', { 'aria-label': 'How', class: 'vq-cond-way', disabled: kind === 'date',
          onchange: () => { c.way = way.value; this._changed(); } },
        Object.entries(CONDITION_WAYS).map(([w, words]) => e('option', { value: w, text: words })));
        way.value = kind === 'date' ? 'range' : (c.way || 'range');
        const bound = (which) => e('input', { type: kind === 'date' ? 'date' : 'number', step: 'any', class: `vq-cond-${which}`,
          'aria-label': which === 'min' ? 'At least' : 'At most', placeholder: which === 'min' ? 'min' : 'max',
          value: c[which] ?? '', oninput: (ev) => { c[which] = ev.target.value === '' ? null : ev.target.value; this._changed(); },
          onkeydown: (ev) => { if (ev.key === 'Enter') this.run(); } });
        return e('div', { class: 'vq-condition', 'data-column': c.column }, [col, way,
          e('span', { class: 'vq-bounds' }, [bound('min'), e('span', { text: 'to' }), bound('max')]),
          e('button', { type: 'button', class: 'vq-remove', text: '✕', help: 'Remove this condition',
            onclick: () => { this.form.conditions.splice(i, 1); drawConditions(); this._changed(); } })]);
      }));
    };
    drawConditions();
    const add = e('button', { type: 'button', class: 'vq-add', text: '+ Condition', disabled: !numeric.length,
      help: 'A measure between two values, or two percentiles within its volume',
      onclick: () => { this.form.conditions.push({ column: 'ClosedCurve_pct', way: 'range', min: null, max: null });
        drawConditions(); this._changed(); } });
    const measures = this._group('measures', 'Measures', [conditions, add],
      { open: was.measures ?? this.form.conditions.length > 0, help: 'A measure between two values, or two percentiles within its volume' });

    const chips = Object.entries(CHOICES).map(([key, values]) => {
      const label = this.columns.find((c) => c.key === key)?.label ?? key;
      const chosen = new Set(this.form.choices[key] || []);
      return e('div', { class: 'vq-field', 'data-choice': key }, [e('span', { class: 'vq-name explained',
        text: label, 'data-help': CHOICE_HELP[key] ?? this.columns.find((c) => c.key === key)?.help ?? null }),
        e('span', { class: 'vq-chips' }, values.map((v) => {
          const box = e('input', { type: 'checkbox', 'data-value': String(v) });
          box.checked = chosen.has(v);
          box.addEventListener('change', () => {
            if (box.checked) chosen.add(v); else chosen.delete(v);
            this.form.choices[key] = values.filter((x) => chosen.has(x));
            this._changed();
          });
          return e('label', { class: 'vq-chip' }, [box, ` ${typeof v === 'boolean' ? (v ? 'yes' : 'no') : v}`]);
        }))]);
    });
    const margin = e('input', { type: 'number', min: '0', step: 'any', class: 'vq-margin', 'aria-label': 'Edge margin, µm',
      value: this.form.edge_margin_um, oninput: () => { this.form.edge_margin_um = margin.value; this._changed(); } });
    const where = this._group('where', 'Where and what', [...chips,
      e('div', { class: 'vq-field', help: 'A box this near the volume\'s edge counts as cut off' },
        [e('span', { class: 'vq-name', text: 'Edge margin' }), margin, ' µm'])],
    { open: was.where ?? Object.keys(q.choices || {}).length > 0 });
    this.fields.replaceChildren(identity, measures, where);
    this._drawNear();
    this._drawColumns();
    this._changed();
  }

  _drawColumns() {
    const e = this._el.bind(this);
    const shown = new Set(this.form.columns || defaultColumns(this.columns));
    const groups = [...new Set(this.columns.map((c) => c.group))];
    const head = () => `Columns (${shown.size}) ▾`;
    this.columnsBox.replaceChildren(e('summary', { text: head() }), e('div', { class: 'af-menu-list af-columns-list' },
      groups.map((g) => e('fieldset', { class: 'vq-colgroup' }, [e('legend', { text: g }),
        ...this.columns.filter((c) => c.group === g).map((c) => {
          const box = e('input', { type: 'checkbox', 'data-column': c.key });
          box.checked = shown.has(c.key);
          box.addEventListener('change', () => {
            if (box.checked) shown.add(c.key); else shown.delete(c.key);
            this.form.columns = this.columns.map((x) => x.key).filter((k) => shown.has(k));
            this.columnsBox.querySelector('summary').textContent = head();
            this._keep();
            this._drawTable();
          });
          return e('label', { class: 'vq-chip', help: c.help }, [box, ` ${c.label}`]);
        })]))));
  }

  /** Run the search the form makes over the volumes chosen; `measure`: Measure exactly first. */
  async run({ measure = false } = {}) {
    if (this.running) this.running.abort();
    const near = nearFromForm(this.form);
    if (!this.form.sources.length && !near) { this.status.textContent = 'Choose a volume first.'; return; }
    if (String(this.form.near?.id || '').trim() && !near) {
      this.status.textContent = 'Near a cell: type the reference cell\'s ID, or clear it with ✕.';
      return;
    }
    const control = new AbortController();
    this.running = control;
    this.runButton.disabled = true;
    this.measureButton.disabled = true;
    this.stopButton.hidden = false;
    this.status.textContent = measure ? 'Measuring…' : 'Asking…';
    const sources = near ? [near.source] : [...this.form.sources];
    const body = { sources, query: queryFromForm(this.form, this.columns),
      columns: this.form.columns || undefined, rebuild: !!this.rebuild.checked, ...(measure ? { measure: true } : {}) };
    try {
      const { answer, jobId } = await this.api.volumeQuery(body, {
        signal: control.signal, onStatus: (job) => { this.status.textContent = jobText(job); } });
      if (this.running !== control) return;
      this.answer = answer ? { ...answer, query_complete: !!body.query.complete } : answer;
      this.jobId = jobId;
      this.view = { key: null, desc: false };
      this.picked = new Set();
      this.rebuild.checked = false;
      this.status.textContent = '';
      if (answer?.measure_run?.measured) {
        // The measured columns come into view the first time something is measured.
        this.form.columns = withMeasuredColumns(this.form.columns || defaultColumns(this.columns));
        this._keep();
        this._drawColumns();
      }
      if (body.query.complete) {
        this.form.columns = withCompleteColumns(this.form.columns || defaultColumns(this.columns),
          { segmentation: !!this.segmentation && (answer?.volumes || []).some((v) => v.segmentation) });
        this._keep();
        this._drawColumns();
      }
      if (near) {
        this.form.columns = withNearColumns(this.form.columns || defaultColumns(this.columns),
          { closest: !!near.closest, segmentation: this._nearSegmentation() });
        this._keep();
        this._drawColumns();
      }
      this._drawAnswer();
    } catch (error) {
      if (this.running === control) this.status.textContent = control.signal.aborted ? 'Stopped.' : `The search failed: ${error.message}`;
    } finally {
      if (this.running === control) {
        this.running = null;
        this.runButton.disabled = false;
        this.measureButton.disabled = false;
        this.stopButton.hidden = true;
        this.onSummary?.(this.summaryText());
      }
    }
  }

  _drawAnswer() {
    const a = this.answer;
    this.found.textContent = foundText(a);
    this.nearNote.textContent = nearText(a);
    this.built.textContent = builtText(a);
    this._drawCalibration();
    this._drawSurveys();
    this.actions.hidden = !a;
    this.empty.hidden = !!a;
    this.nearestGroup.hidden = !a?.keys?.includes('Distance_um') || !(a.volumes || []).some((v) => v.near);
    this.measureRow.hidden = !a?.measure;
    this.measureButton.hidden = !a?.measure?.to_measure;
    const segOnly = (a?.volumes || []).length > 0 && a.volumes.every((v) => v.segmentation);
    this.measureNote.textContent = segOnly && this.segmentation ? `Measure exactly: ${this.segmentation.measure}.` : measureText(a);
    this._drawTable();
    this._drawSummary();
  }

  _rowsShown() {
    const a = this.answer;
    if (!a) return [];
    return this.view.key ? sortRows(a.rows, a.keys, this.view.key, this.view.desc) : a.rows;
  }

  _drawPicked() {
    const n = this.picked.size;
    this.pickedText.textContent = n ? `${n} ticked` : '';
    this.addButton.textContent = n ? `Add ${n} to 3D render` : 'Add all to 3D render';
    const all = this.table.querySelector('.af-pick-all');
    if (all) {
      all.checked = n > 0 && n === (this.answer?.rows.length || 0);
      all.indeterminate = n > 0 && !all.checked;
    }
  }

  _drawTable() {
    const a = this.answer;
    if (!a) return;
    const e = this._el.bind(this);
    const byKey = Object.fromEntries(this.columns.map((c) => [c.key, c]));
    const keys = (this.form.columns || defaultColumns(this.columns)).filter((k) => a.keys.includes(k));
    const at = Object.fromEntries(a.keys.map((k, i) => [k, i]));
    const rows = this._rowsShown();
    const keyOf = (r) => `${r[at.Source]}:${r[at.ID]}`;
    const pickAll = e('input', { type: 'checkbox', class: 'af-pick-all', 'aria-label': 'Tick every row',
      onchange: () => {
        this.picked = pickAll.checked ? new Set(a.rows.map(keyOf)) : new Set();
        for (const box of this.table.querySelectorAll('.af-pick')) box.checked = pickAll.checked;
        this._drawPicked();
      } });
    const marking = a.keys.includes('Mark');
    const head = e('tr', {}, [e('th', { class: 'af-pick-cell' }, [pickAll]), e('th', { text: '' }),
      ...(marking ? [e('th', { class: 'af-mark-cell', text: 'Mark', help: 'Mark a cell Complete (✓), Incomplete (✗) or Not one cell '
        + '(⊘: a merge or a fragment) for everyone who may read its volume; Confidence is learned from these marks. Again to clear' })] : []),
      ...keys.map((k) => {
      const c = byKey[k] || { label: k };
      const arrow = this.view.key === k ? (this.view.desc ? ' ▾' : ' ▴') : '';
      return e('th', { 'data-key': k, help: `${c.help || ''}${c.unit ? ` (${c.unit})` : ''}. Click to sort`,
        class: ['num', 'int'].includes(c.kind) ? 'num' : '' }, [e('button', { type: 'button', class: 'vq-sort', text: `${c.label}${arrow}`,
        onclick: () => this._sortBy(k) })]);
    })]);
    const body = rows.map((r) => {
      const source = r[at.Source];
      const id = r[at.ID];
      const key = keyOf(r);
      const pick = e('input', { type: 'checkbox', class: 'af-pick', 'aria-label': `Tick c${id}`,
        onchange: () => { if (pick.checked) this.picked.add(key); else this.picked.delete(key); this._drawPicked(); } });
      pick.checked = this.picked.has(key);
      return e('tr', { 'data-source': source, 'data-id': id }, [e('td', { class: 'af-pick-cell' }, [pick]),
        e('td', {}, [e('button', { type: 'button', class: 'vq-load', text: '+',
          help: `Add c${id} of ${r[at.Volume]} to the 3D render`, 'aria-label': `Add c${id} to the 3D render`,
          onclick: () => this.load?.([{ source, id: Number(id) }]) })]),
        ...(marking ? [this._markCell(source, id, r[at.Mark], r[at.MarkedBy], r[at.MarkedAt])] : []),
        ...keys.map((k) => {
          const c = byKey[k] || {};
          const value = r[at[k]];
          if (k === 'Confidence_pct') {
            return e('td', { class: 'num af-confidence', title: r[at.CalibratedOn] || null,
              text: confidenceText(value, r[at.ConfidenceLow_pct], r[at.ConfidenceHigh_pct], r[at.CalibratedOn]) });
          }
          const full = c.kind === 'text' ? String(value ?? '') : '';
          return e('td', { class: ['num', 'int'].includes(c.kind) ? 'num' : '', title: full.length > 40 ? full : null,
            text: full.length > 80 ? `${full.slice(0, 80)}…` : cellText(value, c) });
        })]);
    });
    this.table.replaceChildren(e('table', { class: 'vq-table vq-cells' }, [e('thead', {}, [head]), e('tbody', {}, body)]));
    this._drawPicked();
  }

  /** A row's ✓ and ✗: its mark, pressed; who made it and when on hover. */
  _markCell(source, id, word, by, at) {
    const e = this._el.bind(this);
    const now = markOf(word);
    const who = now && by ? ` (${word} by ${by}${at ? `, ${String(at).replace('T', ' ').slice(0, 16)} UTC` : ''})` : '';
    return e('td', { class: 'af-mark-cell' }, MARKS.map(([mark, text, label, help]) => e('button', {
      type: 'button', class: `af-mark af-mark-${mark}`, text, 'data-mark': mark, 'aria-pressed': String(now === mark),
      'aria-label': `Mark c${id} ${label}`, help: `${help}${who}`,
      onclick: () => this._mark(source, Number(id), now === mark ? null : mark) })));
  }

  /** Mark a cell (null: clear it), then refit Confidence for the rows shown, which keep their order. */
  async _mark(source, id, mark) {
    const a = this.answer;
    if (!a) return;
    try {
      const done = await this.api.setCellMark(source, id, mark);
      const at = Object.fromEntries(a.keys.map((k, i) => [k, i]));
      const word = MARKS.find(([m]) => m === done.mark?.mark)?.[2] ?? '';
      this.answer = { ...a, rows: a.rows.map((r) => (r[at.Source] === source && Number(r[at.ID]) === id
        ? Object.assign([...r], { [at.Mark]: word, ...(at.MarkedBy != null ? { [at.MarkedBy]: done.mark?.by ?? '' } : {}),
          ...(at.MarkedAt != null ? { [at.MarkedAt]: done.mark?.at ?? '' } : {}) }) : r)) };
      this._drawTable();
      this.status.textContent = `c${id} of ${done.volume} ${word ? `marked ${word}` : 'no longer marked'}, for everyone who may `
        + 'read it. Refitting Confidence…';
    } catch (error) {
      this.status.textContent = `c${id} was not marked: ${error.message}`;
      return;
    }
    const job = this.jobId;
    if (!job) return;
    try {
      const update = await this.api.volumeQueryRescore(job);
      if (this.jobId !== job) return;   // another search since
      this.answer = mergeRescore(this.answer, update);
      this._drawTable();
      this._drawCalibration();
      this.status.textContent = `c${id} ${mark ? 'marked' : 'cleared'}; Confidence refit. Sort again to reorder.`;
    } catch (error) {
      this.status.textContent = `c${id} ${mark ? 'marked' : 'cleared'}; search again to refit Confidence (${error.message}).`;
    }
  }

  /**
   * A mark made elsewhere (the 3D render's right-click menu): the row of that cell, if shown, takes it, and
   * Confidence is refit as a mark made here is.
   */
  noteMark(source, id, held) {
    const a = this.answer;
    if (!a?.keys?.includes('Mark')) return;
    const at = Object.fromEntries(a.keys.map((k, i) => [k, i]));
    if (!a.rows.some((r) => r[at.Source] === source && Number(r[at.ID]) === Number(id))) return;
    const word = MARKS.find(([m]) => m === held?.mark)?.[2] ?? '';
    this.answer = { ...a, rows: a.rows.map((r) => (r[at.Source] === source && Number(r[at.ID]) === Number(id)
      ? Object.assign([...r], { [at.Mark]: word }) : r)) };
    this._drawTable();
    const job = this.jobId;
    if (!job) return;
    this.api.volumeQueryRescore(job).then((update) => {
      if (this.jobId !== job) return;
      this.answer = mergeRescore(this.answer, update);
      this._drawTable();
      this._drawCalibration();
    }).catch(() => {});
  }

  _drawCalibration() {
    const text = calibrationText(this.answer);
    this.calibration.textContent = text;
    this.calibration.hidden = !text;
  }

  /** The cells the actions take: the rows ticked, else every row shown, in the table's order. */
  _cellsChosen() {
    const a = this.answer;
    if (!a) return [];
    const cells = rowCells(a, this._rowsShown());
    return this.picked.size ? cells.filter((c) => this.picked.has(`${c.source}:${c.id}`)) : cells;
  }

  _addCells(cells, what) {
    if (!cells.length) { this.status.textContent = 'Nothing to add.'; return; }
    if (cells.length > ADD_MAX) {
      this.status.textContent = `${cells.length} cells is more than the 3D render takes at once (${ADD_MAX}): tick the rows to add.`;
      return;
    }
    if (cells.length > ADD_CONFIRM && !this.confirm(`Add ${cells.length} cells (${what}) to the 3D render? Each is loaded and drawn.`)) return;
    this.status.textContent = `Adding ${cells.length} cell${cells.length === 1 ? '' : 's'} to the 3D render…`;
    this.load?.(cells.map(({ source, id }) => ({ source, id })));
  }

  _addPicked() { this._addCells(this._cellsChosen(), this.picked.size ? 'the rows ticked' : 'every row shown'); }

  _loadNearest() {
    const n = Math.min(ADD_MAX, Math.max(1, Math.floor(Number(this.nearestCount.value)) || 5));
    this._addCells(rowCells(this.answer, nearestRows(this.answer, n)), `the ${n} nearest`);
  }

  _sendMosaic() {
    const pick = mosaicPick(this._cellsChosen());
    if (pick.error) { this.status.textContent = pick.error; return; }
    const near = (this.answer?.volumes || []).find((v) => v.near);
    const note = near ? `near c${near.near.id}` : `${pick.ids.length} found`;
    const seg = isSegmentation(this._searchVolumes().find((v) => v.name === pick.source));
    // A webKnossos cell is placed from its outlines as loaded in the 3D render (the Mosaic card says which are not).
    this.status.textContent = seg ? 'The Mosaic places the webKnossos cells loaded in the 3D render: add them first.' : '';
    this.sendToMosaic?.(pick.source, pick.ids, note);
  }

  _sortBy(key) {
    const a = this.answer;
    if (!a) return;
    const desc = this.view.key === key ? !this.view.desc : ['num', 'int', 'date'].includes(
      this.columns.find((c) => c.key === key)?.kind) && !['Distance_um', 'DistanceXY_um', 'Distance3D_um', 'NearRank', 'FieldGap_um'].includes(key);
    if (a.shown < a.matched) {
      // Not every row is here: the server sorts them all.
      this.form.sort = [{ column: key, desc }];
      this._keep();
      this.run();
      return;
    }
    this.view = { key, desc };
    this._drawTable();
  }

  _drawSummary() {
    const e = this._el.bind(this);
    const rows = this.answer?.summary || [];
    const cols = rows.length ? Object.keys(rows[0]) : [];
    const words = { Cells: 'Cells', WithSoma_pct: 'With soma %', CutOff_pct: 'Cut off %' };
    const label = (k) => words[k] ?? (k.startsWith('Mean') ? `Mean ${this.columns.find((c) => c.key === k.slice(4))?.label ?? k.slice(4)}` : k);
    this.summary.replaceChildren(e('summary', { text: `Averages by label (${rows.length})` }),
      e('div', { class: 'vq-table-wrap' }, [e('table', { class: 'vq-table vq-labels' }, [
        e('thead', {}, [e('tr', {}, cols.map((k) => e('th', { text: label(k), class: 'explained',
          'data-help': summaryHelp(k, this.columns) })))]),
        e('tbody', {}, rows.map((r) => e('tr', {}, cols.map((k) => e('td', {
          class: typeof r[k] === 'number' ? 'num' : '', text: typeof r[k] === 'number' ? cellText(r[k], { kind: 'num' }) : String(r[k] ?? '') })))))])]));
  }

  async _file(name) {
    if (!this.jobId) return;
    try {
      await this.api.volumeQueryFile(this.jobId, name);
    } catch (error) {
      this.status.textContent = `${error.message}. Search again for its files.`;
    }
  }
}
