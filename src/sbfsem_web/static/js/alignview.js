// The bare-bones view of Settings → Volume alignment (2.113.0): many cells from many volumes on
// a 3D view of its own, each volume in one color and drawn where the admin's draft placement puts
// it, so a volume can be lined up against the others before it is saved for everyone.  Bare
// bones: surfaces only, built at the Fast render speed, no annotations, synapses or context.
//
// A cell is read as a copy of its own (api.loadCopy), so the 3D render's cells and their copies
// are left as they are.  alignment.js is the pure half (colors, the kept list).

import { Renderer3D } from './render3d.js';
import { speedKindOf, speedTierRender } from './renderpanel.js';
import { sourcesOf, volumeColor } from './alignment.js';

const keyOf = (source, id) => `${source}/${id}`;

export class AlignView {
  /**
   * `container`: the element the view draws in.  `api`: api.js's.  `onChange(cells)`: the
   * cells' states changed (`[{ source, id, state, message }]`, state `loading`, `drawn` or
   * `failed`).
   */
  constructor(container, { api, onChange = null } = {}) {
    this.container = container;
    this.api = api;
    this.onChange = onChange;
    this.renderer = null;
    this.cells = [];               // [{ source, id, state, message }]
    this.meshes = new Map();       // key -> the mesh as the server sent it
    this.placements = new Map();   // source -> the placement drawn (a draft or the saved one)
    this.tasks = new Map();        // key -> AbortController of a load under way
    this.axes = true;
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
    if (this.sources().join('|') !== before) this._recolor();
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
    this.renderer?.removeMesh(key);
  }

  /** Read one cell as a copy of its own and build its surface at the Fast speed. */
  async _build(source, id) {
    const key = keyOf(source, id);
    const controller = new AbortController();
    this.tasks.set(key, controller);
    const alive = () => !controller.signal.aborted;
    try {
      this._set(source, id, 'loading', 'reading…');
      const detail = await this.api.loadCopy({ id, source, include_synapses: false });
      if (!alive()) return;
      const summary = detail?.summary ?? detail;
      const options = speedTierRender('fast', {}, speedKindOf(summary));
      const copy = summary?.copy_tag;
      this._set(source, id, 'loading', 'building…');
      const mesh = await this.api.mesh(source, id, copy ? { ...options, copy } : options, {
        signal: controller.signal, alive,
      });
      if (!alive()) return;
      if (!mesh?.n_faces) {
        this._set(source, id, 'failed', 'no surface');
        return;
      }
      this.meshes.set(key, mesh);
      this._view().setMesh(key, mesh, { color: this.colorOf(source), opacity: 1 });
      this._set(source, id, 'drawn', `${Number(mesh.n_faces).toLocaleString('en-US')} triangles`);
    } catch (error) {
      if (!alive()) return;
      this._set(source, id, 'failed', error?.detail || error?.message || String(error));
    } finally {
      if (this.tasks.get(key) === controller) this.tasks.delete(key);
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
    this.renderer?.dispose();
    this.renderer = null;
  }
}
