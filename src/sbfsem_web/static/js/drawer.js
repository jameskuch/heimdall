// A panel that folds to its header (2.85.0; the layout audit of 2026-12-15,
// docs/context/ui-audit-2026-12-15.md).  Its header is one button as wide as the
// panel: a caret, the title and, while folded, a line that says what is inside, so
// that a folded panel still shows there is more to see.  Whether it is open is kept
// in the browser per panel (`data-drawer`), unless the panel says `data-keep="false"`.
// Used for the Stratification tab's statistics, the Connectivity
// query, the Settings tab's sections, and since 2.90.0 (the audit's stage 3) Render
// compare's Position shift, the Network's link types and Connectivity's
// Intermediate nodes and Paths.  `Fold` (2.90.0) is the same for a part that is not a
// panel: an Analyses card (its title), the 3D render's marker table and its controls hint.
//
//   <section class="drawer" data-drawer="name" data-open="true">
//     <div class="drawer-bar">
//       <button class="drawer-head" type="button" aria-expanded="true" aria-controls="…">
//         <span class="caret" aria-hidden="true">▸</span><span class="drawer-title">Title</span>
//         <span class="drawer-summary"></span></button>
//       …anything else in the bar (an ⓘ)…
//     </div>
//     <div class="drawer-body" id="…">…</div>
//   </section>
//
// `data-open` is "true", "false", or the size tiers it starts open at (2.86.0, the
// user's decision D3: "spacious" starts folded at Compact and Regular, open at
// Spacious; layout.js sets the tier).  A person's own choice wins once made.
// `data-popout` (2.86.0) gives the bar a ⧉ that moves the body into a window of its own
// (popout.js), through the `onPop` the page passes; since 2.109.0 (the audit's stage 5)
// `enablePop` gives one to any panel, and while it is out its bar says so and offers ↩,
// which brings it back (`onBack`).

export const DRAWER_KEY = 'sbfsem:drawer:';

/** Whether panel `name` was left open, as kept in `store`; `fallback` when nothing was. */
export function keptOpen(store, name, fallback) {
  let value = null;
  try { value = store?.getItem(DRAWER_KEY + name) ?? null; } catch { /* storage refused */ }
  if (value === '1') return true;
  if (value === '0') return false;
  return fallback;
}

/** Keep panel `name` open or folded for the next visit. */
export function keepOpen(store, name, open) {
  try { store?.setItem(DRAWER_KEY + name, open ? '1' : '0'); } catch { /* storage refused */ }
}

/**
 * Whether a panel whose `data-open` says `spec` starts open at size tier `tier`:
 * "true" and "false" at every tier, otherwise the tiers named ("spacious",
 * "regular spacious").
 */
export function openAt(spec, tier) {
  const words = String(spec ?? 'false').trim().toLowerCase().split(/\s+/);
  if (words.includes('true')) return true;
  if (words.includes('false')) return false;
  return words.includes(String(tier || '').toLowerCase());
}

/** The size tier the page is laid out for (layout.js writes it on <html>). */
const pageTier = () => globalThis.document?.documentElement?.dataset?.density || 'regular';

/** Every panel made, to open or fold for a new tier (held weakly: a panel taken off the page goes). */
const made = new Set();
const remember = (fold) => { if (typeof WeakRef === 'function') made.add(new WeakRef(fold)); };

/** The panels and folds made that are still on the page; within `root` when given. */
export function drawersIn(root = null) {
  const found = [];
  for (const ref of [...made]) {
    const drawer = ref.deref();
    if (!drawer || !drawer.section.isConnected) { made.delete(ref); continue; }
    if (!root || root.contains(drawer.section)) found.push(drawer);
  }
  return found;
}

/**
 * Fold all, or Open all (2.90.0): every panel and fold within `root`, kept as a person's
 * own choice.  One in a window of its own stays there.
 */
export function setAllIn(root, open) {
  let changed = 0;
  for (const drawer of drawersIn(root)) {
    if (drawer.popped) continue;
    if (drawer.isOpen !== open) changed += 1;
    drawer.set(open);
  }
  return changed;
}

/**
 * The window moved to another size tier: each panel a person has not opened or folded
 * starts as its `data-open` says for that tier.  One they have set stays as they left it.
 */
export function retierDrawers(tier) {
  for (const drawer of drawersIn()) {
    if (drawer.popped) continue;
    const kept = keptOpen(drawer.store, drawer.name, null);
    if (kept !== null) continue;
    const open = openAt(drawer.spec, tier);
    if (open !== drawer.isOpen) drawer.set(open, { keep: false });
  }
}

export class Drawer {
  /**
   * @param {Element} section  the `.drawer`
   * @param {object} [options]
   * @param {Storage} [options.store]  where open or folded is kept (localStorage)
   * @param {(open: boolean) => void} [options.onToggle]  after every change
   * @param {string} [options.tier]  the size tier, for a `data-open` that names tiers
   * @param {(drawer: Drawer) => void} [options.onPop]  ⧉, for a panel with `data-popout`
   * @param {(drawer: Drawer) => void} [options.onBack]  ↩ while it is out, back into the page
   */
  constructor(section, {
    store = globalThis.localStorage, onToggle = null, tier = pageTier(), onPop = null, onBack = null,
  } = {}) {
    this.section = section;
    this.name = section.dataset.drawer;
    this.head = section.querySelector('.drawer-head');
    this.body = section.querySelector('.drawer-body');
    this.summaryEl = section.querySelector('.drawer-summary');
    this.store = section.dataset.keep === 'false' ? null : store;
    this.onToggle = onToggle;
    this.onPop = null;
    this.onBack = null;
    this.popped = false;
    this.popButton = null;
    this.backButton = null;
    this.outNote = null;
    if (onPop && 'popout' in section.dataset) this.enablePop({ onPop, onBack });
    this.set(keptOpen(this.store, this.name, openAt(section.dataset.open, tier)), { keep: false });
    remember(this);
    this.head.addEventListener('click', () => {
      // While it is out in its window, the header brings that window to the front.
      if (this.popped) this.onPop?.(this);
      else this.set(!this.isOpen);
    });
  }

  get isOpen() { return this.section.classList.contains('open'); }

  /** When it starts open: its `data-open`. */
  get spec() { return this.section.dataset.open; }

  /** Open or fold it; kept for the next visit unless `keep` is false. */
  set(open, { keep = true } = {}) {
    this.section.classList.toggle('open', open);
    this.head.setAttribute('aria-expanded', String(open));
    this.body.hidden = !open && !this.popped;
    if (keep) keepOpen(this.store, this.name, open);
    this.onToggle?.(open);
  }

  /**
   * Give its bar a ⧉ that moves its body into a window of its own (`onPop(drawer)`,
   * popout.js), and, shown only while it is out, words that say so and a ↩ that brings it
   * back into the page (`onBack(drawer)`).  Called again, it takes the new callbacks.
   */
  enablePop({ onPop, onBack = null }) {
    this.onPop = onPop;
    this.onBack = onBack;
    if (this.popButton) return this;
    this.section.dataset.popout = '';
    const bar = this.section.querySelector('.drawer-bar');
    const doc = bar.ownerDocument;
    const note = doc.createElement('span');
    note.className = 'drawer-out muted';
    note.textContent = 'in a window of its own';
    const back = doc.createElement('button');
    back.type = 'button';
    back.className = 'drawer-back icon-btn';
    back.textContent = '↩';
    back.title = 'Bring it back into the page';
    back.setAttribute('aria-label', back.title);
    back.addEventListener('click', () => this.onBack?.(this));
    const pop = doc.createElement('button');
    pop.type = 'button';
    pop.className = 'drawer-pop icon-btn';
    pop.textContent = '⧉';
    pop.addEventListener('click', () => this.onPop?.(this));
    bar.append(note, back, pop);
    Object.assign(this, { popButton: pop, backButton: back, outNote: note });
    this.markPopped(this.popped);
    return this;
  }

  /** Its body went into a window of its own (popout.js), or came back. */
  markPopped(out) {
    this.popped = out;
    this.section.classList.toggle('popped', out);
    this.body.hidden = out ? false : !this.isOpen;
    if (this.popButton) {
      this.popButton.title = out ? 'In a window of its own: bring it to the front' : 'Open it in a window of its own';
      this.popButton.setAttribute('aria-label', this.popButton.title);
      this.popButton.setAttribute('aria-pressed', String(out));
    }
    if (this.backButton) this.backButton.hidden = !out;
    if (this.outNote) this.outNote.hidden = !out;
  }

  /** The line the header shows while folded; also its tooltip, since it may be cut off,
   * unless the line has hover help, which then says it whole. */
  summary(text) {
    if (!this.summaryEl) return;
    this.summaryEl.textContent = text;
    if (this.summaryEl.dataset?.help) this.summaryEl.removeAttribute('title');
    else this.summaryEl.title = text;
  }
}

/**
 * A drawer's markup, made in `doc` for a panel built by script (the Settings tab):
 * `{ section, bar, body }`, `body` empty for the caller to fill.  `open` is as
 * `data-open` takes it; `extra` goes in the bar after the header.
 */
export function makeDrawer(doc, {
  name, title, open = 'true', keep = true, popout = false, id = null, className = '', extra = [],
}) {
  const make = (tag, cls) => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  const section = make('section', `drawer ${className}`.trim());
  section.dataset.drawer = name;
  section.dataset.open = String(open);
  if (!keep) section.dataset.keep = 'false';
  if (popout) section.dataset.popout = '';
  if (id) section.id = id;
  const bar = make('div', 'drawer-bar');
  const head = make('button', 'drawer-head');
  head.type = 'button';
  const caret = make('span', 'caret');
  caret.setAttribute('aria-hidden', 'true');
  caret.textContent = '▸';
  const t = make('span', 'drawer-title');
  t.textContent = title;
  const summary = make('span', 'drawer-summary muted');
  head.append(caret, t, summary);
  const body = make('div', 'drawer-body');
  body.id = `${name}-body`;
  head.setAttribute('aria-controls', body.id);
  bar.append(head, ...extra);
  section.append(bar, body);
  return { section, bar, body };
}

/**
 * A part that folds, which is not a panel (2.90.0): `host` takes the class `open`, and
 * `button` opens and folds it.  What shows folded is the host's CSS (an Analyses card keeps
 * its title, the marker table its line of dots).  Kept per `name` as a Drawer is, starts as
 * `open` says for the size tier (see openAt), and follows a new tier until a person sets it.
 */
export class Fold {
  constructor(host, {
    name, button, open = 'true', store = globalThis.localStorage, tier = pageTier(), onToggle = null,
  }) {
    this.section = host;
    this.name = name;
    this.button = button;
    this.spec = String(open);
    this.store = store;
    this.onToggle = onToggle;
    this.popped = false;
    button.setAttribute('aria-expanded', 'false');
    this.set(keptOpen(store, name, openAt(this.spec, tier)), { keep: false });
    remember(this);
    button.addEventListener('click', () => this.set(!this.isOpen));
  }

  get isOpen() { return this.section.classList.contains('open'); }

  set(open, { keep = true } = {}) {
    this.section.classList.toggle('open', open);
    this.button.setAttribute('aria-expanded', String(open));
    if (keep) keepOpen(this.store, this.name, open);
    this.onToggle?.(open);
  }
}

/**
 * Make an Analyses card fold to its title (2.90.0): the card's first child is its heading,
 * whose words go into a button with a caret.  Everything after the heading hides while it
 * is folded (CSS), so what fills the card later needs to know nothing of it.
 */
export function foldCard(card, { name, open = 'true', store, tier } = {}) {
  const heading = card.firstElementChild;
  const doc = card.ownerDocument;
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'card-fold';
  const caret = doc.createElement('span');
  caret.className = 'caret';
  caret.setAttribute('aria-hidden', 'true');
  caret.textContent = '▸';
  const words = doc.createElement('span');
  words.textContent = heading.textContent;
  button.append(caret, words);
  heading.replaceChildren(button);
  card.classList.add('fold-card');
  const options = { name, button, open };
  if (store !== undefined) options.store = store;
  if (tier !== undefined) options.tier = tier;
  return new Fold(card, options);
}
