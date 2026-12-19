// A guide drawn over the 3D view for Straighten (James, 2026-12-18: "the ability to draw a
// vector arrow and a vector curve on which to straighten the centers (or outside edges) of the
// annotations"): an arrow (two clicks) or a curve (clicks until Enter or a double click), drawn
// as an SVG over the canvas and kept in the volume's frame, so it stays where it was put when
// the view turns.  A click is put on the plane through what is chosen, facing the screen (the
// depth of the stretch being straightened); a drag still turns the view.  Once drawn, each
// point is a handle a drag moves (in the screen's plane through it), and the view the guide
// holds as seen from is taken again.  The math is straighten.js's (`guidePath`, `ontoGuide`).

import { guidePath } from './straighten.js';

const SVG = 'http://www.w3.org/2000/svg';
const CLICK_PX = 5;

const svgEl = (name, attrs = {}) => {
  const e = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

export class GuideDraw {
  /**
   * `renderer` (Renderer3D: `screenOfVolume`, `volumeAtScreen`, `screenAxes`, `container`,
   * `webgl`, `controls`); `onDone(guide)` when a guide is drawn; `onEdit(guide)` when a handle
   * moved it; `onCancel()` when the drawing was let go of.  A guide is
   * `{ points, curved, right, up, source }`: points um in `source`'s frame.
   */
  constructor({ renderer, onDone = () => {}, onEdit = () => {}, onCancel = () => {} }) {
    Object.assign(this, { renderer, onDone, onEdit, onCancel });
    this.drawing = null;    // { curved, anchor, source, points, hover }
    this.guide = null;      // the guide drawn, shown with its handles
    this._svg = null;
    this._abort = null;
  }

  get active() { return !!this.drawing; }

  get shown() { return !!this.guide || !!this.drawing; }

  /** Start drawing: `curved` a curve (else an arrow), clicks put at `anchor`'s depth. */
  start({ curved, anchor, source }) {
    this.cancel({ quiet: true });
    this.clear();
    this.drawing = { curved: !!curved, anchor, source, points: [], hover: null };
    this._listen();
    this._draw();
  }

  /** A curve's drawing ended (Enter, a double click): the guide, if it has two points. */
  finish() {
    const d = this.drawing;
    if (!d) return false;
    if (d.points.length < 2) return false;
    this.drawing = null;
    this.guide = { points: d.points, curved: d.curved, source: d.source, ...this.renderer.screenAxes(d.source) };
    this._listen();
    this._draw();
    this.onDone(this.guide);
    return true;
  }

  /** Let go of the drawing (Esc); `quiet` hears no `onCancel`. */
  cancel({ quiet = false } = {}) {
    if (!this.drawing) return false;
    this.drawing = null;
    if (!this.guide) this._unlisten();
    this._draw();
    if (!quiet) this.onCancel();
    return true;
  }

  /** The guide and its drawing gone from the view. */
  clear() {
    this.drawing = null;
    this.guide = null;
    this._unlisten();
    this._svg?.remove();
    this._svg = null;
  }

  // -- the pointer ---------------------------------------------------------------------------

  _listen() {
    if (this._abort) return;
    this._abort = new AbortController();
    const signal = this._abort.signal;
    const canvas = this.renderer.webgl.domElement;
    let down = null;
    // Ahead of the renderer's own listeners (capture), so a click that places a point selects
    // nothing; a drag is left to turn the view.
    canvas.addEventListener('pointerdown', (e) => {
      down = this.drawing && e.button === 0 && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey
        ? { x: e.clientX, y: e.clientY } : null;
    }, { capture: true, signal });
    canvas.addEventListener('pointerup', (e) => {
      if (!down || !this.drawing) return;
      const near = Math.hypot(e.clientX - down.x, e.clientY - down.y) <= CLICK_PX;
      down = null;
      if (near) {
        this._swallow = true;     // the click this ends selects nothing, the last point's too
        this._place(e.clientX, e.clientY);
      }
    }, { capture: true, signal });
    for (const type of ['click', 'dblclick']) {
      canvas.addEventListener(type, (e) => {
        if (!this.drawing && !this._swallow) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        if (type === 'click') this._swallow = false;
        if (type === 'dblclick' && this.drawing?.curved) this.finish();
      }, { capture: true, signal });
    }
    canvas.addEventListener('pointermove', (e) => {
      if (!this.drawing) return;
      this.drawing.hover = [e.clientX, e.clientY];
      this._draw();
    }, { signal });
    this.renderer.controls?.addEventListener?.('change', this._onView = () => this._draw());
    window.addEventListener('resize', () => this._draw(), { signal });
  }

  _unlisten() {
    this._abort?.abort();
    this._abort = null;
    if (this._onView) this.renderer.controls?.removeEventListener?.('change', this._onView);
    this._onView = null;
  }

  /** A click on the view: a point of the guide, at the chosen annotation's depth. */
  _place(x, y) {
    const d = this.drawing;
    const p = this.renderer.volumeAtScreen(x, y, d.anchor, d.source);
    if (!p) return;
    const last = d.points[d.points.length - 1];
    // A double click's second press places nothing new.
    if (last) {
      const at = this.renderer.screenOfVolume(last, d.source);
      if (at && Math.hypot(at[0] - x, at[1] - y) <= CLICK_PX) return;
    }
    d.points.push(p);
    this._draw();
    if (!d.curved && d.points.length === 2) this.finish();
  }

  /** A handle dragged: its point carried in the screen's plane through it. */
  _dragHandle(index, e) {
    const g = this.guide;
    if (!g) return;
    e.stopPropagation();
    e.preventDefault();
    const controls = this.renderer.controls;
    if (controls) controls.enabled = false;
    const move = (ev) => {
      const p = this.renderer.volumeAtScreen(ev.clientX, ev.clientY, g.points[index], g.source);
      if (!p) return;
      g.points = g.points.map((q, i) => (i === index ? p : q));
      Object.assign(g, this.renderer.screenAxes(g.source));
      this._draw();
      this.onEdit(g);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (controls) controls.enabled = true;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // -- drawing -------------------------------------------------------------------------------

  _draw() {
    const d = this.drawing;
    const g = this.guide;
    if (!d && !g) {
      this._svg?.remove();
      this._svg = null;
      return;
    }
    const host = this.renderer.container;
    const canvas = this.renderer.webgl.domElement;
    if (!this._svg) {
      this._svg = svgEl('svg', { class: 'guide-svg' });
      host.appendChild(this._svg);
    }
    const hr = host.getBoundingClientRect();
    const cr = canvas.getBoundingClientRect();
    Object.assign(this._svg.style, {
      left: `${cr.left - hr.left}px`, top: `${cr.top - hr.top}px`, width: `${cr.width}px`, height: `${cr.height}px`,
    });
    this._svg.setAttribute('viewBox', `0 0 ${cr.width} ${cr.height}`);
    this._svg.replaceChildren();
    const source = (d ?? g).source;
    const points = d ? d.points : g.points;
    const curved = (d ?? g).curved;
    const toLocal = (p) => {
      const s = this.renderer.screenOfVolume(p, source);
      return s ? [s[0] - cr.left, s[1] - cr.top] : null;
    };
    const path = guidePath(points, curved).map(toLocal).filter(Boolean);
    if (d?.hover && points.length) {
      path.push([d.hover[0] - cr.left, d.hover[1] - cr.top]);
    }
    if (path.length >= 2) {
      const line = path.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
      this._svg.append(svgEl('polyline', { class: 'guide-halo', points: line }));
      this._svg.append(svgEl('polyline', { class: 'guide-line', points: line }));
      // The arrowhead at the guide's end: which way is "left" and "right" (its first point to its last).
      const [x1, y1] = path[path.length - 2];
      const [x2, y2] = path[path.length - 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len > 1) {
        const ux = (x2 - x1) / len;
        const uy = (y2 - y1) / len;
        const head = `${x2},${y2} ${x2 - 12 * ux + 6 * uy},${y2 - 12 * uy - 6 * ux} ${x2 - 12 * ux - 6 * uy},${y2 - 12 * uy + 6 * ux}`;
        this._svg.append(svgEl('polygon', { class: 'guide-head', points: head }));
      }
    }
    points.forEach((p, i) => {
      const s = toLocal(p);
      if (!s) return;
      const handle = svgEl('circle', { class: `guide-handle${g ? ' live' : ''}`, cx: s[0], cy: s[1], r: 6 });
      handle.dataset.index = String(i);
      if (g) handle.addEventListener('pointerdown', (e) => this._dragHandle(i, e));
      this._svg.append(handle);
    });
  }
}
