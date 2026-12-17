// Settings → Volume Query (2.183.0, James's request of 2026-12-17): the cells of one or more
// Viking volumes found by how they were annotated (the share of closed curves, say 95 % or more),
// how complete they look, how active they are, where they lie, how large they are and what they
// connect to.  Every field is optional: with none filled in a query lists every cell of the
// volumes chosen with every measure.  The server builds each volume's table from Viking's
// whole-volume groupings and keeps it while Viking says nothing changed
// (sbfsem/analysis/volume_query.py, POST /api/volume-query-job).
//
// This module's pure half (the form, the query it makes, the quick queries, the saved queries,
// the cells' text and sorting) runs under node; VolumeQueryPanel draws it in the Settings tab.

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
});

/** A condition on one measure: between two values, or between two percentiles within its volume. */
export const CONDITION_WAYS = Object.freeze({ range: 'between', percentile: 'percentile within its volume' });

/** The form a new query starts from. */
export function emptyForm(sources = []) {
  return {
    sources: [...sources], types: 'cells', ids: '',
    label: { mode: 'contains', text: '', negate: false },
    notes: { mode: 'contains', text: '', negate: false },
    annotator: '', conditions: [], choices: {}, edge_margin_um: 2,
    sort: [{ column: 'Score', desc: true }, { column: 'Annotations', desc: true }], columns: null,
  };
}

/**
 * Quick queries: a name, what it finds, and the parts of the form it sets (the volumes and the
 * columns are left as they are).  Each is an ordinary query the person can change afterward.
 */
export const PRESETS = Object.freeze([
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
    ...JSON.parse(JSON.stringify(preset.set)) };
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
  if (form.sort?.length) q.sort = form.sort.map((s) => ({ column: s.column, desc: !!s.desc }));
  return q;
}

/** How many fields the form fills in: 0 is an open query. */
export function filledCount(form, columns = []) {
  const q = queryFromForm(form, columns);
  return ['ids', 'label', 'notes', 'annotator'].filter((k) => k in q).length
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
  out.sort = Array.isArray(raw.sort) && raw.sort.length ? raw.sort : base.sort;
  out.columns = Array.isArray(raw.columns) ? raw.columns : null;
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

/** Where each volume's table came from, in words. */
export function builtText(answer) {
  return (answer?.volumes || []).map((v) => `${v.volume}: ${v.reused ? 'kept' : `built in ${v.build_seconds} s`} from `
    + `Viking at ${String(v.built).replace('T', ' ').slice(0, 16)} UTC${v.has_boundaries ? '' : ', no IPL boundary markers'}`)
    .join('; ');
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

// -- the panel ------------------------------------------------------------------------------------

function el(doc, tag, props = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (name === 'text') node.textContent = value;
    else if (name === 'class') node.className = value;
    else if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value === true ? '' : String(value));
  }
  for (const child of [].concat(children)) {
    if (child != null) node.append(child);
  }
  return node;
}

/**
 * The Volume Query section.  `api`: api.js's.  `volumes()`: the page's volume list
 * (`/api/volumes`); only Viking's are offered.  `load(source, id)`: show the cell in the 3D
 * render.  `storage`: where the form and the named queries are kept (localStorage).
 * `onSummary(text)`: the section's folded line.
 */
export class VolumeQueryPanel {
  constructor({ api, volumes = () => [], load = null, storage = null, onSummary = null, doc = globalThis.document }) {
    this.api = api;
    this.volumes = volumes;
    this.load = load;
    this.storage = storage;
    this.onSummary = onSummary;
    this.doc = doc;
    this.columns = [];
    this.scoreText = '';
    this.form = cleanForm(readJSON(storage, FORM_KEY));
    this.answer = null;
    this.jobId = null;
    this.running = null;
    this.view = { key: null, desc: false };
  }

  _el(tag, props, children) { return el(this.doc, tag, props, children); }

  _keep() {
    try { this.storage?.setItem(FORM_KEY, JSON.stringify(this.form)); } catch { /* full or refused */ }
  }

  _vikingVolumes() {
    return (this.volumes() || []).filter((v) => (v.kind ?? 'viking') === 'viking' && v.is_odata !== false);
  }

  build() {
    const e = this._el.bind(this);
    this.root = e('div', { class: 'vq', 'data-testid': 'volume-query' });
    this.volumeRow = e('div', { class: 'vq-volumes', role: 'group', 'aria-label': 'Volumes to search' });
    this.typeSelect = e('select', { class: 'vq-types', 'aria-label': 'Which structures',
      onchange: () => { this.form.types = this.typeSelect.value; this._changed(); } }, [
      e('option', { value: 'cells', text: 'Cells only' }), e('option', { value: 'all', text: 'Every type' })]);
    this.runButton = e('button', { type: 'button', class: 'vq-run primary', text: 'Run query',
      onclick: () => this.run() });
    this.stopButton = e('button', { type: 'button', class: 'vq-stop', text: 'Stop', hidden: true,
      onclick: () => this.running?.abort() });
    this.clearButton = e('button', { type: 'button', class: 'vq-clear', text: 'Clear',
      title: 'Every field emptied: an open query lists every cell of the volumes chosen',
      onclick: () => { this.form = { ...emptyForm(this.form.sources), columns: this.form.columns }; this._drawForm(); this._changed(); } });
    this.rebuild = e('input', { type: 'checkbox', class: 'vq-rebuild' });
    this.status = e('div', { class: 'vq-status', role: 'status' });
    this.filled = e('span', { class: 'vq-filled' });
    const head = e('div', { class: 'vq-head' }, [
      e('span', { class: 'vq-legend', text: 'Search' }), this.volumeRow, this.typeSelect, this.runButton,
      this.stopButton, this.clearButton,
      e('label', { class: 'vq-rebuild-label', title: 'Ask Viking for everything again, though it reports nothing changed' },
        [this.rebuild, ' Build again']), this.filled]);
    this.presetRow = e('div', { class: 'vq-presets', role: 'group', 'aria-label': 'Quick queries' },
      [e('span', { class: 'vq-legend', text: 'Quick' }), ...PRESETS.map((p) => e('button', {
        type: 'button', class: 'vq-preset', 'data-preset': p.id, text: p.name, title: p.help,
        onclick: () => { this.form = applyPreset(this.form, p); this._drawForm(); this._changed(); this.run(); },
      }))]);
    this.savedSelect = e('select', { class: 'vq-saved', 'aria-label': 'Saved queries',
      onchange: () => this._openSaved() });
    const savedRow = e('div', { class: 'vq-saved-row' }, [
      e('span', { class: 'vq-legend', text: 'Saved' }), this.savedSelect,
      e('button', { type: 'button', text: 'Save as…', onclick: () => this._saveAs() }),
      e('button', { type: 'button', text: 'Delete', onclick: () => this._deleteSaved() })]);
    this.fields = e('div', { class: 'vq-fields' });
    this.columnsBox = e('details', { class: 'vq-columns' });
    this.found = e('div', { class: 'vq-found', role: 'status' });
    this.built = e('div', { class: 'vq-built' });
    this.files = e('div', { class: 'vq-files', hidden: true }, [
      e('button', { type: 'button', text: 'Cells .csv', onclick: () => this._file('cells.csv') }),
      e('button', { type: 'button', text: 'Averages .csv', onclick: () => this._file('labels.csv') }),
      e('button', { type: 'button', text: '.xlsx', onclick: () => this._file('xlsx') })]);
    this.measureButton = e('button', { type: 'button', class: 'vq-measure-run', text: 'Measure exactly', hidden: true,
      title: 'Load the cells found that are not measured yet, measure their tips, cable, skeleton, arbor depth and '
        + 'field, and add the columns beside the quick ones', onclick: () => this.run({ measure: true }) });
    this.measureNote = e('span', { class: 'vq-measure-note' });
    this.measureRow = e('div', { class: 'vq-measure', hidden: true }, [this.measureButton, this.measureNote]);
    this.table = e('div', { class: 'vq-table-wrap' });
    this.summary = e('details', { class: 'vq-summary' });
    this.formula = e('p', { class: 'vq-formula' });
    this.root.append(head, this.presetRow, savedRow, this.fields, this.columnsBox, this.status,
      e('div', { class: 'vq-result-head' }, [this.found, this.files]), this.built, this.measureRow, this.table, this.summary,
      this.formula);
    this._drawVolumes();
    this._drawForm();
    this._drawSaved();
    this.api.volumeQueryColumns?.().then((answer) => {
      this.columns = answer.columns || [];
      this.scoreText = [answer.score_text, answer.exact_score_text].filter(Boolean).join(' ');
      this.formula.textContent = this.scoreText;
      if (!this.form.columns) this.form.columns = defaultColumns(this.columns);
      this._drawForm();
    }).catch((error) => { this.status.textContent = `The columns could not be read: ${error.message}`; });
    return [this.root];
  }

  /** The page's volume list changed. */
  refresh() { if (this.root) this._drawVolumes(); }

  summaryText() {
    const n = this.form.sources.length;
    return this.answer ? `${this.answer.matched.toLocaleString('en-US')} found` : n ? `${n} volume${n === 1 ? '' : 's'}` : 'no volume';
  }

  _changed() {
    this._keep();
    this.filled.textContent = this.columns.length
      ? (filledCount(this.form, this.columns) ? `${filledCount(this.form, this.columns)} field(s) set` : 'open query') : '';
    this.onSummary?.(this.summaryText());
  }

  _drawVolumes() {
    const vols = this._vikingVolumes();
    if (!this.form.sources.length && vols.length) this.form.sources = [vols[0].name];
    this.volumeRow.replaceChildren(...vols.map((v) => {
      const box = this._el('input', { type: 'checkbox', value: v.name, 'data-volume': v.name });
      box.checked = this.form.sources.includes(v.name);
      box.addEventListener('change', () => {
        this.form.sources = vols.map((x) => x.name).filter((name) =>
          (name === v.name ? box.checked : this.form.sources.includes(name)));
        this._changed();
      });
      return this._el('label', { class: 'vq-chip' }, [box, ` ${v.display_name}`]);
    }));
    this.typeSelect.value = this.form.types === 'all' ? 'all' : 'cells';
  }

  _drawSaved() {
    const saved = readSaved(this.storage);
    this.savedSelect.replaceChildren(this._el('option', { value: '', text: saved.length ? 'Open a saved query…' : 'None saved' }),
      ...saved.map((q) => this._el('option', { value: q.name, text: q.name })));
  }

  _openSaved() {
    const hit = readSaved(this.storage).find((q) => q.name === this.savedSelect.value);
    if (!hit) return;
    this.form = cleanForm(hit.form);
    this._drawVolumes();
    this._drawForm();
    this._changed();
  }

  _saveAs() {
    const name = globalThis.prompt?.('Save this query as:', this.savedSelect.value || '');
    if (!name) return;
    saveNamed(this.storage, name, this.form);
    this._drawSaved();
    this.savedSelect.value = name.trim();
  }

  _deleteSaved() {
    if (!this.savedSelect.value) return;
    deleteNamed(this.storage, this.savedSelect.value);
    this._drawSaved();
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
        e('label', { class: 'vq-not', title: 'The cells that do not match' }, [not, ' not'])]);
    };
    const plain = (key, title, placeholder, help) => {
      const input = e('input', { type: 'text', class: `vq-${key}`, 'aria-label': title, placeholder, title: help,
        value: this.form[key] ?? '', oninput: () => { this.form[key] = input.value; this._changed(); },
        onkeydown: (ev) => { if (ev.key === 'Enter') this.run(); } });
      return e('div', { class: 'vq-field' }, [e('span', { class: 'vq-name', text: title }), input]);
    };
    const identity = e('fieldset', { class: 'vq-group' }, [e('legend', { text: 'Who' }),
      text('label', 'Label'), text('notes', 'Notes'),
      plain('annotator', 'Annotator', 'a name', 'Anyone who last wrote one of its annotations, or made it'),
      plain('ids', 'IDs', '123, c456', 'Only these Structure IDs, in each volume chosen')]);

    const numeric = this._numericColumns();
    const conditions = e('div', { class: 'vq-conditions' });
    const drawConditions = () => {
      conditions.replaceChildren(...this.form.conditions.map((c, i) => {
        const col = e('select', { 'aria-label': 'Measure', class: 'vq-cond-column',
          onchange: () => { c.column = col.value; c.min = null; c.max = null; drawConditions(); this._changed(); } },
        numeric.map((m) => e('option', { value: m.key, text: `${m.label}${m.unit ? ` (${m.unit})` : ''}` })));
        col.value = c.column;
        const kind = numeric.find((m) => m.key === c.column)?.kind;
        const way = e('select', { 'aria-label': 'How', class: 'vq-cond-way', disabled: kind === 'date',
          onchange: () => { c.way = way.value; this._changed(); } },
        Object.entries(CONDITION_WAYS).map(([w, words]) => e('option', { value: w, text: words })));
        way.value = kind === 'date' ? 'range' : (c.way || 'range');
        const bound = (which) => {
          const input = e('input', { type: kind === 'date' ? 'date' : 'number', step: 'any', class: `vq-cond-${which}`,
            'aria-label': which === 'min' ? 'At least' : 'At most', placeholder: which === 'min' ? 'min' : 'max',
            value: c[which] ?? '', oninput: () => { c[which] = input.value === '' ? null : input.value; this._changed(); },
            onkeydown: (ev) => { if (ev.key === 'Enter') this.run(); } });
          return input;
        };
        return e('div', { class: 'vq-condition', 'data-column': c.column }, [col, way, bound('min'), e('span', { text: 'to' }),
          bound('max'), e('button', { type: 'button', class: 'vq-remove', text: '✕', title: 'Remove this condition',
            onclick: () => { this.form.conditions.splice(i, 1); drawConditions(); this._changed(); } })]);
      }));
    };
    drawConditions();
    const add = e('button', { type: 'button', class: 'vq-add', text: '+ Condition', disabled: !numeric.length,
      title: 'A measure between two values, or two percentiles within its volume',
      onclick: () => { this.form.conditions.push({ column: 'ClosedCurve_pct', way: 'range', min: null, max: null });
        drawConditions(); this._changed(); } });
    const measures = e('fieldset', { class: 'vq-group' }, [e('legend', { text: 'Measures' }), conditions, add]);

    const chips = Object.entries(CHOICES).map(([key, values]) => {
      const label = this.columns.find((c) => c.key === key)?.label ?? key;
      const chosen = new Set(this.form.choices[key] || []);
      return e('div', { class: 'vq-field', 'data-choice': key }, [e('span', { class: 'vq-name', text: label }),
        ...values.map((v) => {
          const box = e('input', { type: 'checkbox', 'data-value': String(v) });
          box.checked = chosen.has(v);
          box.addEventListener('change', () => {
            if (box.checked) chosen.add(v); else chosen.delete(v);
            this.form.choices[key] = values.filter((x) => chosen.has(x));
            this._changed();
          });
          return e('label', { class: 'vq-chip' }, [box, ` ${typeof v === 'boolean' ? (v ? 'yes' : 'no') : v}`]);
        })]);
    });
    const margin = e('input', { type: 'number', min: '0', step: 'any', class: 'vq-margin', 'aria-label': 'Edge margin, µm',
      value: this.form.edge_margin_um, oninput: () => { this.form.edge_margin_um = margin.value; this._changed(); } });
    const where = e('fieldset', { class: 'vq-group' }, [e('legend', { text: 'Where and what' }), ...chips,
      e('div', { class: 'vq-field', title: 'A box this near the volume\'s edge counts as cut off' },
        [e('span', { class: 'vq-name', text: 'Edge margin' }), margin, ' µm'])]);
    this.fields.replaceChildren(identity, measures, where);
    this._drawColumns();
    this._changed();
  }

  _drawColumns() {
    const e = this._el.bind(this);
    const shown = new Set(this.form.columns || defaultColumns(this.columns));
    const groups = [...new Set(this.columns.map((c) => c.group))];
    this.columnsBox.replaceChildren(e('summary', { text: `Columns (${shown.size} of ${this.columns.length})` }),
      ...groups.map((g) => e('fieldset', { class: 'vq-colgroup' }, [e('legend', { text: g }),
        ...this.columns.filter((c) => c.group === g).map((c) => {
          const box = e('input', { type: 'checkbox', 'data-column': c.key });
          box.checked = shown.has(c.key);
          box.addEventListener('change', () => {
            if (box.checked) shown.add(c.key); else shown.delete(c.key);
            this.form.columns = this.columns.map((x) => x.key).filter((k) => shown.has(k));
            this.columnsBox.querySelector('summary').textContent = `Columns (${shown.size} of ${this.columns.length})`;
            this._keep();
            this._drawTable();
          });
          return e('label', { class: 'vq-chip', title: c.help }, [box, ` ${c.label}`]);
        })])));
  }

  /** Run the query the form makes over the volumes chosen; `measure`: Measure exactly first. */
  async run({ measure = false } = {}) {
    if (this.running) this.running.abort();
    if (!this.form.sources.length) { this.status.textContent = 'Choose a volume first.'; return; }
    const control = new AbortController();
    this.running = control;
    this.runButton.disabled = true;
    this.measureButton.disabled = true;
    this.stopButton.hidden = false;
    this.status.textContent = measure ? 'Measuring…' : 'Asking…';
    const body = { sources: [...this.form.sources], query: queryFromForm(this.form, this.columns),
      columns: this.form.columns || undefined, rebuild: !!this.rebuild.checked, ...(measure ? { measure: true } : {}) };
    try {
      const { answer, jobId } = await this.api.volumeQuery(body, {
        signal: control.signal, onStatus: (text) => { this.status.textContent = text || 'Working…'; } });
      if (this.running !== control) return;
      this.answer = answer;
      this.jobId = jobId;
      this.view = { key: null, desc: false };
      this.rebuild.checked = false;
      this.status.textContent = '';
      if (answer?.measure_run?.measured) {
        // The measured columns come into view the first time something is measured.
        this.form.columns = withMeasuredColumns(this.form.columns || defaultColumns(this.columns));
        this._keep();
        this._drawColumns();
      }
      this._drawAnswer();
    } catch (error) {
      if (this.running === control) this.status.textContent = control.signal.aborted ? 'Stopped.' : `The query failed: ${error.message}`;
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
    this.built.textContent = builtText(a);
    this.files.hidden = !a;
    this.measureRow.hidden = !a?.measure;
    this.measureButton.hidden = !a?.measure?.to_measure;
    this.measureNote.textContent = measureText(a);
    this._drawTable();
    this._drawSummary();
  }

  _drawTable() {
    const a = this.answer;
    if (!a) return;
    const e = this._el.bind(this);
    const byKey = Object.fromEntries(this.columns.map((c) => [c.key, c]));
    const keys = (this.form.columns || defaultColumns(this.columns)).filter((k) => a.keys.includes(k));
    const at = Object.fromEntries(a.keys.map((k, i) => [k, i]));
    const rows = this.view.key ? sortRows(a.rows, a.keys, this.view.key, this.view.desc) : a.rows;
    const head = e('tr', {}, [e('th', { text: '' }), ...keys.map((k) => {
      const c = byKey[k] || { label: k };
      const arrow = this.view.key === k ? (this.view.desc ? ' ▾' : ' ▴') : '';
      return e('th', { 'data-key': k, title: `${c.help || ''}${c.unit ? ` (${c.unit})` : ''}. Click to sort`,
        class: ['num', 'int'].includes(c.kind) ? 'num' : '' }, [e('button', { type: 'button', class: 'vq-sort', text: `${c.label}${arrow}`,
        onclick: () => this._sortBy(k) })]);
    })]);
    const body = rows.map((r) => {
      const source = r[at.Source];
      const id = r[at.ID];
      return e('tr', { 'data-source': source, 'data-id': id }, [e('td', {}, [e('button', { type: 'button', class: 'vq-load',
        text: 'Load', title: `Load c${id} of ${r[at.Volume]} into the 3D render`,
        onclick: () => this.load?.(source, id) })]),
      ...keys.map((k) => {
        const c = byKey[k] || {};
        const value = r[at[k]];
        const full = c.kind === 'text' ? String(value ?? '') : '';
        return e('td', { class: ['num', 'int'].includes(c.kind) ? 'num' : '', title: full.length > 40 ? full : null,
          text: full.length > 80 ? `${full.slice(0, 80)}…` : cellText(value, c) });
      })]);
    });
    this.table.replaceChildren(e('table', { class: 'vq-table vq-cells' }, [e('thead', {}, [head]), e('tbody', {}, body)]));
  }

  _sortBy(key) {
    const a = this.answer;
    if (!a) return;
    const desc = this.view.key === key ? !this.view.desc : ['num', 'int', 'date'].includes(
      this.columns.find((c) => c.key === key)?.kind);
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
        e('thead', {}, [e('tr', {}, cols.map((k) => e('th', { text: label(k) })))]),
        e('tbody', {}, rows.map((r) => e('tr', {}, cols.map((k) => e('td', {
          class: typeof r[k] === 'number' ? 'num' : '', text: typeof r[k] === 'number' ? cellText(r[k], { kind: 'num' }) : String(r[k] ?? '') })))))])]));
  }

  async _file(name) {
    if (!this.jobId) return;
    try {
      await this.api.volumeQueryFile(this.jobId, name);
    } catch (error) {
      this.status.textContent = `${error.message}. Run the query again for its files.`;
    }
  }
}
