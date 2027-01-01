// The Save on server and Open on server windows' file browser (2.98.0): one folder at a time,
// its folders first and then its documents (workspaces and Render compares), sorted by any
// column and then by the one sorted before, in folders that nest (api/store.py).  The window
// is resized by its corner, and its size, the sort and the last folder each window was in are
// kept on this computer (FILE_DIALOG_KEY).
//
// Pure but FileBrowser, which draws one window's list: node tests the rest.

import { helpOn } from './helphover.js';

export const FILE_DIALOG_KEY = 'sbfsem:file-dialog';

export const KIND_WORDS = { folder: 'Folder', workspace: 'Workspace', compare: 'Render compare' };

/** The columns a list sorts by, and which way each sorts first: words A to Z, the rest newest
 *  or largest first. */
export const SORT_COLUMNS = {
  name: { label: 'Name', dir: 1 },
  kind: { label: 'Kind', dir: 1 },
  created: { label: 'Created', dir: -1 },
  modified: { label: 'Modified', dir: -1 },
  bytes: { label: 'Size', dir: -1 },
};

export const DEFAULT_SORT = [{ key: 'name', dir: 1 }];

/** The smallest the window is drawn, and how much of the page it may take. */
export const MIN_SIZE = { w: 520, h: 380 };

export function joinPath(path, name) {
  return path ? `${path}/${name}` : name;
}

export function parentOf(path) {
  const i = (path || '').lastIndexOf('/');
  return i < 0 ? '' : path.slice(0, i);
}

/** The folders from the top to ``path``, each with its own path, for the bar above the list. */
export function crumbsOf(path, top = 'Saves') {
  const out = [{ name: top, path: '' }];
  let at = '';
  for (const part of (path || '').split('/').filter(Boolean)) {
    at = joinPath(at, part);
    out.push({ name: part, path: at });
  }
  return out;
}

/** The sort after a click on ``key``: the same column again turns it around; another becomes the
 *  first and the one before sorts its ties. */
export function nextSort(sort, key) {
  const now = Array.isArray(sort) && sort.length ? sort : DEFAULT_SORT;
  if (!SORT_COLUMNS[key]) return now;
  if (now[0].key === key) return [{ key, dir: -now[0].dir }, ...now.slice(1)];
  return [{ key, dir: SORT_COLUMNS[key].dir }, now[0]];
}

const collator = typeof Intl !== 'undefined'
  ? new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }) : null;

function compareValues(a, b, key) {
  if (key === 'name' || key === 'kind') {
    const x = key === 'kind' ? KIND_WORDS[a.kind] || a.kind : a.name;
    const y = key === 'kind' ? KIND_WORDS[b.kind] || b.kind : b.name;
    return collator ? collator.compare(x, y) : String(x).localeCompare(String(y));
  }
  const x = key === 'bytes' ? Number(a.bytes) || 0 : Date.parse(a[key]) || 0;
  const y = key === 'bytes' ? Number(b.bytes) || 0 : Date.parse(b[key]) || 0;
  return x - y;
}

/** A folder's rows, folders first, each part by ``sort`` and then by name. */
export function sortRows(rows, sort = DEFAULT_SORT) {
  const levels = [...(Array.isArray(sort) && sort.length ? sort : DEFAULT_SORT), { key: 'name', dir: 1 }];
  const order = (a, b) => {
    for (const { key, dir } of levels) {
      const c = compareValues(a, b, key);
      if (c) return c * (dir < 0 ? -1 : 1);
    }
    return 0;
  };
  const folders = rows.filter((r) => r.kind === 'folder').sort(order);
  const files = rows.filter((r) => r.kind !== 'folder').sort(order);
  return [...folders, ...files];
}

/** The listing ``GET /api/store`` gives, as one list of rows. */
export function rowsOf(listing) {
  return [
    ...(listing?.folders ?? []).map((f) => ({ ...f, kind: 'folder' })),
    ...(listing?.files ?? []),
  ];
}

export function sizeText(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} kB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}

/** What a folder holds, as its Size column says it. */
export function folderText(row) {
  const parts = [];
  if (row.folders) parts.push(`${row.folders} folder${row.folders === 1 ? '' : 's'}`);
  if (row.files || !row.folders) parts.push(`${row.files || 0} item${row.files === 1 ? '' : 's'}`);
  return parts.join(', ');
}

export function whenText(iso) {
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return '—';
  return `${when.toLocaleDateString()} ${when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

/** A size kept from another screen, fitted to this one. */
export function clampSize(size, viewport) {
  if (!size || !Number.isFinite(size.w) || !Number.isFinite(size.h)) return null;
  const maxW = Math.max(MIN_SIZE.w, Math.floor(viewport.w * 0.96));
  const maxH = Math.max(MIN_SIZE.h, Math.floor(viewport.h * 0.92));
  return {
    w: Math.round(Math.min(maxW, Math.max(MIN_SIZE.w, size.w))),
    h: Math.round(Math.min(maxH, Math.max(MIN_SIZE.h, size.h))),
  };
}

/** What this computer keeps of the windows: ``{size, sort, folders: {save, open}}``. */
export function readPrefs(store) {
  let raw = null;
  try { raw = JSON.parse(store?.getItem(FILE_DIALOG_KEY) || 'null'); } catch { raw = null; }
  const out = { size: null, sort: DEFAULT_SORT, folders: {} };
  if (!raw || typeof raw !== 'object') return out;
  if (raw.size && Number.isFinite(raw.size.w) && Number.isFinite(raw.size.h)) out.size = { w: raw.size.w, h: raw.size.h };
  if (Array.isArray(raw.sort)) {
    const sort = raw.sort.filter((s) => s && SORT_COLUMNS[s.key] && (s.dir === 1 || s.dir === -1)).slice(0, 2);
    if (sort.length) out.sort = sort.map((s) => ({ key: s.key, dir: s.dir }));
  }
  if (raw.folders && typeof raw.folders === 'object') {
    for (const [mode, path] of Object.entries(raw.folders)) {
      if (typeof path === 'string' && path.length < 600) out.folders[mode] = path;
    }
  }
  return out;
}

export function writePrefs(store, prefs) {
  try {
    store?.setItem(FILE_DIALOG_KEY, JSON.stringify(prefs));
    return true;
  } catch { return false; }
}

/** Whether a name is one the store takes (saves.py ``_NAME``): a letter or digit first, then letters,
 *  digits, spaces, dots, dashes and underscores, at most 63 in all, not ending in a dot. */
export function nameProblem(name, what = 'Name') {
  const text = (name || '').trim();
  if (!text) return `${what}: type one`;
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,62}$/.test(text) || text.endsWith('.')) {
    return `${what}s may use letters, digits, spaces, dots, dashes and underscores, start with a letter `
      + 'or digit, and be at most 63 characters';
  }
  return null;
}

/** A name the store takes, made from any text (a cell's label, a file's name). */
export function safeName(text, fallback = 'saved') {
  let out = String(text || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ._-]+/g, ' ').replace(/\s+/g, ' ').trim();
  out = out.replace(/^[^A-Za-z0-9]+/, '').slice(0, 63).replace(/[.\s]+$/, '');
  return out || fallback;
}

/**
 * One window's list: the folder bar (``<prefix>-crumbs``, ``<prefix>-up``), the table
 * (``<prefix>-files``, its body ``<prefix>-file-list``) and the corner the window is resized by.
 * ``onPick(row)`` is a click on a document, ``onOpen(row)`` a double click; a click on a folder
 * goes into it.  The window's ``data-path`` says the folder it shows.
 */
export class FileBrowser {
  constructor({ dialog, prefix, api, storage = null, onPick = () => {}, onOpen = () => {},
    onError = () => {}, onPath = () => {}, doc = document, win = window } = {}) {
    this.dialog = dialog;
    this.prefix = prefix;
    this.api = api;
    this.storage = storage;
    this.onPick = onPick;
    this.onOpen = onOpen;
    this.onError = onError;
    this.onPath = onPath;
    this.doc = doc;
    this.win = win;
    this.path = readPrefs(storage).folders[prefix] ?? '';
    this.rows = [];
    this.picked = null;
    this._token = 0;
    this._el = (id) => doc.getElementById(`${prefix}-${id}`);
    this._bindHead();
    this._bindSize();
    this._el('up')?.addEventListener('click', () => this.cd(parentOf(this.path)));
  }

  get sort() { return readPrefs(this.storage).sort; }

  _savePrefs(change) {
    const prefs = readPrefs(this.storage);
    change(prefs);
    writePrefs(this.storage, prefs);
  }

  _bindHead() {
    const head = this._el('files')?.querySelector('thead');
    head?.addEventListener('click', (event) => {
      const th = event.target.closest('th[data-sort]');
      if (!th) return;
      this._savePrefs((p) => { p.sort = nextSort(p.sort, th.dataset.sort); });
      this.draw();
    });
  }

  /** The window keeps the size it was last dragged to, on this computer. */
  _bindSize() {
    if (typeof this.win.ResizeObserver !== 'function') return;
    let ready = false;
    this._sizeObserver = new this.win.ResizeObserver(() => {
      if (!ready || !this.dialog.open) return;
      const box = this.dialog.getBoundingClientRect();
      if (box.width < 50 || box.height < 50) return;
      clearTimeout(this._sizeTimer);
      this._sizeTimer = setTimeout(() => {
        this._savePrefs((p) => { p.size = { w: Math.round(box.width), h: Math.round(box.height) }; });
      }, 250);
    });
    this._sizeObserver.observe(this.dialog);
    this._armSize = () => { ready = false; requestAnimationFrame(() => { ready = true; }); };
  }

  /** Before the window opens: the size kept, fitted to this screen. */
  applySize() {
    this._armSize?.();
    const size = clampSize(readPrefs(this.storage).size, { w: this.win.innerWidth, h: this.win.innerHeight });
    if (size) {
      this.dialog.style.width = `${size.w}px`;
      this.dialog.style.height = `${size.h}px`;
    }
  }

  async show(path) {
    this.applySize();
    if (typeof path === 'string') this.path = path;
    await this.refresh();
  }

  async cd(path) {
    this.path = path || '';
    this._savePrefs((p) => { p.folders[this.prefix] = this.path; });
    await this.refresh();
  }

  async refresh() {
    const token = ++this._token;
    let listing;
    try {
      listing = await this.api.storeList(this.path);
    } catch (error) {
      if (token !== this._token) return;
      // A folder kept from before that is gone: the top instead.
      if (this.path && error?.status === 400) { await this.cd(''); return; }
      this.rows = [];
      this.draw();
      this.onError(error);
      return;
    }
    if (token !== this._token) return;
    this.rows = rowsOf(listing);
    if (this.picked && !this.rows.some((r) => this._same(r, this.picked))) this.picked = null;
    this.draw();
  }

  _same(a, b) { return !!a && !!b && a.kind === b.kind && a.name === b.name; }

  /** The documents in this folder of a kind, by name. */
  names(kind) { return this.rows.filter((r) => r.kind === kind).map((r) => r.name); }

  pick(row) {
    this.picked = row;
    for (const tr of this._el('file-list').children) {
      tr.classList.toggle('active', !!row && tr.dataset.name === row.name && tr.dataset.kind === row.kind);
    }
  }

  draw() {
    this.dialog.dataset.path = this.path;
    this.onPath(this.path);
    this._drawCrumbs();
    this._drawHead();
    const body = this._el('file-list');
    body.replaceChildren();
    const rows = sortRows(this.rows, this.sort);
    if (!rows.length) {
      const tr = this.doc.createElement('tr');
      tr.className = 'empty';
      const td = this.doc.createElement('td');
      td.colSpan = 6;
      td.textContent = this.path ? 'This folder is empty' : 'Nothing saved yet: make a folder to save in';
      tr.append(td);
      body.append(tr);
    }
    for (const row of rows) body.append(this._row(row));
    const count = this._el('file-count');
    if (count) count.textContent = rows.length ? `${rows.length}` : '';
    const up = this._el('up');
    if (up) up.disabled = !this.path;
  }

  _drawCrumbs() {
    const bar = this._el('crumbs');
    if (!bar) return;
    bar.replaceChildren();
    const crumbs = crumbsOf(this.path);
    crumbs.forEach((c, i) => {
      if (i) {
        const sep = this.doc.createElement('span');
        sep.className = 'files-sep';
        sep.textContent = '›';
        bar.append(sep);
      }
      const b = this.doc.createElement('button');
      b.type = 'button';
      b.className = 'files-crumb';
      b.textContent = c.name;
      b.disabled = i === crumbs.length - 1;
      b.addEventListener('click', () => this.cd(c.path));
      bar.append(b);
    });
  }

  _drawHead() {
    const sort = this.sort;
    for (const th of this._el('files')?.querySelectorAll('th[data-sort]') ?? []) {
      const level = sort.findIndex((s) => s.key === th.dataset.sort);
      th.classList.toggle('sorted', level === 0);
      th.classList.toggle('sorted-then', level === 1);
      th.dataset.dir = level >= 0 ? (sort[level].dir > 0 ? 'up' : 'down') : '';
      th.setAttribute('aria-sort', level === 0 ? (sort[0].dir > 0 ? 'ascending' : 'descending') : 'none');
      helpOn(th, `Sort by ${SORT_COLUMNS[th.dataset.sort].label.toLowerCase()}; click again to turn it around. `
        + 'The column sorted before sorts the ties.');
    }
  }

  _row(row) {
    const tr = this.doc.createElement('tr');
    tr.dataset.name = row.name;
    tr.dataset.kind = row.kind;
    tr.className = `files-${row.kind}${this._same(row, this.picked) ? ' active' : ''}`;
    const cell = (text, className = '') => {
      const td = this.doc.createElement('td');
      td.textContent = text;
      if (className) td.className = className;
      tr.append(td);
      return td;
    };
    const name = cell(row.name, 'files-name');
    name.title = row.by ? `${row.name}, made by ${row.by}` : row.name;
    cell(KIND_WORDS[row.kind] || row.kind, 'files-kind');
    cell(whenText(row.created), 'files-when');
    cell(whenText(row.modified), 'files-when');
    cell(row.kind === 'folder' ? folderText(row) : sizeText(row.bytes), 'files-size');
    const last = cell('', 'files-actions');
    const empty = row.kind !== 'folder' || (!row.files && !row.folders);
    if (empty) {
      const remove = this.doc.createElement('button');
      remove.type = 'button';
      remove.className = 'icon-btn';
      remove.textContent = '✕';
      remove.title = row.kind === 'folder' ? `Delete the empty folder ${row.name}` : `Delete ${row.name}`;
      remove.addEventListener('click', async (event) => {
        event.stopPropagation();
        const what = row.kind === 'folder' ? `the folder ${row.name}` : `${row.name} (${KIND_WORDS[row.kind]})`;
        if (row.kind !== 'folder' && !this.win.confirm(`Delete ${what} from the server, for everyone?`)) return;
        try {
          if (row.kind === 'folder') await this.api.storeDeleteFolder(joinPath(this.path, row.name));
          else await this.api.storeDelete(this.path, row.name, row.kind);
          await this.refresh();
        } catch (error) { this.onError(error); }
      });
      last.append(remove);
    }
    if (row.kind === 'folder') {
      tr.addEventListener('click', () => this.cd(joinPath(this.path, row.name)));
    } else {
      tr.addEventListener('click', () => { this.pick(row); this.onPick(row); });
      tr.addEventListener('dblclick', () => this.onOpen(row));
    }
    return tr;
  }

  /** A folder in this one; the list then shows it, inside. */
  async mkdir(name) {
    await this.api.storeCreateFolder(this.path, name.trim());
    await this.cd(joinPath(this.path, name.trim()));
  }
}
