// Settings → Volume alignment (2.113.0): a site admin places each volume for everyone, with its
// cells and other volumes' on a bare-bones view beside the boxes.  The plan is
// docs/context/volume-alignment-plan-2026-12-16.md (stage 1).  What is saved here is where every
// person starts; only a site admin may place a volume, for everyone or for themselves.
//
// The boxes are a volume's draft: changed, it is drawn at once on the view, and saved for everyone
// only by Save.  The view (alignview.js, a Renderer3D) is made by `makeView`, so this module, like
// settings.js, loads under node.  alignment.js is the pure half.
//
// Stage 2 (2.124.0): a volume's Flatten (Off, Tilt or Warp) is part of its draft and saved with
// its placement: how its IPL is laid flat when a person turns Flatten IPL on, and whether it
// starts on.  The view's Flatten (preview) draws every volume as its draft says.
//
// Stage 3: a volume's grid, one per way of flattening, is part of its draft too: a lattice of
// control points on its two flat sheets (flatgrid.js), each moved up or down by a drag on the view
// or a typed offset, which stretches its cells between the sheets.  Drawn only while the volume is
// flattened the way it was made for; the drawing only (no statistic reads it).

import {
  normalizePlacement, keptPlacement, placementText, readPlacement, LIMITS,
} from './placement.js';
import {
  MAX_CELLS, addCells, alignableVolumes, alignmentSummary, anchoredAt, cleanFlatten, draftChanged, flattenText,
  isInverted, parseIds, quarterTurn, readCells, removeCell, withInvertZ, writeCells,
} from './alignment.js';
import {
  OFFSET_MAX_UM, blankGrid, closedGap, readGrids, resampleGrid, sameGrids, withGrid, withOffset,
} from './flatgrid.js';

/** The lattices the Grid choice offers, n × n control points. */
export const GRID_SIZES = Object.freeze([4, 6, 8, 10, 12, 16, 20]);

/** A grid's size in words: `8 × 8`. */
export function gridText(grid) {
  return grid ? `${grid.nx} × ${grid.ny}` : 'none';
}

/** The four rows of boxes: which part of a placement each is, its label, unit and step. */
export const BOX_ROWS = Object.freeze([
  { part: 't', label: 'Move', unit: 'µm', step: '1',
    help: 'Moves the volume along the shared X, Y and Z, in µm, after it is turned and scaled' },
  { part: 'r', label: 'Turn', unit: '°', step: '1',
    help: 'Turns the volume about the anchor: about X, then Y, then Z (fixed axes), in degrees' },
  { part: 's', label: 'Scale', unit: '×', step: '0.01',
    help: 'Scales the volume about the anchor along its own X, Y and Z; a negative value mirrors that axis' },
  { part: 'anchor', label: 'Anchor', unit: 'µm', step: '1',
    help: 'The point, in the volume’s own µm, that turning and scaling keep still' },
]);

export const ALIGN_HELP = 'Where each volume is drawn for everyone, in the frame the volumes share: moved, '
  + 'turned and scaled about an anchor (nine degrees of freedom), and how its IPL is laid flat. Display only: '
  + 'no surface is built again, and every measurement stays in the volume’s own µm. Only a site admin may '
  + 'place a volume.';

/** Flatten's choices: the value kept (null for Off), its words and its help. */
export const FLATTEN_CHOICES = Object.freeze([
  ['', 'Off', 'Flatten IPL starts off for this volume, and warps when a person turns it on (as before 2.124.0)'],
  ['tilt', 'Tilt', 'Flatten IPL starts on: the whole volume turned, rigid, so the plane fitted through its INL and '
    + 'GCL markers is level, the INL’s plane at Z = 0. Cells keep their shape'],
  ['warp', 'Warp', 'Flatten IPL starts on: each point’s Z its IPL depth times the volume’s median IPL thickness, '
    + 'so both boundaries are flat and the INL is at Z = 0; cells stretch'],
]);

const AXES = ['X', 'Y', 'Z'];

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

export class AlignmentPanel {
  /**
   * `api`: api.js's.  `volumes()`: the page's volume list (`/api/volumes`).  `makeView(container,
   * { onChange })`: the bare-bones view (alignview.js), or null where there is none.
   * `onSaved(source)`: a placement was saved for everyone; the page reads the list again and draws
   * the volume where it now is.  `storage`: where the view's cells are kept (localStorage).
   */
  constructor({
    api, volumes = () => [], makeView = null, onSaved = null, onChange = null, storage = null, doc = document,
  }) {
    this.api = api;
    this.volumes = volumes;
    this.makeView = makeView;
    this.onSaved = onSaved;
    // `() => ...`: the drafts or the cells changed, so the folded section's line may have.
    this.onChange = onChange;
    this.storage = storage;
    this.doc = doc;
    this.drafts = new Map();   // source -> placement (normalized) or null: the boxes' value
    this.flattens = new Map(); // source -> 'tilt' | 'warp' | null: the Flatten choice's draft
    this.gridDrafts = new Map(); // source -> its flatten_grid draft ({ tilt?, warp? }, flatgrid.js)
    this.frames = new Map();   // `${source}:${way}` -> where its IPL lies laid flat (api.flattenFrame)
    this.point = null;         // { source, i, j, layer }: the grid point chosen on the view
    this.source = null;        // the volume the boxes show
    this.view = null;
    this.cells = readCells(storage);
    this.states = [];
    this.saving = false;
  }

  /** The folded section's line (alignment.js alignmentSummary). */
  summary() {
    return alignmentSummary(this.volumes(),
      new Set([...this.drafts.keys(), ...this.flattens.keys(), ...this.gridDrafts.keys()]).size, this.cells.length);
  }

  // -- what is saved ---------------------------------------------------------------------------

  _list() {
    return alignableVolumes(this.volumes());
  }

  _name(source) {
    return this._list().find((v) => v.name === source)?.display_name || source;
  }

  /** What everyone sees `source` with now (normalized), or null for its own frame. */
  saved(source) {
    const raw = this._list().find((v) => v.name === source)?.placement;
    return raw ? normalizePlacement(raw) : null;
  }

  /** The boxes' value for `source`: its draft, else what is saved. */
  draft(source) {
    return this.drafts.has(source) ? this.drafts.get(source) : this.saved(source);
  }

  /** How everyone's Flatten IPL lays `source` flat now: `'tilt'`, `'warp'` or null (Off). */
  savedFlatten(source) {
    return cleanFlatten(this._list().find((v) => v.name === source)?.flatten);
  }

  /** The Flatten choice for `source`: its draft, else what is saved. */
  flattenDraft(source) {
    return this.flattens.has(source) ? this.flattens.get(source) : this.savedFlatten(source);
  }

  _volume(source) {
    return this._list().find((v) => v.name === source) || null;
  }

  /** `source`'s Flatten in words, with the angle a tilt turns it. */
  _flattenWords(source, way) {
    return flattenText(way, this._volume(source)?.ipl_tilt_deg);
  }

  /** `source`'s grids as everyone's view draws them: `{ tilt?, warp? }` (flatgrid.js). */
  savedGrids(source) {
    return readGrids(this._volume(source)?.flatten_grid);
  }

  /** `source`'s grids in the draft, else as saved. */
  gridsDraft(source) {
    return this.gridDrafts.has(source) ? readGrids(this.gridDrafts.get(source)) : this.savedGrids(source);
  }

  /** The draft grid of `source` for `way` (its Flatten draft's by default), or null. */
  gridDraft(source, way = this.flattenDraft(source)) {
    return way ? this.gridsDraft(source)[way] ?? null : null;
  }

  /** Whether `source` has a draft of any kind. */
  _changed(source) {
    if (!source) return false;
    return draftChanged(this.saved(source), this.draft(source))
      || (this.draft(source)?.note || '') !== (this.saved(source)?.note || '')
      || this.flattenDraft(source) !== this.savedFlatten(source)
      || !sameGrids(this.gridsDraft(source), this.savedGrids(source));
  }

  // -- the elements ----------------------------------------------------------------------------

  /** The section's contents, built once. */
  build() {
    const d = this.doc;
    this.picker = el(d, 'select', { id: 'align-volume', 'aria-label': 'Volume to place',
      onchange: (e) => this.choose(e.target.value) });
    this.savedLine = el(d, 'p', { class: 'settings-text align-saved' });
    this.boxes = {};
    const head = el(d, 'tr', {}, [el(d, 'th'), ...AXES.map((a) => el(d, 'th', { text: a }))]);
    const rows = BOX_ROWS.map((row) => el(d, 'tr', { title: row.help }, [
      el(d, 'th', { scope: 'row', text: `${row.label} ${row.unit}` }),
      ...AXES.map((axis, i) => {
        const input = el(d, 'input', { type: 'number', step: row.step, 'data-part': row.part, 'data-axis': i,
          'aria-label': `${row.label} ${axis} (${row.unit})`, class: 'align-box',
          onchange: () => this._typed() });
        this.boxes[`${row.part}${i}`] = input;
        return el(d, 'td', {}, input);
      }),
    ]));
    const turns = AXES.flatMap((axis, i) => [-1, 1].map((sign) => el(d, 'button', {
      type: 'button', class: 'align-turn', 'data-axis': i, 'data-sign': sign,
      text: `${axis} ${sign < 0 ? '−' : '+'}90°`,
      title: `Turn the volume a quarter turn about ${axis}, ${sign < 0 ? 'clockwise' : 'counterclockwise'} `
        + `looking down ${axis} toward the anchor`,
      onclick: () => this._apply(quarterTurn(this.draft(this.source), i, sign)),
    })));
    this.invert = el(d, 'input', { type: 'checkbox', id: 'align-invert-z',
      onchange: (e) => this._apply(withInvertZ(this.draft(this.source), e.target.checked)) });
    this.middle = el(d, 'button', { type: 'button', text: 'Anchor at its cells’ middle',
      title: 'Turn and scale the volume about the middle of its cells on the view: the anchor becomes that '
        + 'point (in its own µm), and Move is set so the volume does not jump',
      onclick: () => this._anchorAtMiddle() });
    this.flatten = el(d, 'select', { id: 'align-flatten', 'aria-label': 'How the volume’s IPL is laid flat',
      onchange: (e) => this._setFlatten(e.target.value || null) },
    FLATTEN_CHOICES.map(([value, label, help]) => el(d, 'option', { value, text: label, title: help })));
    this.flattenNote = el(d, 'span', { class: 'settings-text muted align-flatten-note', id: 'align-flatten-note' });
    this.gridSize = el(d, 'select', { id: 'align-grid-size', 'aria-label': 'The grid on the flattened IPL',
      onchange: (e) => this._resize(e.target.value) });
    this.gridPoint = el(d, 'span', { class: 'settings-text', id: 'align-grid-point' });
    const offsetBox = (layer, label) => el(d, 'input', { type: 'number', step: '0.1', min: -OFFSET_MAX_UM,
      max: OFFSET_MAX_UM, id: `align-grid-${layer}`, class: 'align-box', 'aria-label': `${label} offset (µm)`,
      title: `How far the chosen point moves the ${label} sheet along the flattened Z, in µm (+ up)`,
      onchange: (e) => this._typedOffset(layer, e.target.value) });
    this.gridInl = offsetBox('inl', 'INL');
    this.gridGcl = offsetBox('gcl', 'GCL');
    this.gridNote = el(d, 'p', { class: 'settings-text muted', id: 'align-grid-note' });
    this.note = el(d, 'input', { type: 'text', id: 'align-note', maxlength: LIMITS.note,
      placeholder: 'Why, for the history (kept with the placement)', class: 'align-note',
      onchange: () => this._typed() });
    this.problem = el(d, 'p', { class: 'settings-text align-problem', role: 'alert', hidden: true });
    this.saveButton = el(d, 'button', { type: 'button', id: 'align-save', text: 'Save for everyone',
      title: 'Keep this placement on the server: everyone who opens the volume starts with it, at once',
      onclick: () => this.save() });
    this.revertButton = el(d, 'button', { type: 'button', id: 'align-revert', text: 'Revert',
      title: 'Put the boxes and Flatten back to what everyone sees now', onclick: () => this.revert() });
    this.ownButton = el(d, 'button', { type: 'button', id: 'align-own', text: 'Its own frame',
      title: 'Empty the boxes: the volume drawn where Viking (or its source) puts it. Save makes that everyone’s',
      onclick: () => this._apply(null) });
    this.status = el(d, 'p', { class: 'settings-text muted', role: 'status', id: 'align-status' });
    this.tableBody = el(d, 'tbody');
    const table = el(d, 'table', { class: 'settings-table align-table' }, [
      el(d, 'thead', {}, el(d, 'tr', {}, ['Volume', 'For everyone', 'Draft'].map((t) => el(d, 'th', { text: t })))),
      this.tableBody,
    ]);

    // The view: cells from any volume, added by volume and ID.
    this.cellVolume = el(d, 'select', { id: 'align-cell-volume', 'aria-label': 'Volume of the cells to add' });
    this.cellIds = el(d, 'input', { type: 'text', id: 'align-cell-ids', placeholder: 'IDs, e.g. 943, 410',
      'aria-label': 'Structure IDs to add', class: 'align-ids',
      onkeydown: (e) => { if (e.key === 'Enter') this.addTyped(); } });
    this.addButton = el(d, 'button', { type: 'button', id: 'align-add', text: 'Add',
      title: `Add these cells of that volume to the view (at most ${MAX_CELLS} cells)`, onclick: () => this.addTyped() });
    this.chips = el(d, 'div', { class: 'align-cells', id: 'align-cells' });
    this.axes = el(d, 'input', { type: 'checkbox', id: 'align-axes', checked: true,
      onchange: (e) => this.view?.setAxes(e.target.checked) });
    this.sheets = el(d, 'input', { type: 'checkbox', id: 'align-sheets',
      onchange: (e) => this.view?.setSheets(e.target.checked) });
    this.preview = el(d, 'input', { type: 'checkbox', id: 'align-flat-preview',
      onchange: (e) => this.view?.setPreview(e.target.checked) });
    this.handles = el(d, 'input', { type: 'checkbox', id: 'align-grid-handles', checked: true,
      onchange: (e) => this.view?.setHandles?.(e.target.checked) });
    this.canvas = el(d, 'div', { class: 'align-canvas', id: 'align-canvas' });
    this.viewNote = el(d, 'p', { class: 'settings-text muted', id: 'align-view-note' });

    const edit = el(d, 'div', { class: 'align-edit' }, [
      el(d, 'div', { class: 'row' }, [el(d, 'label', { for: 'align-volume', text: 'Volume' }), this.picker]),
      this.savedLine,
      el(d, 'table', { class: 'align-boxes' }, [el(d, 'thead', {}, head), el(d, 'tbody', {}, rows)]),
      el(d, 'div', { class: 'row align-turns' }, [el(d, 'span', { class: 'settings-text', text: 'Quarter turn' }), ...turns]),
      el(d, 'div', { class: 'row' }, [
        el(d, 'label', { class: 'check', title: 'Mirror the volume along its own Z: the sign of Scale Z' },
          [this.invert, ' Invert Z']),
        this.middle,
      ]),
      el(d, 'div', { class: 'row', title: 'How the volume’s IPL is laid flat when a person turns Flatten IPL on '
        + '(Display), and whether it starts on. Flatten (preview) on the view draws it so' }, [
        el(d, 'label', { for: 'align-flatten', text: 'Flatten IPL' }), this.flatten, this.flattenNote,
      ]),
      el(d, 'div', { class: 'row', title: 'Control points on the flattened IPL’s two sheets: each moves its sheet up '
        + 'or down there, stretching the cells between them. The drawing only: IPL depth and every statistic stay '
        + 'on the markers' }, [
        el(d, 'label', { for: 'align-grid-size', text: 'Grid' }), this.gridSize, this.gridPoint,
        el(d, 'label', { for: 'align-grid-inl', text: 'INL µm' }), this.gridInl,
        el(d, 'label', { for: 'align-grid-gcl', text: 'GCL µm' }), this.gridGcl,
      ]),
      this.gridNote,
      el(d, 'div', { class: 'row' }, [this.note]),
      this.problem,
      el(d, 'div', { class: 'row settings-actions' }, [this.saveButton, this.revertButton, this.ownButton]),
      this.status,
      el(d, 'div', { class: 'settings-scroll' }, table),
    ]);
    const view = el(d, 'div', { class: 'align-view' }, [
      el(d, 'div', { class: 'row' }, [this.cellVolume, this.cellIds, this.addButton]),
      this.chips,
      el(d, 'div', { class: 'row' }, [
        el(d, 'button', { type: 'button', text: 'Reset view', onclick: () => this.view?.resetView() }),
        el(d, 'label', { class: 'check' }, [this.axes, ' Axes']),
        el(d, 'label', { class: 'check', title: 'Each volume’s INL and GCL boundary sheets, in its color (the INL '
          + 'the stronger), drawn as its cells are' }, [this.sheets, ' IPL sheets']),
        el(d, 'label', { class: 'check', title: 'Draw each volume laid flat as its Flatten says, the draft included '
          + '(Off: as it is); the server lays it flat, nothing is built again' }, [this.preview, ' Flatten (preview)']),
        el(d, 'label', { class: 'check', title: 'The grid’s control points on the volume in the boxes, while Flatten '
          + '(preview) lays it flat: the INL’s orange, the GCL’s blue. Click one to choose it; drag it up or down' },
        [this.handles, ' Grid handles']),
      ]),
      this.canvas,
      this.viewNote,
    ]);
    this.root = el(d, 'div', { class: 'align-layout' }, [edit, view]);
    return [
      el(d, 'p', { class: 'settings-text', text: `${ALIGN_HELP} A draft is drawn on the view at once and `
        + 'reaches everyone only by Save; every save is listed in Volumes, with your name.' }),
      this.root,
    ];
  }

  // -- the volumes -----------------------------------------------------------------------------

  /** The volume list changed (read again, or saved): the picker, the table and the view follow. */
  refresh() {
    if (!this.picker) return;
    const list = this._list();
    const option = (v) => el(this.doc, 'option', { value: v.name, text: v.display_name || v.name });
    const chosen = this.source && list.some((v) => v.name === this.source) ? this.source : list[0]?.name ?? null;
    this.picker.replaceChildren(...list.map(option));
    const adding = this.cellVolume.value;
    this.cellVolume.replaceChildren(...list.map(option));
    if (adding && list.some((v) => v.name === adding)) this.cellVolume.value = adding;
    else if (chosen) this.cellVolume.value = chosen;
    // A draft that now matches what is saved is no draft.
    for (const [source, draft] of [...this.drafts]) {
      if (!draftChanged(this.saved(source), draft)) this.drafts.delete(source);
    }
    for (const [source, way] of [...this.flattens]) {
      if (way === this.savedFlatten(source)) this.flattens.delete(source);
    }
    for (const [source, grids] of [...this.gridDrafts]) {
      if (sameGrids(grids, this.savedGrids(source))) this.gridDrafts.delete(source);
    }
    for (const v of list) {
      this.view?.setPlacement(v.name, this.draft(v.name));
      this.view?.setFlatten?.(v.name, this.flattenDraft(v.name));
      this._pushGrid(v.name);
    }
    if (chosen) this.choose(chosen);
    else this._draw();
  }

  /** Show `source` in the boxes, its grid's handles on the view. */
  choose(source) {
    this.source = source;
    if (this.picker && this.picker.value !== source) this.picker.value = source;
    if (this.point && this.point.source !== source) this.point = null;
    this.view?.setEditing?.(source);
    this.view?.choose?.(this.point);
    this._draw();
  }

  _draw() {
    const p = this.source ? this.draft(this.source) : null;
    const shown = p ?? normalizePlacement({});
    for (const row of BOX_ROWS) {
      shown[row.part].forEach((v, i) => { this.boxes[`${row.part}${i}`].value = String(v); });
    }
    for (const input of Object.values(this.boxes)) input.disabled = !this.source;
    this.invert.checked = isInverted(p);
    this.note.value = p?.note || '';
    const saved = this.source ? this.saved(this.source) : null;
    const moved = this.source ? draftChanged(saved, p) : false;
    const way = this.source ? this.flattenDraft(this.source) : null;
    const savedWay = this.source ? this.savedFlatten(this.source) : null;
    const changed = this._changed(this.source);
    this.savedLine.textContent = this.source
      ? `For everyone now: ${saved ? placementText(saved) : 'its own frame'}; Flatten IPL `
        + `${this._flattenWords(this.source, savedWay)}`
        + (moved ? `. Draft, not saved: ${p ? placementText(p) : 'its own frame'}` : '')
        + (way !== savedWay ? `. Flatten draft, not saved: ${this._flattenWords(this.source, way)}` : '')
      : 'No volume to place.';
    if (this.source && !sameGrids(this.gridsDraft(this.source), this.savedGrids(this.source))) {
      this.savedLine.textContent += `. Grid draft, not saved: ${gridText(this.gridDraft(this.source))}`;
    }
    this._drawFlatten(way);
    this._drawGrid();
    this.saveButton.disabled = !this.source || !changed || this.saving;
    this.revertButton.disabled = !changed;
    this.ownButton.disabled = !this.source || !p;
    this.middle.disabled = !this.source || !this.view?.middleOf(this.source);
    this.problem.hidden = true;
    this._drawTable();
    this._drawChips();
    this.onChange?.();
  }

  /** The Flatten choice as `way` sets it: greyed, with the reason, where the volume has no markers. */
  _drawFlatten(way) {
    const volume = this.source ? this._volume(this.source) : null;
    const marked = !!volume?.has_boundary;
    this.flatten.value = way || '';
    this.flatten.disabled = !this.source || !marked || this.saving;
    const tilt = Number.isFinite(volume?.ipl_tilt_deg) ? volume.ipl_tilt_deg : null;
    for (const option of this.flatten.options || []) {
      if (option.value === 'tilt') option.textContent = flattenText('tilt', tilt);
    }
    this.flattenNote.textContent = !volume ? '' : !marked ? 'No IPL boundary markers: nothing to lay flat'
      : tilt != null ? `Its IPL is tilted ${tilt.toFixed(2)}°` : '';
    this.flatten.title = !marked && volume ? `${volume.display_name || volume.name} has no IPL boundary markers` : '';
  }

  _drawTable() {
    const d = this.doc;
    this.tableBody.replaceChildren(...this._list().map((v) => {
      const saved = this.saved(v.name);
      const draft = this.draft(v.name);
      const changed = this._changed(v.name);
      const way = this.flattenDraft(v.name);
      const savedWay = this.savedFlatten(v.name);
      const flat = (w, grids) => (v.has_boundary ? ` · Flatten ${this._flattenWords(v.name, w)}`
        + (w && grids[w] ? ` · grid ${gridText(grids[w])}` : '') : '');
      const color = this.view?.colorOf(v.name);
      const row = el(d, 'tr', {
        class: [v.name === this.source ? 'selected' : '', changed ? 'settings-changed' : ''].filter(Boolean).join(' ') || null,
        'data-source': v.name, title: `Place ${v.display_name || v.name} in the boxes`,
        onclick: () => this.choose(v.name),
      }, [
        el(d, 'td', {}, [color ? el(d, 'span', { class: 'align-swatch', style: `background:${color}` }) : null,
          v.display_name || v.name]),
        el(d, 'td', { text: `${saved ? placementText(saved) : 'its own frame'}${flat(savedWay, this.savedGrids(v.name))}` }),
        el(d, 'td', { text: changed ? `${draft ? placementText(draft) : 'its own frame'}${flat(way, this.gridsDraft(v.name))}`
          : '—' }),
      ]);
      return row;
    }));
  }

  /** The boxes were typed in: the draft, if they make a placement. */
  _typed() {
    if (!this.source) return;
    const raw = {};
    for (const row of BOX_ROWS) raw[row.part] = [0, 1, 2].map((i) => Number(this.boxes[`${row.part}${i}`].value));
    raw.note = this.note.value;
    const { placement, problems } = readPlacement(raw);
    if (problems.length || !placement) {
      this.problem.textContent = `Not drawn: ${problems.join('; ')}.`;
      this.problem.hidden = false;
      return;
    }
    this._apply(placement);
  }

  /** `placement` becomes the chosen volume's draft, drawn on the view at once. */
  _apply(placement) {
    if (!this.source) return;
    const p = placement ? normalizePlacement(placement) : null;
    if (draftChanged(this.saved(this.source), p) || (p?.note || '') !== (this.saved(this.source)?.note || '')) {
      this.drafts.set(this.source, p);
    } else {
      this.drafts.delete(this.source);
    }
    this.view?.setPlacement(this.source, p);
    this._draw();
  }

  /** `way` becomes the chosen volume's Flatten draft, drawn by the view's preview at once. */
  _setFlatten(way) {
    if (!this.source) return;
    const clean = cleanFlatten(way);
    if (clean === this.savedFlatten(this.source)) this.flattens.delete(this.source);
    else this.flattens.set(this.source, clean);
    this.view?.setFlatten?.(this.source, clean);
    // Each way has its own grid: the one for the new way is drawn.
    this.point = null;
    this.view?.choose?.(null);
    this._pushGrid(this.source);
    this._draw();
  }

  /** The chosen volume's boxes and Flatten put back to what everyone sees now. */
  revert() {
    if (!this.source) return;
    this.flattens.delete(this.source);
    this.gridDrafts.delete(this.source);
    this.view?.setFlatten?.(this.source, this.savedFlatten(this.source));
    this._pushGrid(this.source);
    this._apply(this.saved(this.source));
  }

  /** The anchor moved to the middle of the volume's cells, Move set so nothing jumps. */
  _anchorAtMiddle() {
    const middle = this.view?.middleOf(this.source);
    if (!middle) return;
    this._apply(anchoredAt(this.draft(this.source), middle));
  }

  /** Save the chosen volume's draft for everyone. */
  async save() {
    const source = this.source;
    if (!source || this.saving) return;
    const draft = this.draft(source);
    const name = this._name(source);
    const changes = { placement: keptPlacement(draft) ?? null };
    // A volume without markers takes no Flatten; null for one that has them is Off.
    if (this._volume(source)?.has_boundary) changes.flatten = this.flattenDraft(source);
    // Its grids, only when the draft changed them (null when none is left).
    if (this._volume(source)?.has_boundary && !sameGrids(this.gridsDraft(source), this.savedGrids(source))) {
      const grids = this.gridsDraft(source);
      changes.flatten_grid = Object.keys(grids).length ? grids : null;
    }
    this.saving = true;
    this.saveButton.disabled = true;
    this.status.textContent = `Saving ${name}…`;
    try {
      const answer = await this.api.changeVolumeSettings(source, changes);
      this.drafts.delete(source);
      this.flattens.delete(source);
      this.gridDrafts.delete(source);
      await this.onSaved?.(source, answer);
      const now = answer?.values?.placement;
      const way = cleanFlatten(answer?.values?.flatten);
      const grid = way ? readGrids(answer?.values?.flatten_grid)[way] : null;
      this.status.textContent = (answer?.changes || []).length
        ? `${name} is placed for everyone: ${now ? placementText(normalizePlacement(now)) : 'its own frame'}; `
          + `Flatten IPL ${this._flattenWords(source, way)}${grid ? `, grid ${gridText(grid)}` : ''}.`
        : `${name}: nothing changed.`;
    } catch (error) {
      this.status.textContent = `Not saved: ${error?.detail || error?.message || error}`;
    } finally {
      this.saving = false;
      this.refresh();
    }
  }

  // -- the view --------------------------------------------------------------------------------

  /** The section was opened or folded: the view is made the first time, and draws only while open. */
  opened(open) {
    if (open && !this.view && this.makeView) {
      this.view = this.makeView(this.canvas, {
        onChange: (states) => { this.states = states; this._draw(); },
        hasBoundary: (source) => !!this._volume(source)?.has_boundary,
        onPick: (point) => { this.point = point; this._drawGrid(); },
        onGridDrag: (source, grid, done) => this._setGrid(source, grid, { drawn: true, quiet: !done }),
      });
      for (const v of this._list()) {
        this.view?.setPlacement(v.name, this.draft(v.name));
        this.view?.setFlatten?.(v.name, this.flattenDraft(v.name));
        this._pushGrid(v.name);
      }
      this.view?.setEditing?.(this.source);
      this.view?.open();
      this.view?.show(this.cells);
    }
    this.view?.setPaused(!open);
    if (this.viewNote) {
      this.viewNote.textContent = this.view || !open ? `Surfaces at the Fast render speed, one color per volume; `
        + 'the cells are kept in this browser.' : 'This browser cannot draw the view.';
    }
  }

  /** Add the typed IDs of the volume beside them. */
  addTyped() {
    const source = this.cellVolume.value;
    const { ids, bad } = parseIds(this.cellIds.value);
    if (!source || !ids.length) {
      this.status.textContent = bad.length ? `Not IDs: ${bad.join(', ')}` : 'Type one or more Structure IDs.';
      return;
    }
    const { cells, added, already, full } = addCells(this.cells, source, ids);
    this.cells = cells;
    writeCells(this.storage, cells);
    const name = this._name(source);
    const said = [added.length ? `added ${added.map((i) => `c${i}`).join(', ')} of ${name}` : '',
      already.length ? `${already.map((i) => `c${i}`).join(', ')} already in view` : '',
      full.length ? `${full.map((i) => `c${i}`).join(', ')} left out: the view holds ${MAX_CELLS} cells` : '',
      bad.length ? `not IDs: ${bad.join(', ')}` : ''].filter(Boolean);
    this.status.textContent = `${said.join('; ')}.`.replace(/^./, (c) => c.toUpperCase());
    this.cellIds.value = '';
    this.view?.show(this.cells);
    this._drawChips();
  }

  remove(source, id) {
    this.cells = removeCell(this.cells, source, id);
    writeCells(this.storage, this.cells);
    this.view?.show(this.cells);
    this._draw();
  }

  _drawChips() {
    const d = this.doc;
    if (!this.chips) return;
    this.chips.replaceChildren(...this.cells.map((c) => {
      const state = this.states.find((s) => s.source === c.source && s.id === c.id);
      const color = this.view?.colorOf(c.source);
      return el(d, 'span', { class: `align-cell ${state?.state || ''}`.trim(), 'data-source': c.source, 'data-id': c.id,
        title: `${this._name(c.source)} c${c.id}${state?.message ? `: ${state.message}` : ''}` }, [
        color ? el(d, 'span', { class: 'align-swatch', style: `background:${color}` }) : null,
        `c${c.id}`,
        state?.state === 'loading' ? ' …' : state?.state === 'failed' ? ' ⚠' : '',
        el(d, 'button', { type: 'button', class: 'align-remove', text: '✕', 'aria-label': `Remove c${c.id}`,
          onclick: () => this.remove(c.source, c.id) }),
      ]);
    }));
  }

  // -- the grid (stage 3) ----------------------------------------------------------------------

  /** Where `source`'s IPL lies laid flat `way` (its markers' X/Y and the flat sheets' Z), asked once. */
  async _frameOf(source, way) {
    const key = `${source}:${way}`;
    if (!this.frames.has(key)) {
      this.frames.set(key, this.api.flattenFrame(source, way).then((frame) => {
        this.frames.set(key, frame);
        return frame;
      }, (error) => {
        this.frames.delete(key);
        this.status.textContent = `${this._name(source)}: ${error?.detail || error?.message || error}`;
        return null;
      }));
    }
    return this.frames.get(key);
  }

  /** The flat GCL sheet's Z for `source` laid flat `way`, once its frame is known, else null. */
  _gclZ(source, way) {
    const frame = this.frames.get(`${source}:${way}`);
    return frame && !(frame instanceof Promise) && Number.isFinite(frame.gcl_z_um) ? frame.gcl_z_um : null;
  }

  /** `source`'s draft grid for its draft way handed to the view, with its sheets' Z once known. */
  _pushGrid(source) {
    if (!this.view?.setGrid) return;
    const way = this.flattenDraft(source);
    const grid = way && this._volume(source)?.has_boundary ? this.gridDraft(source, way) : null;
    if (!grid) {
      this.view.setGrid(source, null);
      return;
    }
    const gclZ = this._gclZ(source, way);
    this.view.setGrid(source, grid, gclZ);
    if (gclZ == null) {
      this._frameOf(source, way).then((frame) => {
        if (frame && this.flattenDraft(source) === way) this.view?.setGrid(source, this.gridDraft(source, way), frame.gcl_z_um);
      });
    }
  }

  /**
   * `grid` becomes `source`'s draft grid for its draft way (null takes it away).  `drawn`: the view
   * already shows it (a drag); `quiet`: a drag under way, so only the grid's row is drawn again.
   */
  _setGrid(source, grid, { drawn = false, quiet = false } = {}) {
    const way = this.flattenDraft(source);
    if (!source || !way) return;
    const grids = withGrid(this.gridsDraft(source), way, grid);
    if (sameGrids(grids, this.savedGrids(source))) this.gridDrafts.delete(source);
    else this.gridDrafts.set(source, grids ?? {});
    if (!grid) this.point = null;
    if (!drawn) this._pushGrid(source);
    if (quiet) this._drawGrid();
    else this._draw();
  }

  /** The Grid choice: `"8x8"` makes (or reshapes) the chosen volume's grid, '' takes it away. */
  async _resize(value) {
    const source = this.source;
    const way = source ? this.flattenDraft(source) : null;
    if (!source || !way) return;
    if (!value) {
      this._setGrid(source, null);
      return;
    }
    const [nx, ny] = value.split('x').map(Number);
    const current = this.gridDraft(source, way);
    let grid = current ? resampleGrid(current, nx, ny) : null;
    if (!current) {
      const frame = await this._frameOf(source, way);
      if (!frame || this.source !== source || this.flattenDraft(source) !== way) return;
      grid = blankGrid(nx, ny, frame.x_um, frame.y_um);
    }
    if (!grid) return;
    // A grid is seen on the flattened view, its handles on it.
    if (this.preview && !this.preview.checked) {
      this.preview.checked = true;
      this.view?.setPreview(true);
    }
    this._setGrid(source, grid);
  }

  /** An offset typed for the chosen point's INL or GCL (`layer`), held short of closing the gap. */
  async _typedOffset(layer, text) {
    const source = this.source;
    const way = source ? this.flattenDraft(source) : null;
    const point = this.point;
    const grid = way ? this.gridDraft(source, way) : null;
    if (!grid || !point || point.source !== source) return;
    const value = Number(text);
    if (text === '' || !Number.isFinite(value)) {
      this._drawGrid();
      return;
    }
    const next = withOffset(grid, point.i, point.j, layer, value);
    const frame = await this._frameOf(source, way);
    const closed = frame ? closedGap(next, frame.gcl_z_um) : null;
    if (closed) {
      this.problem.textContent = `Not drawn: at point ${closed.i + 1}, ${closed.j + 1} the sheets would be `
        + `${Math.round(closed.fraction * 100)}% as far apart as flat; keep them at least 10% apart, on the side they are.`;
      this.problem.hidden = false;
      this._drawGrid();
      return;
    }
    this._setGrid(source, next);
  }

  /** The Grid row as the chosen volume's draft grid and the chosen point say. */
  _drawGrid() {
    if (!this.gridSize) return;
    const d = this.doc;
    const source = this.source;
    const volume = source ? this._volume(source) : null;
    const way = source ? this.flattenDraft(source) : null;
    const grid = way && volume?.has_boundary ? this.gridDraft(source, way) : null;
    const usable = !!volume?.has_boundary && !!way && !this.saving;
    const sizes = GRID_SIZES.map((n) => [`${n}x${n}`, `${n} × ${n}`]);
    const current = grid ? `${grid.nx}x${grid.ny}` : '';
    if (grid && !sizes.some(([v]) => v === current)) sizes.push([current, gridText(grid)]);
    this.gridSize.replaceChildren(el(d, 'option', { value: '', text: 'None' }),
      ...sizes.map(([value, text]) => el(d, 'option', { value, text })));
    this.gridSize.value = current;
    this.gridSize.disabled = !usable;
    const point = grid && this.point?.source === source && this.point.i < grid.nx && this.point.j < grid.ny
      ? this.point : null;
    this.gridPoint.textContent = point ? `Point ${point.i + 1}, ${point.j + 1}` : grid ? 'No point chosen' : '';
    this.gridInl.value = point ? String(grid.inl_um[point.j][point.i]) : '';
    this.gridGcl.value = point ? String(grid.gcl_um[point.j][point.i]) : '';
    this.gridInl.disabled = !point || !usable;
    this.gridGcl.disabled = !point || !usable;
    this.gridNote.textContent = !volume ? ''
      : !volume.has_boundary ? 'No IPL boundary markers: no sheets to put a grid on.'
        : !way ? 'Set Flatten IPL to Tilt or Warp to put a grid on its sheets.'
          : grid ? `A grid for ${way}: click a handle on the view (Flatten (preview) on) to choose a point, and drag it `
            + 'up or down along the volume’s Z, or type its offsets. The INL’s handles are orange, the GCL’s blue.'
            : 'A grid of control points on its two flat sheets moves the cells up or down where the markers lay '
              + 'them wrong. Choose a size to make one.';
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
  }
}
