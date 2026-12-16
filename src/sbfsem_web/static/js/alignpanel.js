// Settings → Volume alignment (2.113.0): a site admin places each volume for everyone, with its
// cells and other volumes' on a bare-bones view beside the boxes.  The plan is
// docs/context/volume-alignment-plan-2026-12-16.md (stage 1).  What is saved here is where every
// person starts; only a site admin may place a volume, for everyone or for themselves.
//
// The boxes are a volume's draft: changed, it is drawn at once on the view, and saved for everyone
// only by Save.  The view (alignview.js, a Renderer3D) is made by `makeView`, so this module, like
// settings.js, loads under node.  alignment.js is the pure half.

import {
  normalizePlacement, keptPlacement, placementText, readPlacement, LIMITS,
} from './placement.js';
import {
  MAX_CELLS, addCells, alignableVolumes, alignmentSummary, anchoredAt, draftChanged, isInverted, parseIds, quarterTurn,
  readCells, removeCell, withInvertZ, writeCells,
} from './alignment.js';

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
  + 'turned and scaled about an anchor (nine degrees of freedom). Display only: no surface is built again, '
  + 'and every measurement stays in the volume’s own µm. Only a site admin may place a volume.';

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
    this.source = null;        // the volume the boxes show
    this.view = null;
    this.cells = readCells(storage);
    this.states = [];
    this.saving = false;
  }

  /** The folded section's line (alignment.js alignmentSummary). */
  summary() {
    return alignmentSummary(this.volumes(), this.drafts.size, this.cells.length);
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
    this.note = el(d, 'input', { type: 'text', id: 'align-note', maxlength: LIMITS.note,
      placeholder: 'Why, for the history (kept with the placement)', class: 'align-note',
      onchange: () => this._typed() });
    this.problem = el(d, 'p', { class: 'settings-text align-problem', role: 'alert', hidden: true });
    this.saveButton = el(d, 'button', { type: 'button', id: 'align-save', text: 'Save for everyone',
      title: 'Keep this placement on the server: everyone who opens the volume starts with it, at once',
      onclick: () => this.save() });
    this.revertButton = el(d, 'button', { type: 'button', id: 'align-revert', text: 'Revert',
      title: 'Put the boxes back to what everyone sees now', onclick: () => this._apply(this.saved(this.source)) });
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
    for (const v of list) this.view?.setPlacement(v.name, this.draft(v.name));
    if (chosen) this.choose(chosen);
    else this._draw();
  }

  /** Show `source` in the boxes. */
  choose(source) {
    this.source = source;
    if (this.picker && this.picker.value !== source) this.picker.value = source;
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
    const changed = this.source ? draftChanged(saved, p) : false;
    this.savedLine.textContent = this.source
      ? `For everyone now: ${saved ? placementText(saved) : 'its own frame'}`
        + (changed ? `. Draft, not saved: ${p ? placementText(p) : 'its own frame'}` : '')
      : 'No volume to place.';
    this.saveButton.disabled = !this.source || !changed || this.saving;
    this.revertButton.disabled = !changed;
    this.ownButton.disabled = !this.source || !p;
    this.middle.disabled = !this.source || !this.view?.middleOf(this.source);
    this.problem.hidden = true;
    this._drawTable();
    this._drawChips();
    this.onChange?.();
  }

  _drawTable() {
    const d = this.doc;
    this.tableBody.replaceChildren(...this._list().map((v) => {
      const saved = this.saved(v.name);
      const draft = this.draft(v.name);
      const changed = draftChanged(saved, draft);
      const color = this.view?.colorOf(v.name);
      const row = el(d, 'tr', {
        class: [v.name === this.source ? 'selected' : '', changed ? 'settings-changed' : ''].filter(Boolean).join(' ') || null,
        'data-source': v.name, title: `Place ${v.display_name || v.name} in the boxes`,
        onclick: () => this.choose(v.name),
      }, [
        el(d, 'td', {}, [color ? el(d, 'span', { class: 'align-swatch', style: `background:${color}` }) : null,
          v.display_name || v.name]),
        el(d, 'td', { text: saved ? placementText(saved) : 'its own frame' }),
        el(d, 'td', { text: changed ? (draft ? placementText(draft) : 'its own frame') : '—' }),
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
    this.saving = true;
    this.saveButton.disabled = true;
    this.status.textContent = `Saving ${name}…`;
    try {
      const answer = await this.api.changeVolumeSettings(source, { placement: keptPlacement(draft) ?? null });
      this.drafts.delete(source);
      await this.onSaved?.(source, answer);
      const now = answer?.values?.placement;
      this.status.textContent = (answer?.changes || []).length
        ? `${name} is placed for everyone: ${now ? placementText(normalizePlacement(now)) : 'its own frame'}.`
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
      this.view = this.makeView(this.canvas, { onChange: (states) => { this.states = states; this._draw(); } });
      for (const v of this._list()) this.view?.setPlacement(v.name, this.draft(v.name));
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

  dispose() {
    this.view?.dispose();
    this.view = null;
  }
}
