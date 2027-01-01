// Toolbars that stay one row (2.87.0; the layout audit's R5,
// docs/context/ui-audit-2026-12-15.md).  The 3D render's toolbar was three rows (129 px)
// at 1024 px wide and two up to about 1,900 px; Render compare, Network and the
// Connectivity panes' heads wrapped the same way.  Now a row keeps its order, and what
// does not fit goes into a ⋯ menu at its end, the least used first.
//
// Each item of the row says how it folds:
//   data-fold="3"       folds, in rising order (1 goes first); ties go from the row's end back
//   data-fold="shrink"  never folds: a line of words that ends in … when room is short
//                       (it keeps `data-room` px, 120 unless said)
//   data-fold="line"    never folds: words that need their room (Render compare's progress,
//                       760 px), beside the items where that is left and in a line of their
//                       own under them where not; the items are fitted as if it were not there
//   (none)              never folds
// An item folded is moved, the element itself, into the menu, and back when there is
// room, so its id, its listeners and its state go with it.

import { helpOn } from './helphover.js';

/** The room a shrinking item keeps, in px, unless it says otherwise. */
export const SHRINK_ROOM_PX = 120;

/**
 * The order the foldable items go in: by rank, lowest first; ties from the row's end back.
 * @param {(number|null)[]} ranks  each item's `data-fold` rank, null for one that never folds
 * @returns {number[]} indices into `ranks`
 */
export function foldOrderOf(ranks) {
  return ranks
    .map((rank, i) => [rank, i])
    .filter(([rank]) => rank != null && Number.isFinite(rank))
    .sort((a, b) => a[0] - b[0] || b[1] - a[1])
    .map(([, i]) => i);
}

/**
 * Which items to fold.
 *
 * @param {object} o
 * @param {number[]} o.widths  every item's width, in row order (0 for one not shown)
 * @param {(number|null)[]} o.ranks  each item's rank; null never folds
 * @param {number} o.available  the row's inner width, less what shrinking items keep
 * @param {number} o.more  the ⋯ button's width, needed once anything folds
 * @param {number} [o.gap]  the gap between two items
 * @returns {Set<number>} the items to fold; empty when all of them fit
 */
export function itemsToFold({ widths, ranks, available, more, gap = 0 }) {
  const shown = new Set(widths.map((w, i) => (w > 0 ? i : -1)).filter((i) => i >= 0));
  const span = (extra = 0) => {
    let sum = 0;
    for (const i of shown) sum += widths[i];
    const count = shown.size + extra;
    return sum + gap * Math.max(0, count - 1);
  };
  const folded = new Set();
  if (span() <= available) return folded;
  for (const i of foldOrderOf(ranks)) {
    if (!shown.has(i)) continue;
    // With anything folded the ⋯ button is one more item in the row.
    if (folded.size && span(1) + more <= available) break;
    shown.delete(i);
    folded.add(i);
  }
  return folded;
}

const SPECIAL = new Set(['shrink', 'line']);

const rankOf = (el) => {
  const value = el.dataset.fold;
  if (value == null || SPECIAL.has(value)) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/**
 * Whether a press on `target` outside the ⋯ menu leaves it open: one on the in-page list of a
 * select in the menu (selectpicker.js draws it in the page's body, not in the menu).
 */
export function pressKeepsMenu(target) {
  return !!target?.closest?.('.sel-pop');
}

export class ToolRow {
  /**
   * @param {HTMLElement} row  the toolbar
   * @param {object} [options]
   * @param {string} [options.label]  what the ⋯ button's hover says
   */
  constructor(row, { label = 'More tools' } = {}) {
    this.row = row;
    const doc = row.ownerDocument;
    this.doc = doc;
    row.classList.add('tool-row');
    // Every item, in row order: a folded one is remembered by a place-holder left where it was.
    this.items = [...row.children].filter((el) => el.tagName !== 'INPUT' || el.type !== 'file');
    this.slots = new Map();
    this.widths = new Map();
    this.more = doc.createElement('button');
    Object.assign(this.more, { type: 'button', className: 'tool-more', textContent: '⋯', hidden: true });
    helpOn(this.more, label);
    this.more.setAttribute('aria-label', label);
    this.more.setAttribute('aria-haspopup', 'true');
    this.more.setAttribute('aria-expanded', 'false');
    // Before a line of words that may take a row of its own, so it stays on the items' row.
    const line = this.items.find((el) => el.dataset.fold === 'line');
    row.insertBefore(this.more, line ?? null);
    row.classList.toggle('tool-row-line', !!line);
    this.menu = doc.createElement('div');
    this.menu.className = 'menu-pop tool-menu';
    this.menu.setAttribute('role', 'group');
    this.menu.setAttribute('aria-label', label);
    this.menu.hidden = true;
    doc.body.append(this.menu);

    this.more.addEventListener('click', (event) => {
      event.stopPropagation();
      this.setMenu(this.menu.hidden);
    });
    // A button in the menu does its work and closes it; a box, a list or a field leaves
    // it open, for the next one.
    this.menu.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (button && !button.closest('label')) this.setMenu(false);
    });
    // The in-page list of a select in the menu (selectpicker.js) is drawn in the page's
    // body, outside the menu: a press on its rows is inside the menu for this purpose, or
    // the menu closed under the press, the select went with it and the pick was lost.  An
    // Escape the list took (cancelled) closes only the list, as the browser's own does.
    this.outside = (event) => {
      if (pressKeepsMenu(event.target)) return;
      if (!this.menu.contains(event.target) && !this.more.contains(event.target)) this.setMenu(false);
    };
    this.escape = (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      this.setMenu(false);
      this.more.focus({ preventScroll: true });
    };

    let queued = false;
    this.later = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; this.fit(); });
    };
    new ResizeObserver(this.later).observe(row);
    // An item shown or hidden by its page (Clear selection) changes
    // what fits.  The ⋯ button's own coming and going is not news.
    new MutationObserver((records) => {
      if (records.some((r) => r.target !== this.more)) this.later();
    }).observe(row, { attributes: true, attributeFilter: ['hidden'], subtree: true });
    this.moreWidth = 0;
    this.fit();
  }

  /** Is `el` in the row and shown? */
  shownInRow(el) { return el.parentNode === this.row && el.getClientRects().length > 0; }

  /** Fold what does not fit, and bring back what does.  Call it after an item comes or goes. */
  fit() {
    const row = this.row;
    // Its tab is hidden: so is its menu.
    if (!row.clientWidth) { this.setMenu(false); return; }
    const style = getComputedStyle(row);
    const gap = parseFloat(style.columnGap) || 0;
    // Measure what is in the row; an item in the menu keeps the width it had in the row.
    for (const el of this.items) {
      if (this.shownInRow(el)) this.widths.set(el, el.getBoundingClientRect().width);
      else if (el.parentNode === row) this.widths.set(el, 0);
    }
    if (!this.more.hidden) this.moreWidth = this.more.getBoundingClientRect().width;
    const more = this.moreWidth || 30;

    const shrinking = this.items.filter((el) => el.dataset.fold === 'shrink' && this.shownInRow(el));
    const kept = shrinking.reduce((sum, el) => sum + Number(el.dataset.room || SHRINK_ROOM_PX) + gap, 0);
    const counted = this.items.filter((el) => !SPECIAL.has(el.dataset.fold));
    const widths = counted.map((el) => (el.parentNode === row ? this.widths.get(el) || 0
      : (el.hidden ? 0 : this.widths.get(el) || 0)));
    const ranks = counted.map(rankOf);
    const available = row.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - kept;
    const fold = itemsToFold({ widths, ranks, available, more, gap });
    let changed = false;
    counted.forEach((el, i) => {
      const out = fold.has(i);
      const isOut = el.parentNode === this.menu;
      if (out === isOut) return;
      changed = true;
      if (out) {
        const slot = this.slots.get(el) ?? this.doc.createComment('folded');
        this.slots.set(el, slot);
        el.replaceWith(slot);
        this.menu.append(el);
      } else {
        this.slots.get(el)?.replaceWith(el);
      }
    });
    if (changed) {
      // The menu lists them in the row's order.
      this.menu.append(...this.items.filter((el) => el.parentNode === this.menu));
    }
    if (this.more.hidden !== (fold.size === 0)) this.more.hidden = fold.size === 0;
    if (!this.more.hidden && !this.moreWidth) this.moreWidth = this.more.getBoundingClientRect().width;
    if (this.more.hidden) this.setMenu(false);
    else if (!this.menu.hidden) this.place();
  }

  /** The items now in the ⋯ menu. */
  get folded() { return this.items.filter((el) => el.parentNode === this.menu); }

  place() {
    const view = this.doc.defaultView;
    const anchor = this.more.getBoundingClientRect();
    const width = this.menu.getBoundingClientRect().width;
    this.menu.style.left = `${Math.max(4, Math.min(anchor.right - width, view.innerWidth - width - 4))}px`;
    // A toolbar along the bottom opens its menu upward, clear of the row; one along the top, downward.
    const row = this.row.getBoundingClientRect();
    if (anchor.top > view.innerHeight / 2) {
      this.menu.style.top = '';
      this.menu.style.bottom = `${view.innerHeight - row.top + 2}px`;
      this.menu.style.maxHeight = `${Math.max(120, row.top - 10)}px`;
    } else {
      this.menu.style.bottom = '';
      this.menu.style.top = `${row.bottom + 2}px`;
      this.menu.style.maxHeight = `${Math.max(120, view.innerHeight - row.bottom - 10)}px`;
    }
  }

  setMenu(open) {
    const doc = this.doc;
    doc.removeEventListener('pointerdown', this.outside, true);
    doc.removeEventListener('keydown', this.escape, true);
    this.menu.hidden = !open;
    this.more.setAttribute('aria-expanded', String(open));
    this.more.classList.toggle('open', open);
    if (!open) return;
    this.place();
    doc.addEventListener('pointerdown', this.outside, true);
    doc.addEventListener('keydown', this.escape, true);
  }
}
