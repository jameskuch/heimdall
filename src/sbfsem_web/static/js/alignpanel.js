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
//
// Save for me only (2.188.0): a site admin keeps a volume's draft on the server under their own
// sign-in, and from then on their own 3D render, on every device, draws the volume with it,
// exports included (the server answers them with it).  Everyone else keeps everyone's.  Publish
// for everyone (Save for Volume …) makes it everyone's and drops theirs; Back to everyone's drops it.

import {
  normalizePlacement, keptPlacement, placementText, readPlacement, LIMITS,
} from './placement.js';
import {
  CELLS_KEY, DEFAULT_CELLS, MAX_CELLS, addCells, alignableVolumes, alignmentSummary, anchoredAt, cleanFlatten, defaultCellNote,
  defaultCells, defaultIdsText, draftChanged, flattenText, isInverted, parseIds, quarterTurn, readCells, readView,
  removeCell, volumeColorOf, withInvertZ, writeCells, writeView, PRIVATE_TAG, isPrivate, publishedOf,
} from './alignment.js';
import {
  OFFSET_MAX_UM, blankGrid, closedGap, readGrids, resampleGrid, sameGrids, withGrid, withOffset,
} from './flatgrid.js';
import { helpOn, helpSign } from './helphover.js';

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

/** The section's title hover in Settings: what it is, what Save does, how the view draws. */
export const ALIGN_INTRO = `${ALIGN_HELP}\n\nA draft is drawn on the view at once and `
  + 'reaches everyone only by Save; every save is listed in Volumes, with your name. Save for me only keeps it '
  + 'for your own 3D render alone, on every device you sign in on, until you publish it or go back to everyone’s.\n\n'
  + 'The view draws surfaces at the Fast render speed, one color per volume; the cells are kept in this browser.';

/** The full-screen button's words and help, in and out (2.155.0). */
export const FULL_SCREEN = Object.freeze({
  enter: '⛶ Full screen',
  exit: '✕ Exit full screen',
  enterHelp: 'Volume alignment over the whole screen: its settings, cells and switches down the left, the view '
    + 'as large as the rest of the screen (Esc, or this button again, to come back)',
  exitHelp: 'Back to the Settings tab (Esc)',
});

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
    this.viewOptions = readView(storage); // the view's switches, kept in this browser (2.147.0)
    this.legendRows = new Map();          // source -> its row in the volumes-in-view table
    this.prefilled = '';                  // what the add row's ID box was filled with
    this.states = [];
    this.saving = false;
    this.full = false;         // over the whole page (and the screen, when the browser allows): setFull
    this.section = null;       // the Settings section it is in, and its drawer (mount)
    this.drawer = null;
    this._ownFullscreen = false; // the browser's full screen was asked for by setFull, so it leaves it too
    this._fullListen = null;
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

  /** Whether this person keeps their own placement of `source` (Save for me only, 2.188.0). */
  isPrivate(source) {
    return isPrivate(this._volume(source));
  }

  /** What everyone sees `source` with: `{ placement (normalized, or null), flatten, grids }`. */
  everyone(source) {
    const all = publishedOf(this._volume(source));
    return { placement: all.placement ? normalizePlacement(all.placement) : null,
      flatten: cleanFlatten(all.flatten), grids: readGrids(all.flatten_grid) };
  }

  /**
   * What this person sees `source` with now (normalized), or null for its own frame: their own
   * placement where they keep one (Save for me only), else everyone's.  A draft is made on it.
   */
  saved(source) {
    const raw = this._list().find((v) => v.name === source)?.placement;
    return raw ? normalizePlacement(raw) : null;
  }

  /** The boxes' value for `source`: its draft, else what is saved. */
  draft(source) {
    return this.drafts.has(source) ? this.drafts.get(source) : this.saved(source);
  }

  /** How this person's Flatten IPL lays `source` flat now (their own, else everyone's): `'tilt'`, `'warp'` or null (Off). */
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

  /** `source`'s color: its place among the volumes an admin may align, the same everywhere. */
  colorOf(source) {
    return volumeColorOf(this._list().map((v) => v.name), source);
  }

  /** `source`'s Flatten in words, with the angle a tilt turns it. */
  _flattenWords(source, way) {
    return flattenText(way, this._volume(source)?.ipl_tilt_deg);
  }

  /** `source`'s grids as this person's view draws them (their own, else everyone's): `{ tilt?, warp? }` (flatgrid.js). */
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
    // The volumes, each a button in its color: the one in the boxes filled with it.
    this.picker = el(d, 'div', { id: 'align-volume', class: 'align-volumes', role: 'radiogroup',
      'aria-label': 'Volume to place' });
    this.editingLine = el(d, 'p', { class: 'align-editing', id: 'align-editing', role: 'status' });
    this.savedLine = el(d, 'p', { class: 'settings-text align-saved' });
    this.boxes = {};
    const head = el(d, 'tr', {}, [el(d, 'th'), ...AXES.map((a) => el(d, 'th', { text: a }))]);
    const rows = BOX_ROWS.map((row) => el(d, 'tr', { help: row.help }, [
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
      help: `Turn the volume a quarter turn about ${axis}, ${sign < 0 ? 'clockwise' : 'counterclockwise'} `
        + `looking down ${axis} toward the anchor`,
      onclick: () => this._apply(quarterTurn(this.draft(this.source), i, sign)),
    })));
    this.invert = el(d, 'input', { type: 'checkbox', id: 'align-invert-z',
      onchange: (e) => this._apply(withInvertZ(this.draft(this.source), e.target.checked)) });
    this.middle = el(d, 'button', { type: 'button', text: 'Anchor at its cells’ middle',
      help: 'Turn and scale the volume about the middle of its cells on the view: the anchor becomes that '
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
      help: `How far the chosen point moves the ${label} sheet along the flattened Z, in µm (+ up)`,
      onchange: (e) => this._typedOffset(layer, e.target.value) });
    this.gridInl = offsetBox('inl', 'INL');
    this.gridGcl = offsetBox('gcl', 'GCL');
    this.gridNote = el(d, 'p', { class: 'settings-text muted', id: 'align-grid-note' });
    this.note = el(d, 'input', { type: 'text', id: 'align-note', maxlength: LIMITS.note,
      placeholder: 'Why, for the history (kept with the placement)', class: 'align-note',
      onchange: () => this._typed() });
    this.problem = el(d, 'p', { class: 'settings-text align-problem', role: 'alert', hidden: true });
    // Save and Discard name the volume they act on (2.147.0, the user's request for deliberate buttons):
    // only the edited volume's changes are kept or thrown away, the other volumes' drafts stay.
    this.saveButton = el(d, 'button', { type: 'button', id: 'align-save', class: 'align-save', text: 'Save',
      onclick: () => this.save() });
    this.revertButton = el(d, 'button', { type: 'button', id: 'align-revert', class: 'align-discard',
      text: 'Discard changes', onclick: () => this.revert() });
    // A private step between them (2.188.0): the draft kept for this admin alone, and dropped again.
    this.privateButton = el(d, 'button', { type: 'button', id: 'align-private', class: 'align-private-save',
      text: 'Save for me only', onclick: () => this.savePrivate() });
    this.backButton = el(d, 'button', { type: 'button', id: 'align-back', class: 'align-back', hidden: true,
      text: 'Back to everyone’s', onclick: () => this.backToEveryone() });
    this.otherDrafts = el(d, 'p', { class: 'settings-text align-other-drafts', id: 'align-other-drafts', hidden: true });
    this.ownButton = el(d, 'button', { type: 'button', id: 'align-own', text: 'Its own frame',
      help: 'Empty the boxes: the volume drawn where Viking (or its source) puts it. Save makes that everyone’s',
      onclick: () => this._apply(null) });
    this.status = el(d, 'p', { class: 'settings-text muted', role: 'status', id: 'align-status' });
    this.tableBody = el(d, 'tbody');
    const table = el(d, 'table', { class: 'settings-table align-table' }, [
      el(d, 'thead', {}, el(d, 'tr', {}, ['Volume', 'For everyone', 'Only you', 'Draft'].map((t) => el(d, 'th', { text: t })))),
      this.tableBody,
    ]);

    // The view: cells from any volume, added by volume and ID.
    this.cellVolume = el(d, 'select', { id: 'align-cell-volume', 'aria-label': 'Volume of the cells to add',
      onchange: () => this._prefill({ force: true }) });
    this.cellIds = el(d, 'input', { type: 'text', id: 'align-cell-ids', placeholder: 'IDs, e.g. 943, 410',
      'aria-label': 'Structure IDs to add', class: 'align-ids',
      onkeydown: (e) => { if (e.key === 'Enter') this.addTyped(); } });
    this.addButton = el(d, 'button', { type: 'button', id: 'align-add', text: 'Add',
      help: `Add these cells of that volume to the view (at most ${MAX_CELLS} cells)`, onclick: () => this.addTyped() });
    this.chips = el(d, 'div', { class: 'align-cells', id: 'align-cells' });
    const kept = this.viewOptions;
    const toggle = (id, on, set) => el(d, 'input', { type: 'checkbox', id, checked: on,
      onchange: (e) => { set(e.target.checked); this._keepView(); } });
    this.axes = toggle('align-axes', kept.axes, (on) => { this.viewOptions.axes = on; this.view?.setAxes(on); });
    this.ortho = toggle('align-ortho', kept.ortho, (on) => { this.viewOptions.ortho = on; this.view?.setOrthographic(on); });
    this.boundsBox = toggle('align-bounds', kept.bounds, (on) => { this.viewOptions.bounds = on; this.view?.setBounds(on); });
    this.fade = toggle('align-fade', kept.fade, (on) => { this.viewOptions.fade = on; this.view?.setFade(on); });
    this.spread = toggle('align-spread', kept.spread, (on) => { this.viewOptions.spread = on; this.view?.setSpread(on); });
    this.cubeChoice = el(d, 'select', { id: 'align-cubes', 'aria-label': 'View cube',
      onchange: (e) => { this.viewOptions.cubes = e.target.value; this.view?.setCubes(e.target.value); this._keepView(); } },
    [['off', 'Off'], ['edited', 'Edited volume'], ['each', 'Each volume']].map(([value, text]) =>
      el(d, 'option', { value, text })));
    this.cubeChoice.value = kept.cubes;
    this.legend = el(d, 'table', { class: 'settings-table align-legend', id: 'align-legend' });
    this.showAllButton = el(d, 'button', { type: 'button', id: 'align-show-all', text: 'Show all',
      help: 'Every volume in view shown again, each at its opacity', onclick: () => { this.view?.showAll(); this._keepView(); } });
    this.sheets = el(d, 'input', { type: 'checkbox', id: 'align-sheets',
      onchange: (e) => this.view?.setSheets(e.target.checked) });
    this.preview = el(d, 'input', { type: 'checkbox', id: 'align-flat-preview',
      onchange: (e) => this.view?.setPreview(e.target.checked) });
    this.handles = el(d, 'input', { type: 'checkbox', id: 'align-grid-handles', checked: true,
      onchange: (e) => this.view?.setHandles?.(e.target.checked) });

    this.defaultsButton = el(d, 'button', { type: 'button', id: 'align-defaults', text: 'Default cells',
      help: 'Add each volume’s most complete cells, the three with the most annotations (Viking’s volumes; '
        + `webKnossos’s have none), those not in view yet, up to ${MAX_CELLS} in all`,
      onclick: () => this.addDefaults() });
    this.canvas = el(d, 'div', { class: 'align-canvas', id: 'align-canvas' });
    this.viewNote = el(d, 'p', { class: 'settings-text muted', id: 'align-view-note' });

    this.edit = el(d, 'div', { class: 'align-edit' }, [
      el(d, 'div', { class: 'row align-volume-row' }, [el(d, 'span', { class: 'settings-text', text: 'Volume' }),
        this.picker]),
      this.editingLine,
      this.savedLine,
      el(d, 'table', { class: 'align-boxes' }, [el(d, 'thead', {}, head), el(d, 'tbody', {}, rows)]),
      el(d, 'div', { class: 'row align-turns' }, [el(d, 'span', { class: 'settings-text', text: 'Quarter turn' }), ...turns]),
      el(d, 'div', { class: 'row' }, [
        el(d, 'label', { class: 'check', help: 'Mirror the volume along its own Z: the sign of Scale Z' },
          [this.invert, ' Invert Z']),
        this.middle,
      ]),
      el(d, 'div', { class: 'row', help: 'How the volume’s IPL is laid flat when a person turns Flatten IPL on '
        + '(Display), and whether it starts on. Flatten (preview) on the view draws it so' }, [
        el(d, 'label', { for: 'align-flatten', text: 'Flatten IPL' }), this.flatten, this.flattenNote,
      ]),
      el(d, 'div', { class: 'row', help: 'Control points on the flattened IPL’s two sheets: each moves its sheet up '
        + 'or down there, stretching the cells between them. The drawing only: IPL depth and every statistic stay '
        + 'on the markers' }, [
        el(d, 'label', { for: 'align-grid-size', text: 'Grid' }), this.gridSize, this.gridPoint,
        el(d, 'label', { for: 'align-grid-inl', text: 'INL µm' }), this.gridInl,
        el(d, 'label', { for: 'align-grid-gcl', text: 'GCL µm' }), this.gridGcl,
      ]),
      this.gridNote,
      el(d, 'div', { class: 'row' }, [this.note]),
      this.problem,
      el(d, 'div', { class: 'row settings-actions' }, [this.saveButton, this.privateButton, this.backButton,
        this.revertButton, this.ownButton]),
      this.otherDrafts,
      this.status,
      el(d, 'div', { class: 'settings-scroll' }, table),
    ]);
    const edit = this.edit;
    this.fullButton = el(d, 'button', { type: 'button', id: 'align-full', class: 'align-full-btn',
      text: FULL_SCREEN.enter, help: FULL_SCREEN.enterHelp, 'aria-pressed': 'false',
      onclick: () => this.setFull(!this.full) });
    // The volumes in view: under the view, or down the left in full screen, where it may scroll sideways.
    this.legendBox = el(d, 'div', { class: 'align-legend-box' }, [this.legend]);
    // The cells and the view's switches: above the view, or down the left in full screen.
    this.viewTools = el(d, 'div', { class: 'align-view-tools' }, [
      el(d, 'div', { class: 'row' }, [this.cellVolume, this.cellIds, this.addButton, this.defaultsButton]),
      this.chips,
      el(d, 'div', { class: 'row align-view-row' }, [
        el(d, 'button', { type: 'button', text: 'Reset view', onclick: () => this.view?.resetView() }),
        el(d, 'label', { class: 'check', help: 'An orthographic camera: no perspective, so sizes and depths read the '
          + 'same near and far, as in a section' }, [this.ortho, ' Orthographic']),
        el(d, 'label', { class: 'check', help: 'The shared frame’s X, Y and Z at its origin, and each volume’s own '
          + 'from its cells’ middle, in its color: they turn, scale and mirror with its placement' }, [this.axes, ' Axes']),
        el(d, 'label', { class: 'check', help: 'The cubes in the corner: the edited volume’s axes, or one for each '
          + 'volume shown, each outlined in its color. Double-click a face to look down that volume’s axis, drag a '
          + 'cube to turn the view, the house resets it; click a cube’s name to edit that volume' },
        ['View cube ', this.cubeChoice]),
        el(d, 'label', { class: 'check', help: 'Each volume’s extent as a box in its color: every annotation of a '
          + 'Viking volume (Viking’s stored positions), or the box of its cells for any other. Placed with the volume; '
          + 'not drawn while Flatten (preview) lays it flat' }, [this.boundsBox, ' Bounds']),
        el(d, 'label', { class: 'check', help: 'Each volume’s INL and GCL boundary sheets, in its color (the INL '
          + 'the stronger), drawn as its cells are. A volume with no boundary markers shows its Bounds box instead' },
        [this.sheets, ' IPL sheets']),
      ]),
      el(d, 'div', { class: 'row align-view-row' }, [
        this.showAllButton,
        el(d, 'label', { class: 'check', help: 'The volumes not in the boxes drawn faint, so the one being edited '
          + 'stands out' }, [this.fade, ' Fade others']),
        el(d, 'label', { class: 'check', help: 'Each volume shown drawn beside the others in a row along X, so their '
          + 'depths compare side by side. Display only: Move is unchanged and nothing is saved' }, [this.spread, ' Side by side']),
        el(d, 'label', { class: 'check', help: 'Draw each volume laid flat as its Flatten says, the draft included '
          + '(Off: as it is); the server lays it flat, nothing is built again' }, [this.preview, ' Flatten (preview)']),
        el(d, 'label', { class: 'check', help: 'The grid’s control points on the volume in the boxes, while Flatten '
          + '(preview) lays it flat: the INL’s orange, the GCL’s blue. Click one to choose it; drag it up or down' },
        [this.handles, ' Grid handles']),
      ]),
    ]);
    const view = this.viewBox = el(d, 'div', { class: 'align-view' }, [
      this.viewTools,
      this.canvas,
      this.legendBox,
      this.viewNote,
    ]);
    this.root = el(d, 'div', { class: 'align-layout' }, [edit, view]);
    return [
      el(d, 'p', { class: 'settings-text align-intro', text: 'A change is a draft only you see, until Save.' }),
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
    this.picker.replaceChildren(...list.map((v) => el(this.doc, 'button', {
      type: 'button', class: `align-volume-button${isPrivate(v) ? ' align-private' : ''}`, role: 'radio',
      'data-source': v.name, style: `--volume-color:${this.colorOf(v.name)}`,
      help: `Place ${v.display_name || v.name} in the boxes`
        + (isPrivate(v) ? `. ${PRIVATE_TAG}: you keep your own placement of it` : ''),
      onclick: () => this.choose(v.name, { person: true }),
    }, [el(this.doc, 'span', { class: 'align-swatch' }), v.display_name || v.name,
      isPrivate(v) ? el(this.doc, 'span', { class: 'align-private-mark', text: 'you', 'aria-label': PRIVATE_TAG }) : null])));
    const adding = this.cellVolume.value;
    this.cellVolume.replaceChildren(...list.map(option));
    if (adding && list.some((v) => v.name === adding)) this.cellVolume.value = adding;
    else if (chosen) this.cellVolume.value = chosen;
    this._prefill();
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

  /**
   * Show `source` in the boxes, its grid's handles on the view.  Chosen by a person (`person`: its
   * button, its row or a click on its cells) with none of its cells in view, its default cells
   * are added, so there is something of it to place.
   */
  choose(source, { person = false } = {}) {
    const moved = source !== this.source;
    this.source = source;
    if (this.point && this.point.source !== source) this.point = null;
    this.view?.setEditing?.(source);
    this.view?.choose?.(this.point);
    if (person && source && !this.cells.some((c) => c.source === source)) {
      const added = defaultCells(this.cells, [source]);
      if (added.length) this._addCells(added, `${this._name(source)}’s most complete cells`);
    }
    if (person && source && this.cellVolume && [...this.cellVolume.options].some((o) => o.value === source)) {
      this.cellVolume.value = source;
      this._prefill({ force: true });
    }
    this._draw();
    if (moved && person) this._flash();
  }

  /** The boxes flash in the chosen volume's color, so the numbers read as that volume's. */
  _flash() {
    const edit = this.edit;
    if (!edit) return;
    edit.classList.remove('align-flash');
    void edit.offsetWidth; // restart the animation
    edit.classList.add('align-flash');
  }

  /**
   * The volume in the boxes in its color: its button pressed, the edit side outlined, the
   * line above the boxes naming it.
   */
  _drawChosen() {
    const color = this.source ? this.colorOf(this.source) : null;
    for (const button of this.picker?.children ?? []) {
      const on = button.dataset.source === this.source;
      button.classList.toggle('chosen', on);
      button.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    if (color) this.edit?.style.setProperty('--volume-color', color);
    else this.edit?.style.removeProperty('--volume-color');
    const d = this.doc;
    this.editingLine.replaceChildren(...(this.source ? [
      el(d, 'span', { class: 'align-swatch' }), 'Editing ', el(d, 'strong', { text: this._name(this.source) }),
      this.isPrivate(this.source) ? el(d, 'span', { class: 'align-private-tag', id: 'align-private-tag',
        text: PRIVATE_TAG, help: 'You keep your own placement of this volume: your 3D render draws it so, on every '
          + 'device you sign in on. Everyone else sees what is under For everyone' }) : null,
      this._changed(this.source) ? el(d, 'span', { class: 'align-draft-tag', text: 'draft' }) : null,
    ].filter(Boolean) : ['No volume to place.']));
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
    const all = this.source ? this.everyone(this.source) : null;
    const mine = this.source ? this.isPrivate(this.source) : false;
    const allGrid = all?.flatten ? all.grids[all.flatten] : null;
    const myGrid = savedWay ? this.savedGrids(this.source)[savedWay] : null;
    this.savedLine.textContent = this.source
      ? `For everyone now: ${all.placement ? placementText(all.placement) : 'its own frame'}; Flatten IPL `
        + `${this._flattenWords(this.source, all.flatten)}${allGrid ? `, grid ${gridText(allGrid)}` : ''}`
        + (mine ? `. Only you see: ${saved ? placementText(saved) : 'its own frame'}; Flatten IPL `
          + `${this._flattenWords(this.source, savedWay)}${myGrid ? `, grid ${gridText(myGrid)}` : ''}` : '')
        + (moved ? `. Draft, not saved: ${p ? placementText(p) : 'its own frame'}` : '')
        + (way !== savedWay ? `. Flatten draft, not saved: ${this._flattenWords(this.source, way)}` : '')
      : 'No volume to place.';
    if (this.source && !sameGrids(this.gridsDraft(this.source), this.savedGrids(this.source))) {
      this.savedLine.textContent += `. Grid draft, not saved: ${gridText(this.gridDraft(this.source))}`;
    }
    this._drawFlatten(way);
    this._drawGrid();
    this.saveButton.disabled = !this.source || (!changed && !mine) || this.saving;
    this.privateButton.disabled = !this.source || !changed || this.saving;
    this.backButton.hidden = !mine;
    this.backButton.disabled = !mine || this.saving;
    this.revertButton.disabled = !changed;
    this._drawActions(changed, mine);
    this.ownButton.disabled = !this.source || !p;
    this.middle.disabled = !this.source || !this.view?.middleOf(this.source);
    this.problem.hidden = true;
    this._drawChosen();
    this._drawTable();
    this._drawChips();
    this._drawLegend();
    this.onChange?.();
  }

  /**
   * Save and Discard named for the edited volume, in its color, saying what each does; and the other
   * volumes whose changes are not saved yet, each a button that edits it.
   */
  _drawActions(changed, mine = false) {
    const d = this.doc;
    const name = this.source ? this._name(this.source) : '';
    this.saveButton.textContent = !this.source ? 'Save'
      : mine && !changed ? `Publish ${name} for everyone` : `Save for Volume ${name}`;
    helpOn(this.saveButton, !this.source ? 'No volume to save'
      : changed ? `Keep ${name}’s changes (its placement, Flatten IPL and grid) on the server: everyone who `
        + `opens ${name} starts with them, at once.${mine ? ' Your own placement of it is dropped: you see what '
          + 'everyone sees' : ''} The other volumes’ unsaved changes are not saved`
        : mine ? `Make what only you see of ${name} everyone’s, at once, and drop your own: listed in Volumes with your name`
          : `${name} has no unsaved changes`);
    helpOn(this.privateButton, !this.source ? 'No volume to save'
      : changed ? `Keep ${name}’s changes on the server for you alone: your own 3D render draws ${name} with them `
        + 'on every device you sign in on, exports included. Everyone else keeps what they see now; Publish makes '
        + 'it theirs. Not listed in Volumes'
        : `${name} has no unsaved changes`);
    helpOn(this.backButton, mine ? `Drop your own placement of ${name}: you see what everyone sees again` : '');
    helpOn(this.revertButton, changed
      ? `Throw away ${name}’s unsaved changes: its boxes, Flatten IPL and grid go back to what you see now. `
        + 'The other volumes’ changes stay'
      : `${name} has no unsaved changes`);
    const others = this._list().filter((v) => v.name !== this.source && this._changed(v.name));
    this.otherDrafts.hidden = !others.length;
    this.otherDrafts.replaceChildren(...(others.length ? [
      others.length === 1 ? 'Also not saved: ' : 'Also not saved, each kept until you save or discard it: ',
      ...others.flatMap((v, i) => {
        const b = el(d, 'button', { type: 'button', class: 'align-volume-link', help: `Edit ${this._name(v.name)}: `
          + 'its unsaved changes are kept', onclick: () => this.choose(v.name, { person: true }) },
        [el(d, 'span', { class: 'align-swatch' }), this._name(v.name)]);
        b.style.setProperty('--volume-color', this.colorOf(v.name));
        return i ? [', ', b] : [b];
      }),
    ] : []));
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
    helpOn(this.flatten, !marked && volume ? `${volume.display_name || volume.name} has no IPL boundary markers` : '');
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
      const color = this.colorOf(v.name);
      const all = this.everyone(v.name);
      const mine = this.isPrivate(v.name);
      const row = el(d, 'tr', {
        class: [v.name === this.source ? 'selected' : '', changed ? 'settings-changed' : '',
          mine ? 'align-private-row' : ''].filter(Boolean).join(' ') || null,
        'data-source': v.name, help: `Place ${v.display_name || v.name} in the boxes`,
        onclick: () => this.choose(v.name, { person: true }),
      }, [
        el(d, 'td', {}, [color ? el(d, 'span', { class: 'align-swatch', style: `background:${color}` }) : null,
          v.display_name || v.name]),
        el(d, 'td', { text: `${all.placement ? placementText(all.placement) : 'its own frame'}${flat(all.flatten, all.grids)}` }),
        el(d, 'td', { text: mine ? `${saved ? placementText(saved) : 'its own frame'}${flat(savedWay, this.savedGrids(v.name))}`
          : '—', help: mine ? PRIVATE_TAG : null }),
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
    // Its grids, only when they differ from everyone's (null when none is left).
    if (this._volume(source)?.has_boundary && !sameGrids(this.gridsDraft(source), this.everyone(source).grids)) {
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
      this.status.textContent = ((answer?.changes || []).length
        ? `${name} is placed for everyone: ${now ? placementText(normalizePlacement(now)) : 'its own frame'}; `
          + `Flatten IPL ${this._flattenWords(source, way)}${grid ? `, grid ${gridText(grid)}` : ''}.`
        : answer?.private_cleared ? `${name}: everyone already sees this.` : `${name}: nothing changed.`)
        + (answer?.private_cleared ? ' Your own placement of it is dropped: you see what everyone sees.' : '');
    } catch (error) {
      this.status.textContent = `Not saved: ${error?.detail || error?.message || error}`;
    } finally {
      this.saving = false;
      this.refresh();
    }
  }

  /** The changes `save` would send for `source`, as a private placement keeps them: all three. */
  _privateValues(source) {
    const values = { placement: keptPlacement(this.draft(source)) ?? null };
    if (this._volume(source)?.has_boundary) {
      const grids = this.gridsDraft(source);
      values.flatten = this.flattenDraft(source);
      values.flatten_grid = Object.keys(grids).length ? grids : null;
    }
    return values;
  }

  /** Keep the chosen volume's draft for this admin alone (Save for me only, 2.188.0). */
  async savePrivate() {
    const source = this.source;
    if (!source || this.saving || !this._changed(source)) return;
    const name = this._name(source);
    this.saving = true;
    this.privateButton.disabled = true;
    this.status.textContent = `Saving ${name} for you…`;
    try {
      const answer = await this.api.keepPrivatePlacement(source, this._privateValues(source));
      this.drafts.delete(source);
      this.flattens.delete(source);
      this.gridDrafts.delete(source);
      await this.onSaved?.(source, answer);
      this.status.textContent = `${name} is placed for you only: your 3D render draws it so, on every device you `
        + 'sign in on. Everyone else sees what they saw.';
    } catch (error) {
      this.status.textContent = `Not saved: ${error?.detail || error?.message || error}`;
    } finally {
      this.saving = false;
      this.refresh();
    }
  }

  /** Drop this admin's own placement of the chosen volume: they see everyone's again. */
  async backToEveryone() {
    const source = this.source;
    if (!source || this.saving || !this.isPrivate(source)) return;
    const name = this._name(source);
    this.saving = true;
    this.backButton.disabled = true;
    try {
      const answer = await this.api.dropPrivatePlacement(source);
      this.drafts.delete(source);
      this.flattens.delete(source);
      this.gridDrafts.delete(source);
      await this.onSaved?.(source, answer);
      this.status.textContent = `${name}: back to everyone’s placement.`;
    } catch (error) {
      this.status.textContent = `Not changed: ${error?.detail || error?.message || error}`;
    } finally {
      this.saving = false;
      this.refresh();
    }
  }

  // -- the view --------------------------------------------------------------------------------

  /** The section was opened or folded: the view is made the first time, and draws only while open. */
  opened(open) {
    if (!open && this.full) this.setFull(false);
    if (open && !this.view && this.makeView) {
      this.view = this.makeView(this.canvas, {
        onChange: (states) => { this.states = states; this._draw(); },
        hasBoundary: (source) => !!this._volume(source)?.has_boundary,
        onPick: (point) => { this.point = point; this._drawGrid(); },
        onGridDrag: (source, grid, done) => this._setGrid(source, grid, { drawn: true, quiet: !done }),
        colorFor: (source) => this.colorOf(source),
        nameFor: (source) => this._name(source),
        onVolume: (source) => this.choose(source, { person: true }),
        view: this.viewOptions,
      });
      // Opened for the first time in this browser: the most complete cells of every volume that has
      // them (three each, 24 for Viking's eight), so there is something to line up at once.
      if (!this.cells.length && this.storage?.getItem?.(CELLS_KEY) == null) {
        const added = defaultCells([], this._list().map((v) => v.name));
        if (added.length) this._addCells(added, 'the most complete cells of each volume', { show: false });
      }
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
      this.viewNote.textContent = this.view || !open ? '' : 'This browser cannot draw the view.';
      this.viewNote.hidden = !this.viewNote.textContent;
    }
  }

  // -- full screen (2.155.0) -------------------------------------------------------------------

  /** In the Settings section `drawer` (drawer.js): the full-screen button goes in its bar. */
  mount(drawer) {
    this.drawer = drawer;
    this.section = drawer.section;
    const bar = this.section.querySelector(':scope > .drawer-bar');
    const scope = bar?.querySelector(':scope > .settings-scope');
    if (scope) bar.insertBefore(this.fullButton, scope);
    else bar?.append(this.fullButton);
  }

  /**
   * Volume alignment over the whole page, and the whole screen when the browser allows (on), or back
   * in the Settings tab: its settings and the volumes in view in a column down the left, the view as
   * large as what is left, its cubes in a column beside it.  The browser's full screen is asked for
   * only when it is not on already, and left only when this asked for it.  Esc, the button, leaving
   * the browser's full screen, folding the section or leaving the tab comes back.
   */
  setFull(on) {
    on = !!on;
    if (!this.section || on === this.full) return;
    const doc = this.section.ownerDocument;
    if (on && !this.drawer?.isOpen) this.drawer?.set(true);
    this.full = on;
    this.section.classList.toggle('align-full', on);
    doc.documentElement.classList.toggle('align-full-page', on);
    this._placeForFull(on);
    this.fullButton.textContent = on ? FULL_SCREEN.exit : FULL_SCREEN.enter;
    helpOn(this.fullButton, on ? FULL_SCREEN.exitHelp : FULL_SCREEN.enterHelp);
    this.fullButton.setAttribute('aria-pressed', String(on));
    if (!on) {
      this._fullListen?.abort();
      this._fullListen = null;
      if (this._ownFullscreen && doc.fullscreenElement) doc.exitFullscreen?.()?.catch?.(() => {});
      this._ownFullscreen = false;
      return;
    }
    const listen = new AbortController();
    this._fullListen = listen;
    doc.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) this.setFull(false);
    }, { signal: listen.signal });
    doc.addEventListener('fullscreenchange', () => {
      if (this._ownFullscreen && !doc.fullscreenElement) this.setFull(false);
    }, { signal: listen.signal });
    // The page's root, not the section: what opens over the page (a hover's help, a select's list, the
    // color picker) is drawn only inside the element that has the screen.
    const root = doc.documentElement;
    if (!doc.fullscreenElement && typeof root.requestFullscreen === 'function') {
      this._ownFullscreen = true;
      root.requestFullscreen({ navigationUI: 'hide' }).catch(() => { this._ownFullscreen = false; });
    }
  }

  /**
   * Full screen: the settings, the cells, the view's switches and the volumes in view in one column down
   * the left, so the view has the rest of the screen; back again, as built.
   */
  _placeForFull(on) {
    if (!this.root) return;
    if (on) {
      this.side ??= el(this.root.ownerDocument, 'div', { class: 'align-side' });
      this.root.prepend(this.side);
      this.side.append(this.edit, this.viewTools, this.legendBox);
    } else if (this.side?.isConnected) {
      this.root.prepend(this.edit);
      this.viewBox.prepend(this.viewTools);
      this.canvas.after(this.legendBox);
      this.side.remove();
    }
  }

  /**
   * Add `cells` (`[{ source, id }]`, alignment.js defaultCells') to the view and the kept list,
   * saying so as `what`.
   */
  _addCells(cells, what, { show = true } = {}) {
    const before = this.cells.length;
    for (const c of cells) this.cells = addCells(this.cells, c.source, [c.id]).cells;
    writeCells(this.storage, this.cells);
    const n = this.cells.length - before;
    if (!n) return;
    this.status.textContent = `Added ${what}: ${cells.slice(0, n).map((c) => `c${c.id}`).join(', ')}.`;
    if (show) this.view?.show(this.cells);
    this._drawChips();
    this._prefill();
  }

  /** Default cells: every volume's not yet in view, up to MAX_CELLS in all. */
  addDefaults() {
    const added = defaultCells(this.cells, this._list().map((v) => v.name));
    if (!added.length) {
      // All in view says so first: since 2.147.0 the first visit adds all 24, which also fills the view.
      const missing = this._list().some((v) => (DEFAULT_CELLS[v.name] || [])
        .some((id) => !this.cells.some((c) => c.source === v.name && c.id === id)));
      this.status.textContent = !missing ? 'Every volume’s default cells (its most complete) are in view already.'
        : `The view holds ${MAX_CELLS} cells: remove some to add the other default cells.`;
      return;
    }
    this._addCells(added, 'the default cells');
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
    this.prefilled = '';
    this.view?.show(this.cells);
    this._drawChips();
    this._prefill();
  }

  remove(source, id) {
    this.cells = removeCell(this.cells, source, id);
    writeCells(this.storage, this.cells);
    this.view?.show(this.cells);
    this._draw();
    this._prefill();
  }

  /**
   * The add row's ID box filled with its volume's most complete cells not in view yet, so Add
   * loads them; left alone once a person has typed in it (`force`: the volume was just chosen).
   */
  _prefill({ force = false } = {}) {
    if (!this.cellIds || !this.cellVolume) return;
    const typed = this.cellIds.value.trim();
    if (!force && typed && typed !== this.prefilled) return;
    const text = defaultIdsText(this.cells, this.cellVolume.value);
    this.cellIds.value = text;
    this.prefilled = text;
    this.cellIds.title = text ? `${this._name(this.cellVolume.value)}’s most complete cells not in view: `
      + text.split(', ').map((id) => `c${id} (${defaultCellNote(this.cellVolume.value, Number(id))})`).join('; ')
      : '';
  }

  /** The view's switches and each volume's shown and opacity kept in this browser. */
  _keepView() {
    if (this.view?.viewState) this.viewOptions = this.view.viewState();
    writeView(this.storage, this.viewOptions);
  }

  /**
   * The volumes in view, a row each: its name (a click edits it), Show, Only, Opacity, Frame, its
   * cells and what its box is drawn from.  Rows are made again only when the volumes change, so a
   * slider being dragged is never replaced.
   */
  _drawLegend() {
    const d = this.doc;
    if (!this.legend) return;
    const sources = [...new Set(this.cells.map((c) => c.source))];
    const same = sources.length === this.legendRows.size && sources.every((s) => this.legendRows.has(s));
    if (!same) {
      this.legendRows.clear();
      const head = el(d, 'thead', {}, el(d, 'tr', {}, ['Volume in view', 'Show', 'Opacity', '', 'Cells', 'Bounds']
        .map((t) => el(d, 'th', { text: t }))));
      const body = el(d, 'tbody');
      for (const source of sources) {
        const name = this._name(source);
        const row = { source };
        row.name = el(d, 'button', { type: 'button', class: 'align-legend-name', help: `Edit ${name}: put it in the boxes`,
          onclick: () => this.choose(source, { person: true }) }, [el(d, 'span', { class: 'align-swatch' }), name]);
        row.show = el(d, 'input', { type: 'checkbox', 'aria-label': `Show ${name}`,
          onchange: (e) => { this.view?.setVolumeShown(source, e.target.checked); this._keepView(); } });
        row.opacity = el(d, 'input', { type: 'range', min: '0.05', max: '1', step: '0.05', 'aria-label': `Opacity of ${name}`,
          oninput: (e) => this.view?.setVolumeOpacity(source, e.target.value),
          onchange: () => this._keepView() });
        row.only = el(d, 'button', { type: 'button', text: 'Only', help: `Show ${name} alone; again: every volume`,
          onclick: () => { this.view?.solo(source); this._keepView(); } });
        row.frame = el(d, 'button', { type: 'button', text: 'Frame', help: `Turn and zoom the view onto ${name}’s cells`,
          onclick: () => this.view?.frameVolume(source) });
        row.cells = el(d, 'td');
        row.bounds = el(d, 'td', { class: 'muted' });
        row.tr = el(d, 'tr', { 'data-source': source }, [
          el(d, 'td', {}, row.name), el(d, 'td', {}, row.show), el(d, 'td', {}, row.opacity),
          el(d, 'td', { class: 'align-legend-buttons' }, [row.only, row.frame]), row.cells, row.bounds]);
        this.legendRows.set(source, row);
        body.append(row.tr);
      }
      this.legend.replaceChildren(...(sources.length ? [head, body] : []));
    }
    for (const row of this.legendRows.values()) {
      const { source } = row;
      const color = this.colorOf(source) || this.view?.colorOf(source) || '';
      row.tr.style.setProperty('--volume-color', color);
      row.tr.classList.toggle('chosen', source === this.source);
      const shown = !this.view?.hidden?.has(source);
      row.show.checked = shown;
      row.tr.classList.toggle('hidden-volume', !shown);
      const own = this.view?.opacity?.[source] ?? this.viewOptions.opacity?.[source] ?? 1;
      if (d.activeElement !== row.opacity) row.opacity.value = String(own);
      row.opacity.title = `Drawn at ${Math.round(Number(own) * 100)}%`;
      const mine = this.states.filter((st) => st.source === source);
      const drawn = mine.filter((st) => st.state === 'drawn').length;
      row.cells.textContent = mine.length ? `${drawn} of ${mine.length} drawn` : '';
      const box = this.view?.boundsOf?.(source);
      row.bounds.textContent = !box ? '' : box.from === 'annotations'
        ? `${Number(box.n).toLocaleString('en-US')} annotations` : 'its cells';
      helpOn(row.bounds, !box ? '' : box.from === 'annotations'
        ? 'The box every annotation of the volume lies in, from Viking’s stored positions'
        : 'The box of its cells in view: the server has no extent for this volume');
    }
  }

  _drawChips() {
    const d = this.doc;
    if (!this.chips) return;
    this.chips.replaceChildren(...this.cells.map((c) => {
      const state = this.states.find((s) => s.source === c.source && s.id === c.id);
      const color = this.colorOf(c.source) || this.view?.colorOf(c.source);
      return el(d, 'span', { class: `align-cell ${state?.state || ''}`.trim(), 'data-source': c.source, 'data-id': c.id,
        title: `${this._name(c.source)} c${c.id}${defaultCellNote(c.source, c.id) ? ` (${defaultCellNote(c.source, c.id)})` : ''}`
          + `${state?.message ? `: ${state.message}` : ''}` }, [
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
