// The render options panel's decisions (2.56.0): which controls show at a
// level, what the panel's title and notes say, whether a cell's render is one of
// its own, the renders remembered for cells (on the server since 2.125.0), and the technique
// pickers' groups.  Pure: no DOM, so node tests it (tests/js/test_renderpanel.mjs).
//
// The panel shows the 3D render's options by step (Technique, Detail and fit,
// Connection, Triangles and finishing, View) and level (Simple, Standard,
// Advanced, Expert), both declared with the options in render_schema.py
// (PANEL_LAYOUT).  It opens beside the cell list or in a window of its own
// (renderdock.js).

import {
  RENDER_FIELDS, RENDER_LEVELS, RENDER_STEPS, RENDER_LAYOUT, RENDER_FAMILIES, RENDER_PRESETS,
  RENDER_MOST_ACCURATE, RENDER_REQUIRES, RENDER_SPEED_TIERS, RENDER_SPEED_KINDS,
} from './render-schema.js';
import {
  FIELD_BY_KEY, DEFAULT_RENDER, fieldState, normalizeRender, curvePixelFor, matchPreset, knobSummary,
} from './renderoptions.js';

export const LEVELS = RENDER_LEVELS;
export const STEPS = RENDER_STEPS;

/** Each step's options in order: the panel's slots for renderform.js. */
export const STEP_KEYS = Object.freeze(Object.fromEntries(
  Object.entries(RENDER_LAYOUT).map(([step, rows]) => [step, rows.map(([key]) => key)])));

/** The level that shows each option. */
export const LEVEL_OF = Object.freeze(Object.fromEntries(
  Object.values(RENDER_LAYOUT).flat().map(([key, level]) => [key, level])));

// -- the level -----------------------------------------------------------------
export const LEVEL_KEY = 'sbfsem:render-level';
/** A first visit starts at Simple: every cell renders without a setting touched. */
export const DEFAULT_LEVEL = 0;

/** `n` as a level: a whole number from Simple to Expert (Simple for anything else). */
export function clampLevel(n) {
  const v = Math.round(Number(n));
  if (n === null || n === '' || !Number.isFinite(v)) return DEFAULT_LEVEL;
  return Math.min(LEVELS.length - 1, Math.max(0, v));
}

/** The level kept in `storage` (localStorage), or the default. */
export function loadLevel(storage) {
  try {
    const raw = storage?.getItem(LEVEL_KEY);
    return raw === null || raw === undefined ? DEFAULT_LEVEL : clampLevel(raw);
  } catch {
    return DEFAULT_LEVEL;
  }
}

/** Keep `level` in `storage`; false when the browser will not keep it. */
export function storeLevel(storage, level) {
  try {
    storage.setItem(LEVEL_KEY, String(clampLevel(level)));
    return true;
  } catch {
    return false;
  }
}

// -- what shows ----------------------------------------------------------------
/** The level from which an option the build ignores shows, grayed: Advanced. */
export const GRAYED_FROM = 2;

/** Two option values as the same setting: numbers to a part in a billion, blank and none alike. */
export function sameValue(a, b) {
  const blank = (v) => v === undefined || v === null || v === '';
  if (blank(a) || blank(b)) return blank(a) && blank(b);
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  }
  return String(a) === String(b);
}

/**
 * What the panel shows at `level` for `options`: per option `{ shown, raised,
 * level }`, per step whether it shows anything, and how many more options each
 * higher level would add (`more`, { level: count }).
 *
 * An option shows when the options do not hide it (the schema's `show`) and its
 * level is at most `level`.  One set away from `defaults` (the technique's own,
 * `techniqueDefaults`) while the build reads it is `raised`: it shows at any
 * level, so a setting a level hides is never out of sight.  One the build
 * ignores (the schema's `inert`: grayed, with the reason in its help) shows only
 * from Advanced up, so Simple and Standard list what the technique reads.
 *
 * `offered` (optional) is the options a panel builds: the others are left out of
 * every answer, `more` included.  Render compare's panel offers all but Clip IPL.
 */
export function levelPlan(options, level, defaults = DEFAULT_RENDER, ctx = {}, offered = null) {
  const o = normalizeRender(options);
  const d = normalizeRender(defaults);
  const state = fieldState(o, ctx);
  const fields = {};
  const steps = {};
  const more = {};
  for (const [step, rows] of Object.entries(RENDER_LAYOUT)) {
    steps[step] = false;
    for (const [key, at] of rows) {
      if (offered && !offered.has(key)) continue;
      // Method and Pathway: the technique picker sets them, and they never show (2.57.0).
      if (FIELD_BY_KEY[key].carried) {
        fields[key] = { shown: false, raised: false, level: at };
        continue;
      }
      const s = state[key];
      const raised = !s.hidden && at > level && !s.inert && !sameValue(o[key], d[key]);
      const shown = !s.hidden && (at <= level || raised) && (!s.inert || level >= GRAYED_FROM);
      fields[key] = { shown, raised, level: at };
      if (shown) steps[step] = true;
      // What a higher level would add: options the build reads there, not already shown.
      if (!shown && !s.hidden && !s.inert) more[at] = (more[at] || 0) + 1;
    }
  }
  return { fields, steps, more };
}

/** "3 more at Standard, 9 at Advanced": what the levels above would add, or ''. */
export function moreText(more, level) {
  const parts = Object.keys(more).map(Number).filter((l) => l > level).sort((a, b) => a - b)
    .map((l, i) => `${more[l]}${i === 0 ? ' more' : ''} at ${LEVELS[l]}`);
  return parts.join(', ');
}

// -- what the panel says -------------------------------------------------------
/**
 * The panel's title: whose settings it shows.  `focused` is `{ id, volume }`
 * (the volume's name as shown: an ID travels with its volume, CLAUDE.md rule
 * 11), or null when no cell is in focus and the settings seed the next load.
 */
export function panelTitle(focused) {
  if (!focused) return 'Render · next load';
  return `Render · c${focused.id}${focused.volume ? ` · ${focused.volume}` : ''}`;
}

// The methods that draw a traced outline as an outline: those Smooth outlines
// applies under (the schema's own rule for it), Closed curve, Hybrid and
// Screened Poisson.  Every other method reads an outline as a disc.
const OUTLINE_METHODS = new Set(FIELD_BY_KEY.curve_avg_paths.show.method);

const count = (n, one) => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`;

/**
 * What a cell was annotated with, and what the technique makes of it:
 * `{ text, warn }`.  `warn` is said when the cell has traced outlines and the
 * technique draws them as discs (the render audit, 2026-12-11: Voxel remesh
 * reads every outline as a disc of its stored radius).  `tracedFrom` names the
 * source whose segmentation a cell's outlines were traced from (`'webKnossos'`),
 * when they were (2.99.0): it has no discs, only those outlines.
 */
export function annotationNote(summary, options, techniqueName = '', { tracedFrom = '' } = {}) {
  const discs = Number(summary?.n_disc_annotations) || 0;
  const curves = Number(summary?.n_curve_annotations) || 0;
  if (!discs && !curves) return { text: '', warn: '' };
  const parts = [];
  if (discs) parts.push(count(discs, 'disc'));
  if (curves) {
    parts.push(tracedFrom
      ? `${count(curves, 'outline')} traced from ${tracedFrom}'s segmentation`
      : count(curves, 'traced outline'));
  }
  const method = normalizeRender(options).method;
  const warn = curves && !OUTLINE_METHODS.has(method)
    ? `${techniqueName || 'This technique'} draws each traced outline as a disc of its stored `
      + 'radius. Closed curve, Hybrid and Screened Poisson draw them as outlines.'
    : '';
  return { text: parts.join(' and '), warn };
}

/** The app's techniques that draw a traced outline as a disc of its stored radius. */
const DISC_TECHNIQUES = ['voxel2', 'original', 'tube'];

/**
 * How a cell's traced outlines are drawn under `options`, and the technique the
 * Annotations step's choice turns to for the other way (the render audit's §1e,
 * 2.151.0): null for a cell with none; else `{ drawn, other }`, `drawn` 'outlines' or
 * 'discs'.  As outlines: the technique a load seeds for the cell (app.js
 * renderForAnnotations): Hybrid where it has discs too, Closed curve where it has only
 * outlines.  As discs: the technique `start` (the startup default) names when it is one
 * that reads them so, else Voxel remesh, the app's own default.  No default changes:
 * the choice sets the panel as picking that technique does, and Apply builds it.
 */
export function outlineChoice(summary, options, start = null) {
  const curves = Number(summary?.n_curve_annotations) || 0;
  if (!curves) return null;
  const discs = Number(summary?.n_disc_annotations) || 0;
  const drawn = OUTLINE_METHODS.has(normalizeRender(options).method) ? 'outlines' : 'discs';
  if (drawn === 'discs') return { drawn, other: discs ? 'hybrid' : 'closedcurve' };
  const named = start ? matchPreset(normalizeRender(start))?.id : null;
  return { drawn, other: DISC_TECHNIQUES.includes(named) ? named : 'voxel2' };
}

// -- a render of the cell's own ---------------------------------------------------
/**
 * Whether `render` is a cell's own: something other than `base`, what loading
 * the cell starts it with (its attached render, else the startup default seeded
 * for its annotations).  `changes` names what differs, in the panel's words; an
 * option the build ignores under either render counts as its default, as Apply
 * counts it (effectiveSignature).
 */
export function customRender(render, base) {
  const read = (options) => {
    const full = normalizeRender(options);
    const state = fieldState(full);
    return (key) => (state[key].hidden || state[key].inert ? DEFAULT_RENDER[key] : full[key]);
  };
  const a = read(render);
  const b = read(base);
  const changes = [];
  for (const f of RENDER_FIELDS) {
    if (!f.ui || sameValue(a(f.key), b(f.key))) continue;
    const name = f.key === 'method' || f.key === 'pathway' ? 'Technique' : f.label;
    if (!changes.includes(name)) changes.push(name);
  }
  return { custom: changes.length > 0, changes };
}

/** What a cell's mark says on hover. */
export function customText({ changes }, remembered) {
  const what = changes.length ? `: ${changes.join(', ')}` : '';
  const kept = remembered
    ? ' Remembered for this cell: it loads with these settings.'
    : ' For this session: Remember keeps it for the next time the cell is loaded.';
  return `Its own render${what}.${kept}`;
}

// -- renders remembered for cells ---------------------------------------------------
// Kept on the server under the person's sign-in since 2.125.0, this browser's store its copy
// (personalsync.js, `mergeRemembered`).
export const REMEMBER_KEY = 'sbfsem:cell-renders';

/** A cell's key in the store: its volume and its ID together (CLAUDE.md rule 11). */
export const cellKey = (source, id) => `${source}:${id}`;

// What a remembered render keeps: the panel's options (geometry and view), not the
// cell's own display (its depth coloring is its panel's).
const KEPT = RENDER_FIELDS.filter((f) => f.ui || f.key === 'keep_above').map((f) => f.key);

function readStore(storage) {
  try {
    const all = JSON.parse(storage?.getItem(REMEMBER_KEY) ?? '{}');
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
}

function writeStore(storage, all) {
  try {
    storage.setItem(REMEMBER_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

/**
 * The render remembered for a cell, completed and clamped, or null.  `raw`: as it
 * was kept, so a load can say what it named that the app no longer offers.
 */
export function rememberedFor(storage, source, id, { raw = false } = {}) {
  const kept = readStore(storage)[cellKey(source, id)];
  if (!kept || typeof kept !== 'object') return null;
  return raw ? kept : normalizeRender(kept);
}

/** What a kept render holds of `options`: the panel's options, completed and clamped. */
export function keptOptions(options) {
  const full = normalizeRender(options);
  return Object.fromEntries(KEPT.filter((k) => full[k] !== undefined).map((k) => [k, full[k]]));
}

/** Remember `options` for a cell; false when the browser will not keep it. */
export function remember(storage, source, id, options) {
  const all = readStore(storage);
  all[cellKey(source, id)] = keptOptions(options);
  return writeStore(storage, all);
}

/**
 * Two copies of the remembered renders as one (2.125.0): the server's, and a browser's kept
 * before the server kept them, or that the server did not take.  Every cell of both; a cell
 * both have keeps the server's.  What is not a render reads as none.
 */
export function mergeRemembered(server, local) {
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const out = {};
  for (const [key, kept] of [...Object.entries(obj(local)), ...Object.entries(obj(server))]) {
    if (kept && typeof kept === 'object' && !Array.isArray(kept)) out[key] = kept;
  }
  // The server's first, in its order, then the browser's others.
  return Object.fromEntries([...Object.keys(obj(server)), ...Object.keys(obj(local))]
    .filter((key, i, all) => all.indexOf(key) === i && key in out).map((key) => [key, out[key]]));
}

/** Forget a cell's remembered render; true when there was one and it is gone. */
export function forget(storage, source, id) {
  const all = readStore(storage);
  const key = cellKey(source, id);
  if (!(key in all)) return false;
  delete all[key];
  return writeStore(storage, all);
}

// -- the technique pickers ---------------------------------------------------------
/** The presets by family, in the families' order: `[[label, [preset, ...]], ...]`. */
export function techniqueGroups() {
  return RENDER_FAMILIES
    .map(([id, label]) => [label, RENDER_PRESETS.filter((p) => p.family === id)])
    .filter(([, presets]) => presets.length);
}

// -- the most accurate render (2.68.0) -------------------------------------------
/** The level whose foot holds the Most accurate button: Expert. */
export const MOST_ACCURATE_LEVEL = RENDER_LEVELS.indexOf('Expert');

/** The options of the view (Clip IPL ...): they change what is drawn, not the surface. */
const VIEW_KEYS = RENDER_FIELDS.filter((f) => f.scope === 'view').map((f) => f.key);

/**
 * The panel's options set to the most accurate render the app builds: the app's
 * defaults, the view's options as `current` has them, and RENDER_MOST_ACCURATE
 * (render_schema.py MOST_ACCURATE) over them, so every option is set and none
 * the user saved for Screened Poisson leaks in.  render_schema.most_accurate
 * does the same on the server's side.
 */
export function mostAccurateRender(current = {}) {
  return overAppDefaults(RENDER_MOST_ACCURATE, current);
}

/** The app's defaults, the view's options as `current` has them, and `set` over them. */
function overAppDefaults(set, current) {
  const view = Object.fromEntries(VIEW_KEYS
    .filter((k) => current && current[k] !== undefined).map((k) => [k, current[k]]));
  return normalizeRender({ ...DEFAULT_RENDER, ...view, ...set });
}

/** Whether `options` set every option of `set` as `set` sets it (the rest may differ). */
function setsAll(set, options) {
  const o = normalizeRender(options);
  const want = overAppDefaults(set, options);
  return Object.keys(set).every((k) => sameValue(o[k], want[k]));
}

/**
 * Whether `options` already build the most accurate render: every option it
 * sets is as it sets it (the ones Screened Poisson does not read may differ).
 */
export function isMostAccurate(options) {
  return setsAll(RENDER_MOST_ACCURATE, options);
}

/**
 * The button as it should be: shown at Expert only, disabled where the server
 * has no MeshLab (Screened Poisson's solver is MeshLab's), and its help.
 */
export function mostAccurateButton(level, ctx = {}, options = null) {
  const off = !!ctx.meshlabOff;
  const done = !off && options !== null && isMostAccurate(options);
  const help = off
    ? `Most accurate builds with Screened Poisson: ${RENDER_REQUIRES.meshlab}`
    : 'Sets every render option for the surface closest to the annotations, whatever it '
      + 'costs: Screened Poisson, Fit α 32, the automatic Detail with no Face cap, Bridge '
      + 'skips 1 µm and Follow links 5 µm, and nothing that moves an annotation or smooths '
      + 'the surface (Smooth discs, Smooth outlines, Smooth surface, Curve links and Tube '
      + 'depth 0, Finish none). Clip IPL is left as it is. Apply builds it. On RC1 c9025 '
      + '(2,634 traced outlines) it lies 0.018 µm from the outlines on average, in one '
      + 'piece, with no outline more than 0.25 µm off, where Closed curve at 0.035 µm lies '
      + '0.041 µm off and leaves 285 outlines more than 0.25 µm off; it took 30 s here, and '
      + 'draws up to about 4 million triangles.'
      + (done ? ' The panel is set to it now.' : '');
  return {
    hidden: level !== MOST_ACCURATE_LEVEL, disabled: off, done, help,
    label: done ? 'Most accurate ✓' : 'Most accurate',
  };
}

// -- the render speeds (2.79.0; by kind of cell, 2.97.0) ----------------------------
/** The speeds the More menus list, fastest first (render_schema.py SPEED_TIERS). */
export const SPEED_TIERS = RENDER_SPEED_TIERS;
/** What a cell was annotated with, which picks its row of the speeds (render_schema.py SPEED_KINDS). */
export const SPEED_KINDS = RENDER_SPEED_KINDS;

// Each kind's speeds as the server has them (/api/render-speeds' `table`: what a site admin
// set, else the tiers' own); null until it answers, and then every kind takes the tiers' own.
let speedTable = null;

/** Take the server's table of speeds (`{ kind: { tier: set } }`), or null for the tiers' own. */
export function setSpeedTable(table) {
  speedTable = table && typeof table === 'object' ? table : null;
}

/** The kind of cell a summary is: discs only, both, or traced outlines only (render_schema.speed_kind). */
export function speedKindOf(summary) {
  const curves = Number(summary?.n_curve_annotations) || 0;
  const discs = Number(summary?.n_disc_annotations) || 0;
  if (curves <= 0) return 'discs';
  return discs <= 0 ? 'traced' : 'mixed';
}

/** A kind's label ("Discs and outlines"), or '' for none. */
export function speedKindLabel(kind) {
  return SPEED_KINDS.find((k) => k.id === kind)?.label ?? '';
}

/** The one kind every summary is, or null when they differ (or there are none). */
export function commonSpeedKind(summaries) {
  const kinds = new Set((summaries || []).map(speedKindOf));
  return kinds.size === 1 ? [...kinds][0] : null;
}

/** What one speed sets for a kind of cell: the table's, else the tier's own. */
export function speedSet(id, kind = null) {
  const tier = RENDER_SPEED_TIERS.find((t) => t.id === id);
  if (!tier) throw new Error(`no render speed named ${id}`);
  const chosen = kind ? speedTable?.[kind]?.[id] : null;
  return chosen && typeof chosen === 'object' ? chosen : tier.set;
}

/**
 * The panel's options set to one of the render speeds: the app's defaults, the
 * view's options as `current` has them, and the speed's own for `kind` of cell
 * over them, as mostAccurateRender (render_schema.speed_tier on the server's side).
 */
export function speedTierRender(id, current = {}, kind = null) {
  return overAppDefaults(speedSet(id, kind), current);
}

/** The speed `options` already build for `kind` of cell (every option it sets is as it sets it), or null. */
export function speedTierOf(options, kind = null) {
  if (!options) return null;
  return RENDER_SPEED_TIERS.find((t) => setsAll(speedSet(t.id, kind), options))?.id ?? null;
}

/**
 * The speed and kind `options` are set to: `kind`'s first, then any other kind's, so a
 * panel set to Fast for one cell's kind is still read as Fast when Apply reaches cells
 * of another kind, each of which then takes its own kind's Fast.  Null for none.
 */
export function speedTierMatch(options, kind = null) {
  if (!options) return null;
  const kinds = [kind, ...SPEED_KINDS.map((k) => k.id).filter((k) => k !== kind)];
  for (const k of kinds) {
    const id = speedTierOf(options, k);
    if (id) return { id, kind: k };
  }
  return null;
}

/**
 * The options Apply builds one cell with: the panel's, and when they set a render speed (for
 * any kind), that speed's own options for the cell's kind in place of the panel's kind's.
 * Every option neither speed sets stays as the panel has it: built from the app's defaults
 * and the speed alone (2.97.0 to 2.105.0), a change to any other option was dropped, and
 * Apply said the cells already used those settings.  What the panel's speed sets and the
 * cell's does not goes back to the app's default.
 */
export function speedTierForCell(options, summary, focusKind = null) {
  const match = speedTierMatch(options, focusKind);
  if (!match) return options;
  const from = speedSet(match.id, match.kind);
  const to = speedSet(match.id, speedKindOf(summary));
  const kept = { ...options };
  for (const key of Object.keys(from)) {
    if (key in to) continue;
    if (key in DEFAULT_RENDER) kept[key] = DEFAULT_RENDER[key];
    else delete kept[key];
  }
  return normalizeRender({ ...kept, ...to });
}

/**
 * The outline raster a render speed builds a cell at when it is not the speed's
 * own: under one that keeps the coarser seed (Fast), the raster the app seeds the
 * cell with when that is coarser (1 µm for a blood vessel, curvePixelFor), so the
 * speed stays quick there.  Null for any other options or cell.
 */
export function speedTierPixel(options, summary) {
  const tier = RENDER_SPEED_TIERS.find((t) => t.id === speedTierOf(options, speedKindOf(summary)));
  if (!tier?.coarserSeed) return null;
  const seed = curvePixelFor(summary);
  return seed > Number(options.pixel_size_um) ? seed : null;
}

/**
 * The More menu's speed entries as they should be, for `kind` of cell: the one the
 * panel is set to ticked, and one whose technique the server lacks (Screened Poisson
 * without MeshLab) disabled, its help saying why.
 */
export function speedTierEntries(ctx = {}, options = null, kind = null) {
  const current = speedTierOf(options, kind);
  return RENDER_SPEED_TIERS.map((t) => {
    const set = speedSet(t.id, kind);
    const requires = set.method === 'poisson' || (set.meshlab && set.meshlab !== 'none') ? 'meshlab' : t.requires;
    const off = !!(requires && ctx[`${requires}Off`]);
    const done = !off && t.id === current;
    const own = kind && set !== t.set;
    const help = off
      ? `${t.label} builds with ${set.method === 'poisson' ? 'Screened Poisson' : 'MeshLab'}: `
        + RENDER_REQUIRES[requires]
      : (own ? speedHelp(t, set, kind) : t.help) + (done ? ' The panel is set to it now.' : '');
    return { id: t.id, label: done ? `${t.label} ✓` : t.label, help, disabled: off, done };
  });
}

/** A speed a site admin set for a kind of cell, in words for its hover help. */
function speedHelp(tier, set, kind) {
  // The technique's own knobs, as a failed build names them; not every option the set holds.
  const knobs = knobSummary({ ...DEFAULT_RENDER, ...set });
  return `${tier.label} for ${speedKindLabel(kind).toLowerCase()}, as a site admin set it (Settings → `
    + `Render speeds): ${techniqueWords(set)}${knobs.length ? `, ${knobs.join(', ')}` : ''}, and the app's `
    + 'defaults for the rest. Clip IPL is left as it is. Apply builds it.';
}

/** The technique a set of options builds, by its picker's name. */
export function techniqueWords(set) {
  const o = normalizeRender({ ...DEFAULT_RENDER, ...set });
  return matchPreset(o)?.label ?? `${o.method} / ${o.pathway}`;
}

// -- Apply changes to… (2.192.0) ----------------------------------------------------------
// The render panel's foot: which cells take its settings and build, in the user's words and
// order (this cell, all cells, selected cells, visible cells).  "Selected" is the cell list's
// sel box (the cells once called enabled); "visible" its eye; "this cell" the one open.

/** Each choice's button id. */
export const APPLY_BUTTONS = Object.freeze({
  this: 'apply-this', all: 'apply-all', selected: 'apply-selected', visible: 'apply-visible',
});

const APPLY_WORDS = { this: 'this cell', all: 'all cells', selected: 'selected cells', visible: 'visible cells' };

/**
 * A choice's button for the cells it would build (`records`, each with an `id`): its text
 * (the count after a group's name once it is more than one), greyed out with none, a title,
 * and `now`, the same said under the button's hover help (helphover.js `helpNow`).
 * `does(cells)` words the title for what is applied (since 2.198.0 Materials gives a finish).
 */
export function applyButton(kind, records, does = (cells) => `Build ${cells} under these settings`) {
  const n = records.length;
  const words = APPLY_WORDS[kind];
  if (kind === 'this') {
    return n ? { text: words, disabled: false, title: does(`c${records[0].id}`), now: `Now: c${records[0].id}.` }
      : { text: words, disabled: true, title: 'No cell is open in the panel', now: 'No cell is open in the panel.' };
  }
  const text = n > 1 ? `${words} (${n})` : words;
  if (!n) {
    const none = { all: 'No cell is loaded', selected: 'No cell is selected (its sel box ticked)',
      visible: 'No cell is shown' }[kind];
    return { text, disabled: true, title: none, now: `${none}.` };
  }
  const cells = n === 1 ? `c${records[0].id}` : `these ${n} cells`;
  return { text, disabled: false, title: does(cells), now: `Now: ${cells}.` };
}

