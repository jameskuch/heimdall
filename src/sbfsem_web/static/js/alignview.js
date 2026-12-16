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

import { Renderer3D } from './render3d.js';
import { speedKindOf, speedTierRender } from './renderpanel.js';
import { flatQuery } from './renderoptions.js';
import { sourcesOf, volumeColor } from './alignment.js';
import { OFFSET_MAX_UM, applyGrid, closedGap, roundUm, sheetPoints, sheetSegments, withOffset } from './flatgrid.js';

const keyOf = (source, id) => `${source}/${id}`;
const sheetKey = (source, layer) => `sheet:${source}:${layer}`;
const LAYERS = ['INL', 'GCL'];
// The grid's layers on the view: keyed under the volume, so its placement draws them.
const handlesKey = (source) => `${source}/grid-handles`;
const latticeKey = (source) => `${source}/grid-lattice`;
/** How near the pointer a handle must be to take a click, px. */
export const HANDLE_REACH_PX = 10;
// Linear-light colors: the INL's handles, the GCL's, and the chosen one.
const HANDLE_RGB = { inl: [0.95, 0.55, 0.05], gcl: [0.1, 0.55, 0.95], chosen: [1, 1, 1] };

export class AlignView {
  /**
   * `container`: the element the view draws in.  `api`: api.js's.  `onChange(cells)`: the
   * cells' states changed (`[{ source, id, state, message }]`, state `loading`, `drawn` or
   * `failed`).  `hasBoundary(source)`: whether the volume has IPL boundary markers.
   * `iplMethod()`: how the page measures IPL depth, which a warp reads.
   */
  constructor(container, {
    api, onChange = null, hasBoundary = () => true, iplMethod = () => 'normal', onPick = null, onGridDrag = null,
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
    this.renderer = null;
    this.cells = [];               // [{ source, id, state, message }]
    this.meshes = new Map();       // key -> the mesh as the server sent it
    this.copies = new Map();       // key -> the copy tag the cell was read as
    this.drawnFlat = new Map();    // key -> the flattening its mesh was asked with ('' for none)
    this.placements = new Map();   // source -> the placement drawn (a draft or the saved one)
    this.ways = new Map();         // source -> 'tilt' | 'warp' | null: its Flatten (a draft or the saved one)
    this.tasks = new Map();        // key -> AbortController of a load under way
    this.axes = true;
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
      this.renderer = new Renderer3D(this.container);
      this.renderer.setAxesVisible(this.axes);
      for (const [source, placement] of this.placements) this.renderer.setPlacement(source, placement);
      this._listen();
    }
    return this.renderer;
  }

  /** Draw `source`'s cells where `placement` puts them (placement.js's; null: its own frame). */
  setPlacement(source, placement) {
    if (placement) this.placements.set(source, placement);
    else this.placements.delete(source);
    this.renderer?.setPlacement(source, placement ?? null);
  }

  /**
   * `source`'s Flatten (a draft or the saved one: `'tilt'`, `'warp'` or null for off): what
   * Flatten (preview) draws it with.  Its cells and sheets are asked for again only if the
   * preview is on.
   */
  setFlatten(source, way) {
    const before = this.ways.get(source) ?? null;
    this.ways.set(source, way ?? null);
    if (this.preview && before !== (way ?? null)) this._redrawSource(source);
  }

  /** Flatten (preview) on or off: every volume's cells and sheets drawn again as it says. */
  setPreview(on) {
    this.preview = !!on;
    for (const source of this.sources()) this._redrawSource(source);
    this._drawHandles();
  }

  /** IPL sheets on or off: each volume in view's INL and GCL, in its color. */
  setSheets(on) {
    this.sheets = !!on;
    for (const source of this.sources()) this._drawSheets(source);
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
          color: this.colorOf(source) || '#888888', opacity: layer === 'INL' ? 0.3 : 0.18, source,
        });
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
    const index = this.sources().indexOf(source);
    return index < 0 ? null : volumeColor(index);
  }

  /** The middle of `source`'s cells in its own frame (µm), or null. */
  middleOf(source) {
    const box = this.renderer?.sourceBounds(source);
    if (!box) return null;
    return box.min.map((v, i) => (v + box.max[i]) / 2);
  }

  setAxes(on) {
    this.axes = !!on;
    this.renderer?.setAxesVisible(this.axes);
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
      if (mesh) this.renderer.setMesh(key, this._gridded(key, cell.source, mesh), { color: this.colorOf(cell.source), opacity: 1 });
    }
    for (const source of this.sources()) {
      for (const layer of LAYERS) this.renderer.setContextStyle(sheetKey(source, layer), { color: this.colorOf(source) });
    }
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
    this._changed();
    const first = !this.meshes.size;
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
      this._view().setMesh(key, this._gridded(key, source, mesh), { color: this.colorOf(source), opacity: 1 });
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
    if (this._frame) cancelAnimationFrame(this._frame);
    this._frame = 0;
    this.renderer?.dispose();
    this.renderer = null;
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
    this.editing = source || null;
    if (this.chosen && this.chosen.source !== this.editing) this.chosen = null;
    this._drawHandles();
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
