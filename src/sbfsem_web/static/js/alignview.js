// The bare-bones view of Settings → Volume alignment (2.113.0): many cells from many volumes on
// a 3D view of its own, each volume in one color and drawn where the admin's draft placement puts
// it, so a volume can be lined up against the others before it is saved for everyone.  Bare
// bones: surfaces only, built at the Fast render speed, no annotations, synapses or context.
//
// A cell is read as a copy of its own (api.loadCopy), so the 3D render's cells and their copies
// are left as they are.  alignment.js is the pure half (colors, the kept list).
//
// Stage 2 (2.124.0): each volume's INL and GCL sheets (IPL sheets), and Flatten (preview), which
// draws every volume's cells and sheets laid flat the way its Flatten draft says (tilt or warp; Off
// as it is), before that is saved for everyone.  The server lays them flat, as it does for the 3D
// render: only the meshes are asked for again, never built.
//
// Stage 3: the grid.  While Flatten (preview) is on, every surface and sheet is asked for laid flat
// with no grid (`ipl_grid=none`), and the volume's draft grid is put on it here (flatgrid.js, the
// server's twin), so a handle dragged moves the volume's cells and sheets at once.  The volume in
// the boxes shows its grid's handles on both sheets: a click chooses one, a drag moves it along
// the volume's Z.
//
// Each volume in its own color (2.147.0): the color of its place among the volumes an admin may
// align (alignment.js volumeColorOf), the same in the boxes, the table and the view, whether or not
// its cells are in view.  Axes draws each volume's own X, Y and Z from its cells' middle in its
// color, turned, scaled and mirrored with its placement; the view cube in the corner shows the
// axes of the volume in the boxes and is outlined in its color.  A click on a volume's cell or
// sheet chooses it (`onVolume`).
//
// Many volumes at once (2.147.0): each volume can be taken off the view, drawn fainter, faded with
// the others while another is edited, framed alone, drawn in a row beside the others (Side by
// side, display only), and boxed by its extent (Bounds: every annotation of a Viking volume, from
// the server; its cells' box for any other), which stands in for the IPL sheets of a volume with no
// boundary markers.  The view cube can be one for each volume, every one working, and the camera
// orthographic.

import { Renderer3D } from './render3d.js';
import { ViewCube } from './viewcube.js';
import { speedKindOf, speedTierRender } from './renderpanel.js';
import { flatQuery } from './renderoptions.js';
import { normalizePlacement } from './placement.js';
import {
  VIEW_DEFAULTS, cleanView, cubeFrame, extentSegments, ownAxesLength, ownAxesSegments, rotateIn, rotateOut,
  sourcesOf, spreadOffsets, volumeColor, volumeOpacity, cubeRail,
} from './alignment.js';
import { OFFSET_MAX_UM, applyGrid, closedGap, roundUm, sheetPoints, sheetSegments, withOffset } from './flatgrid.js';
import { helpOn } from './helphover.js';

const keyOf = (source, id) => `${source}/${id}`;
const sheetKey = (source, layer) => `sheet:${source}:${layer}`;
const LAYERS = ['INL', 'GCL'];
// The grid's layers on the view: keyed under the volume, so its placement draws them.
const handlesKey = (source) => `${source}/grid-handles`;
const latticeKey = (source) => `${source}/grid-lattice`;
const ownAxesKey = (source) => `${source}/own-axes`;
const boundsKey = (source) => `${source}/bounds`;
// The cube that follows the volume in the boxes (View cube: Edited volume).
const EDITED = '@edited';
const SHEET_OPACITY = { INL: 0.3, GCL: 0.18 };
const AXIS_NAMES = ['X', 'Y', 'Z'];
/** How far the pointer may move between press and release for a click that chooses a volume, px. */
export const CLICK_SLOP_PX = 4;
/** How near the pointer a handle must be to take a click, px. */
export const HANDLE_REACH_PX = 10;
// Linear-light colors: the INL's handles, the GCL's, and the chosen one.
const HANDLE_RGB = { inl: [0.95, 0.55, 0.05], gcl: [0.1, 0.55, 0.95], chosen: [1, 1, 1] };

export class AlignView {
  /**
   * `container`: the element the view draws in.  `api`: api.js's.  `onChange(cells)`: the
   * cells' states changed (`[{ source, id, state, message }]`, state `loading`, `drawn` or
   * `failed`).  `hasBoundary(source)`: whether the volume has IPL boundary markers.
   * `iplMethod()`: how the page measures IPL depth, which a warp reads.  `colorFor(source)`: the
   * volume's color (null: its place in view).  `nameFor(source)`: its name.  `onVolume(source)`: a
   * click on the view landed on one of its cells or sheets.  `view`: the kept switches and each
   * volume's shown and opacity (alignment.js cleanView's).
   */
  constructor(container, {
    api, onChange = null, hasBoundary = () => true, iplMethod = () => 'normal', onPick = null, onGridDrag = null,
    colorFor = null, nameFor = null, onVolume = null, view = VIEW_DEFAULTS,
  } = {}) {
    this.container = container;
    this.api = api;
    this.onChange = onChange;
    this.hasBoundary = hasBoundary;
    this.iplMethod = iplMethod;
    // `onPick({ source, i, j, layer })`: a handle was chosen.  `onGridDrag(source, grid, done)`:
    // a drag moved it (done at the release).
    this.onPick = onPick;
    this.onGridDrag = onGridDrag;
    this.colorFor = colorFor;
    this.nameFor = nameFor;
    this.onVolume = onVolume;
    const kept = cleanView(view);
    this.cubes = new Map();        // EDITED or a source -> { cube, slot, name }: the view cubes shown
    this.cubeBox = null;           // the element they stand in, at the view's top right
    this.cubeMode = kept.cubes;    // 'off', 'edited' or 'each'
    this.hidden = new Set(kept.hidden); // volumes taken off the view (their row's Show)
    this.opacity = { ...kept.opacity }; // source -> its row's Opacity (1 when not set)
    this.fade = kept.fade;         // Fade others
    this.spread = kept.spread;     // Side by side
    this.offsets = {};             // source -> how far along X Side by side draws it, µm
    this.ortho = kept.ortho;       // Orthographic
    this.bounds = kept.bounds;     // Bounds
    this.extents = new Map();      // source -> a promise of its annotated extent ({ min, max, n }) or null
    this.boundsFrom = new Map();   // source -> { from: 'annotations' | 'cells', n }: what its box was drawn from
    this.tips = new Map();         // source -> { origin, tips, spans }: its own axes and their letters
    this.tipLayer = null;
    this.renderer = null;
    this.cells = [];               // [{ source, id, state, message }]
    this.meshes = new Map();       // key -> the mesh as the server sent it
    this.copies = new Map();       // key -> the copy tag the cell was read as
    this.drawnFlat = new Map();    // key -> the flattening its mesh was asked with ('' for none)
    this.placements = new Map();   // source -> the placement drawn (a draft or the saved one)
    this.ways = new Map();         // source -> 'tilt' | 'warp' | null: its Flatten (a draft or the saved one)
    this.tasks = new Map();        // key -> AbortController of a load under way
    this.axes = kept.axes;
    this.preview = false;          // Flatten (preview)
    this.sheets = false;           // IPL sheets
    this.sheetFlat = new Map();    // sheet key -> the flattening it was asked with
    this.grids = new Map();        // source -> { grid, gclZ }: its draft grid while it is laid flat
    this.bare = new Map();         // key (cell or sheet) -> { xyz, gclZ }: as laid flat, no grid
    this.handles = true;           // Grid handles
    this.editing = null;           // the volume whose handles are drawn (the one in the boxes)
    this.chosen = null;            // { source, i, j, layer }: the handle chosen
    this._drag = null;
    this._pending = new Set();     // sources whose surfaces wait for the next frame's grid
    this._frame = 0;
    this._framed = null;           // the lattice the view was last framed on, so it is framed once
  }

  /**
   * What a request for `source` adds: its way while Flatten (preview) is on and it has markers,
   * with no grid (`none`): the draft grid is put on here.
   */
  flatParams(source) {
    const way = this.preview && this.hasBoundary(source) ? this.ways.get(source) : null;
    return flatQuery(this.iplMethod(), way || false, way ? 'none' : '');
  }

  /** The renderer, made the first time it is needed (a WebGL context costs, and most never open this). */
  _view() {
    if (!this.renderer) {
      // The drawing has a box of its own, so the column of cubes (Each volume) stands beside it and
      // the renderer, which sizes itself to its box, never draws under them (2.155.0).
      this.drawing = this.container.ownerDocument.createElement('div');
      this.drawing.className = 'align-drawing';
      this.container.append(this.drawing);
      this.renderer = new Renderer3D(this.drawing);
      this.renderer.setAxesVisible(this.axes);
      for (const [source, placement] of this.placements) this.renderer.setPlacement(source, placement);
      this._listen();
      if (this.ortho) this.renderer.setOrthographic(true);
      this.tipLayer = this.container.ownerDocument.createElement('div');
      this.tipLayer.className = 'align-axis-tips';
      this.drawing.append(this.tipLayer);
      this.cubeBox = this.container.ownerDocument.createElement('div');
      this.cubeBox.className = 'align-cubes';
      this.container.append(this.cubeBox);
      this._syncCubes();
      // The cubes' column follows the view's height (full screen, a section or window resized).
      if (typeof ResizeObserver === 'function') {
        this._sizeWatch = new ResizeObserver(() => this._layoutCubes());
        this._sizeWatch.observe(this.container);
      }
      this.renderer.onFrame = () => this._onFrame();
    }
    return this.renderer;
  }

  /** The volume a cube stands for: the one in the boxes for the cube that follows it, or null. */
  _cubeSource(key) {
    return key === EDITED ? this.editing : key || null;
  }

  /**
   * A view cube's view: the renderer's camera seen from the frame `key`'s volume is turned into (its
   * placement's turn, alignment.js cubeFrame), so the cube's faces are that volume's own axes and a
   * double-click looks down one of them.  No volume, or one in its own frame: the shared frame's.
   */
  _cubeView(key = EDITED) {
    const frame = () => {
      const source = this._cubeSource(key);
      return cubeFrame(source ? this.placements.get(source) ?? null : null);
    };
    const view = this;
    return {
      get flipZ() { return frame().flip; },
      viewFrame() {
        const f = frame();
        const w = view.renderer.viewFrame();
        return { right: rotateIn(f, w.right), up: rotateIn(f, w.up), back: rotateIn(f, w.back) };
      },
      turnTo(dir, up) {
        const f = frame();
        return view.renderer.turnTo(rotateOut(f, dir), rotateOut(f, up));
      },
      spinBy(yaw, pitch) { view.renderer.spinBy(yaw, pitch); },
      endSpin() { view.renderer.endSpin(); },
    };
  }

  /** The cubes shown: none, the one that follows the volume in the boxes, or one for each volume shown. */
  _cubeKeys() {
    if (this.cubeMode === 'off') return [];
    if (this.cubeMode === 'each') {
      const shown = this._shown();
      if (shown.length) return shown;
    }
    return [EDITED];
  }

  /** The cubes made, taken away and put in order as View cube and the volumes shown say. */
  _syncCubes() {
    if (!this.renderer || !this.cubeBox) return;
    const doc = this.container.ownerDocument;
    const want = this._cubeKeys();
    for (const [key, entry] of [...this.cubes]) {
      if (want.includes(key)) continue;
      entry.cube.dispose();
      entry.slot.remove();
      this.cubes.delete(key);
    }
    for (const key of want) {
      if (!this.cubes.has(key)) {
        const slot = doc.createElement('div');
        slot.className = 'align-cube-slot';
        this.cubeBox.append(slot);
        const cube = new ViewCube(slot, this._cubeView(key), { onHome: () => this.resetView() });
        cube.root.classList.add('align-cube');
        const name = doc.createElement('button');
        name.type = 'button';
        name.className = 'align-cube-name';
        name.addEventListener('click', () => {
          const source = this._cubeSource(key);
          if (source && source !== this.editing) this.onVolume?.(source);
        });
        slot.append(name);
        cube.setVisible(true);
        this.cubes.set(key, { cube, slot, name });
      }
      this.cubeBox.append(this.cubes.get(key).slot);
    }
    this.cubeBox.hidden = !want.length;
    this._layoutCubes();
    this._tintCube();
  }

  /** Each volume: a column beside the drawing, the cubes as large as it holds (alignment.js cubeRail). */
  _layoutCubes() {
    if (!this.cubeBox) return;
    const many = this.cubeMode === 'each';
    this.cubeBox.classList.toggle('many', many);
    const rail = many ? cubeRail(this.cubes.size, this.container.clientHeight) : null;
    for (const [name, value] of [['--cube-scale', rail?.scale], ['--cube-cols', rail?.cols]]) {
      const now = this.cubeBox.style.getPropertyValue(name);
      if (rail?.scale) { if (now !== String(value)) this.cubeBox.style.setProperty(name, String(value)); }
      else if (now) this.cubeBox.style.removeProperty(name);
    }
  }

  /** Each cube outlined in its volume's color and named under it; the edited volume's marked. */
  _tintCube() {
    for (const [key, entry] of this.cubes) {
      const source = this._cubeSource(key);
      const color = source ? this.colorOf(source) : null;
      const root = entry.cube.root;
      root.classList.toggle('align-cube-tinted', !!color);
      for (const el of [root, entry.slot]) {
        if (color) el.style.setProperty('--volume-color', color);
        else el.style.removeProperty('--volume-color');
      }
      entry.slot.dataset.source = source || '';
      entry.slot.classList.toggle('edited', !!source && source === this.editing && this.cubeMode === 'each');
      const name = source ? this.nameFor?.(source) || source : '';
      // One for each volume, small: its name alone (the full words in its tip).
      const words = name ? `${name}’s axes` : 'The shared axes';
      entry.name.textContent = this.cubeMode === 'each' && name ? name : words;
      helpOn(entry.name, !source ? '' : source !== this.editing ? `${words}. Click to edit ${name}: put it in the boxes`
        : `${words}: the volume in the boxes`);
      entry.name.style.color = color || '';
      entry.cube._matrix = '';
      entry.cube._flip = null;
      entry.cube.update();
    }
  }

  /** The first cube (the edited volume's, or the first volume's), as checks and older callers knew it. */
  get cube() {
    // The edited volume's: the one cube, or its own among one for each volume.
    return (this.cubes.get(EDITED) ?? this.cubes.get(this.editing) ?? this.cubes.values().next().value)?.cube ?? null;
  }

  /** View cube on or off (Edited volume), as before 2.147.0's choice of one for each volume. */
  setCube(on) {
    this.setCubes(on ? 'edited' : 'off');
  }

  /** View cube: 'off', 'edited' (the volume in the boxes) or 'each' (one for each volume shown). */
  setCubes(mode) {
    this.cubeMode = ['off', 'edited', 'each'].includes(mode) ? mode : 'edited';
    this._syncCubes();
  }

  /** After each frame the view draws: the cube follows the camera, the axes' letters their tips. */
  _onFrame() {
    for (const entry of this.cubes.values()) entry.cube.update();
    if (!this.tips.size || !this.renderer) return;
    const box = this.drawing.getBoundingClientRect();
    for (const [source, entry] of this.tips) {
      const screen = this.renderer.projectPoints(ownAxesKey(source), entry.tips.flat());
      entry.spans.forEach((span, k) => {
        const at = screen[k];
        const shown = at && at[2] >= -1 && at[2] <= 1;
        const left = shown ? `${Math.round(at[0] - box.left)}px` : '';
        const top = shown ? `${Math.round(at[1] - box.top)}px` : '';
        if (span.hidden === shown) span.hidden = !shown;
        if (shown && span.style.left !== left) span.style.left = left;
        if (shown && span.style.top !== top) span.style.top = top;
      });
    }
  }

  /**
   * `source`'s own X, Y and Z from its cells' middle, in its color (the volume in the boxes the
   * stronger), with their letters; taken away when Axes is off or none of its cells is drawn.
   */
  _drawOwnAxes(source) {
    if (!this.renderer) return;
    const key = ownAxesKey(source);
    const box = this.axes && this._shown().includes(source) ? this.renderer.sourceBounds(source) : null;
    const old = this.tips.get(source);
    if (!box) {
      this.renderer.removeLines(key);
      for (const span of old?.spans ?? []) span.remove();
      this.tips.delete(source);
      return;
    }
    const origin = box.min.map((v, i) => (v + box.max[i]) / 2);
    const { segments, tips } = ownAxesSegments(origin, ownAxesLength(box));
    const color = this.colorOf(source) || '#888888';
    const edited = source === this.editing;
    this.renderer.setLines(key, segments, { color, opacity: (edited ? 1 : 0.5) * this._opacityOf(source), through: true });
    const spans = old?.spans ?? AXIS_NAMES.map((name) => {
      const span = this.container.ownerDocument.createElement('span');
      span.className = 'align-axis-tip';
      span.textContent = name;
      span.dataset.source = source;
      span.hidden = true;
      this.tipLayer?.append(span);
      return span;
    });
    for (const span of spans) {
      span.style.color = color;
      span.style.opacity = this._opacityOf(source) < 1 ? String(this._opacityOf(source)) : '';
      span.classList.toggle('edited', edited);
    }
    this.tips.set(source, { origin, tips, spans });
  }

  /** Every volume's own axes drawn again (Axes, the volume in the boxes or the colors changed). */
  _drawAllOwnAxes() {
    const shown = new Set(this.sources());
    for (const source of [...this.tips.keys()]) if (!shown.has(source)) this._drawOwnAxes(source);
    for (const source of shown) this._drawOwnAxes(source);
  }

  /**
   * The volume a click at (clientX, clientY) lands on: the one whose cell or IPL sheet is under
   * the pointer, or null.
   */
  volumeAt(clientX, clientY) {
    const hit = this.renderer?.pickAt(clientX, clientY);
    if (!hit?.key) return null;
    const key = String(hit.key);
    const source = key.startsWith('sheet:') ? key.split(':')[1] : this.renderer._sourceOf(key);
    return source && this._shown().includes(source) ? source : null;
  }

  /** Draw `source`'s cells where `placement` puts them (placement.js's; null: its own frame). */
  setPlacement(source, placement) {
    if (placement) this.placements.set(source, placement);
    else this.placements.delete(source);
    this.renderer?.setPlacement(source, this._drawnPlacement(source));
    this._respread();
  }

  /** Where `source` is drawn: its placement, moved along X by Side by side. */
  _drawnPlacement(source) {
    const placement = this.placements.get(source) ?? null;
    const dx = this.offsets[source] ?? 0;
    if (!dx) return placement;
    const p = normalizePlacement(placement ?? {});
    return { ...p, t: [p.t[0] + dx, p.t[1], p.t[2]] };
  }

  /**
   * `source`'s Flatten (a draft or the saved one: `'tilt'`, `'warp'` or null for off): what
   * Flatten (preview) draws it with.  Its cells and sheets are asked for again only if the
   * preview is on.
   */
  setFlatten(source, way) {
    const before = this.ways.get(source) ?? null;
    this.ways.set(source, way ?? null);
    if (this.preview && before !== (way ?? null)) {
      this._redrawSource(source);
      this._drawBounds(source);
    }
  }

  /** Flatten (preview) on or off: every volume's cells and sheets drawn again as it says. */
  setPreview(on) {
    this.preview = !!on;
    for (const source of this.sources()) this._redrawSource(source);
    this._drawHandles();
    for (const source of this.sources()) this._drawBounds(source);
  }

  /** IPL sheets on or off: each volume in view's INL and GCL, in its color. */
  setSheets(on) {
    this.sheets = !!on;
    for (const source of this.sources()) {
      this._drawSheets(source);
      // A volume with no boundary markers has no sheets: its bounds stand in for them.
      if (!this.hasBoundary(source)) this._drawBounds(source);
    }
  }

  /** `source`'s cells and sheets asked for again as its flattening is now. */
  _redrawSource(source) {
    const flat = JSON.stringify(this.flatParams(source));
    for (const cell of this.cells.filter((c) => c.source === source)) {
      const key = keyOf(cell.source, cell.id);
      if (this.meshes.has(key) && this.drawnFlat.get(key) !== flat) this._fetch(cell.source, cell.id);
    }
    this._drawSheets(source);
  }

  /** `source`'s sheets drawn (fetched as it is flattened now), or taken away. */
  async _drawSheets(source) {
    const flat = this.flatParams(source);
    const tag = JSON.stringify(flat);
    for (const layer of LAYERS) {
      const key = sheetKey(source, layer);
      if (!this.sheets || !this.sources().includes(source) || !this.hasBoundary(source)) {
        this.renderer?.removeContextMesh(key);
        this.sheetFlat.delete(key);
        continue;
      }
      if (this.sheetFlat.get(key) === tag) continue;
      this.sheetFlat.set(key, tag);
      try {
        const mesh = await this.api.boundaryMesh(source, layer, 4, flat);
        // Turned off, its volume gone, or flattened otherwise while it was on its way.
        if (this.sheetFlat.get(key) !== tag || !this.sheets) continue;
        this._view().setContextMesh(key, this._gridded(key, source, mesh), {
          color: this.colorOf(source) || '#888888', opacity: SHEET_OPACITY[layer] * this._opacityOf(source), source,
        });
        if (this.hidden.has(source)) this.renderer.setContextStyle(key, { visible: false });
      } catch {
        if (this.sheetFlat.get(key) === tag) this.sheetFlat.delete(key);
      }
    }
  }

  /** The volumes in view, in the order their first cell was added. */
  sources() {
    return sourcesOf(this.cells);
  }

  /** A volume's color in the view, or null when none of its cells is in it. */
  colorOf(source) {
    const own = this.colorFor?.(source);
    if (own) return own;
    const index = this.sources().indexOf(source);
    return index < 0 ? null : volumeColor(index);
  }

  /** The middle of `source`'s cells in its own frame (µm), or null. */
  middleOf(source) {
    const box = this.renderer?.sourceBounds(source);
    if (!box) return null;
    return box.min.map((v, i) => (v + box.max[i]) / 2);
  }

  /** Axes on or off: the shared frame's at its origin, and each volume's own in its color. */
  setAxes(on) {
    this.axes = !!on;
    this.renderer?.setAxesVisible(this.axes);
    this._drawAllOwnAxes();
  }

  // -- many volumes at once (2.147.0) ---------------------------------------------------------

  /** The volumes in view that are shown (not taken off by their row's Show). */
  _shown() {
    return this.sources().filter((source) => !this.hidden.has(source));
  }

  /** The opacity `source` is drawn at: its row's, faded while another volume is edited. */
  _opacityOf(source) {
    return volumeOpacity({ opacity: this.opacity, fade: this.fade }, source, this.editing);
  }

  /** `source`'s cells, sheets, axes and box drawn shown or not, at its opacity. */
  _styleSource(source) {
    if (!this.renderer) return;
    const visible = !this.hidden.has(source);
    const opacity = this._opacityOf(source);
    for (const cell of this.cells.filter((c) => c.source === source)) {
      if (this.meshes.has(keyOf(source, cell.id))) this.renderer.setStyle(keyOf(source, cell.id), { visible, opacity });
    }
    for (const layer of LAYERS) {
      this.renderer.setContextStyle(sheetKey(source, layer), { visible, opacity: SHEET_OPACITY[layer] * opacity });
    }
    this._drawOwnAxes(source);
    this._drawBounds(source);
  }

  /** Every volume drawn again as Show, Opacity and Fade others say; the cubes and the row follow. */
  _styleAll() {
    for (const source of this.sources()) this._styleSource(source);
    this._syncCubes();
    this._respread();
    this._changed();
  }

  /** A volume on the view or taken off it (its cells, sheets, axes, box and cube). */
  setVolumeShown(source, on) {
    if (on) this.hidden.delete(source);
    else this.hidden.add(source);
    this._styleAll();
  }

  /** Only `source` shown; again on the only one shown, every volume shown. */
  solo(source) {
    const others = this.sources().filter((s) => s !== source);
    const alone = !this.hidden.has(source) && others.length && others.every((s) => this.hidden.has(s));
    this.hidden = new Set(alone ? [] : others);
    this._styleAll();
  }

  /** Every volume shown. */
  showAll() {
    this.hidden.clear();
    this._styleAll();
  }

  /** A volume's opacity, 0.05 to 1. */
  setVolumeOpacity(source, value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n >= 1) delete this.opacity[source];
    else this.opacity[source] = Math.min(1, Math.max(0.05, n));
    this._styleSource(source);
    this._changed();
  }

  /** Fade others: the volumes not in the boxes drawn faint. */
  setFade(on) {
    this.fade = !!on;
    this._styleAll();
  }

  /** Frame one volume (Frame in its row); false when nothing of it is shown. */
  frameVolume(source) {
    return this.renderer?.frameSource(source) ?? false;
  }

  /** Orthographic camera on or off. */
  setOrthographic(on) {
    this.ortho = !!on;
    this.renderer?.setOrthographic(this.ortho);
  }

  /** Side by side on or off: the volumes shown drawn in a row along X, display only. */
  setSpread(on) {
    this.spread = !!on;
    this._respread();
  }

  /**
   * How far along X each shown volume is drawn under Side by side (alignment.js spreadOffsets),
   * from its cells' box as placed now; a volume whose offset changed is placed again.
   */
  _respread() {
    if (!this.renderer) return;
    let next = {};
    if (this.spread) {
      const boxes = [];
      for (const source of this._shown()) {
        const box = this.renderer.placedBounds(source);
        if (!box) continue;
        const t = normalizePlacement(this.placements.get(source) ?? {}).t;
        boxes.push({ source, min: box.min.map((v, i) => v + t[i]), max: box.max.map((v, i) => v + t[i]) });
      }
      next = spreadOffsets(boxes);
    }
    const before = this.offsets;
    this.offsets = next;
    for (const source of new Set([...Object.keys(before), ...Object.keys(next)])) {
      if (Math.abs((before[source] ?? 0) - (next[source] ?? 0)) > 1e-6) {
        this.renderer.setPlacement(source, this._drawnPlacement(source));
      }
    }
  }

  /** Bounds on or off: each shown volume's extent as a box in its color. */
  setBounds(on) {
    this.bounds = !!on;
    for (const source of this.sources()) this._drawBounds(source);
  }

  /** Whether Flatten (preview) draws `source` laid flat (its box, unflattened, would not fit then). */
  _laidFlat(source) {
    return this.preview && this.hasBoundary(source) && !!this.ways.get(source);
  }

  /** `source`'s annotated extent from the server (`{ min, max, n }`, its own µm), or null; asked once. */
  _extentOf(source) {
    if (!this.extents.has(source)) {
      const asked = typeof this.api?.volumeExtent === 'function'
        ? this.api.volumeExtent(source).then((e) => (e?.min_um && e?.max_um
          ? { min: e.min_um, max: e.max_um, n: e.n_annotations } : null), () => null)
        : Promise.resolve(null);
      this.extents.set(source, asked);
    }
    return this.extents.get(source);
  }

  /**
   * `source`'s box, in its color and placed with it: every annotation of the volume where the
   * server knows them (a Viking volume), else its cells' box.  Drawn while Bounds is on, or while
   * IPL sheets is on for a volume with no boundary markers; never for one taken off the view or
   * drawn laid flat.
   */
  async _drawBounds(source) {
    if (!this.renderer) return;
    const key = boundsKey(source);
    const wanted = () => this._shown().includes(source) && !this._laidFlat(source)
      && (this.bounds || (this.sheets && !this.hasBoundary(source)));
    if (!wanted()) {
      this.renderer.removeLines(key);
      return;
    }
    const extent = await this._extentOf(source);
    if (!this.renderer || !wanted()) {
      this.renderer?.removeLines(key);
      return;
    }
    const box = extent ?? this.renderer.sourceBounds(source);
    const from = extent ? 'annotations' : 'cells';
    const had = this.boundsFrom.get(source);
    if (had?.from !== from || had?.n !== (extent?.n ?? null)) {
      this.boundsFrom.set(source, { from, n: extent?.n ?? null });
      this._changed();
    }
    const segments = extentSegments(box);
    if (!segments.length) {
      this.renderer.removeLines(key);
      return;
    }
    this.renderer.setLines(key, segments, {
      color: this.colorOf(source) || '#888888', opacity: 0.75 * this._opacityOf(source), through: false,
    });
  }

  /**
   * What `source`'s box was drawn from: `{ from: 'annotations', n }` (every annotation of the
   * volume), `{ from: 'cells', n: null }` (its cells' box), or null (not drawn yet).
   */
  boundsOf(source) {
    return this.boundsFrom.get(source) ?? null;
  }

  /** The view's switches and each volume's shown and opacity, as alignment.js keeps them. */
  viewState() {
    return cleanView({
      axes: this.axes, cubes: this.cubeMode, ortho: this.ortho, bounds: this.bounds, fade: this.fade,
      spread: this.spread, hidden: [...this.hidden], opacity: { ...this.opacity },
    });
  }

  resetView() {
    this.renderer?.resetView();
  }

  /** Stop drawing frames while the section is folded or another tab is shown. */
  setPaused(paused) {
    this.renderer?.setPaused(paused);
  }

  _changed() {
    this.onChange?.(this.cells.map((c) => ({ ...c })));
  }

  _set(source, id, state, message = '') {
    const cell = this.cells.find((c) => c.source === source && c.id === id);
    if (!cell) return;
    cell.state = state;
    cell.message = message;
    this._changed();
  }

  /** Draw every cell in its volume's color again (a volume left the view, so the colors moved up). */
  _recolor() {
    if (!this.renderer) return;
    for (const cell of this.cells) {
      const mesh = this.meshes.get(keyOf(cell.source, cell.id));
      const key = keyOf(cell.source, cell.id);
      if (mesh) this._drawMesh(key, cell.source, mesh);
    }
    for (const source of this.sources()) {
      for (const layer of LAYERS) this.renderer.setContextStyle(sheetKey(source, layer), { color: this.colorOf(source) });
      this._drawBounds(source);
    }
    this._drawAllOwnAxes();
    this._syncCubes();
  }

  /** A cell's surface drawn in its volume's color, at its opacity, shown or not. */
  _drawMesh(key, source, mesh) {
    this._view().setMesh(key, this._gridded(key, source, mesh), { color: this.colorOf(source), opacity: this._opacityOf(source) });
    if (this.hidden.has(source)) this.renderer.setStyle(key, { visible: false });
  }

  /** Show `cells` (`[{ source, id }]`): new ones are read and built, those left out taken away. */
  async show(cells) {
    const wanted = cells.map((c) => keyOf(c.source, c.id));
    const gone = this.cells.filter((c) => !wanted.includes(keyOf(c.source, c.id)));
    const before = this.sources().join('|');
    for (const cell of gone) this._drop(cell);
    const fresh = cells.filter((c) => !this.cells.some((o) => o.source === c.source && o.id === c.id));
    this.cells = cells.map((c) => this.cells.find((o) => o.source === c.source && o.id === c.id)
      ?? { source: c.source, id: c.id, state: 'loading', message: '' });
    if (this.sources().join('|') !== before) {
      this._recolor();
      // A volume that came or went takes its sheets with it.
      for (const source of new Set([...before.split('|').filter(Boolean), ...this.sources()])) this._drawSheets(source);
    }
    for (const source of new Set(gone.map((c) => c.source))) {
      this._drawOwnAxes(source);
      this._drawBounds(source);
    }
    this._syncCubes();
    this._respread();
    this._changed();
    const first = !this.meshes.size;
    // An empty view is framed on its first surface, not left looking at nothing while the rest build
    // (eight default cells take a while), and again once they all have.
    if (first) this._frameFirst = true;
    await Promise.all(fresh.map((c) => this._build(c.source, c.id)));
    if (first && this.meshes.size) this.resetView();
  }

  _drop(cell) {
    const key = keyOf(cell.source, cell.id);
    this.tasks.get(key)?.abort();
    this.tasks.delete(key);
    this.meshes.delete(key);
    this.copies.delete(key);
    this.drawnFlat.delete(key);
    this.bare.delete(key);
    this.renderer?.removeMesh(key);
  }

  /** Read one cell as a copy of its own and build its surface at the Fast speed. */
  async _build(source, id) {
    const key = keyOf(source, id);
    const controller = this._task(key);
    const alive = () => !controller.signal.aborted;
    try {
      this._set(source, id, 'loading', 'reading…');
      const detail = await this.api.loadCopy({ id, source, include_synapses: false });
      if (!alive()) return;
      const summary = detail?.summary ?? detail;
      this.copies.set(key, { copy: summary?.copy_tag, options: speedTierRender('fast', {}, speedKindOf(summary)) });
      this._set(source, id, 'loading', 'building…');
      await this._fetch(source, id, controller);
    } catch (error) {
      if (!alive()) return;
      this._set(source, id, 'failed', error?.detail || error?.message || String(error));
    } finally {
      if (this.tasks.get(key) === controller) this.tasks.delete(key);
    }
  }

  /** A new task for `key`, the one before it let go. */
  _task(key) {
    this.tasks.get(key)?.abort();
    const controller = new AbortController();
    this.tasks.set(key, controller);
    return controller;
  }

  /**
   * The cell's surface, as it is flattened now, from the copy it was read as: built once at
   * the Fast speed and kept on the server, so a change of flattening only asks for it again.
   */
  async _fetch(source, id, controller = null) {
    const key = keyOf(source, id);
    const read = this.copies.get(key);
    if (!read) return;
    const own = controller ?? this._task(key);
    const alive = () => !own.signal.aborted;
    const flat = this.flatParams(source);
    const asked = { ...read.options, ...flat, ...(read.copy ? { copy: read.copy } : {}) };
    try {
      const mesh = await this.api.mesh(source, id, asked, { signal: own.signal, alive });
      if (!alive()) return;
      if (!mesh?.n_faces) {
        this._set(source, id, 'failed', 'no surface');
        return;
      }
      this.meshes.set(key, mesh);
      this.drawnFlat.set(key, JSON.stringify(flat));
      this._drawMesh(key, source, mesh);
      this._drawOwnAxes(source);
      this._drawBounds(source);
      this._respread();
      if (this._frameFirst) {
        this._frameFirst = false;
        this.resetView();
      }
      const gridded = mesh.ipl_flatten_by && this.grids.get(source)?.grid ? ', with its grid' : '';
      const how = mesh.ipl_flatten_by ? `, flattened by ${mesh.ipl_flatten_by}${gridded}` : '';
      this._set(source, id, 'drawn', `${Number(mesh.n_faces).toLocaleString('en-US')} triangles${how}`);
    } catch (error) {
      if (!alive()) return;
      this._set(source, id, 'failed', error?.detail || error?.message || String(error));
    } finally {
      if (!controller && this.tasks.get(key) === own) this.tasks.delete(key);
    }
  }

  /** Make sure the renderer exists (the section was opened), so the view has its size. */
  open() {
    this._view();
  }

  dispose() {
    for (const controller of this.tasks.values()) controller.abort();
    this.tasks.clear();
    this.meshes.clear();
    this.copies.clear();
    this.drawnFlat.clear();
    this.sheetFlat.clear();
    this.bare.clear();
    this._listening?.abort();
    this._listening = null;
    this._sizeWatch?.disconnect();
    this._sizeWatch = null;
    for (const entry of this.cubes.values()) entry.cube.dispose();
    this.cubes.clear();
    this.cubeBox?.remove();
    this.cubeBox = null;
    this.extents.clear();
    this.boundsFrom.clear();
    this.tips.clear();
    this.tipLayer?.remove();
    this.tipLayer = null;
    if (this._frame) cancelAnimationFrame(this._frame);
    this._frame = 0;
    this.renderer?.dispose();
    this.renderer = null;
    this.drawing?.remove();
    this.drawing = null;
  }

  // -- the grid (stage 3) ----------------------------------------------------------------------

  /**
   * `source`'s draft grid (flatgrid.js's, or null for none) and where its flat GCL sheet lies
   * (`gclZ`, µm; the INL's at 0): put on its surfaces and sheets while Flatten (preview) lays it
   * flat, its handles drawn while it is the volume being edited.
   */
  setGrid(source, grid, gclZ = null) {
    const before = this.grids.get(source);
    if (grid) this.grids.set(source, { grid, gclZ: Number.isFinite(gclZ) ? gclZ : before?.gclZ ?? null });
    else this.grids.delete(source);
    if (!grid && source === this.editing) this._framed = null;
    if (this.chosen?.source === source && (!grid || this.chosen.i >= grid.nx || this.chosen.j >= grid.ny)) {
      this.chosen = null;
    }
    this._schedule(source);
    if (source === this.editing) this._drawHandles();
  }

  /** The volume whose handles are drawn (the one in the boxes), or null. */
  setEditing(source) {
    if (this.editing && this.editing !== source) this._clearHandles(this.editing);
    const before = this.editing;
    this.editing = source || null;
    if (this.chosen && this.chosen.source !== this.editing) this.chosen = null;
    this._drawHandles();
    this._tintCube();
    if (this.fade && before !== this.editing) {
      for (const s of this.sources()) this._styleSource(s);
    } else {
      for (const s of [before, this.editing]) if (s && this.tips.has(s)) this._drawOwnAxes(s);
    }
  }

  /** Grid handles on or off. */
  setHandles(on) {
    this.handles = !!on;
    this._drawHandles();
  }

  /** Choose a handle (`{ source, i, j, layer }`; null for none), as a click on it would. */
  choose(point) {
    this.chosen = point ? { ...point } : null;
    this._drawHandles();
  }

  /**
   * `mesh` as it is drawn: laid flat by the server with no grid, its draft grid put on here.
   * Keeps what the server sent (`bare`) so the next draft moves it again from there.  A surface
   * not laid flat is drawn as it came.
   */
  _gridded(key, source, mesh) {
    const gclZ = Number(mesh?.ipl_flatten_um);
    if (!mesh?.ipl_flatten_by || !Number.isFinite(gclZ) || !mesh.n_vertices) {
      this.bare.delete(key);
      return mesh;
    }
    const xyz = Float32Array.from(mesh.vertices);
    this.bare.set(key, { xyz, gclZ });
    const entry = this.grids.get(source);
    if (entry && entry.gclZ == null) entry.gclZ = gclZ;
    return entry?.grid ? { ...mesh, vertices: applyGrid(entry.grid, xyz, gclZ) } : { ...mesh, vertices: Float32Array.from(xyz) };
  }

  /** Move `source`'s surfaces and sheets to its draft grid on the next frame (a drag asks often). */
  _schedule(source) {
    this._pending.add(source);
    if (this._frame) return;
    const run = () => {
      this._frame = 0;
      const sources = [...this._pending];
      this._pending.clear();
      for (const s of sources) this._regrid(s);
    };
    this._frame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(run) : (run(), 0);
  }

  _regrid(source) {
    if (!this.renderer) return;
    const grid = this.grids.get(source)?.grid ?? null;
    const keys = [...this.cells.filter((c) => c.source === source).map((c) => keyOf(c.source, c.id)),
      ...LAYERS.map((layer) => sheetKey(source, layer))];
    for (const key of keys) {
      const bare = this.bare.get(key);
      if (!bare) continue;
      this.renderer.setPositions(key, grid ? applyGrid(grid, bare.xyz, bare.gclZ) : bare.xyz);
    }
  }

  /** The grid being edited, where its handles are drawn: `{ source, grid, gclZ }`, or null. */
  _edited() {
    const source = this.editing;
    const entry = source ? this.grids.get(source) : null;
    if (!entry?.grid || !Number.isFinite(entry.gclZ) || !this.preview || !this.ways.get(source)
      || !this.sources().includes(source)) return null;
    return { source, grid: entry.grid, gclZ: entry.gclZ };
  }

  _clearHandles(source) {
    this.renderer?.removePoints(handlesKey(source));
    this.renderer?.removeLines(latticeKey(source));
  }

  /** The edited volume's handles on both sheets, the chosen one white, and its lattice's lines. */
  _drawHandles() {
    const edited = this._edited();
    if (!this.renderer) return;
    for (const source of this.sources()) if (!edited || source !== edited.source) this._clearHandles(source);
    if (!edited || !this.handles) {
      if (edited) this._clearHandles(edited.source);
      return;
    }
    const { source, grid, gclZ } = edited;
    const xyz = [...sheetPoints(grid, 'inl', 0), ...sheetPoints(grid, 'gcl', gclZ)];
    const colors = [];
    for (const layer of ['inl', 'gcl']) {
      for (let j = 0; j < grid.ny; j += 1) {
        for (let i = 0; i < grid.nx; i += 1) {
          const chosen = this.chosen?.source === source && this.chosen.layer === layer
            && this.chosen.i === i && this.chosen.j === j;
          colors.push(...(chosen ? HANDLE_RGB.chosen : HANDLE_RGB[layer]));
        }
      }
    }
    this.renderer.setPoints(handlesKey(source), xyz, colors, { size: 9 });
    this.renderer.setLines(latticeKey(source), [...sheetSegments(grid, 'inl', 0), ...sheetSegments(grid, 'gcl', gclZ)],
      { color: this.colorOf(source) || '#888888', opacity: 0.55, through: true });
    // A lattice first shown (made, resized, or another volume's) is framed with the cells, as Reset
    // view would: its handles span the volume's markers, far past a cell or two.  Never on a drag.
    const lattice = `${source}:${grid.nx}x${grid.ny}:${grid.x_um}:${grid.y_um}`;
    if (lattice !== this._framed) {
      this._framed = lattice;
      this.renderer.framePoints(handlesKey(source));
    }
  }

  /**
   * The handle under the pointer (`{ source, i, j, layer, at }`, `at` its place on screen), or
   * null: the nearest within HANDLE_REACH_PX, in front of the camera.
   */
  handleAt(clientX, clientY) {
    const edited = this._edited();
    if (!edited || !this.handles || !this.renderer) return null;
    const { source, grid, gclZ } = edited;
    const xyz = [...sheetPoints(grid, 'inl', 0), ...sheetPoints(grid, 'gcl', gclZ)];
    const screen = this.renderer.projectPoints(handlesKey(source), xyz);
    const rect = this.renderer.webgl.domElement.getBoundingClientRect();
    let best = null;
    screen.forEach(([x, y, depth], k) => {
      // Behind the camera, or off the view's canvas: not there to be clicked.
      if (!(depth >= -1 && depth <= 1) || x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return;
      const d = Math.hypot(x - clientX, y - clientY);
      if (d <= HANDLE_REACH_PX && (!best || d < best.d)) best = { d, k, at: [x, y] };
    });
    if (!best) return null;
    const per = grid.nx * grid.ny;
    const layer = best.k < per ? 'inl' : 'gcl';
    const rest = best.k % per;
    return { source, i: rest % grid.nx, j: Math.floor(rest / grid.nx), layer, at: best.at };
  }

  /**
   * A handle pressed: chosen, and dragged along the volume's own Z (as the view shows that axis
   * at the handle) until the release.  The renderer's own drags are kept off it.
   */
  _listen() {
    const canvas = this.renderer?.webgl?.domElement;
    if (!canvas) return;
    this._listening = new AbortController();
    const { signal } = this._listening;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      const hit = this.handleAt(e.clientX, e.clientY);
      if (!hit) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const { grid, gclZ } = this._edited();
      const point = { source: hit.source, i: hit.i, j: hit.j, layer: hit.layer };
      this.choose(point);
      this.onPick?.(point);
      // How the volume's +Z runs on screen at the handle: pixels per µm, both ways.
      const offsets = hit.layer === 'gcl' ? grid.gcl_um : grid.inl_um;
      const z0 = (hit.layer === 'gcl' ? gclZ : 0) + offsets[hit.j][hit.i];
      const [x, y] = sheetPoints(grid, hit.layer, 0).slice((hit.j * grid.nx + hit.i) * 3, (hit.j * grid.nx + hit.i) * 3 + 2);
      const [a, b] = this.renderer.projectPoints(handlesKey(hit.source), [x, y, z0, x, y, z0 + 1]);
      const along = a && b ? [b[0] - a[0], b[1] - a[1]] : [0, 0];
      this.renderer.controls.enabled = false;
      this._drag = {
        point, start: [e.clientX, e.clientY], offset: offsets[hit.j][hit.i], along,
        perUm2: along[0] ** 2 + along[1] ** 2, grid, gclZ, moved: false,
      };
      try { canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic event has no pointer */ }
    }, { capture: true, signal });
    canvas.addEventListener('pointermove', (e) => this._dragTo(e.clientX, e.clientY), { signal });
    // A click (a press let go where it was) on a volume's cell or sheet chooses that volume.  A
    // handle's press never gets here (stopped above), and a drag is the camera's.
    let press = null;
    canvas.addEventListener('pointerdown', (e) => {
      press = e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey ? [e.clientX, e.clientY] : null;
    }, { signal });
    canvas.addEventListener('pointerup', (e) => {
      const at = press;
      press = null;
      if (!at || e.button !== 0 || Math.hypot(e.clientX - at[0], e.clientY - at[1]) > CLICK_SLOP_PX) return;
      const source = this.volumeAt(e.clientX, e.clientY);
      if (source && source !== this.editing) this.onVolume?.(source);
    }, { signal });
    const end = () => {
      const drag = this._drag;
      if (!drag) return;
      this._drag = null;
      if (this.renderer) this.renderer.controls.enabled = true;
      if (drag.moved) this.onGridDrag?.(drag.point.source, this.grids.get(drag.point.source)?.grid ?? drag.grid, true);
    };
    canvas.addEventListener('pointerup', end, { signal });
    canvas.addEventListener('pointercancel', end, { signal });
  }

  /**
   * The drag under way moved to (clientX, clientY): the handle's offset moved by how far the
   * pointer went along the volume's Z on screen, to 0.01 µm, held within ±OFFSET_MAX_UM and short
   * of closing the gap between the sheets (it stops where it would).  Looking straight along Z
   * there is no such direction, and nothing moves: the offset is typed instead.
   */
  _dragTo(clientX, clientY) {
    const drag = this._drag;
    if (!drag || drag.perUm2 < 0.01) return;
    const dx = clientX - drag.start[0];
    const dy = clientY - drag.start[1];
    const um = (dx * drag.along[0] + dy * drag.along[1]) / drag.perUm2;
    const value = roundUm(Math.min(Math.max(drag.offset + um, -OFFSET_MAX_UM), OFFSET_MAX_UM));
    const { source, i, j, layer } = drag.point;
    const grid = withOffset(drag.grid, i, j, layer, value);
    if (closedGap(grid, drag.gclZ)) return;
    drag.moved = true;
    this.setGrid(source, grid, drag.gclZ);
    this.onGridDrag?.(source, grid, false);
  }
}
