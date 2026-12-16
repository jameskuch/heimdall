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

import { Renderer3D } from './render3d.js';
import { speedKindOf, speedTierRender } from './renderpanel.js';
import { flatQuery } from './renderoptions.js';
import { sourcesOf, volumeColor } from './alignment.js';

const keyOf = (source, id) => `${source}/${id}`;
const sheetKey = (source, layer) => `sheet:${source}:${layer}`;
const LAYERS = ['INL', 'GCL'];

export class AlignView {
  /**
   * `container`: the element the view draws in.  `api`: api.js's.  `onChange(cells)`: the
   * cells' states changed (`[{ source, id, state, message }]`, state `loading`, `drawn` or
   * `failed`).  `hasBoundary(source)`: whether the volume has IPL boundary markers.
   * `iplMethod()`: how the page measures IPL depth, which a warp reads.
   */
  constructor(container, { api, onChange = null, hasBoundary = () => true, iplMethod = () => 'normal' } = {}) {
    this.container = container;
    this.api = api;
    this.onChange = onChange;
    this.hasBoundary = hasBoundary;
    this.iplMethod = iplMethod;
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
  }

  /** What a request for `source` adds: its way while Flatten (preview) is on and it has markers. */
  flatParams(source) {
    const way = this.preview && this.hasBoundary(source) ? this.ways.get(source) : null;
    return flatQuery(this.iplMethod(), way || false);
  }

  /** The renderer, made the first time it is needed (a WebGL context costs, and most never open this). */
  _view() {
    if (!this.renderer) {
      this.renderer = new Renderer3D(this.container);
      this.renderer.setAxesVisible(this.axes);
      for (const [source, placement] of this.placements) this.renderer.setPlacement(source, placement);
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
        this._view().setContextMesh(key, mesh, {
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
      if (mesh) this.renderer.setMesh(keyOf(cell.source, cell.id), mesh, { color: this.colorOf(cell.source), opacity: 1 });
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
      this._view().setMesh(key, mesh, { color: this.colorOf(source), opacity: 1 });
      const how = mesh.ipl_flatten_by ? `, flattened by ${mesh.ipl_flatten_by}` : '';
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
    this.renderer?.dispose();
    this.renderer = null;
  }
}
