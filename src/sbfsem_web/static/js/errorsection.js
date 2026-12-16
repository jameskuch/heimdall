// The error map's Section view (2.123.0): one section of the cell that shows its error map, cut
// flat, in a panel over the 3D view.  The annotations of that section as Viking draws them, the
// surface's cut through the same plane, and the two filled where they part: the map's too-big
// color where the render claims more than the annotation, its too-small color where the
// annotation holds what the render does not reach.  The most direct picture of the error there is.
//
// The canvas is slice.js's `SliceView` (its own pan and zoom, keys while it has focus); this file
// is the panel around it and the two small rules it needs: which section to open on, and the next
// annotated section either way.  Section numbers are the cell's own volume's.

import { SliceView, annotationsAt, installSliceStyles, zToSection } from './slice.js';

/**
 * The section an error map's panel opens on: the one whose farthest point is farthest
 * (`signed_sections`' `worst`, either side), or null when the measurement has none.
 */
export function worstSection(sections) {
  const list = sections?.section ?? [];
  let best = null;
  let most = -1;
  for (let i = 0; i < list.length; i += 1) {
    const v = Math.abs(Number(sections.worst?.[i]));
    if (Number.isFinite(v) && v > most) { most = v; best = list[i]; }
  }
  return best;
}

/** The annotated section `by` places from `section` in `sections` (ascending), held at the ends; from one that is not annotated, the next one that way. */
export function stepSection(sections, section, by) {
  const n = sections?.length ?? 0;
  if (!n) return section;
  let at = -1;
  for (let i = 0; i < n; i += 1) if (sections[i] <= section) at = i;
  const on = at >= 0 && sections[at] === section;
  const next = by > 0 ? at + by : (on ? at + by : at + by + 1);
  return sections[Math.min(n - 1, Math.max(0, next))];
}

/** How many times an annotation's diameter the view is wide when it frames one. */
export const FRAME_DIAMETERS = 5;
/** The least width (µm) a framed view shows. */
export const FRAME_MIN_UM = 1.5;

/**
 * The annotation of a section nearest (x, y), and the width (µm) to frame it at: `{ x, y, r,
 * spanUm }`, or null when the section has none.  `shapes` are the section's discs and outlines.
 */
export function frameNear(shapes, x, y) {
  let best = null;
  let least = Infinity;
  for (const a of shapes ?? []) {
    const d = Math.hypot(a.x - x, a.y - y) - a.r;
    if (d < least) { least = d; best = a; }
  }
  if (!best) return null;
  return { x: best.x, y: best.y, r: best.r, spanUm: Math.max(FRAME_MIN_UM, FRAME_DIAMETERS * 2 * best.r) };
}

/** The worst point of a section in a measurement's `signed_sections` (`[x, y, z]`), or null. */
export function worstPoint(sections, section) {
  const i = (sections?.section ?? []).indexOf(section);
  const p = sections?.worst_xyz;
  if (i < 0 || !p || p.length < 3 * i + 3) return null;
  const at = [p[3 * i], p[3 * i + 1], p[3 * i + 2]];
  return at.every(Number.isFinite) ? at : null;
}

export const SECTION_CSS = `
.error-section { position: absolute; right: 12px; bottom: 56px; width: min(460px, 46%); height: min(400px, 60%); z-index: 6;
  display: flex; flex-direction: column; background: #101418; border: 1px solid #2e343b; border-radius: 8px; overflow: hidden;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.45); }
.error-section[hidden] { display: none; }
.error-section .head { display: flex; align-items: center; gap: 6px; padding: 4px 6px 4px 10px; font: 12px/1.3 system-ui, sans-serif;
  color: #e8eaed; border-bottom: 1px solid #2e343b; }
.error-section .head .title { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.error-section .head button { font: inherit; color: inherit; background: transparent; border: 1px solid #2e343b; border-radius: 5px;
  padding: 1px 7px; cursor: pointer; }
.error-section .head button:hover { background: rgba(255, 255, 255, 0.08); }
.error-section .body { position: relative; flex: 1; min-height: 0; }
`;

function installStyles(doc) {
  installSliceStyles(doc);
  if (!doc || doc.getElementById?.('error-section-styles')) return;
  const style = doc.createElement('style');
  style.id = 'error-section-styles';
  style.textContent = SECTION_CSS;
  (doc.head || doc.documentElement)?.append(style);
}

/**
 * The panel.  `onSection(key, section)` the section shown changed; `onSelect(key, info)` an
 * annotation was clicked (`{ id, section, x, y, z, r }`); `onClose()` its ✕.
 */
export class ErrorSectionPanel {
  constructor({ host, help = (node, text) => { node.dataset.help = text; return node; }, onSection, onSelect, onClose,
    document = globalThis.document } = {}) {
    this.callbacks = { onSection, onSelect, onClose };
    this.key = null;
    this.shown = null;     // what `show` was last given, so the same cell and measurement is not set again
    installStyles(document);
    const el = (tag, className = '', text = undefined) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const button = (text, label, tip, fn) => {
      const b = el('button', '', text);
      b.type = 'button';
      b.setAttribute('aria-label', label);
      help(b, tip);
      b.addEventListener('click', (e) => { e?.stopPropagation?.(); fn(); });
      return b;
    };
    this.root = el('div', 'error-section');
    this.root.hidden = true;
    const head = el('div', 'head');
    this.title = el('span', 'title');
    help(this.title, 'One section of the cell, cut flat, as Viking shows it (X to the right, Y down): its annotations '
      + 'on that section, the surface\'s cut through the same plane (the light line), and the two filled where they '
      + 'part, in the error map\'s colors: too big where the surface claims more than the annotation, too small where '
      + 'the annotation holds what the surface does not reach. A loop of the surface with no annotation on this '
      + 'section (a link passing through, another branch) is left unfilled: there is nothing here to hold it to. '
      + 'Drag to pan, scroll to zoom, double-click to fit; with the view focused, Up and Down step to the next '
      + 'annotated section. A click on an annotation flies the 3D view to it, and a click on the cell in the 3D '
      + 'view brings its section here. The white line in the 3D view is this section\'s cut.');
    this.prev = button('◀', 'The annotated section before', 'The annotated section before this one.', () => this.step(-1));
    this.next = button('▶', 'The next annotated section', 'The next annotated section.', () => this.step(1));
    this.worst = button('Worst', 'The section farthest off', 'The section whose farthest point is farthest from its '
      + 'annotations, on either side, framed on that point.', () => {
      if (this.worstAt === null) return;
      this.setSection(this.worstAt);
      this._frameWorst();
    });
    const close = button('✕', 'Close the Section view', 'Close the Section view.', () => this.callbacks.onClose?.());
    head.append(this.title, this.prev, this.next, this.worst, close);
    this.body = el('div', 'body');
    this.root.append(head, this.body);
    host.append(this.root);
    this.worstAt = null;
    this.label = '';
    this.view = new SliceView(this.body, {
      onSection: (section) => this._sectionChanged(section),
      onSelect: (info) => { if (info && this.key) this.callbacks.onSelect?.(this.key, info); },
    }, { document });
    this.view.setActive(false);
  }

  get open() { return !this.root.hidden; }

  /**
   * Show a cell: `{ key, label, volume, color, nodes, outlines, mesh, result }`.  The same cell
   * with the same surface and measurement keeps its section and view.
   */
  show(cell) {
    const same = this.shown && this.shown.key === cell.key && this.shown.mesh === cell.mesh
      && this.shown.result === cell.result;
    this.root.hidden = false;
    this.view.setActive(true);
    if (!same) {
      if (this.key && this.key !== cell.key) {
        this.view.removeAnnotations(this.key);
        this.view.removeSurface(this.key);
      }
      this.key = cell.key;
      this.label = cell.label;
      this.shown = { key: cell.key, mesh: cell.mesh, result: cell.result };
      this.worstAt = worstSection(cell.result?.signed_sections);
      this.view.setAnnotations(cell.key, {
        nodes: cell.nodes, outlines: cell.outlines, color: cell.color || '#9aa4b1', label: cell.label, volume: cell.volume,
      });
      this.view.setSurface(cell.key, {
        vertices: cell.mesh.vertices, faces: cell.mesh.faces, color: '#e8eaed', name: 'surface', fill: false,
      });
      this.sections = cell.result?.signed_sections ?? null;
      this.view.resize();
      if (this.worstAt !== null) this.view.setSection(this.worstAt);
      this.view.resetView();
      this._frameWorst();
    }
    this.view.resize();
    this._sectionChanged(this.view.section, { quiet: same });
  }

  /** The map's two colors (CSS) and its scale (µm). */
  setLook({ big, small }, scaleUm) {
    this.view.setDifference({ big, small });
    this.view.setScale(scaleUm);
  }

  setSection(section) {
    this.view.setSection(section);
    this._sectionChanged(this.view.section);
  }

  /**
   * Frame the annotation of the section shown nearest (x, y) (µm): a section of a whole cell is
   * a hundred microns of scattered dendrites, and the error is read on one of them.  False when
   * the section has no annotation.
   */
  frame(x, y) {
    if (!this.key || this.view.section === null) return false;
    const set = this.view.sets.get(this.key);
    const here = set ? annotationsAt(set.index, this.view.section) : { discs: [], outlines: [] };
    const at = frameNear([...here.outlines, ...here.discs], x, y);
    if (!at) return false;
    const width = this.body.clientWidth || 400;
    const height = this.body.clientHeight || 300;
    this.view.setView({ cx: at.x, cy: at.y, scale: Math.min(width, height) / at.spanUm });
    return true;
  }

  _frameWorst() {
    const p = worstPoint(this.sections, this.view.section);
    if (p) this.frame(p[0], p[1]);
  }

  /** The section at a point of the cell's frame (µm), framed there: a click on the cell in the 3D view. */
  setSectionAt(point) {
    if (!this.view.zMap || !Number.isFinite(point?.z)) return;
    this.setSection(Math.round(zToSection(this.view.zMap, point.z)));
    this.frame(point.x, point.y);
  }

  /** The annotated section before or after, following the dendrite in view: the annotation nearest the view's middle is framed. */
  step(by) {
    if (this.view.section === null) return;
    const { cx, cy } = this.view.getView();
    this.setSection(stepSection(this.view.sections, this.view.section, by));
    this.frame(cx, cy);
  }

  /** The current section's cut of the surface, six numbers a segment, for the 3D view. */
  contour() {
    return this.key ? this.view.contourPositions(this.key) : new Float64Array(0);
  }

  hide() {
    this.root.hidden = true;
    this.view.setActive(false);
  }

  /** Let go of the cell shown (it was unloaded, or its map turned off). */
  clear() {
    if (this.key) {
      this.view.removeAnnotations(this.key);
      this.view.removeSurface(this.key);
    }
    this.key = null;
    this.shown = null;
    this.hide();
  }

  _sectionChanged(section, { quiet = false } = {}) {
    this.title.textContent = section === null || section === undefined
      ? `Section view · ${this.label}` : `Section view · ${this.label} · section ${section}`;
    this.worst.disabled = this.worstAt === null;
    if (!quiet && this.key) this.callbacks.onSection?.(this.key, section);
  }
}
