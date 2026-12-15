// A panel that folds to its header (2.85.0; the layout audit of 2026-12-15,
// docs/context/ui-audit-2026-12-15.md).  Its header is one button as wide as the
// panel: a caret, the title and, while folded, a line that says what is inside, so
// that a folded panel still shows there is more to see.  Whether it is open is kept
// in the browser per panel (`data-drawer`), unless the panel says `data-keep="false"`.
// Used for the Stratification tab's statistics and method note and the Connectivity
// query; the audit's stage 3 puts every secondary panel on it.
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

export class Drawer {
  /**
   * @param {Element} section  the `.drawer`
   * @param {object} [options]
   * @param {Storage} [options.store]  where open or folded is kept (localStorage)
   * @param {(open: boolean) => void} [options.onToggle]  after every change
   */
  constructor(section, { store = globalThis.localStorage, onToggle = null } = {}) {
    this.section = section;
    this.name = section.dataset.drawer;
    this.head = section.querySelector('.drawer-head');
    this.body = section.querySelector('.drawer-body');
    this.summaryEl = section.querySelector('.drawer-summary');
    this.store = section.dataset.keep === 'false' ? null : store;
    this.onToggle = onToggle;
    this.set(keptOpen(this.store, this.name, section.dataset.open === 'true'), { keep: false });
    this.head.addEventListener('click', () => this.set(!this.isOpen));
  }

  get isOpen() { return this.section.classList.contains('open'); }

  /** Open or fold it; kept for the next visit unless `keep` is false. */
  set(open, { keep = true } = {}) {
    this.section.classList.toggle('open', open);
    this.head.setAttribute('aria-expanded', String(open));
    this.body.hidden = !open;
    if (keep) keepOpen(this.store, this.name, open);
    this.onToggle?.(open);
  }

  /** The line the header shows while folded; also its tooltip, since it may be cut off. */
  summary(text) {
    if (!this.summaryEl) return;
    this.summaryEl.textContent = text;
    this.summaryEl.title = text;
  }
}
