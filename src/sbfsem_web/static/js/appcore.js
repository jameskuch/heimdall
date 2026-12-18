// Decisions app.js makes that need no page: what the browser's copy of a surface
// and of a cell's outlines, annotations and skeleton is keyed on, which of two
// draws of one cell is the live one, what a file
// dropped on Import is, whether a key press belongs to a text field, whether
// an undo step changes where a cell is drawn, and how long a flared status
// message keeps the line.  Plain functions and small classes, so node can run
// them (tests/js/test_appcore.mjs) -- app.js itself cannot be loaded without a
// page.

// -- the browser's copy of a surface ------------------------------------------

/**
 * The key of a surface in the browser's mesh cache: the cell, the copy of it
 * this tab holds (Viking's correction mode and current transforms), the
 * annotations' stamp, the moves applied to them (`positions`), and the render
 * options' signature.  These are the things the server keys its own surface on,
 * so a cell reloaded after Viking edited it, or loaded under another setting, is
 * never served the surface of the one before.  The copy says what was asked for
 * and `positions` what was done: a correction asked for while the service was
 * down leaves the cell uncorrected under the same copy, and its surface must not
 * answer the corrected load of the same copy that follows.  Every key of a cell
 * starts `${record.key}|`, which is how a cell's surfaces are dropped together.
 */
export function meshCacheKey(record, signature) {
  return `${copyPrefix(record)}${signature}`;
}

/**
 * The part of a surface's key that names the cell and the copy of it held now.
 * `positions` joins its tokens with `|` itself: as `+` here, so that one copy's
 * prefix is never the start of another's (the transforms' token alone, then the
 * transforms' and the correction's).
 */
function copyPrefix(record) {
  const summary = record.summary || {};
  const positions = String(summary.positions ?? '').replaceAll('|', '+');
  // surface_token: the annotations' count and LocationLinks too, which the stamp
  // does not see (a deletion, a link made in Viking), as the server's disk key does.
  return `${record.key}|${summary.copy_tag ?? ''}|${summary.data_stamp ?? ''}`
    + `+${summary.surface_token ?? ''}|${positions}|`;
}

/** Remove from `cache` (a Map, or a MeshCache) every key that starts with `prefix`. */
export function dropWithPrefix(cache, prefix) {
  for (const key of [...cache.keys()]) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
}

/**
 * Remove a cell's surfaces of every copy but the one `record` holds now: the
 * cell was loaded again as other data (Viking edited it, or another
 * Registration or section correction moved its annotations), so the surfaces of
 * the copy before can only be asked for again by an Undo of that very change,
 * which loads the cell again and builds them anew.
 */
export function dropOtherCopies(cache, record) {
  const own = copyPrefix(record);
  for (const key of [...cache.keys()]) {
    if (key.startsWith(`${record.key}|`) && !key.startsWith(own)) cache.delete(key);
  }
}

/**
 * How much of the browser's memory a surface holds, in numbers: its vertex
 * coordinates, its triangle indices and the per-vertex data that colors it.
 * Measured with the default Voxel remesh: c943 0.8 million, c21768 and c10912
 * 3.6 million, c1178 4.7 million.
 */
export function meshWeight(mesh) {
  if (!mesh) return 0;
  return (mesh.vertices?.length ?? 0) + (mesh.faces?.length ?? 0) + (mesh.vertex_data?.length ?? 0);
}

/**
 * What the tab keeps: 24 million numbers, about 100 MB of its memory in the
 * typed arrays a finished render arrives in (4 bytes a number: a face index, a
 * coordinate as float32 since 2.75.0; a JSON answer's are 8 in a JavaScript
 * array).  Five or six large cells, or a few hundred small ones.  A surface on
 * screen shares its vertices and faces with the renderer, so what this costs on
 * top of the renderer is the surfaces not drawn.
 */
export const MESH_CACHE_LIMIT = 24_000_000;

/**
 * The surfaces this tab has, least recently used first out when their
 * weight passes `limit`.  A Map's interface (`get`, `set`, `has`, `delete`,
 * `keys`, `clear`, `size`) so `dropWithPrefix` works on it; `get` and `set`
 * count as use.
 *
 * Unloading a cell does not empty it: the cell's surfaces stay for Undo, which
 * used to download every one of them again (c1178 came back in 1.9 s instead
 * of 0.3 s; three cells in 3.6 s instead of 0.5 s on localhost).  The key
 * carries the copy of the cell and its annotations' stamp (`meshCacheKey`), so
 * a surface kept this way is the one that cell would be built again, and the
 * bound is what stops them piling up over a long session.  The surface just
 * stored is never the one let go, whatever it weighs.
 */
export class MeshCache {
  constructor(limit = MESH_CACHE_LIMIT, weigh = meshWeight) {
    this.limit = limit;
    this.weigh = weigh;
    this.entries = new Map();   // key -> { mesh, weight }, oldest first
    this.weight = 0;
  }

  get size() { return this.entries.size; }

  has(key) { return this.entries.has(key); }

  keys() { return this.entries.keys(); }

  get(key) {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    this.entries.delete(key);       // to the newest end
    this.entries.set(key, entry);
    return entry.mesh;
  }

  set(key, mesh) {
    this.delete(key);
    const weight = this.weigh(mesh);
    this.entries.set(key, { mesh, weight });
    this.weight += weight;
    for (const [oldest, entry] of this.entries) {
      if (this.weight <= this.limit || oldest === key) break;
      this.entries.delete(oldest);
      this.weight -= entry.weight;
    }
    return this;
  }

  delete(key) {
    const entry = this.entries.get(key);
    if (!entry) return false;
    this.entries.delete(key);
    this.weight -= entry.weight;
    return true;
  }

  clear() {
    this.entries.clear();
    this.weight = 0;
  }
}

// -- a draw's extras, asked for while its surface builds -------------------------

/**
 * Which of a cell's extras a draw of it will fetch, from its display (`normalizeDisplay`)
 * and its Position shift settings (`normalizeShiftDisplay`): the annotations always (the
 * rings and the shift layer draw them, and after a manual move's Apply the markers and
 * the Manual moves list read them), the closed-curve outlines when the rings or the shift
 * layer's rings are on and the cell has any (`hasCurves`), the skeleton and the
 * annotation wireframe when each is shown.
 */
export function extrasWanted(display, shift, { hasCurves = true } = {}) {
  return {
    nodes: true,
    outlines: Boolean(hasCurves && (display.showDiscs || (shift.showShift && shift.shiftRings))),
    skeleton: Boolean(display.showSkeleton),
    wire: Boolean(display.showAnnoWire),
  };
}

/**
 * Start the requests a draw's extras will make, before its surface is built: the
 * ones `wanted` asks for (`extrasWanted`) and `cached(name)` does not already hold.
 * `fetchers` maps each name to a function that sends its request.  Each is sent at
 * once, and settles to its answer, or to null when it fails (the draw then asks again
 * as it always has, and reports that failure).  Answers `{ name: promise }`.
 */
export function startExtras(wanted, fetchers, cached = () => false) {
  const pending = {};
  for (const [name, fetch] of Object.entries(fetchers)) {
    if (!wanted[name] || cached(name)) continue;
    // An async function runs to its first await at once: the request leaves now.
    pending[name] = (async () => fetch())().catch(() => null);
  }
  return pending;
}

/**
 * Put what `startExtras` fetched for the cell `key` into `caches` (`{ name: Map }`),
 * once the draw that started it reaches its extras, so they draw from the caches as if
 * they had fetched it themselves.  Nothing is kept when `gone()` says the cell went or
 * was loaded again meanwhile (what came back is of the copy before), and nothing
 * replaces what a cache already holds for this load.  Answers false when gone.
 */
export async function adoptExtras(pending, caches, key, gone) {
  const names = Object.keys(pending).filter((name) => caches[name]);
  const values = await Promise.all(names.map((name) => pending[name]));
  if (gone()) return false;
  names.forEach((name, i) => {
    if (values[i] != null && !caches[name].has(key)) caches[name].set(key, values[i]);
  });
  return true;
}

/**
 * One request for each `key` and `gen` (a cell and its load): `send()` is called by the
 * first asker, and everyone who asks for the same load after it gets the same promise,
 * answered or not, so what one load's request brought back is never asked for twice.  A
 * request of an earlier load is never handed to a later one; a failed one is dropped, so
 * the next asker tries again.  `pending` is the caller's Map, and the caller deletes a
 * key when it lets the load go.  A Registration switch asked for the cell's annotations
 * twice, 0.6 s apart: once with its extras while the surface built, and again for the
 * points that show while it builds, before the first answer had reached the caches.
 */
export function sharedRequest(pending, key, gen, send) {
  const out = pending.get(key);
  if (out && out.gen === gen) return out.promise;
  // An async function runs to its first await at once: the request leaves now, and a
  // `send` that throws is a rejected promise like any other failure.
  const entry = { gen, promise: (async () => send())() };
  pending.set(key, entry);
  entry.promise.catch(() => { if (pending.get(key) === entry) pending.delete(key); });
  return entry.promise;
}

// -- a copy's extras, kept for the next load at the same positions ---------------

/**
 * The key a cell's `name` extra ('nodes', 'outlines', 'skeleton') is kept under from one
 * load of it to the next: the cell, its annotations as Viking's freshness names them (the
 * newest Location's stamp, the structure row's, how many annotations it has) and the moves
 * applied to them (`positions`: the current transforms, the section correction, a person's
 * own moves, each by a hash of what it moved).  The server keeps its outline reply under the
 * same things (`closed_curves_json`), so a load whose summary gives the same key holds the
 * same annotations at the same places, whatever its copy is called; an Update that found the
 * cell edited, a manual move, or a setting that moves anything is another key.  Null for a
 * cell with no stamp (a file import): nothing tells two of its versions apart.
 */
export function extrasKey(record, name) {
  const summary = record?.summary;
  if (!summary?.data_stamp) return null;
  // viking_token: the synapses and links as well.
  return [record.key, name, summary.data_stamp, summary.last_modified ?? '', summary.n_nodes ?? '',
    summary.viking_token ?? '', summary.positions ?? ''].join('|');
}

/**
 * How many numbers a kept extra holds, as `meshWeight` counts a surface's: each outline's
 * points, two each, its cutouts' and a few scalars; ten an annotation; a skeleton's points,
 * three each, with a radius and an ID; a synapse type's markers as `meshWeight` counts
 * them.  Parsed from JSON these are boxed in small arrays, 22 to 36 bytes a number in V8
 * (RPC1 c430: 388,454 numbers of outlines, 14 MB).
 */
export function extrasWeight(value) {
  if (value?.vertices) return meshWeight(value);
  // A cell's parts (2.129.0): a Location ID each.
  if (Array.isArray(value?.thin)) {
    return 4 + (value.soma?.length ?? 0) + (value.thick?.length ?? 0) + value.thin.length;
  }
  if (Array.isArray(value)) {
    let weight = 0;
    for (const item of value) {
      if (!item?.outline_um) { weight += 10; continue; }
      weight += 2 * item.outline_um.length + 7;
      for (const cutout of item.cutouts_um ?? []) weight += 2 * cutout.length;
    }
    return weight;
  }
  let weight = 4;
  for (const segment of value?.segments ?? []) weight += 5 * (segment.points_um?.length ?? 0);
  return weight;
}

/**
 * What the tab keeps of its cells' extras: 3 million numbers, about 100 MB at the most
 * (outlines, 36 bytes a number).  RPC1 c430, 897 outlines, weighs 425,916 for its outlines,
 * annotations and skeleton, so seven of its copies fit; most cells weigh a few thousand.
 */
export const KEPT_EXTRAS_LIMIT = 3_000_000;

/**
 * Answer an extra from `kept` (a MeshCache weighing by `extrasWeight`) when it holds `key`,
 * else `send()` it and keep the answer under `key` if `keepable()` still says yes once it is
 * in hand.  `key` null asks and keeps nothing.  The keys are the copy's state, not its name,
 * so a Registration switch back to a setting already drawn, the Undo of an unload, or an
 * Update that found nothing changed draws what this tab already holds: RPC1 c430's outlines
 * were 3.3 MB on the wire a switch, 0.55 s after the server answered at once (2.17.6), and
 * held up the surface's own download beside them.  `keepable` is the caller's: whether the
 * answer is surely of the state `key` names (no load of the cell began or was under way
 * meanwhile).  A failure is not kept.
 */
export async function keptAnswer(kept, key, send, keepable = () => true) {
  if (key != null) {
    const hit = kept.get(key);
    if (hit !== undefined) return hit;
  }
  const value = await send();
  if (key != null && value != null && keepable()) kept.set(key, value);
  return value;
}

/**
 * A cell's `name` extra for the copy the tab holds now, from `kept` or from `send()`
 * (`keptAnswer`).  `live()` is the cell's record now (null once it is let go of) and
 * `loads()` this tab's loads of it, `{ begun, running }` (api.js `loadsOf`).  A load can
 * change what the copy the requests name holds, Update from Viking under the same name,
 * so nothing is taken from `kept` while one is under way, and an answer is kept only when
 * no load was under way as it was asked, none began before it came back, and the record
 * is still the one it was asked for: a load that has answered names its new copy at once,
 * a moment before its record replaces the old one.
 */
export function keptRequest(kept, name, { live, loads, send }) {
  const record = live();
  const asked = loads();
  const key = record && !asked.running ? extrasKey(record, name) : null;
  return keptAnswer(kept, key, send, () => {
    const now = loads();
    return !now.running && now.begun === asked.begun && live() === record;
  });
}

// -- an action that arrives twice ------------------------------------------------

/**
 * `task` that runs once at a time: asked again while a call is still pending,
 * it does nothing and answers `undefined`.  A held Enter (key repeat) or a
 * double click on Save used to start a second write while the first was in the
 * air; the server answered one of them with a 500.
 */
export function singleFlight(task) {
  let running = false;
  return async function singleFlighted(...args) {
    if (running) return undefined;
    running = true;
    try {
      return await task.apply(this, args);
    } finally {
      running = false;
    }
  };
}

// -- dropdowns -----------------------------------------------------------------

/**
 * Whether `options` (a select's `<option>` elements, in order) already are
 * `entries` (`[label, value]`).  The label is compared as it was written
 * (`textContent`): `option.text` strips and collapses whitespace, so a label
 * with two spaces in a row never matched itself and the picker was replaced on
 * every event, closing an open dropdown.
 */
export function sameOptions(options, entries) {
  return entries.length === options.length
    && entries.every(([label, value], i) => options[i].value === value
      && options[i].textContent === label);
}

/**
 * The volume a volume dropdown ends on: the one asked for when it has loaded
 * cells (the cell a right-click was made on), else the one it showed, else the
 * first with cells.  `sources` are the volumes that have loaded cells; with
 * none, the dropdown still shows `current`.
 */
export function chooseSource({ sources, current, preferred = null }) {
  if (preferred && sources.includes(preferred)) return preferred;
  return sources.includes(current) ? current : (sources[0] ?? current);
}

// -- which draw of a cell is the live one --------------------------------------

/**
 * Numbers the draws of each cell so only the newest may land.
 *
 * A draw is a mesh build awaited over the network.  Press Apply twice, or
 * Apply while a restore is still drawing, and two builds of one cell are in the
 * air; whichever finished last used to win, which was not always the newest.
 * `begin(key)` names a new draw and retires the one before it; a draw asks
 * `current(key, n)` after each wait and stands down when it is not.  The
 * numbers never repeat (one counter for every cell), so `forget` cannot let an
 * old draw come back to life.
 */
export class DrawTokens {
  constructor() {
    this.latest = new Map();
    this.counter = 0;
  }

  /** A draw of `key` begins: its number.  Any earlier draw of the cell is retired. */
  begin(key) {
    this.counter += 1;
    this.latest.set(key, this.counter);
    return this.counter;
  }

  /** Is draw `n` still the newest draw of `key`? */
  current(key, n) {
    return this.latest.get(key) === n;
  }

  /** The cell is gone: every draw of it is retired. */
  forget(key) {
    this.latest.delete(key);
  }
}

// -- long help ----------------------------------------------------------------

// The ordinary help panel is 340 px wide, padding and border included.
const HELP_COLUMN_PX = 314;
const HELP_GAP_PX = 18;
const HELP_FRAME_PX = 26;

/**
 * The layouts to try for a help panel, narrowest first: one column (the
 * ordinary panel), then two, three and four side by side, none wider than the
 * window.  The first is always offered, however narrow the window is.
 */
export function helpLayouts(viewportWidth, maxColumns = 4) {
  const layouts = [];
  for (let columns = 1; columns <= maxColumns; columns += 1) {
    const width = columns * HELP_COLUMN_PX + (columns - 1) * HELP_GAP_PX + HELP_FRAME_PX;
    if (columns === 1 || width <= viewportWidth - 16) layouts.push({ columns, width });
  }
  return layouts;
}

/**
 * The first of `layouts` whose panel is no taller than `limit` (`heightAt`
 * lays the text out in one and measures it), with that height.  When none is
 * short enough the narrowest is answered, `fits: false`: the caller scrolls it.
 * The Pathway help is nearly 3,000 characters: 1,154 px tall in one column,
 * most of it below the bottom of a 1080 px window.
 */
export function pickHelpLayout(layouts, limit, heightAt) {
  for (const layout of layouts) {
    const height = heightAt(layout);
    if (height <= limit) return { ...layout, height, fits: true };
  }
  const narrowest = layouts[0];
  return { ...narrowest, height: heightAt(narrowest), fits: false };
}

// -- Import -------------------------------------------------------------------

/**
 * The workspace document this page writes (`kind: 'sbfsem-workspace'`).  Version 2
 * (2.77.0) adds `page`, what the page showed that its own session does not keep
 * (`workspacePage`).  A version 1 document opens as before: it says nothing about
 * them, so the page's own are left as they are.
 */
export const WORKSPACE_VERSION = 2;
// The browser session inside it (session.js SCHEMA).
const WORKSPACE_SESSION_SCHEMA = 1;

/**
 * Why `doc` cannot be opened as a workspace, in words that follow its name, or null
 * when it can.  Looked at before Open lets go of the cells on screen.  A document from
 * a newer build than the page was opened as far as this page understood it, with
 * nothing said (2.60.0): it is refused, and the page asked to be reloaded.  A document
 * written before `kind` and `version` were (a plain browser session) is version 1.
 */
export function workspaceProblem(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return 'is not a workspace document';
  if (doc.kind !== undefined && doc.kind !== 'sbfsem-workspace') {
    return `is not a workspace document (it is ${JSON.stringify(String(doc.kind))})`;
  }
  const newer = (value, known) => value !== undefined && !(Number.isInteger(value) && value <= known);
  if (newer(doc.version, WORKSPACE_VERSION) || newer(doc.schema, WORKSPACE_SESSION_SCHEMA)) {
    const which = doc.version ?? doc.schema;
    return `was saved by a newer version of this site (workspace version ${which}; this page `
      + `reads ${WORKSPACE_VERSION}). Reload the page, then open it again`;
  }
  if (!Array.isArray(doc.neurons) || !doc.neurons.every((n) => n && typeof n === 'object')) {
    return 'is not a workspace document (it has no list of cells)';
  }
  return null;
}

/**
 * What a workspace document brings back that a browser's own session does not:
 * Display's Flatten IPL and Mark damaged sections, off at every page load (a box
 * ticked once came back on every later load) but part of what someone saved.
 * `iplMethod` is how the saved view measured IPL depth.  It is recorded, not
 * applied: the method is this browser's Settings choice.
 *
 * Written by `workspacePageField` as the document's `page`; read back here as
 * `{ flatten, damaged, iplMethod }`, each `undefined` where the document does not
 * say (version 1, or a value of the wrong type), which Open leaves as the page has it.
 */
export function workspacePage(stored) {
  const page = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  const flag = (value) => (typeof value === 'boolean' ? value : undefined);
  return {
    flatten: flag(page.flatten_ipl),
    damaged: flag(page.damaged_sections),
    iplMethod: typeof page.ipl_method === 'string' ? page.ipl_method : undefined,
  };
}

/** `workspacePage(...)` as a document stores it, under `page`. */
export function workspacePageField({ flatten, damaged, iplMethod }) {
  return { flatten_ipl: !!flatten, damaged_sections: !!damaged, ipl_method: String(iplMethod) };
}

/**
 * Whether a restore seeds a saved cell's render again for its annotations
 * (app.js `renderForAnnotations`: Hybrid where it has discs and traced outlines,
 * Closed curve where it has outlines only).  Only a disc technique is: `cylinder`
 * (Voxel remesh, Original) or `curvemesh` (Tube).  A session or workspace saved
 * since 2.77.0 says, per cell, whether the cell had traced outlines then
 * (`traced`, session.js).  A disc technique on a cell that had them was chosen,
 * and is kept: before 2.77.0 every reload and every Open turned it back into
 * Hybrid (RPC2 c774, Voxel remesh, 2026-12-12).  Without the mark (saved before)
 * or on a cell traced since, it is seeded as it always was.
 */
export function seedsSavedRender(entry, method) {
  if (method !== 'cylinder' && method !== 'curvemesh') return false;
  return entry?.traced !== true;
}

/**
 * What a file given to Import is.  A neuron export or a workspace is a JSON
 * object; anything else is a structure list in the ID box's grammar (IDs,
 * ranges and labels), loaded into the selected volume.  A list of one ID --
 * `1178` -- is also valid JSON (a number), which is why "parses as JSON" is not
 * the test: it was sent to the neuron importer and failed.
 * Returns `{ kind: 'workspace' | 'neuron' | 'structures', doc }`.
 */
export function importKind(text) {
  let doc = null;
  try {
    doc = JSON.parse(text);
  } catch {
    return { kind: 'structures', doc: null };
  }
  if (doc && doc.kind === 'sbfsem-workspace' && Array.isArray(doc.neurons)) {
    return { kind: 'workspace', doc };
  }
  if (doc && typeof doc === 'object' && !Array.isArray(doc)) return { kind: 'neuron', doc };
  return { kind: 'structures', doc: null };
}

// -- keyboard -----------------------------------------------------------------

// Inputs whose own keys Ctrl+Z is not: a checkbox, a slider or a button edits
// no text, so the shortcut belongs to the app while one has the focus.
const NON_TEXT_INPUTS = new Set([
  'checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'color', 'file', 'image',
]);

/** Is `element` a place the user is typing text, whose undo is its own? */
export function isTypingTarget(element) {
  if (!element) return false;
  if (element.isContentEditable) return true;
  const tag = String(element.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') return !NON_TEXT_INPUTS.has(String(element.type || 'text').toLowerCase());
  return false;
}

/** Where a letter picks an entry or belongs to what is open: the page passes it on to no view. */
export const KEEPS_ITS_KEYS = 'select, [role="listbox"], [role="combobox"], [role="menu"], dialog';

/**
 * Whether a key pressed with the keyboard focus off the 3D render's canvas goes to the view
 * (app.js's document listener; the canvas takes its own).  `m` (Reset view) and `p` / `P`
 * (the pivot) wherever the pointer is; `i` and `c` (copy the Location ID, or Viking's X Y Z
 * and downsample, of what the readout names) only with the pointer over the view
 * (`pointerInView`), since the readout names what the pointer is on there: after a click on a
 * Skeleton check row they needed a click in the view first (2026-12-17).  Never a held key,
 * one with ⌘, Ctrl or Alt, one the page has used, or one typed in a box, a dropdown, a list, a
 * menu or a dialog.
 */
export function pageKeyToView(event, { pointerInView = false } = {}) {
  if (!event || event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return false;
  const { key, target } = event;
  const wanted = key === 'm' || key === 'p' || key === 'P' || ((key === 'i' || key === 'c') && pointerInView);
  if (!wanted) return false;
  return !isTypingTarget(target) && !target?.closest?.(KEEPS_ITS_KEYS);
}

// -- undo ----------------------------------------------------------------------

/**
 * Does applying a history step change which copy of the cell is loaded?  The
 * Registration panel's two choices -- Viking's current section transforms and
 * its section correction -- are kept on the cell and saved in every step; a step
 * that differs in either needs the cell loaded again under the step's choices,
 * not just redrawn.  `undefined` is a choice (the server's default), so it is
 * compared as it is.
 */
export function registrationChoiceDiffers(record, entry) {
  return record.registration !== entry.registration || record.corrections !== entry.corrections
    || movesDiffer(record.manualMoves, entry.manualMoves);
}

/**
 * Do two cells' manual moves (manualmoves.js) differ?  A history step with other
 * moves is another copy of the cell on the server, loaded again like a
 * Registration change.  No moves and an empty store are the same.
 */
export function movesDiffer(a, b) {
  const text = (store) => (store && Object.keys(store).length ? JSON.stringify(store) : '');
  return text(a) !== text(b);
}

/**
 * What the status line says after the Panes box went from `before` panes to `after`, or null when
 * nothing changed.  New panes are empty and wait for Compare; fewer panes leave the ones that stay
 * as they were (a change of the count used to rebuild every pane, and "press Compare to fill the new
 * panes" dates from then: said after lowering the count it points at panes that are not new).
 */
export function paneCountMessage(before, after) {
  if (after > before) return `Press Compare to fill the new pane${after - before === 1 ? '' : 's'}.`;
  if (after < before) return `Showing ${after} pane${after === 1 ? '' : 's'}; the ones that stay keep what they show.`;
  return null;
}

// -- the view a load put up ------------------------------------------------------

/**
 * Are two `Renderer3D.cameraState()`s the same view?  A load that framed the
 * view, or put a saved one back, as its first cells came in compares the camera
 * at its end with what it put up: the same, and the load frames the whole scene
 * (or puts the saved view back) over it; moved, and the person turned, panned
 * or zoomed it while the cells came in, so it stays where they put it.  Null is
 * a camera aimed at nothing (`cameraState()`), the same only as another null.
 * The controls recompute the camera every frame, so positions are compared to a
 * millionth of the camera's distance from its target (half a nanometer at
 * 500 µm), far under the smallest move a hand makes, and never with `==`.
 * Two orthographic views that both say how many microns they show
 * (`halfHeightUm`) are compared by that, not by their zoom: the zoom moves with
 * the frustum as each cell lands (`_updateOrtho`'s keepScale) while the scale on
 * screen stays, and comparing zooms took every Orthographic restore for a view
 * the person had moved.
 */
export function sameCamera(a, b) {
  if (!a || !b) return !a && !b;
  if (Boolean(a.orthographic) !== Boolean(b.orthographic)) return false;
  const near = (p, q, tol) => Array.isArray(p) && Array.isArray(q) && p.length === q.length
    && p.every((v, i) => Math.abs(v - q[i]) <= tol);
  const span = Math.hypot(...a.position.map((v, i) => v - a.target[i]));
  const tol = Math.max(span, 1) * 1e-6;
  const scaled = Number.isFinite(a.halfHeightUm) && Number.isFinite(b.halfHeightUm);
  const scaleA = scaled ? a.halfHeightUm : a.zoom ?? 1;
  const scaleB = scaled ? b.halfHeightUm : b.zoom ?? 1;
  return near(a.position, b.position, tol) && near(a.target, b.target, tol)
    && near(a.up ?? [0, 0, 1], b.up ?? [0, 0, 1], 1e-6)
    && Math.abs(scaleA - scaleB) <= Math.max(Math.abs(scaleA), 1) * 1e-6;
}

// -- the readout's position field ----------------------------------------------

/**
 * The readout's position field (2.121.0): its words, what a click copies, and what
 * a right-click's box asks for.  `xyz` is the place in the volume's own pixels and
 * sections.  A Viking volume's is Viking's X Y Z with the view's `downsample`, space
 * separated, as Viking's Goto Location takes it ("1234, 5678, 90" reached its X box
 * as "1234," and was refused, 2026-09-17).  A cell traced from another source
 * (`traced`, its name: "webKnossos") is in that source's own coordinates, voxels of
 * the dataset's finest resolution, written as its Position box shows them and takes
 * them ("30388, 19040, 1743"), with no downsample: only Viking reads one.
 */
export function positionField(xyz, { traced = '', downsample = '1' } = {}) {
  if (traced) {
    const copy = xyz.join(', ');
    return { name: traced, label: `${traced} ${copy}`, copy, placeholder: 'X, Y, Z' };
  }
  const copy = `${xyz.join(' ')} ${downsample}`;
  return { name: 'Viking', label: `Viking ${copy}`, copy, placeholder: 'X Y Z [downsample]' };
}

// -- a flared status message against the busy tracker --------------------------

/** How long a flared message keeps the status line: the flare's 2.4 s (`.status.flare`, app.css) and a moment to read it. */
export const FLARE_HOLD_MS = 4000;

/**
 * Keeps a flared status message (app.js `flareStatus`) on the line until it has
 * been read.
 *
 * The busy tracker (api.js `onBusy`) says "ready" when the last request in
 * flight ends, whoever started it.  A request begun before the flare and ending
 * after it -- the freshness check a load starts as its surface lands -- wiped
 * "Viking client can only be run on Windows." a few milliseconds after it was
 * put up.  `hold(at)` starts the hold; until it ends `admit(update, at)` turns
 * the tracker's updates away and keeps the last.  `release()` ends it and gives
 * that update back while work is still going on (a `busy` one), so a long
 * build's progress is not lost; after a "ready" it gives nothing, and the
 * message stays until the next update, as a flare with nothing in flight
 * always has.  Times are milliseconds on one clock (`performance.now()`).
 */
export class StatusHold {
  constructor(ms = FLARE_HOLD_MS) {
    this.ms = ms;
    this.until = -Infinity;
    this.missed = null;
  }

  /**
   * A message was flared at `at`: hold the line for `ms` from now (a second flare starts
   * again).  A message with a button on it holds the line as long as the button is
   * offered (the ✕'s Undo, 2.106.1).
   */
  hold(at, ms = this.ms) {
    this.until = at + ms;
    this.missed = null;
  }

  /** May the tracker's `update` ({ pending, message, kind }) be shown at `at`? */
  admit(update, at) {
    if (at < this.until) {
      this.missed = update;
      return false;
    }
    this.missed = null;
    return true;
  }

  /** The hold is over: the update to show now, or null. */
  release() {
    const missed = this.missed;
    this.until = -Infinity;
    this.missed = null;
    return missed?.kind === 'busy' ? missed : null;
  }
}

// -- asking Viking whether the loaded cells changed (2.153.0) ---------------------------
/**
 * The status line after a check the person asked for (the cell list's *Check Viking*):
 * `{ text, error }`.  `asked` is how many cells were asked about; `edited` the IDs of
 * those Viking now says were edited since they were fetched (`freshness.stale`, own
 * annotations or children); `unanswered` the IDs with no answer (a volume this account
 * may not open, or a cell the server no longer holds); `error` the failure of the whole
 * request, if any; `at` the time shown (as the caller writes it).  The page asks by
 * itself only when cells load (the freshness audit of 2026-11-20, decision 3): this
 * check runs only when asked.
 */
export function vikingCheckText({ asked = 0, edited = [], unanswered = [], error = null, at = '' }) {
  if (error) {
    return { text: `Could not ask Viking whether the cells changed: ${error}. Their marks are as before.`, error: true };
  }
  const names = (ids) => {
    const shown = ids.slice(0, 6).map((id) => `c${id}`).join(', ');
    return ids.length > 6 ? `${shown} and ${ids.length - 6} more` : shown;
  };
  // What was found first: the status line never wraps, and cuts the end.
  const asked1 = `Asked Viking${at ? ` at ${at}` : ''}`;
  const asked2 = `asked Viking${at ? ` at ${at}` : ''}`;
  const answered = asked - unanswered.length;
  let text = !answered
    ? `${asked1}: no answer for ${asked === 1 ? 'the cell' : `any of the ${asked} cells`}`
    : edited.length === 1 && asked === 1
      ? `c${edited[0]} edited in Viking since loaded (${asked2}); ↻ on its row fetches it again`
      : edited.length
        ? `${edited.length} of ${asked} cells edited in Viking since loaded: ${names(edited)} `
          + `(${asked2}); ↻ on a row fetches it again`
        : `${asked === 1 ? 'Not' : `None of ${asked} cells`} edited in Viking since loaded (${asked2})`;
  if (unanswered.length && answered) text += `; no answer for ${names(unanswered)}`;
  else if (unanswered.length && asked > 1) text += ` (${names(unanswered)})`;
  return { text, error: !answered };
}

// -- the minute check while the tab is visible (2.158.0) ---------------------------------
/** How often a visible tab asks Viking whether its cells were edited: the user's choice of 2026-12-16. */
export const VIKING_POLL_MS = 60_000;

/**
 * Whether the minute check is due: the tab is visible, it holds cells, no check of
 * any kind is out, and the last one (a load's, Check Viking's or this one's, answered
 * or failed) ended at least `interval` ago.  A hidden tab never asks; shown again, it
 * asks at once if a minute has passed.
 */
export function vikingPollDue({ visible, cells, last, now, inFlight, interval = VIKING_POLL_MS }) {
  return !!visible && cells > 0 && !inFlight && now - last >= interval;
}

/** The status line when the minute check finds cells newly edited in Viking (their IDs). */
export function vikingNoticeText(ids, at = '') {
  if (!ids.length) return '';
  const shown = ids.slice(0, 4).map((id) => `c${id}`);
  const named = ids.length > 4 ? `${shown.join(', ')} and ${ids.length - 4} more`
    : shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown[0];
  return `${named} ${ids.length === 1 ? 'was' : 'were'} edited in Viking${at ? ` (seen at ${at})` : ''}; `
    + `↻ on ${ids.length === 1 ? 'its row fetches it' : 'a row fetches it'} again`;
}

/**
 * Over the 3D render the status list sits at the view's bottom left instead (2.203.0, James's
 * words of 2026-12-18: at the top it lay under the failure banner, which "overlaps with this
 * new dropdown information"): its foot just above the render's toolbar along the bottom, so
 * opening its history or a longer queue raises its top, never its foot, and past the docked
 * column's reach into the render when that column is showing ("it also needs to move to the
 * right if the 2nd column is present").  `--activity-bottom` and `--activity-left` on
 * `.views`, in px from its bottom and left edges.
 */
export function activityCorner({ views, viewport, tools, column }) {
  const bottom = tools && tools.height > 0 ? Math.max(0, views.bottom - tools.top) : 0;
  let left = viewport ? Math.max(0, viewport.left - views.left) : 0;
  if (column && viewport && column.width > 0 && column.left < viewport.right && column.right > viewport.left
      && column.top < viewport.bottom && column.bottom > viewport.top) {
    left = Math.max(left, Math.min(column.right, viewport.right) - views.left);
  }
  return { bottom: Math.round(bottom), left: Math.round(left) };
}
