// Renders kept for one cell under names of the person's (the render audit's §2b,
// 2.114.0): "fine soma" and "export" for the same cell, kept by volume and ID
// (CLAUDE.md rule 11), beside the one render Remember keeps for a cell's loads.  The
// open row's Render dropdown and the right-click menu's Renders submenu list them
// (rendermenu.js).  Since 2.119.0 they are kept on the server under the person's
// sign-in, and this browser's store is its copy (personalsync.js, `mergeNamed`).  Pure:
// node tests it (tests/js/test_namedrenders.mjs).

import { normalizeRender } from './renderoptions.js';
import { cellKey, customRender, keptOptions } from './renderpanel.js';

export const NAMED_KEY = 'sbfsem:cell-named-renders';

/** The longest name kept, and how many renders one cell keeps. */
export const MAX_NAME = 60;
export const MAX_PER_CELL = 30;

function readAll(storage) {
  try {
    const all = JSON.parse(storage?.getItem(NAMED_KEY) ?? '{}');
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
}

function writeAll(storage, all) {
  try {
    storage.setItem(NAMED_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

/** A name as kept: trimmed, its runs of spaces one, at most MAX_NAME characters; '' for none. */
export function cleanName(name) {
  return String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
}

const same = (a, b) => a.toLowerCase() === b.toLowerCase();

/**
 * The renders kept for a cell, in the order they were saved: `[{ name, options, saved }]`,
 * each one's options completed and clamped.  An entry that is not one is left out.
 */
export function namedRenders(storage, source, id) {
  const list = readAll(storage)[cellKey(source, id)];
  if (!Array.isArray(list)) return [];
  return list
    .filter((e) => e && typeof e === 'object' && cleanName(e.name) && e.options && typeof e.options === 'object')
    .map((e) => ({ name: cleanName(e.name), options: normalizeRender(e.options), saved: e.saved ?? null }));
}

/**
 * Keep `options` for a cell under `name`, replacing a render of the same name (case
 * ignored).  `{ ok: true, replaced }`, or `{ ok: false, why }`: 'name' (no name),
 * 'full' (MAX_PER_CELL kept already) or 'storage' (the browser would not keep it).
 */
export function saveNamed(storage, source, id, name, options, { now = Date.now() } = {}) {
  const clean = cleanName(name);
  if (!clean) return { ok: false, why: 'name' };
  const all = readAll(storage);
  const key = cellKey(source, id);
  const list = Array.isArray(all[key]) ? all[key].filter((e) => e && typeof e === 'object') : [];
  const at = list.findIndex((e) => same(cleanName(e.name), clean));
  const entry = { name: clean, options: keptOptions(options), saved: new Date(now).toISOString() };
  if (at >= 0) list[at] = entry;
  else if (list.length >= MAX_PER_CELL) return { ok: false, why: 'full' };
  else list.push(entry);
  all[key] = list;
  return writeAll(storage, all) ? { ok: true, replaced: at >= 0 } : { ok: false, why: 'storage' };
}

/** Forget a cell's render named `name`; true when there was one and it is gone. */
export function deleteNamed(storage, source, id, name) {
  const all = readAll(storage);
  const key = cellKey(source, id);
  const list = Array.isArray(all[key]) ? all[key] : [];
  const kept = list.filter((e) => !(e && same(cleanName(e.name), cleanName(name))));
  if (kept.length === list.length) return false;
  if (kept.length) all[key] = kept;
  else delete all[key];
  return writeAll(storage, all);
}

/**
 * Rename a cell's render `from` to `to`, where it stands in the list.  `{ ok: true }`, or
 * `{ ok: false, why }`: 'name' (no new name), 'missing' (no render `from`), 'taken'
 * (another of the cell's renders has that name) or 'storage'.
 */
export function renameNamed(storage, source, id, from, to) {
  const clean = cleanName(to);
  if (!clean) return { ok: false, why: 'name' };
  const all = readAll(storage);
  const list = all[cellKey(source, id)];
  if (!Array.isArray(list)) return { ok: false, why: 'missing' };
  const at = list.findIndex((e) => e && same(cleanName(e.name), cleanName(from)));
  if (at < 0) return { ok: false, why: 'missing' };
  if (list.some((e, i) => i !== at && e && same(cleanName(e.name), clean))) return { ok: false, why: 'taken' };
  list[at] = { ...list[at], name: clean };
  return writeAll(storage, all) ? { ok: true } : { ok: false, why: 'storage' };
}

/**
 * Two copies of the named renders as one (2.119.0): the server's, and a browser's that was
 * kept before the server kept them, or that the server did not take.  Every cell's renders
 * of both, a name once (case ignored): where both have it, the one saved later, else the
 * server's; the server's order first, then the browser's others, at most MAX_PER_CELL a cell.
 * The documents as kept (`{ "<source>:<id>": [{ name, options, saved }] }`); what is not one
 * reads as none.
 */
export function mergeNamed(server, local) {
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const valid = (e) => e && typeof e === 'object' && cleanName(e.name) && e.options && typeof e.options === 'object';
  const theirs = obj(server);
  const mine = obj(local);
  const out = {};
  for (const key of [...Object.keys(theirs), ...Object.keys(mine).filter((k) => !(k in theirs))]) {
    const list = (Array.isArray(theirs[key]) ? theirs[key] : []).filter(valid).map((e) => ({ ...e }));
    for (const e of Array.isArray(mine[key]) ? mine[key].filter(valid) : []) {
      const at = list.findIndex((k) => same(cleanName(k.name), cleanName(e.name)));
      if (at >= 0) {
        if (String(e.saved ?? '') > String(list[at].saved ?? '')) list[at] = { ...e };
      } else if (list.length < MAX_PER_CELL) list.push({ ...e });
    }
    if (list.length) out[key] = list;
  }
  return out;
}

/** Whether a cell drawn with `render` is drawn with `options`: every option it uses the same. */
export function drawnWith(render, options) {
  return !customRender(render, options).custom;
}

/**
 * The Render dropdown's choices for a cell: `{ choices, now, unsaved }`.
 *
 * `choices`: `{ id, label, title, options, group }` for the cell's default, the render
 * remembered for it when that is not its default, and its named renders; `now`: the id
 * of the first one the cell is drawn with, or null; `unsaved`: what differs from the
 * default when it matches none (customRender's `changes`).
 */
export function renderChoices({ render, base, remembered = null, named = [], defaultTitle = '' }) {
  const choices = [{ id: 'default', label: 'Default', title: defaultTitle, options: base, group: 'cell' }];
  if (remembered && !drawnWith(remembered, base)) {
    choices.push({
      id: 'remembered', label: 'Remembered', options: remembered, group: 'cell',
      title: 'The render Remember keeps for this cell: it loads with it',
    });
  }
  named.forEach((e, i) => choices.push({
    id: `named:${i}`, label: e.name, options: e.options, group: 'named', name: e.name,
    title: e.saved ? `Saved ${e.saved.slice(0, 10)}` : '',
  }));
  const hit = choices.find((c) => drawnWith(render, c.options));
  return {
    choices,
    now: hit ? hit.id : null,
    unsaved: hit ? null : customRender(render, base).changes,
  };
}

/**
 * What Render compare offers a layer from its cell's Render list (2.148.0): the render
 * Remember keeps when it is not the cell's default, then the renders saved under names, as
 * `[{ id, label, title, options }]` (ids 'remembered' and `named:<name>`).  The default is
 * left out: a layer's techniques are where it starts from.
 */
export function savedForLayer(choices) {
  return (choices ?? []).filter((c) => c.id === 'remembered' || c.group === 'named').map((c) => ({
    id: c.group === 'named' ? `named:${c.name}` : 'remembered',
    label: c.label,
    title: c.title || '',
    options: c.options,
  }));
}

/** The first of `saved` that `options` draw the same as (every option either uses), or null. */
export function savedMatch(saved, options) {
  if (!options) return null;
  return (saved ?? []).find((s) => drawnWith(options, s.options)) ?? null;
}

/** The server feature a render needs ('meshlab': Screened Poisson or a MeshLab Finish), or null. */
export function renderRequires(options) {
  return options?.method === 'poisson' || (options?.meshlab && options.meshlab !== 'none') ? 'meshlab' : null;
}
