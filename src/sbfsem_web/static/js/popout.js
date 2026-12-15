// Panels in windows of their own (2.86.0; R6 of the layout audit, and the user's decision
// D5: every drawer may move out).  A panel's body moves into a window and back as one set
// of elements, as the render options do (renderdock.js, whose helpers this reuses): its
// listeners, ids and values go with it.  While it is out, a button for it waits in the
// status bar along the bottom (statusbar.js); a click brings its window to the front.
//
// The window opens on static/panel-window.html, a real page of this site (a window built
// in about:blank lays out in quirks mode at 100 % zoom, renderdock.js says why), takes
// the page's style sheets, and shows hover help in itself.  The body is taken back while
// the window's page is still there: Chrome takes the listeners off every node left in a
// window whose document shuts down.  Unlike the render options, a panel's window is not
// kept across a reload of the page: the page closes it on its way out, and the panel
// opens in the page again.  Its place and size are kept, per panel.
//
// The first use is the Settings tab's Correction log; the audit's stage 5 offers it for
// every drawer.

import { bindHelp, hideHelp } from './helphover.js';
import { storedGeometry, windowFeatures, windowGeometry } from './renderdock.js';

export const PANEL_PAGE = '/static/panel-window.html';
/** A panel window's last place and size, per panel: `sbfsem:panel-window:<id>`. */
export const PANEL_GEOMETRY_KEY = 'sbfsem:panel-window:';
const PAGE_WAIT_MS = 15000;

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

const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* not kept */ } };

export class PanelWindows {
  /**
   * `taskbar`: where the buttons of panels out in windows go; `onBlocked(title)` when the
   * browser refuses a window (its pop-up blocker).
   */
  constructor({ taskbar, onBlocked = () => {} }) {
    this.taskbar = taskbar;
    this.onBlocked = onBlocked;
    this.out = new Map();     // id -> { win, node, home, before, title, button, onChange, timer }
    // The page is going (a reload, the tab closing): every panel comes home and its window closes.
    window.addEventListener('pagehide', () => { for (const id of [...this.out.keys()]) this.back(id); });
  }

  isOut(id) { return this.out.has(id); }

  /**
   * Move `node` (a drawer's body) into a window titled `title`; `onChange(out)` after it
   * moves either way.  False when the browser refused the window.  A panel already out
   * has its window brought to the front.
   */
  popOut({ id, title, node, onChange = () => {} }) {
    const had = this.out.get(id);
    if (had) { had.win.focus(); return true; }
    const kept = storedGeometry(read(PANEL_GEOMETRY_KEY + id));
    const rect = node.getBoundingClientRect();
    const first = {
      width: Math.max(480, Math.round(rect.width) + 32), height: Math.max(360, Math.min(900, Math.round(rect.height) + 80)),
      left: Math.round(window.screenX + 60), top: Math.round(window.screenY + 80),
    };
    const win = window.open('', windowName(id), windowFeatures(kept, first));
    if (!win) { this.onBlocked(title); return false; }
    let ours = false;
    try { ours = win.location.pathname === PANEL_PAGE; } catch { /* another site's page */ }
    if (!ours) {
      if (kept) { try { win.resizeTo(kept.width, kept.height); win.moveTo(kept.left, kept.top); } catch { /* refused */ } }
      win.location.replace(PANEL_PAGE);
    }
    const entry = { win, node, home: node.parentNode, before: node.nextSibling, title, onChange, button: null, timer: 0 };
    this.out.set(id, entry);
    const started = Date.now();
    entry.timer = setInterval(() => this.check(id, started), 100);
    entry.button = this.button(id, title);
    onChange(true);
    win.focus();
    return true;
  }

  /** A button in the status bar that brings panel `id`'s window to the front. */
  button(id, title) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'statusbar-btn taskbar-btn';
    b.dataset.panel = id;
    b.textContent = `⧉ ${title}`;
    b.title = `${title} is in a window of its own: bring it to the front`;
    b.addEventListener('click', () => this.out.get(id)?.win.focus());
    this.taskbar.append(b);
    return b;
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
    const { win, node, title } = entry;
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
    doc.title = title;
    doc.body.className = 'panel-window';
    const head = doc.createElement('header');
    head.className = 'panel-window-head';
    const h = doc.createElement('h2');
    h.textContent = title;
    head.append(h);
    doc.body.append(head, node);
    bindHelp(win);
    // Out of the window before its document shuts down (Chrome strips the listeners).
    win.addEventListener('pagehide', () => {
      const id = [...this.out.entries()].find(([, e]) => e === entry)?.[0];
      if (id !== undefined) this.back(id, { close: false });
    });
  }

  /** Take panel `id` home, before what followed it, and close its window. */
  back(id, { close = true } = {}) {
    const entry = this.out.get(id);
    if (!entry) return;
    this.out.delete(id);
    clearInterval(entry.timer);
    hideHelp();
    const { home, before, node, win } = entry;
    if (home) home.insertBefore(node, before && before.parentNode === home ? before : null);
    entry.button?.remove();
    if (close && win && !win.closed) win.close();
    entry.onChange(false);
  }
}
