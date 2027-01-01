// The tab row stays one line at any width (2.85.0; the layout audit of 2026-12-15,
// docs/context/ui-audit-2026-12-15.md).  It used to wrap: below about 1,250 px with the
// cell list open, Settings (pushed to the far end) went to a second row on its own and
// the row took 76 px instead of 40.  Now the tabs that do not fit go into a » menu at
// the end of the row: Settings first, then the work tabs from the last one back.  The
// 3D render's tab (`tab-keep`; until 2.154.0 the pair 3D render | GraphApp) and the tab
// being shown are never folded.

import { helpOn } from './helphover.js';

/**
 * Which of the row's units to fold into the » menu.  A unit is a tab.
 *
 * @param {object} o
 * @param {number[]} o.widths   each unit's width in px, in row order
 * @param {number[]} o.order    the units in the order they fold (indices into widths)
 * @param {number} o.available  the room the units have, in px
 * @param {number} o.more       the » button's width, needed once anything folds
 * @param {number} [o.gap]      the gap between two units
 * @param {Set<number>} [o.keep]  units never folded
 * @returns {Set<number>} the units to fold; empty when all of them fit
 */
export function tabsToFold({ widths, order, available, more, gap = 0, keep = new Set() }) {
  const span = (shown) => shown.reduce((sum, i) => sum + widths[i], 0)
    + gap * Math.max(0, shown.length - 1);
  let shown = widths.map((_, i) => i);
  if (span(shown) <= available) return new Set();
  const folded = new Set();
  for (const i of order) {
    if (span(shown) + gap + more <= available) break;
    if (keep.has(i)) continue;
    folded.add(i);
    shown = shown.filter((j) => j !== i);
  }
  return folded;
}

/** The order units fold in: the one at the far end first (Settings), then the rest from the last back. */
export function foldOrder(count, { end = -1, never = [] } = {}) {
  const order = [];
  if (end >= 0) order.push(end);
  for (let i = count - 1; i >= 0; i -= 1) {
    if (i !== end && !never.includes(i)) order.push(i);
  }
  return order;
}

/**
 * The room a status line in the row keeps while the tabs are fitted: it shrinks with an
 * ellipsis, so it is never measured, but a few words of it stay.  Full screen moved the
 * status line into the row until 2.86.0; it was in a bar along the bottom until 2.118.0
 * and is at the top of the view now, and this stays for a row that is given one.
 */
export const STATUS_ROOM_PX = 140;

export class TabStrip {
  /** @param {HTMLElement} nav  the `.tabs` row */
  constructor(nav) {
    this.nav = nav;
    const doc = nav.ownerDocument;
    // A unit is a tab, or a link that reads as one (Tutorials / Guide, 2.200.0): it folds with
    // the tabs, and in the menu it is a link again, opening where it would in the row.
    this.units = [...nav.children].filter((el) => el.matches('.tab, .tab-link'));
    this.more = doc.createElement('button');
    Object.assign(this.more, { type: 'button', className: 'tab-more', textContent: '»', hidden: true });
    helpOn(this.more, 'The tabs that do not fit in this row');
    this.more.setAttribute('aria-label', 'More tabs');
    this.more.setAttribute('aria-haspopup', 'menu');
    this.more.setAttribute('aria-expanded', 'false');
    const end = this.units.find((u) => u.classList.contains('tab-end'));
    nav.insertBefore(this.more, end ?? null);
    this.menu = doc.createElement('div');
    this.menu.className = 'menu-pop tab-menu';
    this.menu.setAttribute('role', 'menu');
    this.menu.hidden = true;
    doc.body.append(this.menu);
    this.folded = new Set();

    this.more.addEventListener('click', (event) => {
      event.stopPropagation();
      this.setMenu(this.menu.hidden);
    });
    this.menu.addEventListener('click', (event) => {
      if (event.target.closest('a[href]')) { this.setMenu(false); return; }
      const item = event.target.closest('button');
      if (!item) return;
      this.setMenu(false);
      this.units[Number(item.dataset.index)]?.click();
    });
    this.outside = (event) => {
      if (!this.menu.contains(event.target) && event.target !== this.more) this.setMenu(false);
    };
    this.escape = (event) => { if (event.key === 'Escape') this.setMenu(false); };

    let queued = false;
    const later = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; this.fit(); });
    };
    new ResizeObserver(later).observe(nav);
    // Whatever else the row is given comes and goes with it.
    new MutationObserver(later).observe(nav, { childList: true });
    this.fit();
  }

  /** Fold what does not fit; call it again when the tab shown changes. */
  fit() {
    const nav = this.nav;
    if (!nav.clientWidth) return;
    for (const unit of this.units) unit.classList.remove('tab-folded');
    this.more.hidden = false;
    const style = getComputedStyle(nav);
    const gap = parseFloat(style.columnGap) || 0;
    const others = [...nav.children].filter((el) => !this.units.includes(el) && el !== this.more
      && el.getClientRects().length > 0);
    const reserve = others.reduce((sum, el) => sum + gap
      + (el.classList.contains('status') ? STATUS_ROOM_PX : el.getBoundingClientRect().width), 0);
    const available = nav.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - reserve;
    const widths = this.units.map((u) => u.getBoundingClientRect().width);
    const active = this.units.findIndex((u) => u.matches('.tab.active'));
    const kept = this.units.findIndex((u) => u.matches('.tab-keep'));
    const end = this.units.findIndex((u) => u.classList.contains('tab-end'));
    this.folded = tabsToFold({
      widths,
      order: foldOrder(this.units.length, { end, never: [kept] }),
      available,
      more: this.more.getBoundingClientRect().width,
      gap,
      keep: new Set([active, kept].filter((i) => i >= 0)),
    });
    this.units.forEach((unit, i) => unit.classList.toggle('tab-folded', this.folded.has(i)));
    this.more.hidden = this.folded.size === 0;
    if (this.more.hidden) this.setMenu(false);
    else if (!this.menu.hidden) this.fillMenu();
  }

  fillMenu() {
    const tabs = this.units;
    const doc = this.nav.ownerDocument;
    this.menu.replaceChildren(...tabs.flatMap((tab, index) => {
      if (!tab.classList.contains('tab-folded') && !tab.closest('.tab-folded')) return [];
      const link = tab.matches('a[href]');
      const item = doc.createElement(link ? 'a' : 'button');
      if (link) {
        for (const name of ['href', 'target', 'rel']) {
          if (tab.hasAttribute(name)) item.setAttribute(name, tab.getAttribute(name));
        }
      } else {
        item.type = 'button';
      }
      item.setAttribute('role', 'menuitem');
      item.dataset.index = String(index);
      item.textContent = tab.textContent.trim();
      if (tab.title) item.title = tab.title;
      if (tab.dataset.help) item.dataset.help = tab.dataset.help;
      return [item];
    }));
  }

  setMenu(open) {
    const doc = this.nav.ownerDocument;
    doc.removeEventListener('pointerdown', this.outside, true);
    doc.removeEventListener('keydown', this.escape, true);
    this.menu.hidden = !open;
    this.more.setAttribute('aria-expanded', String(open));
    if (!open) return;
    this.fillMenu();
    const view = doc.defaultView;
    const anchor = this.more.getBoundingClientRect();
    const width = this.menu.getBoundingClientRect().width;
    this.menu.style.left = `${Math.max(4, Math.min(anchor.left, view.innerWidth - width - 4))}px`;
    this.menu.style.top = `${anchor.bottom + 2}px`;
    doc.addEventListener('pointerdown', this.outside, true);
    doc.addEventListener('keydown', this.escape, true);
  }
}
