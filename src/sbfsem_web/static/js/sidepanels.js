// Display & context and the render options in the left column (2.187.0, the user's design of
// 2026-12-17).  Until then they rose from the 3D view's toolbar over the render (2.61.0).
//
//   The bar   a thin bar at the foot of the cell list, split in half: "Display & context" on
//             the left, "Render settings" on the right, each with its ⧉ (a window of its own,
//             as the toolbar's ⧉ always did: renderdock.js, popout.js), and ⇥ at its end,
//             which docks both.
//   Over      a half's name opens its panel over the cell list, one at a time: the other
//             half closes the one open.  It covers the list from under the Volume row (kept
//             in sight, the list scrolled to its top while the panel is open and back after)
//             down to the bar, a bar of its own at its top with ▾ to fold it (2.192.0).  A
//             press anywhere off the panel and the bar folds it again, but not a press in
//             what the panel opened in the body (an in-page dropdown list, the hover help, a
//             dialog, a menu: `keepsOpen`).
//   Outline   each panel has its colors, a thin line fading from one to the other (app.css
//             --sp-display-a/b, --sp-render-a/b, 2.192.0, the user's design): around its half
//             of the bar; open over the list, around the panel and its half as one shape
//             (`outlinePath`, an SVG over the page); docked, around its slot; in a window of
//             its own, around the window's inner edge.
//   Docked    ⇥ puts both in a column of their own just right of the cell list, stacked,
//             each scrolling on its own, a divider between them that drags (the share is
//             kept, `sbfsem:side-panels`).  A press off them folds nothing; a half's name
//             shows or hides its panel there; ⇤ undocks.
//   See-through  the docked column floats over the render instead of narrowing it (2.192.0;
//             at the Compact size tier alone from 2.187.0), nearly transparent (10 % opaque) so
//             the cells show behind it, and 95 % opaque in 120 ms under the pointer, while a
//             field or a dropdown in it has the focus, and while the divider is dragged (app.css).
//
// The panels stay one set of elements wherever they are: the slots here are their home in
// the page, and their windows take them out of it and give them back.
//
// Pure apart from `SidePanels`, which takes its document and storage, so node tests both
// (tests/js/test_sidepanels.mjs).

import { LIST_DEFAULT_PX } from './layout.js';

export const PREFS_KEY = 'sbfsem:side-panels';
export const PANELS = Object.freeze(['display', 'render']);
export const LABELS = Object.freeze({ display: 'Display & context', render: 'Render settings' });
/** The share of the docked column the upper panel (Display & context) takes, by default and at most. */
export const SPLIT = Object.freeze({ initial: 0.5, min: 0.12, max: 0.88 });
/** Neither docked panel is dragged smaller than this, in CSS px. */
export const MIN_PANE_PX = 72;
/**
 * How opaque the docked column is: with the pointer over the render 10 %, under the pointer 95 %
 * (2.192.0), and with the pointer anywhere else -- the cell list, the bar, the tabs, or out of the
 * window, on another monitor -- 50 % (2.196.0, the user's words of 2026-12-17).
 */
export const SEE_THROUGH_OPACITY = 0.1;
export const SEE_THROUGH_HOVER = 0.95;
export const SEE_THROUGH_AWAY = 0.5;

/** The docked column's opacity for where the pointer is: 'column', 'render', or anywhere else. */
export function seeThroughOpacity(where) {
  if (where === 'column') return SEE_THROUGH_HOVER;
  if (where === 'render') return SEE_THROUGH_OPACITY;
  return SEE_THROUGH_AWAY;
}

/** A share kept in range; anything unreadable is the default. */
export function clampSplit(value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return SPLIT.initial;
  return Math.min(SPLIT.max, Math.max(SPLIT.min, v));
}

/** What this browser kept: `{ docked, split }`. */
export function readPrefs(store) {
  let kept = null;
  try { kept = JSON.parse(store?.getItem(PREFS_KEY) ?? 'null'); } catch { kept = null; }
  return {
    docked: kept?.docked === true,
    split: clampSplit(kept?.split ?? SPLIT.initial),
  };
}

/** Keep `{ docked, split }`; false when this browser will not. */
export function writePrefs(store, prefs) {
  try {
    store.setItem(PREFS_KEY, JSON.stringify({ docked: !!prefs.docked, split: clampSplit(prefs.split) }));
    return true;
  } catch {
    return false;
  }
}

/**
 * The divider dragged to `y` (CSS px, the page's frame) in a column from `top`, `height` tall:
 * the upper panel's share, each panel kept at least `MIN_PANE_PX`.
 */
export function splitAt(y, top, height) {
  if (!(height > 0)) return SPLIT.initial;
  const least = Math.min(0.5, MIN_PANE_PX / height);
  const share = (y - top) / height;
  return clampSplit(Math.min(1 - least, Math.max(least, share)));
}

/**
 * The see-through column: docked, at every size since 2.192.0 (the user's word: the render keeps
 * its width and goes on behind the column); at the Compact size tier alone from 2.187.0.
 */
export function seeThrough({ docked }) {
  return !!docked;
}

/**
 * The body's classes for the layout: `panels-see-through` (docked: a column over the render)
 * or `panels-over` (over the list), each only while a panel shows.  `shown`: which panels are
 * in the page, not hidden.  (`panels-docked`, a column of the grid that narrowed the render,
 * went in 2.192.0.)
 */
export function classesFor({ docked, tier, shown }) {
  const any = PANELS.some((id) => shown[id]);
  return {
    'panels-see-through': seeThrough({ docked, tier }) && any,
    'panels-over': !docked && any,
  };
}

/**
 * Whether a press on `target` leaves an open panel open over the list: what a panel opens
 * in the body (the in-page dropdown list, the hover help, a dialog, a menu or the colour
 * picker).  (The toolbar's buttons for the two panels were here too, until they went in 2.192.0.)
 */
export const KEEP_OPEN = [
  '.sel-pop', '.help-pop', 'dialog', '[role="dialog"]', '[role="menu"]', '[role="listbox"]',
  '.context-menu', '.menu-pop', '.color-pop', '.annot-pop',
].join(', ');

export function keepsOpen(target) {
  return !!target?.closest?.(KEEP_OPEN);
}

/**
 * Where the panel open over the list may go, in the layout's frame (CSS px): its foot is the
 * box's foot, and it is as tall as its controls up to the box's height (2.192.0, `place`), over
 * the list from under the Volume row (`keep`, when it is in sight) to the bar, when the list is shown;
 * at the content's left, under the tab row, as wide as the list would be, when it is hidden
 * or folded to its rail.  Rectangles are `{ left, top, right, bottom, width, height }` in
 * the page's frame.
 */
export function overBox({ layout, sidebar, bar, content, views, listShown, listWidth = LIST_DEFAULT_PX, keep = null }) {
  const wide = (w) => Math.max(280, Math.round(w));
  if (listShown && sidebar && bar) {
    const under = keep?.height > 0 && keep.bottom > sidebar.top && keep.bottom < bar.top
      ? keep.bottom : sidebar.top;
    return {
      left: Math.round(sidebar.left - layout.left),
      top: Math.round(under - layout.top),
      width: wide(sidebar.width),
      height: Math.max(0, Math.round(bar.top - under)),
    };
  }
  const top = (views ?? content).top;
  return {
    left: Math.round(content.left - layout.left),
    top: Math.round(top - layout.top),
    width: wide(listWidth),
    height: Math.max(0, Math.round(layout.bottom - top)),
  };
}

/**
 * Where the see-through docked column goes: at the content's left, under the tab row, down
 * to the foot of the 3D view (`viewport`, so its toolbar stays in reach) or of the layout on
 * the other tabs; right of the cell list when the list is open over the content (`sidebar`).
 */
export function seeThroughBox({ layout, content, views, sidebar = null, viewport = null }) {
  const top = (views ?? content).top;
  const foot = viewport?.height > 0 ? Math.min(viewport.bottom, layout.bottom) : layout.bottom;
  return {
    left: Math.round(Math.max(content.left, sidebar?.right ?? -Infinity) - layout.left),
    top: Math.round(top - layout.top),
    height: Math.max(0, Math.round(foot - top)),
  };
}

/**
 * The outline of a panel open over the list, as an SVG path in the page's frame (CSS px): the
 * panel and its half of the bar as one shape when the half sits right under it (`joined`),
 * the panel's box alone otherwise.  Drawn `inset` in from the boxes' edges, so a line of
 * twice that width stays inside them.
 */
export function outlinePath(panel, half, { inset = 0.75, tolerance = 3 } = {}) {
  const has = (b) => !!b && b.width > 0 && b.height > 0;
  if (!has(panel)) return { d: '', joined: false };
  const n = (v) => Math.round(v * 100) / 100;
  const L = panel.left + inset;
  const T = panel.top + inset;
  const R = panel.right - inset;
  const B = panel.bottom - inset;
  const joined = has(half) && Math.abs(half.top - panel.bottom) <= tolerance
    && half.left >= panel.left - tolerance && half.right <= panel.right + tolerance;
  if (!joined) return { d: `M${n(L)} ${n(T)}H${n(R)}V${n(B)}H${n(L)}Z`, joined };
  // Flush with the panel's side, the half carries the side straight down.
  const hL = half.left - panel.left <= tolerance ? L : half.left + inset;
  const hR = panel.right - half.right <= tolerance ? R : half.right - inset;
  const hB = half.bottom - inset;
  const d = [`M${n(L)} ${n(T)}`, `H${n(R)}`];
  if (hR === R) d.push(`V${n(hB)}`);
  else d.push(`V${n(B)}`, `H${n(hR)}`, `V${n(hB)}`);
  if (hL === L) d.push(`H${n(L)}`);
  else d.push(`H${n(hL)}`, `V${n(B)}`, `H${n(L)}`);
  d.push('Z');
  return { d: d.join(''), joined };
}

/** A bar half's caret and state: ▾ and lit while its panel shows in the page. */
function markHalf(button, open) {
  button.setAttribute('aria-expanded', String(open));
  button.classList.toggle('open', open);
  const caret = button.querySelector('.caret');
  if (caret) caret.textContent = open ? '▾' : '▸';
}

/**
 * The page's side.  `root` the panels' container (a child of the layout), `slots` its two
 * homes by panel, `divider` between them, `bar` the bar with `halves` and `pops` by panel
 * and `dockButton`; `layout`, `sidebar`, `content`, `views` and the 3D `viewport` to place it.  `panels` by
 * id: `{ shown(), out(), open(), close(), pop() }`, the page's own ways to open, close and
 * pop out each (app.js).  `onChange()` after every change.  Optional: `keep` the Volume row
 * the panel open over the list stays under, `scroller` what scrolls it out of sight (the list's
 * top part), `head` `{ bar, label, button }` the open panel's own bar with ▾, and `outline`
 * `{ svg, paths: { display, render }, gradients: { display, render } }`, the SVG it is drawn in.
 */
export class SidePanels {
  constructor({
    doc = globalThis.document, store = globalThis.localStorage, tier = 'regular',
    root, slots, divider, bar, halves, pops, dockButton, layout, sidebar, content, views, viewport = null,
    keep = null, scroller = null, head = null, outline = null,
    panels, onChange = () => {}, onAwayPress = null,
  }) {
    Object.assign(this, {
      doc, store, tier, root, slots, divider, bar, halves, pops, dockButton,
      layout, sidebar, content, views, viewport, keep, scroller, head, outline, panels, onChange, onAwayPress,
    });
    this.away = false;
    const kept = readPrefs(store);
    this.docked = kept.docked;
    this.split = kept.split;
    this.syncing = false;
    // Where the list was scrolled before a panel opened over it and took it to its top.
    this.listScroll = null;
    for (const id of PANELS) {
      halves[id].addEventListener('click', () => this.toggle(id));
      pops[id].addEventListener('click', () => this.panels[id].pop());
    }
    dockButton.addEventListener('click', () => this.setDocked(!this.docked));
    head?.button?.addEventListener('click', () => this.collapse());
    scroller?.addEventListener('scroll', () => this.place(), { passive: true });
    // A press off the panel open over the list folds it (capture: before anything under it
    // stops the press).  Docked, nothing folds.
    doc.addEventListener('pointerdown', (event) => this.pressed(event), true);
    // Where the pointer is sets how see-through the docked column is (seeThroughOpacity): the
    // body's `sp-pointer-render` while it is over the render, not on the column.
    const pointerAt = (event) => {
      const t = event.target;
      const inRender = !!(views && t && views.contains(t) && !root.contains(t));
      doc.body?.classList.toggle('sp-pointer-render', inRender);
    };
    doc.addEventListener('pointerover', pointerAt, { passive: true });
    // Out of the window (another monitor, the browser's own bars): anywhere else.
    doc.addEventListener('pointerout', (event) => {
      if (!event.relatedTarget) doc.body?.classList.remove('sp-pointer-render');
    }, { passive: true });
    this.bindDivider();
    const win = doc.defaultView;
    win?.addEventListener('resize', () => this.place());
    if (win && 'ResizeObserver' in win) {
      const watch = new win.ResizeObserver(() => this.place());
      // The panel itself too: a level picked in the render options makes it taller or shorter,
    // and its outline follows.
    for (const el of [layout, sidebar, bar, viewport, keep, root]) if (el) watch.observe(el);
    }
    this.applySplit();
  }

  /**
   * Off the 3D render tab the docked column folds away, and comes back as it was on the way
   * back (2.196.0, the user's words of 2026-12-17: "When switching tabs, the second column
   * should auto-collapse. When switching back to 3D render, remember last state and restore").
   * Only the docked column: its state, the panels shown and the divider are kept as they are.
   */
  setAway(away) {
    this.away = !!away;
    this.doc.body?.classList.toggle('panels-away', this.away && this.docked);
    this.place();
  }

  /** A half's name: show its panel (over the list, the other folded), hide it, or front its window. */
  toggle(id) {
    const panel = this.panels[id];
    // Docked, off the 3D render tab: the panels are its, so go back to it and show this one there.
    if (this.away && this.docked && !panel.out() && this.onAwayPress) {
      this.onAwayPress();
      if (!panel.shown()) this.show(id);
      this.sync();
      return;
    }
    if (panel.out()) { panel.pop(); return; }
    if (panel.shown()) panel.close();
    else this.show(id);
    this.sync();
  }

  /** Show panel `id` in the page: over the list (the other folded) or in the docked column. */
  show(id) {
    const panel = this.panels[id];
    if (panel.out()) { panel.pop(); return; }
    if (!this.docked) {
      for (const other of PANELS) if (other !== id && this.panels[other].shown()) this.panels[other].close();
      this.showVolume();
    }
    if (!panel.shown()) panel.open();
    this.sync();
  }

  /** Over the list: the Volume row in sight, the list's scroll kept to put back at the fold. */
  showVolume() {
    const s = this.scroller;
    if (!s || !(s.scrollTop > 0)) return;
    if (this.listScroll === null) this.listScroll = s.scrollTop;
    s.scrollTop = 0;
  }

  /** Fold whatever is open over the list. */
  collapse() {
    if (this.docked) return;
    for (const id of PANELS) if (this.panels[id].shown()) this.panels[id].close();
    this.sync();
  }

  /** Nothing over the list any more: the list scrolled back to where it was. */
  restoreList() {
    if (this.listScroll === null || this.open) return;
    if (this.scroller) this.scroller.scrollTop = this.listScroll;
    this.listScroll = null;
  }

  /** Whether a panel shows over the list now. */
  get open() {
    return !this.docked && PANELS.some((id) => this.panels[id].shown());
  }

  pressed(event) {
    if (!this.open) return;
    const t = event.target;
    if (this.root.contains(t) || this.bar.contains(t) || keepsOpen(t)) return;
    this.collapse();
  }

  /** Dock both beside the list, or put them back over it (folded). */
  setDocked(on) {
    this.docked = !!on;
    writePrefs(this.store, { docked: this.docked, split: this.split });
    for (const id of PANELS) {
      const panel = this.panels[id];
      if (panel.out()) continue;
      if (this.docked && !panel.shown()) panel.open();
      else if (!this.docked && panel.shown()) panel.close();
    }
    this.sync();
  }

  setTier(tier) {
    this.tier = tier;
    this.sync();
  }

  /** The upper panel's share of the docked column. */
  applySplit() {
    this.root.style.setProperty('--sp-split', `${(this.split * 100).toFixed(2)}%`);
    this.divider.setAttribute('aria-valuenow', String(Math.round(this.split * 100)));
  }

  setSplit(value, keep = true) {
    this.split = clampSplit(value);
    this.applySplit();
    if (keep) writePrefs(this.store, { docked: this.docked, split: this.split });
  }

  bindDivider() {
    const d = this.divider;
    d.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      d.setPointerCapture?.(event.pointerId);
      d.classList.add('dragging');
      this.root.classList.add('held');
      const box = this.root.getBoundingClientRect();
      const move = (e) => this.setSplit(splitAt(e.clientY, box.top, box.height), false);
      const up = () => {
        d.removeEventListener('pointermove', move);
        d.removeEventListener('pointerup', up);
        d.removeEventListener('pointercancel', up);
        d.classList.remove('dragging');
        this.root.classList.remove('held');
        this.setSplit(this.split);
      };
      d.addEventListener('pointermove', move);
      d.addEventListener('pointerup', up);
      d.addEventListener('pointercancel', up);
    });
    d.addEventListener('keydown', (event) => {
      const step = { ArrowUp: -0.05, ArrowDown: 0.05 }[event.key];
      if (step === undefined) return;
      event.preventDefault();
      this.setSplit(this.split + step);
    });
    d.addEventListener('dblclick', () => this.setSplit(SPLIT.initial));
  }

  /** What shows, where, and how each half and button says so. */
  sync() {
    if (this.syncing) return;
    this.syncing = true;
    try {
      const shown = {};
      for (const id of PANELS) shown[id] = !this.panels[id].out() && this.panels[id].shown();
      const classes = classesFor({ docked: this.docked, tier: this.tier, shown });
      const body = this.doc.body;
      for (const [name, on] of Object.entries(classes)) body.classList.toggle(name, on);
      body.classList.toggle('panels-away', !!this.away && this.docked);
      this.root.hidden = !PANELS.some((id) => shown[id]);
      for (const id of PANELS) this.slots[id].hidden = !shown[id];
      this.divider.hidden = !(this.docked && shown.display && shown.render);
      this.root.classList.toggle('both', !this.divider.hidden);
      for (const id of PANELS) {
        const out = this.panels[id].out();
        markHalf(this.halves[id], shown[id]);
        this.halves[id].title = out
          ? `${LABELS[id]} is in its own window: bring it to the front`
          : (shown[id] ? `Hide ${LABELS[id]}`
            : `Show ${LABELS[id]} ${this.docked ? 'in the column beside the cell list' : 'over the cell list'}`);
        this.halves[id].classList.toggle('out', out);
        const pop = this.pops[id];
        pop.classList.toggle('open', out);
        pop.setAttribute('aria-pressed', String(out));
        pop.title = out ? `${LABELS[id]} is in its own window: bring it to the front`
          : `Open ${LABELS[id]} in a window of its own`;
        pop.setAttribute('aria-label', pop.title);
      }
      this.dockButton.textContent = this.docked ? '⇤' : '⇥';
      this.dockButton.setAttribute('aria-pressed', String(this.docked));
      this.dockButton.title = this.docked
        ? 'Undock: Display & context and Render settings open over the cell list again, one at a time'
        : 'Dock Display & context and Render settings in a column beside the cell list, one above the other';
      this.dockButton.setAttribute('aria-label', this.dockButton.title);
      // The open panel's own bar over the list, ▾ folding it.
      const over = PANELS.find((id) => !this.docked && shown[id]) ?? null;
      this.root.dataset.panel = over ?? (this.docked ? 'docked' : '');
      if (this.head?.bar) {
        this.head.bar.hidden = !over;
        if (over) {
          if (this.head.label) this.head.label.textContent = LABELS[over];
          if (this.head.button) {
            this.head.button.title = `Fold ${LABELS[over]} (a press anywhere off it does too)`;
            this.head.button.setAttribute('aria-label', this.head.button.title);
          }
        }
      }
      if (!over) this.restoreList();
      this.place();
    } finally {
      this.syncing = false;
    }
    this.onChange(this);
  }

  /** Put the container where it goes for the layout now (docked in the grid needs nothing). */
  place() {
    const s = this.root.style;
    const body = this.doc.body;
    const rect = (el) => el?.getBoundingClientRect?.();
    const layout = rect(this.layout);
    if (!layout || this.root.hidden || this.away) {
      this.clearReadout(null);
      this.drawOutline();
      return;
    }
    let box = null;
    if (body.classList.contains('panels-see-through')) {
      const listShown = !body.classList.contains('cells-hidden') && !!this.sidebar?.offsetParent;
      box = seeThroughBox({
        layout, content: rect(this.content), views: rect(this.views), sidebar: listShown ? rect(this.sidebar) : null,
        viewport: rect(this.viewport),
      });
    } else if (body.classList.contains('panels-over')) {
      const listShown = !body.classList.contains('cells-hidden') && !!this.sidebar?.offsetParent;
      const listWidth = parseFloat(this.doc.documentElement.style.getPropertyValue('--sidebar-w'))
        || parseFloat(this.doc.defaultView?.getComputedStyle(this.doc.documentElement).getPropertyValue('--list-default-w'))
        || LIST_DEFAULT_PX;
      box = overBox({
        layout, sidebar: rect(this.sidebar), bar: rect(this.bar), content: rect(this.content),
        views: rect(this.views), listShown, listWidth, keep: listShown ? rect(this.keep) : null,
      });
    }
    if (!box) {
      for (const p of ['left', 'top', 'width', 'height', 'bottom', 'max-height']) s.removeProperty(p);
      this.clearReadout(null);
      this.drawOutline();
      return;
    }
    s.left = `${box.left}px`;
    if (body.classList.contains('panels-over')) {
      // As tall as its controls (the render options' level shows more or fewer), its foot on
      // the bar, never higher than the box (2.192.0): bottom-anchored, `height: auto`.
      s.top = 'auto';
      s.height = 'auto';
      s.bottom = `${Math.max(0, Math.round(layout.height - box.top - box.height))}px`;
      s.maxHeight = `${box.height}px`;
    } else {
      s.removeProperty('bottom');
      s.removeProperty('max-height');
      s.top = `${box.top}px`;
      s.height = `${box.height}px`;
    }
    if (box.width) s.width = `${box.width}px`;
    else s.removeProperty('width');
    this.clearReadout(body.classList.contains('panels-see-through') ? rect(this.root) : null);
    this.drawOutline();
  }

  /**
   * Docked over the render, the column would cover the readout, its marker table and the move
   * panel at the render's top left (2.196.0, the user's words of 2026-12-17: "It needs to move
   * to the right if there are two columns"): `--sp-clear` is how far the column reaches into
   * the render, and the overlay starts past it.  `column` null: nothing over the render.
   */
  clearReadout(column) {
    const root = this.doc.documentElement;
    const view = this.viewport?.getBoundingClientRect?.();
    // Past the column's right edge, wherever it starts (at Compact the cell list floats there too).
    const over = column && view && column.width > 0 && column.left < view.right && column.right > view.left
      ? Math.max(0, Math.min(column.right, view.right) - view.left) : 0;
    const value = over > 0 ? `${Math.round(over)}px` : '';
    if (root.style.getPropertyValue('--sp-clear') === value) return;
    if (value) root.style.setProperty('--sp-clear', value);
    else root.style.removeProperty('--sp-clear');
  }

  /** The outline of the panel open over the list and its half, as one shape (`outlinePath`). */
  drawOutline() {
    const o = this.outline;
    const over = this.root.hidden ? '' : (this.root.dataset?.panel ?? '');
    for (const id of PANELS) {
      const path = o?.paths?.[id];
      let joined = false;
      if (path) {
        let d = '';
        if (id === over) {
          const panel = this.root.getBoundingClientRect();
          const half = this.halves[id].parentElement?.getBoundingClientRect?.() ?? null;
          ({ d, joined } = outlinePath(panel, half));
          const g = o.gradients?.[id];
          if (g && d) {
            const right = joined && half ? Math.max(panel.right, half.right) : panel.right;
            const bottom = joined && half ? half.bottom : panel.bottom;
            g.setAttribute('x1', String(Math.round(panel.left)));
            g.setAttribute('y1', String(Math.round(panel.top)));
            g.setAttribute('x2', String(Math.round(right)));
            g.setAttribute('y2', String(Math.round(bottom)));
          }
        }
        if (d) path.setAttribute('d', d);
        else path.removeAttribute?.('d');
        path.style.display = d ? '' : 'none';
      }
      this.halves[id].parentElement?.classList?.toggle('joined', joined);
    }
    // An SVG element has no `hidden` property of its own: the attribute (app.css hides it).
    o?.svg?.toggleAttribute?.('hidden', !over);
  }
}
