// Panels in windows of their own (2.86.0; R6 of the layout audit, and the user's decision
// D5: every drawer may move out).  A panel's body moves into a window and back as one set
// of elements, as the render options do (renderdock.js, whose helpers this reuses): its
// listeners, ids and values go with it.  While it is out, a button for it waits on the
// status line at the top of the view (statusbar.js; along the bottom of the window until
// 2.118.0); a click brings its window to the front, and
// its ↩ brings the panel back into the page, as the ↩ in the window's own header and in
// the panel's bar on its tab do.
//
// The window opens on static/panel-window.html, a real page of this site (a window built
// in about:blank lays out in quirks mode at 100 % zoom, renderdock.js says why), takes
// the page's style sheets, and shows hover help in itself.  The body is taken back while
// the window's page is still there: Chrome takes the listeners off every node left in a
// window whose document shuts down.
//
// Since 2.109.0 (the audit's stage 5) every drawer can move out (`attach`), and a panel's
// window is kept across a reload of its tab, as the render options' is: the page leaves
// the windows open as it goes, and the page that loads takes each one back as it makes
// that panel again (`attach`), or puts the panel in the page if the browser refuses the
// window.  Which panels were out is kept per tab (sessionStorage), so another tab of the
// site opens none of them; each window closes itself if no page takes it back within
// 30 s, and at once when its tab has closed (panel-window.html).  Its place and size are
// kept per panel.
//
// Since 2.110.0 a panel need not be a drawer: an Analyses card and the 3D render's
// Display & context, readout and marker table move out too (`popOut` with a `standIn`, the
// card's place in the page while it is out, and `claim` for the reload).  A card made
// again for another cell takes the place of the one in the window (`swap`).  Modules
// whose controls may be in a window find them through windowlookup.js, which asks here.
//
// Since 2.161.0 (the user's request) Display & context has no button on the status line
// (`listed: false`): its ⧉ in the toolbar stays outlined while it is out and brings its
// window to the front, as the render options' ⧉ does, and they never had one there.

import { bindHelp, hideHelp } from './helphover.js';
import { installSelectPickerIn } from './selectpicker.js';
import { storedGeometry, windowFeatures, windowGeometry } from './renderdock.js';
import { addFinder } from './windowlookup.js';

export const PANEL_PAGE = '/static/panel-window.html';
/** A panel window's last place and size, per panel: `sbfsem:panel-window:<id>`. */
export const PANEL_GEOMETRY_KEY = 'sbfsem:panel-window:';
/** The panels out in windows of their own in this tab, for its next page (sessionStorage). */
export const OUT_KEY = 'sbfsem:panel-windows-out';
const PAGE_WAIT_MS = 15000;
/** How long after it loads a page takes back the windows its tab had open (panel-window.html waits as long). */
export const RESTORE_MS = 30000;

/** Whether `win` shows the panel windows' page, loaded. */
export function panelPageReady(win) {
  try {
    return win.location.pathname === PANEL_PAGE && win.document.readyState !== 'loading' && !!win.document.body;
  } catch {
    return false;
  }
}

/** The window's name for panel `id`: one window per panel, found again by name. */
export const windowName = (id) => `sbfsem-panel-${String(id).replace(/[^a-z0-9-]/gi, '-')}`;

/** The panel ids `store` kept as out in windows, in the order they went out. */
export function keptOut(store) {
  let text = null;
  try { text = store?.getItem(OUT_KEY) ?? null; } catch { /* storage refused */ }
  if (!text) return [];
  try {
    const ids = JSON.parse(text);
    return Array.isArray(ids) ? [...new Set(ids.filter((id) => typeof id === 'string' && id))] : [];
  } catch {
    return [];
  }
}

/** Keep `ids` as the panels out in windows; nothing kept when there are none. */
export function keepOut(store, ids) {
  try {
    if (ids.length) store?.setItem(OUT_KEY, JSON.stringify([...ids]));
    else store?.removeItem(OUT_KEY);
  } catch { /* not kept */ }
}

const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* not kept */ } };
const tabStore = () => { try { return globalThis.sessionStorage ?? null; } catch { return null; } };

export class PanelWindows {
  /**
   * `taskbar`: where the buttons of panels out in windows go; `onBlocked(title, why)` when
   * the browser refuses a window (its pop-up blocker): `why` is 'click' for ⧉, 'restore'
   * for one the page reopened as it loaded.  `store` keeps which panels are out, per tab;
   * `restoreMs`, how long a panel made after the page loads is still taken back into its window.
   */
  constructor({ taskbar, onBlocked = () => {}, store = tabStore(), restoreMs = RESTORE_MS }) {
    this.taskbar = taskbar;
    this.onBlocked = onBlocked;
    this.store = store;
    // id -> { id, win, node, home, before, standIn, title, button, onChange, timer }
    this.out = new Map();
    // Out when the tab's last page left: each is taken back as its panel is made (attach), for
    // as long as its window waits; a panel made later (a tab not yet opened) opens in the page.
    this.waiting = new Set(keptOut(store));
    this.restoreUntil = Date.now() + restoreMs;
    addFinder((id) => this.find(id));
    // The page is going (a reload, the server's reload banner, the tab closing): each window
    // is left open for the page that loads next to take back, and says it waits for it.  Its
    // own page closes it when this tab has gone or nobody took it back (panel-window.html).
    window.addEventListener('pagehide', () => {
      for (const entry of this.out.values()) {
        clearInterval(entry.timer);
        try { if (!entry.win.closed) entry.win.pwOrphaned?.(); } catch { /* not our page in it */ }
      }
    });
    // Back from the browser's page cache instead: the windows are this page's again.
    window.addEventListener('pageshow', (event) => {
      if (!event.persisted) return;
      for (const [id, entry] of this.out) {
        try { entry.win.pwAdopted?.(); } catch { /* closed */ }
        const started = Date.now();
        entry.timer = setInterval(() => this.check(id, started), 100);
      }
    });
  }

  /** Whether a panel with an id starting `prefix` waits to be taken back into its window. */
  awaits(prefix = '') {
    return Date.now() < this.restoreUntil && [...this.waiting].some((id) => id.startsWith(prefix));
  }

  isOut(id) { return this.out.has(id); }

  /** The ids of the panels out now whose id starts `prefix`. */
  outIds(prefix = '') { return [...this.out.keys()].filter((id) => id.startsWith(prefix)); }

  /** The ids still waiting to be taken back into their windows whose id starts `prefix`. */
  waitingIds(prefix = '') {
    return Date.now() < this.restoreUntil ? [...this.waiting].filter((id) => id.startsWith(prefix)) : [];
  }

  /** Bring panel `id`'s window to the front; false when it is not out. */
  front(id) {
    const entry = this.out.get(id);
    if (!entry) return false;
    try { entry.win.focus(); } catch { /* closing */ }
    return true;
  }

  /**
   * Take back panel `id`'s window if this tab's last page left it out and it still waits:
   * `open(true)` moves the panel in (popOut with `restoring`).  False when it does not wait.
   */
  claim(id, open) {
    if (!this.waiting.delete(id) || Date.now() >= this.restoreUntil) return false;
    return open(true);
  }

  /** The element with `id` in one of the panels' windows (app.js's `$()` looks here last). */
  find(id) {
    for (const { win, node } of this.out.values()) {
      try {
        if (node.ownerDocument === win.document) {
          const el = win.document.getElementById(id);
          if (el) return el;
        }
      } catch { /* closing */ }
    }
    return null;
  }

  /** Keep, for this tab's next page, which panels are out (and those still waiting to be made). */
  remember() {
    const waiting = Date.now() < this.restoreUntil ? [...this.waiting] : [];
    keepOut(this.store, [...new Set([...this.out.keys(), ...waiting])]);
  }

  /**
   * Give `drawer` (drawer.js) a ⧉ that moves its body into a window titled `title`, and a ↩
   * that brings it back; `onChange(out)` after it moves either way.  A panel that was out
   * when this tab's last page left goes back into its window.
   */
  attach(drawer, title, { onChange = () => {} } = {}) {
    const id = drawer.name;
    const open = (restoring = false) => this.popOut({
      id, title, node: drawer.body, restoring,
      onChange: (out) => { drawer.markPopped(out); onChange(out); },
    });
    drawer.enablePop({ onPop: () => open(), onBack: () => this.back(id) });
    this.claim(id, open);
    return drawer;
  }

  /**
   * Move `node` (a drawer's body) into a window titled `title`; `onChange(out)` after it
   * moves either way.  False when the browser refused the window.  A panel already out
   * has its window brought to the front.  `restoring`: the page is taking back a window
   * its tab had open, as it loads.  `standIn` (an Analyses card's) takes the node's place
   * in the page while it is out; without one the place stays empty, as a drawer's body's.
   * A node with no place in the page (a note) is let go when its window closes.
   * `onMount()` once it is in the window (the page's `[hidden]` is !important, so a panel
   * hidden in the page is shown there by this).  `listed`: whether it has a button on the
   * status line while it is out; a panel whose own ⧉ stays in the page and says it is out
   * (Display & context's) has none.
   */
  popOut({ id, title, node, onChange = () => {}, restoring = false, standIn = null, onMount = null, listed = true }) {
    const had = this.out.get(id);
    if (had) { had.win.focus(); return true; }
    const kept = storedGeometry(read(PANEL_GEOMETRY_KEY + id));
    const rect = node.getBoundingClientRect();
    const first = {
      // A panel hidden in the page (Display & context closed, a note) has no size to go by.
      width: Math.max(480, Math.round(rect.width) + 32),
      height: Math.max(360, Math.min(900, rect.height ? Math.round(rect.height) + 80 : 640)),
      left: Math.round(window.screenX + 60), top: Math.round(window.screenY + 80),
    };
    let win = null;
    try { win = window.open('', windowName(id), windowFeatures(kept, first)); } catch { win = null; }
    if (!win) {
      this.remember();
      this.onBlocked(title, restoring ? 'restore' : 'click');
      return false;
    }
    let ours = false;
    try { ours = win.location.pathname === PANEL_PAGE; } catch { /* another site's page */ }
    if (!ours) {
      if (kept) { try { win.resizeTo(kept.width, kept.height); win.moveTo(kept.left, kept.top); } catch { /* refused */ } }
      win.location.replace(PANEL_PAGE);
    }
    const entry = {
      id, win, node, home: node.parentNode, before: node.nextSibling, standIn, title, onChange, onMount, button: null, timer: 0,
    };
    this.out.set(id, entry);
    this.remember();
    const started = Date.now();
    entry.timer = setInterval(() => this.check(id, started), 100);
    entry.button = listed ? this.button(id, title) : null;
    onChange(true);
    if (!restoring) win.focus();
    return true;
  }

  /**
   * The panel's place on the status line at the top of the view: its title, which brings
   * its window to the front, and ↩, which brings the panel back into the page.
   */
  button(id, title) {
    const doc = this.taskbar.ownerDocument;
    const item = doc.createElement('span');
    item.className = 'taskbar-item';
    item.dataset.panel = id;
    const front = doc.createElement('button');
    front.type = 'button';
    front.className = 'activity-btn taskbar-btn';
    front.textContent = `⧉ ${title}`;
    front.title = `${title} is in a window of its own: bring it to the front`;
    front.addEventListener('click', () => this.out.get(id)?.win.focus());
    const home = doc.createElement('button');
    home.type = 'button';
    home.className = 'activity-btn taskbar-back';
    home.textContent = '↩';
    home.title = `Bring ${title} back into the page`;
    home.setAttribute('aria-label', home.title);
    home.addEventListener('click', () => this.back(id));
    item.append(front, home);
    this.taskbar.append(item);
    return item;
  }

  /**
   * Show `node` in panel `id`'s window in place of what it shows (an Analyses card made
   * again for another cell, or a note while there is none): `standIn` takes `node`'s place
   * in the page, and the one before is let go.  False when the panel is not out.
   */
  swap(id, node, { standIn = null } = {}) {
    const entry = this.out.get(id);
    if (!entry || entry.node === node) return false;
    const old = entry.node;
    const mounted = this.mounted(entry);
    entry.standIn?.remove();
    Object.assign(entry, { node, standIn, home: null, before: null });
    // Not in the window yet: its page is still loading, and `mount` moves the new one in.
    if (mounted && old.parentNode) {
      if (standIn && node.parentNode) node.parentNode.insertBefore(standIn, node);
      old.parentNode.insertBefore(node, old);
      old.remove();
    }
    return true;
  }

  /** Whether the panel is in its window already, not waiting for the window's page. */
  mounted({ node, win }) {
    try { return node.ownerDocument === win.document; } catch { return false; }
  }

  /** The window closed, or its page loaded: take the panel home, or move it in. */
  check(id, started) {
    const entry = this.out.get(id);
    if (!entry) return;
    const { win, node } = entry;
    if (win.closed) { this.back(id); return; }
    if (node.ownerDocument === win.document) {
      const g = windowGeometry(win);
      if (g) write(PANEL_GEOMETRY_KEY + id, JSON.stringify(g));
      return;
    }
    if (!panelPageReady(win)) {
      if (Date.now() - started > PAGE_WAIT_MS) this.back(id);
      return;
    }
    try {
      this.mount(entry);
    } catch {
      this.back(id);
    }
  }

  mount(entry) {
    const { win, node, title, id } = entry;
    const doc = win.document;
    hideHelp();
    doc.head.replaceChildren();
    doc.body.replaceChildren();
    doc.documentElement.lang = document.documentElement.lang || 'en';
    doc.documentElement.className = document.documentElement.className;
    doc.documentElement.dataset.density = document.documentElement.dataset.density || '';
    const meta = doc.createElement('meta');
    meta.setAttribute('charset', 'utf-8');
    doc.head.append(meta);
    for (const sheet of document.querySelectorAll('link[rel="stylesheet"]')) {
      const link = doc.createElement('link');
      link.rel = 'stylesheet';
      link.href = sheet.href;
      doc.head.append(link);
    }
    doc.title = `${title} · SBFSEM-pytools`;
    doc.body.className = 'panel-window';
    // Which panel: Display & context's window is outlined in its colors (app.css, 2.192.0).
    doc.body.dataset.panel = id;
    const head = doc.createElement('header');
    head.className = 'panel-window-head';
    const h = doc.createElement('h2');
    h.textContent = title;
    const home = doc.createElement('button');
    home.type = 'button';
    home.className = 'panel-window-back';
    home.textContent = '↩ Back to the page';
    home.title = 'Put this panel back where it was in the page, and close this window';
    home.addEventListener('click', () => this.back(id));
    head.append(h, home);
    // An Analyses card leaves its stand-in in the page: its title and the way back.
    if (entry.standIn && node.parentNode && !entry.standIn.parentNode) node.parentNode.insertBefore(entry.standIn, node);
    doc.body.append(head, node);
    entry.onMount?.(node);
    bindHelp(win);
    // Its dropdowns open in the page as the main page's do (Display → In-page dropdowns).
    installSelectPickerIn(win);
    // A window taken back after a reload waits no longer (panel-window.html).
    try { win.pwAdopted?.(); } catch { /* its page is older than 2.109.0 */ }
    // Out of the window before its document shuts down (Chrome strips the listeners).
    win.addEventListener('pagehide', () => {
      if (this.out.get(id) === entry) this.back(id, { close: false });
    });
  }

  /** Take panel `id` home, before what followed it, and close its window. */
  back(id, { close = true } = {}) {
    const entry = this.out.get(id);
    if (!entry) return;
    this.out.delete(id);
    this.remember();
    clearInterval(entry.timer);
    hideHelp();
    const { home, before, node, win, standIn } = entry;
    if (standIn?.parentNode) standIn.parentNode.insertBefore(node, standIn);
    else if (home) home.insertBefore(node, before && before.parentNode === home ? before : null);
    standIn?.remove();
    entry.button?.remove();
    if (close && win && !win.closed) win.close();
    entry.onChange(false);
  }
}
