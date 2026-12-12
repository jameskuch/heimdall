// Render compare's settings, kept between visits (2.66.0).
//
// Everything a person sets in Render compare -- how many panes, every layer of
// every pane (its technique and every render option, color, opacity, show,
// surface, wire, error, annotations, registration; a Difference's two panes and
// scale), the layer each pane edits, its Position shift box, Worst spots list, By section strip, Display panel
// and Z range, Sync cameras, the focused pane, the pinned error scale, how the error is drawn (the Display
// panel's settings, 2.81.0) and the Position shift strip's settings -- is kept in this browser under the signed-in user's name
// (`readSettings`, `writeSettings`: one entry per user in SETTINGS_KEY), and put
// back the next time the page opens.  The Settings tab lists and resets it.  What a layer
// BUILT is never kept: a restored layer is unbuilt until Compare.  Nor are the
// camera, the pivot, a maximized pane or the compared cell: those are a view of
// one cell, not settings.
//
// Pure: no page, so tests/js/test_comparesettings.mjs runs it under node.  A
// saved copy can hold anything (another version's keys, a hand edit, a knob out
// of range: the 2026-08-31 "cells stopped rendering" was one restored from
// localStorage), so `restoredSettings` builds every value again from what it
// accepts and drops the rest; the options go through `paneOptions`, the clamp
// every layer's options go through, which also reads a retired technique as
// Voxel remesh (renderoptions.js `keptTechnique`).

import { DEFAULT_RENDER, pick } from './renderoptions.js';
import { paneOptions, VIEW_FIELDS } from './compareoptions.js';
import { normalizeRegistration } from './registrations.js';
import { normalizeShiftDisplay } from './shifts.js';
import { AGREE_OPACITY, HIDDEN_OPACITY, SOLID_AT } from './errorpaint.js';
import {
  MAX_LAYERS, MAX_PANES, MIN_PANES, clampOpacity, newLayerStyle, normalizeHex, normalizeZRange,
} from './comparelayers.js';

/** The shape of what is kept; a copy of another version is not read. */
export const SETTINGS_VERSION = 1;
/** Where they are kept in localStorage: `{ [user]: settings }`, the most recently kept last. */
export const SETTINGS_KEY = 'sbfsem:compare-settings';
/** The users one browser keeps settings for: the ones kept longest ago go first. */
export const MAX_USERS = 20;

/** The name a user's settings are kept under ('' when nobody is signed in: a local server). */
const userName = (user) => (typeof user === 'string' ? user : '');

/** Every user's kept settings in `store` (localStorage), as an object; {} when none or unreadable. */
function readAll(store) {
  try {
    const all = JSON.parse(store?.getItem(SETTINGS_KEY) || 'null');
    return all !== null && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
}

/** The settings kept for `user` in `store`, as kept (made safe by `restoredSettings`), or null. */
export function readSettings(store, user) {
  return readAll(store)[userName(user)] ?? null;
}

/** Keep `settings` for `user` in `store`; false when the browser refused (full, private window). */
export function writeSettings(store, user, settings) {
  const all = readAll(store);
  const name = userName(user);
  delete all[name];
  all[name] = settings;
  const names = Object.keys(all);
  for (const old of names.slice(0, Math.max(0, names.length - MAX_USERS))) delete all[old];
  try {
    store.setItem(SETTINGS_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

/** The option keys a layer carries: every render option, and the view fields (pinned again on the way in). */
const OPTION_KEYS = [...new Set([...Object.keys(DEFAULT_RENDER), ...Object.keys(VIEW_FIELDS)])];

/** A layer's settings as kept: what the person set, nothing it built. */
export function keptLayer(config) {
  return {
    tech: config.tech,
    options: { ...config.options },
    seededPixel: config.seededPixel ?? null,
    pixelChosen: !!config.pixelChosen,
    color: config.color,
    opacity: config.opacity,
    visible: !!config.visible,
    surface: !!config.surface,
    wire: !!config.wire,
    error: !!config.error,
    annotations: !!config.annotations,
    a: config.a,
    b: config.b,
    scale: config.scale ?? null,
    registration: normalizeRegistration(config.registration),
  };
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const bool = (value, otherwise) => (typeof value === 'boolean' ? value : otherwise);
const positive = (value) => {
  const v = typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(v) && v > 0 ? v : null;
};
const index = (value, below) => (Number.isInteger(value) && value >= 0 && value < below ? value : null);

/**
 * How Render compare draws the error (2.81.0, the legend's Display panel), one setting for every
 * error layer: `colors` by side (blue too small, red too big) or by size (gray, amber, red,
 * the side dropped); `agree`, the opacity of what agrees; `solidAt`, the share of the way to
 * the scale where the color is solid; `ghost`, the opacity of what Hide within hides;
 * `tolerance`, 'auto' (half the gap between annotated sections, the server's) or 'off' (the
 * color starts at 0); `rims`, the annotations' rim points drawn, `rimSize` pixels across.
 * The Difference map follows `agree` and `solidAt`.  The defaults are the look of 2.72.0.
 */
export const ERROR_DISPLAY = Object.freeze({
  colors: 'side', agree: AGREE_OPACITY, solidAt: SOLID_AT, ghost: HIDDEN_OPACITY,
  tolerance: 'auto', rims: true, rimSize: 3,
});

/** Each Display setting's range and the step it is kept to: [low, high, step]. */
export const ERROR_DISPLAY_RANGES = Object.freeze({
  agree: [0, 1, 0.005], solidAt: [0.05, 1, 0.01], ghost: [0, 0.5, 0.005], rimSize: [1, 10, 1],
});

/** A Display setting brought into its range and onto its step; `otherwise` for one that is not a number. */
export function displayNumber(key, value, otherwise = ERROR_DISPLAY[key]) {
  const [low, high, step] = ERROR_DISPLAY_RANGES[key];
  const v = typeof value === 'number' ? value : Number.NaN;
  if (!Number.isFinite(v)) return otherwise;
  const on = Math.round(Math.min(high, Math.max(low, v)) / step) * step;
  return Number(on.toFixed(3));
}

/** Kept Display settings made safe: every key from what it accepts, the default for the rest. */
export function normalizeErrorDisplay(raw) {
  const r = isObject(raw) ? raw : {};
  return {
    colors: r.colors === 'size' ? 'size' : 'side',
    agree: displayNumber('agree', r.agree),
    solidAt: displayNumber('solidAt', r.solidAt),
    ghost: displayNumber('ghost', r.ghost),
    tolerance: r.tolerance === 'off' ? 'off' : 'auto',
    rims: bool(r.rims, true),
    rimSize: displayNumber('rimSize', r.rimSize),
  };
}

/**
 * A kept layer made safe, as a layer config (`slot`: its place in the pane, for the
 * color and opacity a layer there starts with), or null for one that is not a layer.
 * `tech` is only 'diff' or a placeholder here: the view derives a technique layer's
 * name from its options (`_deriveTech`), as after every edit.
 */
export function restoredLayer(raw, slot = 0) {
  if (!isObject(raw)) return null;
  const diff = raw.tech === 'diff';
  const options = isObject(raw.options) ? pick(raw.options, OPTION_KEYS) : {};
  for (const key of Object.keys(options)) if (options[key] === undefined) delete options[key];
  const seeded = positive(raw.seededPixel);
  const start = newLayerStyle(slot);
  return {
    tech: diff ? 'diff' : 'custom',
    options: paneOptions(options),
    seededPixel: diff ? null : seeded,
    pixelChosen: !diff && bool(raw.pixelChosen, false),
    color: normalizeHex(raw.color) ?? start.color,
    opacity: raw.opacity === undefined ? start.opacity : clampOpacity(raw.opacity),
    visible: bool(raw.visible, true),
    surface: bool(raw.surface, true),
    wire: bool(raw.wire, false),
    error: !diff && bool(raw.error, false),
    annotations: !diff && bool(raw.annotations, false),
    a: index(raw.a, MAX_PANES) ?? 0,
    b: index(raw.b, MAX_PANES) ?? 1,
    scale: positive(raw.scale),
    registration: diff ? null : normalizeRegistration(raw.registration),
  };
}

/**
 * Kept settings made safe, or null when there are none to put back (nothing kept,
 * another version, no pane that holds a layer):
 * `{ panes: [{ layers, editing, shift, spots, bySection, displayOpen, zRange }], sync, focus, errorScale,
 * errorThreshold, errorDisplay, shift }`,
 * where `shift` is `{ display }` when the Position shift strip's settings were the
 * person's own, else null (the strip then starts from the compared cell's).  A
 * Difference is a pane's only layer, so a pane whose first layer is one keeps no
 * other, and one found after a technique layer is dropped.
 */
export function restoredSettings(raw) {
  if (!isObject(raw) || raw.v !== SETTINGS_VERSION || !Array.isArray(raw.panes)) return null;
  const panes = [];
  for (const rawPane of raw.panes.slice(0, MAX_PANES)) {
    if (!isObject(rawPane) || !Array.isArray(rawPane.layers)) continue;
    const layers = [];
    for (const rawLayer of rawPane.layers) {
      if (layers.length >= MAX_LAYERS) break;
      const layer = restoredLayer(rawLayer, layers.length);
      if (!layer) continue;
      if (layer.tech === 'diff' && layers.length) continue;
      layers.push(layer);
      if (layer.tech === 'diff') break;
    }
    if (!layers.length) continue;
    const zRange = isObject(rawPane.zRange) ? normalizeZRange(rawPane.zRange.min, rawPane.zRange.max) : null;
    panes.push({
      layers,
      editing: index(rawPane.editing, layers.length) ?? 0,
      shift: bool(rawPane.shift, false),
      spots: bool(rawPane.spots, false),
      bySection: bool(rawPane.bySection, false),
      displayOpen: bool(rawPane.displayOpen, false),
      zRange,
    });
  }
  if (panes.length < MIN_PANES) return null;
  const shift = isObject(raw.shift) && isObject(raw.shift.display)
    ? { display: normalizeShiftDisplay({ ...raw.shift.display, showShift: true }) } : null;
  return {
    panes,
    sync: bool(raw.sync, true),
    focus: index(raw.focus, panes.length) ?? 0,
    errorScale: positive(raw.errorScale),
    errorThreshold: positive(raw.errorThreshold) ?? 0,
    errorDisplay: normalizeErrorDisplay(raw.errorDisplay),
    shift,
  };
}
