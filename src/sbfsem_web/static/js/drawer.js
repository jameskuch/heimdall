// A panel that folds to its header (2.85.0; the layout audit of 2026-12-15,
// docs/context/ui-audit-2026-12-15.md).  Its header is one button as wide as the
// panel: a caret, the title and, while folded, a line that says what is inside, so
// that a folded panel still shows there is more to see.  Whether it is open is kept
// in the browser per panel (`data-drawer`), unless the panel says `data-keep="false"`.
// Used for the Stratification tab's statistics and method note, the Connectivity
// query and the Settings tab's sections; the audit's stage 3 puts every secondary
// panel on it.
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
// (popout.js), through the `onPop` the page passes.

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

/**
 * The window moved to another size tier: each panel a person has not opened or folded
 * starts as its `data-open` says for that tier.  One they have set stays as they left it.
 */
export function retierDrawers(tier) {
  for (const ref of [...made]) {
    const drawer = ref.deref();
    if (!drawer || !drawer.section.isConnected) { made.delete(ref); continue; }
    if (drawer.popped) continue;
    const kept = keptOpen(drawer.store, drawer.name, null);
    if (kept !== null) continue;
    const open = openAt(drawer.section.dataset.open, tier);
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
   */
  constructor(section, { store = globalThis.localStorage, onToggle = null, tier = pageTier(), onPop = null } = {}) {
    this.section = section;
    this.name = section.dataset.drawer;
    this.head = section.querySelector('.drawer-head');
    this.body = section.querySelector('.drawer-body');
    this.summaryEl = section.querySelector('.drawer-summary');
    this.store = section.dataset.keep === 'false' ? null : store;
    this.onToggle = onToggle;
    this.onPop = onPop;
    this.popped = false;
    this.popButton = null;
    if (onPop && 'popout' in section.dataset) {
      const bar = section.querySelector('.drawer-bar');
      const button = bar.ownerDocument.createElement('button');
      button.type = 'button';
      button.className = 'drawer-pop icon-btn';
      button.textContent = '⧉';
      button.addEventListener('click', () => onPop(this));
      bar.append(button);
      this.popButton = button;
      this.markPopped(false);
    }
    this.set(keptOpen(this.store, this.name, openAt(section.dataset.open, tier)), { keep: false });
    if (typeof WeakRef === 'function') made.add(new WeakRef(this));
    this.head.addEventListener('click', () => {
      // While it is out in its window, the header brings that window to the front.
      if (this.popped) this.onPop?.(this);
      else this.set(!this.isOpen);
    });
  }

  get isOpen() { return this.section.classList.contains('open'); }

  /** Open or fold it; kept for the next visit unless `keep` is false. */
  set(open, { keep = true } = {}) {
    this.section.classList.toggle('open', open);
    this.head.setAttribute('aria-expanded', String(open));
    this.body.hidden = !open && !this.popped;
    if (keep) keepOpen(this.store, this.name, open);
    this.onToggle?.(open);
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
  }

  /** The line the header shows while folded; also its tooltip, since it may be cut off. */
  summary(text) {
    if (!this.summaryEl) return;
    this.summaryEl.textContent = text;
    this.summaryEl.title = text;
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
