// The cell list's two modes (stage 4 of the layout audit, R3; decision D4 of 2026-12-15).
//
//   Docked    a column beside the content, as always.  ◀ (right of the Volume box) hides it
//             and a 16 px strip down the window's left edge, ▶ at its top, brings it back
//             (2.90.0, the user's design); that choice is kept (`sbfsem:cell-list`).
//   Overlay   the list floats over the left of the content, see-through, below the tab row.
//             ◀, a click in the content (the tabs included) or Esc folds it to a rail down
//             the left edge: ▶ at its top, then a chip per loaded cell, its eye in the
//             cell's color and its number.  ▶, the rail or a chip opens it again (a chip
//             opens that cell's panel).  It opens by itself on a page with no cells, and
//             folds by itself once a session or a workspace has restored its cells.
//
// Which mode: Auto (the default) is Overlay at the Compact size tier and Docked at Regular
// and Spacious, but a window 480 px wide or less keeps the list above the view (the phone
// layout: a rail would take a sixth of it, and the list floating over all of it); the pin
// beside ◀, or Settings → Your settings → Layout, chooses one for good (`sbfsem:cell-list-mode`).
//
// Pure apart from `CellList`, which takes its document and storage, so node tests both
// (tests/js/test_celllist.mjs).

export const MODE_KEY = 'sbfsem:cell-list-mode';
export const SHOWN_KEY = 'sbfsem:cell-list';
export const MODES = Object.freeze(['docked', 'overlay']);
export const MODE_LABELS = Object.freeze({
  auto: 'Auto: over the view at Compact, beside it otherwise (default)',
  docked: 'Beside the view (docked)',
  overlay: 'Over the view, folding to a rail of cells',
});

/** What this browser chose: 'auto' (the default, and anything unknown), 'docked' or 'overlay'. */
export function chosenMode(store) {
  let value = null;
  try { value = store?.getItem(MODE_KEY) ?? null; } catch { /* storage refused */ }
  return MODES.includes(value) ? value : 'auto';
}

/** Keep a choice ('auto' is kept as nothing); false when this browser will not keep it. */
export function setChosenMode(store, choice) {
  try {
    if (MODES.includes(choice)) store.setItem(MODE_KEY, choice);
    else store.removeItem(MODE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** The mode in effect: the one chosen, or by the size tier (Overlay at Compact, but not on a phone). */
export function modeFor(choice, tier, phone = false) {
  if (MODES.includes(choice)) return choice;
  return tier === 'compact' && !phone ? 'overlay' : 'docked';
}

/** Whether the docked list was left hidden by ◀ (kept in this browser). */
export function keptHidden(store) {
  try { return store?.getItem(SHOWN_KEY) === 'hidden'; } catch { return false; }
}

export function keepHidden(store, hidden) {
  try { store.setItem(SHOWN_KEY, hidden ? 'hidden' : 'shown'); } catch { /* not kept: fine */ }
}

/**
 * The rail's chips, in the list's order: `records` are the loaded cells (state.neurons'
 * values), `selected` the key of the cell in focus, `colorOf(record)` the color it is drawn
 * in, `volumeOf(record)` its volume's name for the hover.
 */
export function railChips(records, { selected = null, colorOf = (r) => r.color, volumeOf = (r) => r.source } = {}) {
  return [...records].map((r) => ({
    key: r.key,
    label: `c${r.id}`,
    color: colorOf(r),
    visible: !!r.visible,
    primary: r.key === selected,
    title: `c${r.id} · ${volumeOf(r)}${r.summary?.label ? ` · ${r.summary.label}` : ''}`,
  }));
}

/**
 * How many of the rail's chips are out of sight above and below its window (2.165.0): an iPad
 * in landscape shows 32 chips and hides its scroll bar, so 145 cells read as 32.  `boxes` are
 * the chips' `{ top, bottom }` and `view` the rail's, in the same frame; a chip counts as
 * shown when at least half of it is.
 */
export function railHidden(boxes, view) {
  let above = 0;
  let below = 0;
  for (const { top, bottom } of boxes ?? []) {
    const middle = (top + bottom) / 2;
    if (middle < view.top) above += 1;
    else if (middle > view.bottom) below += 1;
  }
  return { above, below };
}

/** What a rail's more-button says: "▴ 3" or "▾ 113", and its hover. */
export function moreText(n, up) {
  return {
    text: `${up ? '▴' : '▾'} ${n}`,
    title: `${n} more ${n === 1 ? 'cell' : 'cells'} ${up ? 'above' : 'below'}: show ${n === 1 ? 'it' : 'them'}`,
  };
}

/**
 * The page's side of it.  `doc`: the document, with #sidebar, #cells-hide, #cells-show,
 * #cells-pin, #cells-edge, #cells-rail and `.content`.  `tier`: the size tier now.
 * `eyeIcon(open)`: the list's eye (an element).  `onChip(key)`, `onEye(key)` and
 * `onMenu(key, event)`: a chip's number, its eye and a right click on it.
 * `onChange(mode, folded)`: after every change (the tool rows re-fit, Settings redraws).
 */
export class CellList {
  constructor({
    doc = globalThis.document, store = globalThis.localStorage, tier = 'regular', phone = false,
    eyeIcon = null, onChip = () => {}, onEye = () => {}, onMenu = () => {}, onChange = () => {},
  } = {}) {
    this.doc = doc;
    this.store = store;
    this.tier = tier;
    this.phone = phone;
    this.eyeIcon = eyeIcon;
    this.onChip = onChip;
    this.onEye = onEye;
    this.onMenu = onMenu;
    this.onChange = onChange;
    const $ = (id) => doc.getElementById(id);
    this.sidebar = $('sidebar');
    this.hideButton = $('cells-hide');
    this.showButton = $('cells-show');
    this.pinButton = $('cells-pin');
    this.edge = $('cells-edge');
    this.rail = $('cells-rail');
    // ▴ and ▾ above and below the chips, while some are out of sight (2.165.0).
    this.moreUp = $('cells-up');
    this.moreDown = $('cells-down');
    this.content = doc.querySelector('.content');
    this.choice = chosenMode(store);
    this.mode = modeFor(this.choice, tier, phone);
    // Docked: as ◀ left it.  Overlay: open (a page with no cells needs Load in reach);
    // a restore folds it (`restored`).
    this.folded = this.mode === 'docked' ? keptHidden(store) : false;
    this.chips = [];
    this._bind();
    this._apply();
  }

  _bind() {
    this.hideButton?.addEventListener('click', () => {
      this.fold({ keep: true });
      this.showButton?.focus({ preventScroll: true });
    });
    this.showButton?.addEventListener('click', () => {
      // Over the view, ▶ stays in reach at the rail's top while the list is open: it folds it.
      if (!this.folded) {
        this.fold();
        return;
      }
      this.open({ keep: true });
      this.hideButton?.focus({ preventScroll: true });
    });
    this.pinButton?.addEventListener('click', () => this.choose(this.mode === 'docked' ? 'overlay' : 'docked'));
    // The rail's own room (not a chip) opens the list, as the hidden strip does.
    this.edge?.addEventListener('click', (event) => {
      if (event.target === this.edge || event.target === this.rail) this.open();
    });
    // A page of chips at a time, less one so the last chip seen stays in sight.
    const page = (sign) => {
      const rail = this.rail;
      if (!rail) return;
      const step = Math.max(40, (rail.clientHeight || 0) - 24);
      // At once, not smooth: a smooth scroll stalls in a tab the browser keeps in the background.
      rail.scrollTop = (rail.scrollTop || 0) + sign * step;
      this._updateMore();
    };
    this.moreUp?.addEventListener('click', (event) => { event.stopPropagation(); page(-1); });
    this.moreDown?.addEventListener('click', (event) => { event.stopPropagation(); page(1); });
    this.rail?.addEventListener('scroll', () => this._updateMore(), { passive: true });
    if (typeof globalThis.ResizeObserver === 'function' && this.rail) {
      new globalThis.ResizeObserver(() => this._updateMore()).observe(this.rail);
    }
    // Over the content, a press anywhere in it folds the list: the view, a tab, a toolbar.
    // Captured, so a press the content's own handlers stop still folds it; it is not stopped
    // here, so the press does what it does as well.
    this.content?.addEventListener('pointerdown', () => {
      if (this.mode === 'overlay' && !this.folded) this.fold();
    }, true);
    this.sidebar?.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented || this.mode !== 'overlay' || this.folded) return;
      // Esc in a box that has words in it is the box's (Find's empties it).
      const t = event.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && t.value) return;
      event.preventDefault();
      this.fold();
      this.showButton?.focus({ preventScroll: true });
    });
  }

  /** The size tier changed: under Auto, the mode may change with it. */
  setTier(tier) {
    this.tier = tier;
    this._resized();
  }

  /** The window became phone-wide (480 px or less) or stopped being so. */
  setPhone(phone) {
    this.phone = phone;
    this._resized();
  }

  _resized() {
    const mode = modeFor(this.choice, this.tier, this.phone);
    if (mode === this.mode) return;
    this.mode = mode;
    // Into Overlay because the window got smaller: the room goes to the content.
    this.folded = mode === 'docked' ? keptHidden(this.store) : true;
    this._apply();
  }

  /** Choose a mode ('auto', 'docked' or 'overlay'); answers whether the browser kept it. */
  choose(choice) {
    const kept = setChosenMode(this.store, choice);
    this.choice = MODES.includes(choice) ? choice : 'auto';
    const mode = modeFor(this.choice, this.tier, this.phone);
    if (mode !== this.mode) {
      this.mode = mode;
      // Asked for: shown, in the mode asked for (the pin is on the list itself).
      this.folded = false;
      if (mode === 'docked') keepHidden(this.store, false);
    }
    this._apply();
    return kept;
  }

  /** Fold: hide the docked list (◀ keeps that), or fold the overlay to its rail. */
  fold({ keep = false } = {}) {
    if (this.folded) return;
    this.folded = true;
    if (keep && this.mode === 'docked') keepHidden(this.store, true);
    this._apply();
  }

  open({ keep = false } = {}) {
    if (!this.folded) return;
    this.folded = false;
    if (keep && this.mode === 'docked') keepHidden(this.store, false);
    this._apply();
  }

  /** A session or a workspace has restored its cells: the overlay gives the view its room. */
  restored(count) {
    if (this.mode === 'overlay' && count > 0) this.fold();
  }

  /** Draw the rail's chips (`railChips`); drawn only while there is a rail to see. */
  setChips(chips) {
    this.chips = chips;
    if (this.mode === 'overlay') this._drawRail();
    else this._railStale = true;
  }

  _drawRail() {
    this._railStale = false;
    if (!this.rail) return;
    const doc = this.doc;
    const items = this.chips.map((chip) => {
      const li = doc.createElement('li');
      li.className = `rail-chip${chip.primary ? ' primary' : ''}${chip.visible ? '' : ' off'}`;
      li.dataset.key = chip.key;
      li.title = chip.title;
      const eye = doc.createElement('button');
      eye.type = 'button';
      eye.className = 'rail-eye';
      eye.style.color = chip.color;
      eye.setAttribute('aria-pressed', String(chip.visible));
      eye.setAttribute('aria-label', `${chip.visible ? 'Hide' : 'Show'} ${chip.label} in the render`);
      eye.title = chip.visible ? 'Hide in the render' : 'Show in the render';
      if (this.eyeIcon) eye.append(this.eyeIcon(chip.visible));
      eye.addEventListener('click', () => this.onEye(chip.key));
      const name = doc.createElement('button');
      name.type = 'button';
      name.className = 'rail-name';
      name.textContent = chip.label;
      name.setAttribute('aria-label', `Open ${chip.label}'s panel`);
      name.addEventListener('click', () => {
        this.onChip(chip.key);
        this.open();
      });
      li.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        this.onMenu(chip.key, event);
      });
      li.append(eye, name);
      return li;
    });
    this.rail.replaceChildren(...items);
    this._updateMore();
  }

  /** Show ▴ and ▾ with how many chips each way are out of sight; none when all are shown. */
  _updateMore() {
    const set = (button, n, up) => {
      if (!button) return;
      button.hidden = !n;
      if (!n) return;
      const { text, title } = moreText(n, up);
      button.textContent = text;
      button.title = title;
      button.setAttribute('aria-label', title);
    };
    const rail = this.rail;
    let hidden = { above: 0, below: 0 };
    if (this.mode === 'overlay' && rail && !rail.hidden && typeof rail.getBoundingClientRect === 'function') {
      const view = rail.getBoundingClientRect();
      if (view.height > 0) {
        hidden = railHidden([...rail.children].map((chip) => chip.getBoundingClientRect()), view);
      }
    }
    set(this.moreUp, hidden.above, true);
    set(this.moreDown, hidden.below, false);
  }

  _apply() {
    const body = this.doc.body;
    const overlay = this.mode === 'overlay';
    body.classList.toggle('cells-overlay', overlay);
    body.classList.toggle('cells-hidden', this.folded);
    const shown = !this.folded;
    for (const button of [this.hideButton, this.showButton]) button?.setAttribute('aria-expanded', String(shown));
    // Above the open list (over the view), the rail's button folds it: it says so.
    if (this.showButton) {
      const words = shown ? 'Hide cells panel' : 'Expand cells panel';
      this.showButton.textContent = shown ? '◀' : '▶';
      this.showButton.title = words;
      this.showButton.setAttribute('aria-label', words);
    }
    if (this.pinButton) {
      const words = overlay ? 'Pin cells panel' : 'Unpin cells panel';
      this.pinButton.title = words;
      this.pinButton.setAttribute('aria-label', words);
      this.pinButton.setAttribute('aria-pressed', String(!overlay));
    }
    if (this.rail) this.rail.hidden = !overlay;
    if (overlay && this._railStale) this._drawRail();
    else this._updateMore();
    this.onChange(this.mode, this.folded);
  }
}
