// The 3D render's error map (2.82.0): a cell's surface held to its own annotations, as Render
// compare's error layers are, switched on per cell in its panel (Error map).
//
// The server measures the surface on screen (`api.deviationJob` with the options that drew it);
// the result is painted on that very mesh only (same `mesh_id`, one signed distance a vertex),
// by side or by size and with the rims, as the page's one look says (errorlook.js: the Display
// panel, shared with Render compare).  One legend over the view: the color bar and its scale (one
// for every cell with a map, the largest 98th percentile or the one typed), the numbers of the
// selected cell's map, Hide within, and the Display panel.  A surface the server does not measure
// as drawn (cut on the IPL, colored by strata, flattened) is left plain, and the panel says why.
//
// `measure(record, options, { signal, onStatus })` resolves with the result; `draw(record, mesh,
// rgba, look)` puts the surface on screen with the cell's own look, painted (`rgba`, four numbers a
// vertex; drawn filled or as its wireframe and lit or flat as `look` says) or plain (null); `onChange()` is called when a cell's map changes state, so the cell
// panel can say so.  Hide within, the scale typed, whether the Display panel is open and how much of
// the legend shows (its stage: hidden, brief or full) are kept in this browser (`SETTINGS_KEY`); whether a cell shows its map is the cell's display setting.

import {
  displayPanel, errorLook, paintOf, legendBrief, legendMiddle, legendStage, legendStats, lookGradient, lookPaint, overallError,
  rimPaint, rimStyleOf, rimsRedrawn, stageControls, surfaceRedrawn, syncDisplayPanel, syncStage,
} from './errorlook.js';
import { linkErrors, ribbonAlpha, ribbonOf, ribbonValues, skeletonLinks } from './errorribbon.js';
import { rimWhiskers, whiskerColors } from './errorwhiskers.js';
import { ErrorSectionPanel } from './errorsection.js';
import { classifySpots, errorPins, pinColor, pinHelp, pinText } from './errorpins.js';
import { betweenShares, mapValues, paintBetween, vertexRadii } from './errorvalues.js';
import { vertexAreas } from './errorpaint.js';

/** Hide within's slider: steps from 0 to the scale. */
export const THRESHOLD_STEPS = 200;
/** Where Hide within, the typed scale and the open panel are kept. */
export const SETTINGS_KEY = 'sbfsem:render-error';

/** Whether a measurement paints this mesh: the same surface, one signed distance a vertex. */
export function paintsMesh(mesh, result) {
  return !!mesh && !!result
    && (mesh.mesh_id ?? null) === (result.mesh_id ?? null)
    && mesh.n_vertices === result.n_vertices
    && result.vertex_signed_um?.length === mesh.n_vertices;
}

/** The one scale of every map: the one typed, else the largest map's own (its 98th percentile). */
export function sharedScale(results, pinned = null) {
  if (pinned > 0) return pinned;
  const own = results.map((r) => Number(r?.signed_scale_um ?? r?.scale_um)).filter((v) => v > 0);
  return own.length ? Math.max(...own) : 1;
}

/** The kept settings made safe. */
export function keptSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const positive = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
  return {
    threshold: Math.round((positive(r.threshold) ?? 0) * 1000) / 1000,
    scale: positive(r.scale),
    displayOpen: r.displayOpen === true,
    stage: legendStage(r.stage),
  };
}

const umText = (v) => (Number.isFinite(v) ? v.toFixed(v < 0.1 ? 3 : 2) : '—');

const el = (tag, className = '', text = undefined) => {
  const node = globalThis.document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export class RenderErrorMap {
  constructor({
    renderer, host, measure, draw, onChange = () => {}, look = null, storage = null, skeleton = null,
    annotations = null, locate = null,
    help = (node, text) => { node.dataset.help = text; return node; }, label = (record) => `c${record.id}`,
  } = {}) {
    this.renderer = renderer;
    this.host = host;
    this.measure = measure;
    this.draw = draw;
    // `skeleton(record)` resolves with the cell's skeleton (`{ segments: [{ points_um }] }`): the ribbon's links.
    this.skeleton = skeleton;
    // `annotations(record)` resolves with `{ nodes, outlines }`, what the Section view draws;
    // `locate(record, info)` shows an annotation clicked there in the 3D view.
    this.annotations = annotations;
    this.locate = locate;
    // A click on a pin in the view is its row's click.
    this.renderer.onErrorPinClick = (key, index) => this.goToPin(key, index);
    this.sectionOpen = false;   // the Section view, opened from the legend; not kept
    this.spotsOpen = false;     // the worst spots' pins and list, opened from the legend; not kept
    this.spotAt = null;         // the pin last flown to: { result, n }
    this.section = null;        // its panel, made when first opened
    this.sectionLine = null;    // the cell whose section's cut is drawn in the 3D view
    this.onChange = onChange;
    this.help = help;
    this.label = label;
    this.look = look || errorLook();
    this.storage = storage;
    let kept = null;
    try { kept = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? 'null'); } catch { kept = null; }
    const settings = keptSettings(kept);
    this.threshold = settings.threshold;
    this.pinned = settings.scale;
    this.displayOpen = settings.displayOpen;
    this.stage = settings.stage;
    this.cells = new Map();   // key -> what the map knows of that cell
    this.focus = null;        // the cell whose numbers the legend shows, when it has a map
    this.legend = null;
    this.look.subscribe((next, was) => {
      // µm and shares of a radius are not one unit: a scale typed and a Hide within set in one mean
      // nothing in the other.
      if (next.measure !== was.measure && (this.pinned || this.threshold)) {
        this.pinned = null;
        this.threshold = 0;
        this._save();
      }
      this._recolor({ rimsChanged: rimsRedrawn(was, next), redraw: surfaceRedrawn(was, next) });
    });
  }

  // -- what the app tells it ------------------------------------------------------------------

  /**
   * The app drew `record`'s surface (plain): `mesh` with `options`, the request that built it.
   * `measurable` false (and why, `reason`) when the server would measure another surface.  A
   * cell that shows its map is painted again from the map it has, or measured.
   */
  surfaceDrawn(record, mesh, options, { measurable = true, reason = '' } = {}) {
    const cell = this._cell(record);
    cell.mesh = mesh;
    cell.options = options;
    cell.measurable = measurable;
    cell.reason = reason;
    cell.painted = false;
    if (this._wants(cell)) this._want(cell);
    else this._update();
  }

  /** The cell's Error map switch changed (its display's `showError`). */
  setShown(record, on) {
    const cell = this._cell(record);
    if (on) {
      this._want(cell);
      return;
    }
    this._stop(cell);
    this._plain(cell);
    cell.status = 'off';
    cell.message = '';
    this._paintAll();
    this._changed();
  }

  /** A build of the cell starts, or it is loaded again: what is measuring stops; the map stays until the next draw. */
  cancel(key) {
    const cell = this.cells.get(key);
    if (!cell) return;
    this._stop(cell);
    if (cell.status === 'measuring') {
      cell.status = 'waiting';
      cell.message = '';
      this._changed();
    }
  }

  /** The cell is gone: its map, its rims and its measurement with it. */
  forget(key) {
    const cell = this.cells.get(key);
    if (!cell) return;
    this._stop(cell);
    this.renderer.removePoints(key);
    this.renderer.removeErrorPins?.(key);
    this._unribbon(cell);
    if (this.section?.key === key) { this._unline(); this.section.clear(); }
    this.cells.delete(key);
    if (this.focus === key) this.focus = null;
    this._paintAll();
    this._update();
  }

  /** The legend shows the numbers of this cell's map (the selected cell), when it has one. */
  setFocus(key) {
    if (this.focus === key) return;
    this.focus = key;
    this._update();
  }

  /** The cell's visibility changed: its rims follow it (drawn under the cell's key, they do already). */
  visibilityChanged() {
    this._update();
  }

  /** What the cell panel says: `{ status, message, result }`; status off, waiting, measuring, ready, failed or unavailable. */
  statusOf(key) {
    const cell = this.cells.get(key);
    if (!cell) return { status: 'off', message: '', result: null };
    return { status: cell.status, message: cell.message, result: cell.result };
  }

  // -- the legend's settings ---------------------------------------------------------------------

  /** Hide within: what is nearer the annotations than `um` drawn as a ghost, in every map. */
  setThreshold(um) {
    const v = Number(um);
    const next = Number.isFinite(v) && v > 0 ? Math.round(v * 1000) / 1000 : 0;
    if (next === this.threshold) return;
    this.threshold = next;
    this._recolor();
    this._save();
  }

  /** The distance drawn full red and full blue in every map; null for the maps' own. */
  setScale(um) {
    const v = Number(um);
    const next = um !== null && Number.isFinite(v) && v > 0 ? v : null;
    if (next === this.pinned) return;
    this.pinned = next;
    this._recolor();
    this._save();
  }

  /** The Section view open or closed: one section of the legend's cell, cut flat (errorsection.js). */
  setSectionOpen(on) {
    this.sectionOpen = !!on && !!this.annotations;
    this._update();
  }

  /** The worst spots of the legend's cell as numbered pins in the view and a list in the legend (errorpins.js). */
  setSpotsOpen(on) {
    this.spotsOpen = !!on;
    this._update();
  }

  /** A pin clicked in the 3D view, by its place among the pins drawn: its row's click, and the row is brought into the list's view. */
  goToPin(key, index) {
    const pin = this.cells.get(key)?.pinsShown?.[index];
    if (!pin) return;
    this.goToSpot(key, pin);
    this.legend?.spots.children?.[index]?.scrollIntoView?.({ block: 'nearest' });
  }

  /** Fly to a pin; the Section view, when open, goes to its section there. */
  goToSpot(key, pin) {
    const cell = this.cells.get(key);
    if (!cell) return;
    this.spotAt = { result: cell.result, n: pin.n };
    const point = { x: pin.xyz[0], y: pin.xyz[1], z: pin.xyz[2] };
    this.locate?.(cell.record, point);
    this.pickedAt(key, point);
    this._update();
  }

  /**
   * The pins and the list as the legend's cell and the look are: drawn for a cell with a painted
   * map while Spots is open, else put away.  Made again only when what they show changed.
   */
  _syncSpots(focus) {
    const g = this.legend;
    const open = this.spotsOpen && !!focus;
    for (const cell of this.cells.values()) {
      if (cell.pinsDrawn && (!open || cell !== focus)) {
        this.renderer.removeErrorPins?.(cell.key);
        cell.pinsDrawn = null;
      }
    }
    if (g) {
      g.spotsButton.hidden = !Array.isArray(focus?.result?.signed_spots);
      g.spotsButton.textContent = open ? 'Spots ▾' : 'Spots ▸';
      g.spotsButton.setAttribute('aria-pressed', String(open));
      g.spots.hidden = !open;
    }
    if (!open) return;
    const look = this.look.get();
    const dev = focus.result;
    const values = this._values(focus);
    if (focus.spotsOf !== dev) {
      focus.spotsOf = dev;
      focus.spots = classifySpots(dev, focus.mesh.vertices, values.mask);
    }
    // Hide within is a distance only while the maps are in µm.
    const threshold = this._umOptions(focus).threshold;
    const found = errorPins(focus.spots, { spans: values.spans, threshold });
    const at = this.spotAt?.result === dev ? this.spotAt.n : null;
    const drawn = [values.spans, threshold, look.bigColor, look.smallColor, look.spanColor].join('|');
    if (focus.pinsDrawn !== drawn) {
      this.renderer.setErrorPins?.(focus.key, found.pins.map((pin) => ({
        xyz: pin.xyz, text: String(pin.n), color: pinColor(pin, look, values.spans),
      })));
      this.renderer.setStyle(focus.key, { visible: focus.record.visible !== false });
      focus.pinsDrawn = drawn;
      focus.pinsShown = found.pins;
    }
    if (!g) return;
    const listed = `${focus.key}|${drawn}|${at}`;
    if (g.spotsListed === listed && g.spotsOf === dev) return;
    g.spotsListed = listed;
    g.spotsOf = dev;
    g.spots.replaceChildren();
    const note = (text) => g.spots.append(el('li', 'note', text));
    const tolerance = Number(dev.signed?.tolerance_um);
    const volume = focus.record.source ?? '';
    for (const pin of found.pins) {
      const li = el('li');
      const go = el('button', pin.side > 0 ? 'too-big' : 'too-small');
      go.type = 'button';
      go.dataset.spot = String(pin.n);
      if (pin.n === at) go.setAttribute('aria-current', 'true');
      const swatch = el('span', 'swatch');
      swatch.style.background = pinColor(pin, look, values.spans);
      go.append(swatch, el('span', '', pinText(pin)));
      this.help(go, pinHelp(pin, { volume, tolerance }));
      go.addEventListener('click', (e) => {
        e?.stopPropagation?.();
        this.goToSpot(focus.key, pin);
      });
      li.append(go);
      g.spots.append(li);
    }
    if (!found.pins.length && !found.hidden && !found.between) note('Nothing past the tolerance on either side.');
    if (found.between) {
      note(`${found.between} more between annotations` + (values.spans === 'plain'
        ? ', drawn as agreeing (Display → Between)' : ': Display → Between, As error, lists them by size'));
    }
    if (found.hidden) note(`${found.hidden} more nearer than ${umText(threshold)} µm (Hide within)`);
  }

  /** A click on a cell in the 3D view, at `point` (µm, the cell's frame): the Section view goes to its section. */
  pickedAt(key, point) {
    if (!this.sectionOpen || !this.section?.open || this.section.key !== key) return;
    this.section.setSectionAt(point);
  }

  /** The Section view as the legend's cell is: shown for a cell with a painted map, else put away. */
  _syncSection(focus) {
    if (!this.sectionOpen || !focus || !focus.mesh?.vertices || !focus.mesh?.faces) {
      this._unline();
      this.section?.hide();
      return;
    }
    if (!this.section) {
      this.section = new ErrorSectionPanel({
        host: this.host, help: this.help,
        onSection: () => this._line(),
        onSelect: (key, info) => { const c = this.cells.get(key); if (c) this.locate?.(c.record, info); },
        onClose: () => this.setSectionOpen(false),
      });
    }
    const look = this.look.get();
    const panel = this.section;
    panel.setLook({ big: look.bigColor, small: look.smallColor }, this.umScale());
    if (panel.shown?.key === focus.key && panel.shown.mesh === focus.mesh && panel.shown.result === focus.result) {
      if (!panel.open) { panel.show({ key: focus.key, mesh: focus.mesh, result: focus.result }); this._line(); }
      return;
    }
    if (focus.sectionAsked === focus.result) return;
    focus.sectionAsked = focus.result;
    const { mesh, result } = focus;
    Promise.resolve(this.annotations(focus.record)).then(({ nodes = [], outlines = [] } = {}) => {
      focus.sectionAsked = null;
      if (!this.sectionOpen || focus.mesh !== mesh || focus.result !== result || !this.cells.has(focus.key)) return;
      panel.show({
        key: focus.key, label: this.label(focus.record), volume: focus.record.source, color: focus.record.color,
        nodes, outlines, mesh, result,
      });
      this._line();
    }).catch(() => { focus.sectionAsked = null; });
  }

  /** The Section view's cut drawn in the 3D view, a white line around the cell at that section. */
  _line() {
    const panel = this.section;
    if (!panel?.open || !panel.key) { this._unline(); return; }
    if (this.sectionLine && this.sectionLine !== panel.key) this.renderer.removeLines?.(this.sectionLine);
    const cut = panel.contour();
    if (!cut.length) { this._unline(); return; }
    this.renderer.setLines?.(panel.key, Float32Array.from(cut), { color: '#ffffff', through: true });
    this.sectionLine = panel.key;
  }

  _unline() {
    if (this.sectionLine) this.renderer.removeLines?.(this.sectionLine);
    this.sectionLine = null;
  }

  setDisplayOpen(on) {
    this.displayOpen = !!on;
    this._update();
    this._save();
  }

  /** How much of the legend shows: hidden (the chip alone), brief or full (errorlook.js `LEGEND_STAGES`). */
  setStage(stage) {
    this.stage = legendStage(stage);
    this._update();
    this._save();
  }

  /** The scale every map is drawn at now. */
  scale() {
    if (this.pinned > 0) return this.pinned;
    if (this._relative()) return Math.max(...this._ready().map((c) => this._values(c).scale));
    return this.umScale();
  }

  /** The maps' scale as a distance, µm: what the Section view's colors run to, whatever the map is in. */
  umScale() {
    return sharedScale(this._ready().map((c) => c.result), this._relative() ? null : this.pinned);
  }

  /** Whether the maps are drawn as shares of the local radius: asked for, and every map on screen can be. */
  _relative() {
    if (this.look.get().measure !== 'radius') return false;
    const ready = this._ready();
    return ready.length > 0 && ready.every((c) => vertexRadii(c.result));
  }

  /** The unit the maps' scale and Hide within are in: 'µm', or '× radius'. */
  unit() {
    return this._relative() ? '× radius' : 'µm';
  }

  /** What the cell's map paints (errorvalues.js `mapValues`), made once for a result and a look. */
  _values(cell) {
    const look = this.look.get();
    const dev = cell.result;
    const relative = this._relative();
    const tolerance = this._umOptions(cell).tolerance;
    const made = `${relative}|${look.spans}|${tolerance}`;
    if (cell.valuesOf !== dev || cell.valuesMade !== made) {
      cell.values = mapValues(dev, { relative, spans: look.spans, tolerance });
      cell.valuesOf = dev;
      cell.valuesMade = made;
    }
    return cell.values;
  }

  /** How much of the cell's surface lies between annotations (errorvalues.js), worked out once a result. */
  _between(cell) {
    const dev = cell.result;
    if (cell.betweenOf !== dev) {
      cell.betweenOf = dev;
      const tol = Number(dev?.signed?.tolerance_um);
      const { mask } = mapValues(dev, { spans: 'mark' });
      cell.between = mask ? betweenShares(mask, dev.vertex_signed_um,
        vertexAreas(cell.mesh.vertices, cell.mesh.faces), tol) : null;
    }
    return cell.between;
  }

  // -- inside ---------------------------------------------------------------------------------

  _cell(record) {
    let cell = this.cells.get(record.key);
    if (!cell) {
      cell = {
        key: record.key, record, mesh: null, options: null, measurable: true, reason: '', result: null,
        status: 'off', message: '', controller: null, buffers: {}, painted: false, rimsDrawn: false,
      };
      this.cells.set(record.key, cell);
    }
    cell.record = record;
    return cell;
  }

  _wants(cell) { return !!cell.record.display?.showError; }

  _ready() {
    return [...this.cells.values()].filter((c) => this._wants(c) && c.status === 'ready'
      && paintsMesh(c.mesh, c.result));
  }

  _want(cell) {
    if (!cell.mesh) {
      cell.status = 'waiting';
      cell.message = 'waiting for the surface';
    } else if (!cell.measurable) {
      this._stop(cell);
      this._plain(cell);
      cell.status = 'unavailable';
      cell.message = cell.reason;
    } else if (paintsMesh(cell.mesh, cell.result)) {
      cell.status = 'ready';
      cell.message = '';
      this._paintAll();
    } else if (cell.status !== 'measuring' || cell.measuring !== cell.mesh) {
      this._measure(cell);
      return;
    }
    this._changed();
  }

  async _measure(cell) {
    this._stop(cell);
    const controller = new AbortController();
    cell.controller = controller;
    cell.measuring = cell.mesh;
    cell.status = 'measuring';
    cell.message = 'measuring against the annotations…';
    this._changed();
    const mesh = cell.mesh;
    try {
      const result = await this.measure(cell.record, cell.options, {
        signal: controller.signal,
        onStatus: (job) => {
          if (cell.controller !== controller) return;
          const stage = job?.progress?.stage || job?.stage;
          cell.message = stage ? `measuring: ${stage}` : 'measuring against the annotations…';
          this._changed();
        },
      });
      if (cell.controller !== controller) return;
      cell.controller = null;
      cell.measuring = null;
      if (cell.mesh !== mesh) return;
      if (!paintsMesh(mesh, result)) {
        cell.status = 'failed';
        cell.message = result?.vertex_signed_um?.length
          ? 'The server measured another copy of this surface than the one on screen. Rebuild the cell, '
            + 'then turn the error map off and on.'
          : 'The measurement came back without a signed distance for each vertex.';
        this._changed();
        return;
      }
      cell.result = result;
      cell.status = 'ready';
      cell.message = '';
      if (this.focus === null) this.focus = cell.key;
      this._paintAll();
      this._changed();
    } catch (error) {
      if (cell.controller !== controller) return;
      cell.controller = null;
      cell.measuring = null;
      if (error?.aborted || error?.name === 'AbortError') return;
      cell.status = 'failed';
      cell.message = String(error?.detail || error?.message || error);
      this._changed();
    }
  }

  _stop(cell) {
    const c = cell.controller;
    cell.controller = null;
    cell.measuring = null;
    try { c?.abort(); } catch { /* already over */ }
  }

  /** The paint's options in µm: the tolerance, and Hide within where the maps are in µm. */
  _umOptions(cell) {
    const look = this.look.get();
    const tol = Number(cell.result?.signed?.tolerance_um);
    return {
      tolerance: look.tolerance !== 'off' && Number.isFinite(tol) && tol > 0 ? tol : 0,
      threshold: this._relative() ? 0 : this.threshold,
      agree: look.agree, solidAt: look.solidAt, ghost: look.ghost,
    };
  }

  /** The paint's options in the unit the map is drawn in (shares are 0 within the tolerance already). */
  _options(cell) {
    return { ...this._umOptions(cell), tolerance: this._values(cell).tolerance, threshold: this.threshold };
  }

  _buffers(cell, scale) {
    const look = this.look.get();
    const dev = cell.result;
    const opts = this._options(cell);
    const values = this._values(cell);
    const b = cell.buffers;
    b.surface = lookPaint(values.surface, scale, b.surface, opts, look);
    // The surface between annotated sections in its own color, as strong as its error would have been.
    if (values.spans === 'mark') {
      paintBetween(b.surface, values.raw, values.mask, scale, opts, look.spanColor, look.opacity ?? 1);
    }
    b.rims = values.rims && values.rims.length === (dev.rim_xyz?.length ?? 0) / 3
      ? rimPaint(values.rims, scale, b.rims, opts, look) : null;
    return b;
  }

  /** Every cell that shows a ready map painted at the one scale; a cell that no longer does, plain. */
  _paintAll() {
    const scale = this.scale();
    for (const cell of this.cells.values()) {
      if (this._wants(cell) && cell.status === 'ready' && paintsMesh(cell.mesh, cell.result)) {
        this._paint(cell, scale, { redrawRims: true });
      } else if (cell.painted) {
        this._plain(cell);
      }
    }
    this._update();
  }

  _paint(cell, scale, { redrawRims = false } = {}) {
    const b = this._buffers(cell, scale);
    const inPlace = cell.painted && this.renderer.recolorMesh?.(cell.key, b.surface);
    if (!inPlace) {
      this.draw(cell.record, cell.mesh, b.surface, this.look.get());
      cell.painted = true;
      redrawRims = true;
    }
    this._rims(cell, b.rims, redrawRims);
    this._ribbon(cell, scale);
    this._whiskers(cell, scale);
    cell.paintedScale = scale;
  }

  /**
   * The cell's whiskers as the look says (Display → Whiskers): built again when their lengths or
   * which rim points have one change (the gain, the tolerance, Hide within), else colored in place.
   * Each in its side's color, solid: the length says how far.
   */
  _whiskers(cell, scale) {
    const look = this.look.get();
    const dev = cell.result;
    const n = dev?.rim_signed_um?.length ?? 0;
    if (!look.whiskers || !this.renderer.setErrorWhiskers || !n || dev.rim_ring?.length !== n
      || (dev.rim_xyz?.length ?? 0) !== 3 * n) {
      this.renderer.removeErrorWhiskers?.(cell.key);
      cell.whiskersDrawn = null;
      return;
    }
    const opts = this._umOptions(cell);  // a whisker's length is a distance
    const built = `${look.whiskerGain}|${opts.tolerance}|${opts.threshold}`;
    if (cell.whiskersOf !== dev || cell.whiskersBuilt !== built) {
      cell.whiskers = rimWhiskers(dev.rim_xyz, dev.rim_signed_um, dev.rim_ring, {
        gain: look.whiskerGain, tolerance: opts.tolerance, threshold: opts.threshold,
      });
      cell.whiskersOf = dev;
      cell.whiskersBuilt = built;
      cell.whiskersDrawn = null;
    }
    if (!cell.whiskers.n) {
      this.renderer.removeErrorWhiskers(cell.key);
      cell.whiskersDrawn = null;
      return;
    }
    const [small, , big] = paintOf(look).stops;
    cell.buffers.whiskers = whiskerColors(cell.whiskers, dev.rim_signed_um, { big, small }, cell.buffers.whiskers);
    if (cell.whiskersDrawn === built && this.renderer.recolorErrorWhiskers(cell.key, cell.buffers.whiskers)) return;
    this.renderer.setErrorWhiskers(cell.key, cell.whiskers.positions, cell.buffers.whiskers);
    this.renderer.setStyle(cell.key, { visible: cell.record.visible !== false });
    cell.whiskersDrawn = built;
  }

  /**
   * The cell's ribbon as the look says (Display → Ribbon), and its rings put away or back (Quiet).
   * The links' errors are worked out once a measurement (the skeleton asked for then), and only
   * colored again after.
   */
  _ribbon(cell, scale) {
    const look = this.look.get();
    this.renderer.setQuiet?.(cell.key, !!look.quiet);
    if (!look.ribbon || !this.skeleton || !this.renderer.setErrorRibbon) {
      this.renderer.removeErrorRibbon?.(cell.key);
      cell.ribbonDrawn = null;
      return;
    }
    const dev = cell.result;
    const values = this._values(cell);
    if (cell.ribbonOf !== values) {
      cell.ribbonOf = values;
      cell.ribbon = null;
      cell.ribbonDrawn = null;
      const mesh = cell.mesh;
      Promise.resolve(this.skeleton(cell.record)).then((skeleton) => {
        if (cell.result !== dev || cell.values !== values || cell.mesh !== mesh || !this.cells.has(cell.key)) return;
        const rims = values.rims?.length && dev.rim_xyz?.length ? [{ xyz: dev.rim_xyz, values: values.rims }] : [];
        // The links by all of the error, and again by the error on annotated sections alone, so a link
        // whose error is only between annotations can be told (Display → Between).
        cell.ribbon = ribbonOf(skeletonLinks(skeleton), [{ xyz: mesh.vertices, values: values.raw }, ...rims]);
        cell.ribbonHeld = values.spans === 'error' ? null
          : { ...linkErrors(cell.ribbon.positions, [{ xyz: mesh.vertices, values: values.surface }, ...rims]), n: cell.ribbon.n };
        if (this._wants(cell) && cell.painted) this._ribbon(cell, this.scale());
      }).catch(() => { cell.ribbon = null; });
      return;
    }
    const ribbon = cell.ribbon;
    if (!ribbon?.n) return;
    const opts = this._options(cell);
    const held = cell.ribbonHeld;
    cell.ribbonValues = ribbonValues(ribbon, cell.ribbonValues, look.ribbonStat);
    cell.ribbonHeldValues = held ? ribbonValues(held, cell.ribbonHeldValues, look.ribbonStat) : null;
    const rgba = lookPaint(cell.ribbonHeldValues ?? cell.ribbonValues, scale, cell.buffers.ribbon, opts, look);
    // A link too big only between annotated sections: in that surface's own color, as the surface is.
    if (held && values.spans === 'mark') {
      const all = cell.ribbonValues;
      const on = cell.ribbonHeldValues;
      const between = new Uint8Array(ribbon.n);
      for (let i = 0; i < ribbon.n; i += 1) between[i] = all[i] > opts.tolerance && !(Math.abs(on[i]) > opts.tolerance) ? 1 : 0;
      paintBetween(rgba, all, between, scale, opts, look.spanColor, look.opacity ?? 1);
    }
    cell.buffers.ribbon = ribbonAlpha(rgba);
    const style = `${look.ribbonWidth}`;
    if (cell.ribbonDrawn === style && this.renderer.recolorErrorRibbon(cell.key, cell.buffers.ribbon)) return;
    this.renderer.setErrorRibbon(cell.key, ribbon.positions, cell.buffers.ribbon, { width: look.ribbonWidth });
    this.renderer.setStyle(cell.key, { visible: cell.record.visible !== false });
    cell.ribbonDrawn = style;
  }

  _unribbon(cell) {
    this.renderer.removeErrorWhiskers?.(cell.key);
    cell.whiskersDrawn = null;
    this.renderer.removeErrorRibbon?.(cell.key);
    this.renderer.setQuiet?.(cell.key, false);
    cell.ribbonDrawn = null;
  }

  _rims(cell, rgba, redraw) {
    const look = this.look.get();
    const dev = cell.result;
    if (!look.rims || !rgba || !dev?.rim_xyz?.length) {
      this.renderer.removePoints(cell.key);
      cell.rimsDrawn = false;
      return;
    }
    if (!redraw && cell.rimsDrawn && this.renderer.recolorRims?.(cell.key, rgba)) return;
    this.renderer.setRims(cell.key, dev.rim_xyz, rgba, { ...rimStyleOf(look), ring: dev.rim_ring ?? null });
    // A new object, shown until told otherwise: a hidden cell's rims stay hidden.
    this.renderer.setStyle(cell.key, { visible: cell.record.visible !== false });
    cell.rimsDrawn = true;
  }

  _plain(cell) {
    this.renderer.removePoints(cell.key);
    cell.rimsDrawn = false;
    this._unribbon(cell);
    if (cell.painted && cell.mesh) this.draw(cell.record, cell.mesh, null, this.look.get());
    cell.painted = false;
  }

  /** Every map colored again where it is (a look, Hide within or the scale changed). */
  _recolor({ rimsChanged = false, redraw = false } = {}) {
    const scale = this.scale();
    for (const cell of this._ready()) {
      // Filled or not, lit or not (Display → Surface, Lighting): drawn again, not only colored.
      if (redraw) cell.painted = false;
      this._paint(cell, scale, { redrawRims: rimsChanged });
    }
    this._update();
  }

  _changed() {
    this._update();
    this.onChange();
  }

  _save() {
    try {
      this.storage?.setItem(SETTINGS_KEY, JSON.stringify({
        threshold: this.threshold, scale: this.pinned, displayOpen: this.displayOpen, stage: this.stage,
      }));
    } catch { /* full or refused: this page only */ }
  }

  // -- the legend --------------------------------------------------------------------------------

  _build() {
    const L = el('div', 'compare-legend render-error-legend stage-brief');
    L.hidden = true;
    const stage = stageControls({ onStage: (s) => this.setStage(s), help: this.help });
    const title = el('div', 'render-error-title');
    const name = el('span', 'name');
    const state = el('span', 'state');
    title.append(name, state);
    // The brief stage's line or two: the error and nothing to set.
    const brief = el('div', 'legend-brief');
    const bar = el('div', 'diff-bar');
    const labels = el('div', 'diff-labels');
    const left = el('span');
    const middle = el('span');
    const right = el('span');
    const pin = el('input', 'error-scale');
    pin.type = 'number';
    pin.min = '0.01';
    pin.step = '0.05';
    this.help(pin, 'The distance drawn full red (too big) and full blue (too small), in every cell\'s error map. '
      + 'Clear it to go back to automatic (the largest 98th percentile among the maps on screen).');
    pin.addEventListener('change', () => {
      const v = Number(pin.value);
      this.setScale(pin.value === '' || !(v > 0) ? null : v);
    });
    right.append(pin);
    labels.append(left, middle, right);
    const row = el('div', 'error-threshold');
    const within = el('span', 'hide-within');
    const word = el('span', '', 'Hide within ±');
    const slider = el('input');
    slider.type = 'range';
    slider.min = '0'; slider.max = String(THRESHOLD_STEPS); slider.step = '1';
    slider.setAttribute('aria-label', 'Hide the error map within this distance of the annotations');
    const out = el('output');
    this.help(row, 'Drag to keep only the worst of the map: surface and rim points nearer the annotations than '
      + 'this, on either side, are drawn as a ghost (Display → Hidden), so what is left is what is at least '
      + 'this far off, still in its place on the cell. Every cell\'s map follows it. At the left it hides '
      + 'nothing. It changes the picture only: the numbers are of the whole surface.');
    slider.addEventListener('input', () => this.setThreshold(Number(slider.value) / THRESHOLD_STEPS * this.scale()));
    within.append(word, slider, out);
    const display = displayPanel({
      kind: 'error', help: this.help, overview: !!this.skeleton,
      onChange: (patch) => this.look.set(patch),
      onToggle: () => this.setDisplayOpen(!this.displayOpen),
    });
    const buttons = el('span', 'error-buttons');
    buttons.append(display.button);
    const sectionButton = el('button', 'display-toggle section-toggle', 'Section ▸');
    sectionButton.type = 'button';
    sectionButton.hidden = !this.annotations;
    this.help(sectionButton, 'Open the Section view: one section of this cell cut flat, its annotations and the '
      + 'surface\'s cut through the same plane, filled in the map\'s colors where they part. It opens on the section '
      + 'farthest off; a click on the cell in the 3D view brings that section.');
    sectionButton.addEventListener('click', (e) => {
      e?.stopPropagation?.();
      this.setSectionOpen(!this.sectionOpen);
    });
    buttons.append(sectionButton);
    const spotsButton = el('button', 'display-toggle spots-toggle', 'Spots ▸');
    spotsButton.type = 'button';
    this.help(spotsButton, 'The places that carry the most error, as numbered pins on the cell and a list here: up to '
      + '10, largest first, no two of a side within 2 µm. A row, or a click on the pin itself, flies to it. A pin on surface that lies between '
      + 'annotated sections is drawn as Display → Between draws that surface: in its own color, as error, or left out.');
    spotsButton.addEventListener('click', (e) => {
      e?.stopPropagation?.();
      this.setSpotsOpen(!this.spotsOpen);
    });
    buttons.append(spotsButton);
    const spots = el('ol', 'worst-spots');
    spots.hidden = true;
    row.append(within, buttons);
    const stats = el('div', 'diff-stats');
    L.append(stage.tab, title, brief, bar, labels, row, spots, display.root, stats);
    this.host.append(L, stage.chip);
    this.legend = { root: L, stage, name, state, brief, bar, labels, left, middle, pin, row, slider, out, display, stats, sectionButton, spotsButton, spots };
    return this.legend;
  }

  /** The legend as the maps are: hidden while no cell shows one. */
  _update() {
    const wanted = [...this.cells.values()].filter((c) => this._wants(c));
    if (!wanted.length) {
      this._syncSection(null);
      this._syncSpots(null);
      if (this.legend) {
        this.legend.root.hidden = true;
        syncStage(this.legend.stage, this.legend.root, this.stage, { shown: false });
      }
      return;
    }
    const g = this.legend || this._build();
    const ready = this._ready();
    const focus = ready.find((c) => c.key === this.focus) || ready[0] || null;
    // Hidden, the chip says the overall error of the cell the legend is of.
    const overall = focus ? overallError(focus.result) : null;
    syncStage(g.stage, g.root, this.stage, {
      shown: true, chip: overall !== null ? `${this.label(focus.record)} error ${overall.toFixed(3)} µm` : 'error map',
    });
    g.root.hidden = this.stage === 'hidden';
    const busy = wanted.filter((c) => c.status === 'measuring');
    const failed = wanted.filter((c) => c.status === 'failed' || c.status === 'unavailable');
    g.name.textContent = focus
      ? `Error map · ${this.label(focus.record)}${ready.length > 1 ? ` (${ready.length} cells)` : ''}`
      : 'Error map';
    g.state.textContent = busy.length
      ? ` · ${busy.map((c) => `${this.label(c.record)} ${c.message}`).join(' · ')}`
      : failed.length && !ready.length ? ` · ${this.label(failed[0].record)}: ${failed[0].message}` : '';
    const has = !!focus;
    this._syncSection(focus);
    this._syncSpots(focus);
    g.sectionButton.textContent = this.sectionOpen ? 'Section ▾' : 'Section ▸';
    g.sectionButton.setAttribute('aria-pressed', String(this.sectionOpen));
    for (const part of [g.bar, g.labels, g.row, g.stats, g.brief]) part.hidden = !has;
    if (!has) {
      syncDisplayPanel(g.display, this.look.get(), { open: false });
      return;
    }
    const look = this.look.get();
    const scale = this.scale();
    const opts = this._options(focus);
    g.bar.style.background = lookGradient(scale, opts, look);
    const between = this._between(focus);
    const unit = this.unit();
    g.brief.textContent = legendBrief(focus.result, { sides: true, between }).join('\n');
    g.left.textContent = look.colors === 'size' ? '0' : `−${scale.toFixed(2)}`;
    g.middle.textContent = legendMiddle({ sides: true, look, unit: this.pinned ? `${unit} (pinned)` : unit });
    if (globalThis.document?.activeElement !== g.pin) g.pin.value = scale.toFixed(2);
    if (globalThis.document?.activeElement !== g.slider) {
      g.slider.value = String(Math.round(Math.min(1, this.threshold / scale) * THRESHOLD_STEPS));
    }
    g.out.textContent = this.threshold > 0 ? `${umText(this.threshold)} ${unit}` : 'off';
    g.row.classList.toggle('on', this.threshold > 0);
    const { text, help } = legendStats(focus.result, { sides: true, look, between });
    g.stats.textContent = text;
    if (help) this.help(g.stats, help);
    const tol = Number(focus.result?.signed?.tolerance_um);
    syncDisplayPanel(g.display, look, { open: this.displayOpen, tolerance: Number.isFinite(tol) ? tol : null });
  }
}
