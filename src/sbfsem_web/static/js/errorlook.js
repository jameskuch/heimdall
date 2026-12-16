// How an error map is drawn (2.81.0 in Render compare, 2.82.0 also in the 3D render): one look
// for every error map on the page, set in the Display panel of any of their legends.
//
// The look is `ERROR_DISPLAY`'s keys: the colors (by side or by size, and the three colors they run
// between), three opacities (where the surface agrees, where the color turns solid, what Hide within
// hides), the tolerance band, how the surface is drawn (its opacity, filled or as its wireframe or
// both, lit or flat; 2.82.0), and how the annotations' rims are drawn: shown or not, as dots or as a line around each annotation,
// their size or width, an outline stroke and its color, colored by the error or one color.  It
// is kept in this browser (`LOOK_KEY`), shared by Render compare and the 3D render, and a change
// in one reaches the other at once (`LookStore.subscribe`).  Render compare also keeps a copy in
// its own settings, which a browser that has no look of its own yet takes (`adopt`).
//
// Pure but `displayPanel`, which builds the panel with the page's `document` (a fake one under
// node: tests/js/test_errorlook.mjs).

import {
  AGREE_OPACITY, DIVERGING_NEGATIVE, DIVERGING_POSITIVE, ERROR_STOPS, HIDDEN_OPACITY, SIGNED_STOPS, SOLID_AT,
  signedErrorPaint, signedFaintGradient, sizeErrorPaint, sizeFaintGradient,
} from './errorpaint.js';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const bool = (value, otherwise) => (typeof value === 'boolean' ? value : otherwise);
const HEX = /^#[0-9a-f]{6}$/i;

/**
 * The look an error map starts with, the one before the Display panel (2.72.0): by side, faint
 * where it agrees, solid half way to the scale, Hide within a ghost, the section gap as the
 * tolerance, the rims as 3 px dots colored by their error.
 */
export const ERROR_DISPLAY = Object.freeze({
  colors: 'side', agree: AGREE_OPACITY, solidAt: SOLID_AT, ghost: HIDDEN_OPACITY,
  tolerance: 'auto', rims: true, rimSize: 3,
  rimStyle: 'dots', rimStroke: 0, rimStrokeColor: '#000000', rimPaint: 'error', rimColor: '#ffffff',
  // 2.82.0: the three colors, as the legend bar draws them (the paint's stops, 0..255), the
  // surface's opacity, and how it is drawn.
  smallColor: '#3b73eb', agreeColor: '#d9dee6', bigColor: '#db3838',
  opacity: 1, fill: 'solid', lighting: 'lit',
  // The error along the skeleton, a set width on screen (errorribbon.js), and the cell's rings and
  // annotation wireframe put away while it shows its map.  The 3D render's maps only; off to start.
  ribbon: false, ribbonWidth: 5, ribbonStat: 'mean', quiet: false,
  // The rims' error as lines, this many times its length (errorwhiskers.js).  Off to start.
  whiskers: false, whiskerGain: 5,
  // The error in µm or as a share of the local radius, and how the surface between annotated
  // sections is drawn: as error, in a color of its own, or as agreeing (errorvalues.js).  In its
  // own color to start (2.134.0, the user's choice of 2026-12-16): on Inferior Monkey c1178 it is
  // 89 % of what reads too big, and red there says how far the next annotation is.
  measure: 'um', spans: 'mark', spanColor: '#3fae7a',
});

/**
 * The overview look: what the Display panel's Overview button sets, for a map read at a whole-cell
 * zoom.  The ribbon on, the cell's rings and annotation wireframe and the rims put away, the
 * agreeing surface a neutral gray solid enough to be the cell's body, and orange against cyan,
 * which no annotation color sits between.
 */
export const OVERVIEW_LOOK = Object.freeze({
  ribbon: true, ribbonWidth: 5, quiet: true, rims: false,
  smallColor: '#19c3e6', agreeColor: '#59606b', bigColor: '#ff8a1f', agree: 0.5,
});

/** Each number's range and the step it is kept to: [low, high, step]. */
export const ERROR_DISPLAY_RANGES = Object.freeze({
  agree: [0, 1, 0.005], solidAt: [0.05, 1, 0.01], ghost: [0, 0.5, 0.005], rimSize: [1, 10, 1],
  rimStroke: [0, 4, 0.5], opacity: [0.05, 1, 0.05], ribbonWidth: [2, 12, 1],
  whiskerGain: [1, 20, 1],
});

/** Surface: drawn filled, as its wireframe in the error's colors, or both. */
export const FILLS = Object.freeze(['solid', 'wire', 'both']);

/** The keys a Difference map follows: it has no rims, no tolerance and no Hide within. */
export const DIFF_KEYS = Object.freeze(['agree', 'solidAt', 'smallColor', 'agreeColor', 'bigColor', 'opacity', 'fill', 'lighting']);

/** A Display number brought into its range and onto its step; `otherwise` for one that is not a number. */
export function displayNumber(key, value, otherwise = ERROR_DISPLAY[key]) {
  const [low, high, step] = ERROR_DISPLAY_RANGES[key];
  const v = typeof value === 'number' ? value : Number.NaN;
  if (!Number.isFinite(v)) return otherwise;
  const on = Math.round(Math.min(high, Math.max(low, v)) / step) * step;
  return Number(on.toFixed(3));
}

const hex = (value, otherwise) => (typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : otherwise);

/** A kept look made safe: every key from what it accepts, the default for the rest. Frozen. */
export function normalizeErrorDisplay(raw) {
  const r = isObject(raw) ? raw : {};
  return Object.freeze({
    colors: r.colors === 'size' ? 'size' : 'side',
    agree: displayNumber('agree', r.agree),
    solidAt: displayNumber('solidAt', r.solidAt),
    ghost: displayNumber('ghost', r.ghost),
    tolerance: r.tolerance === 'off' ? 'off' : 'auto',
    rims: bool(r.rims, true),
    rimSize: displayNumber('rimSize', r.rimSize),
    rimStyle: r.rimStyle === 'line' ? 'line' : 'dots',
    rimStroke: displayNumber('rimStroke', r.rimStroke),
    rimStrokeColor: hex(r.rimStrokeColor, ERROR_DISPLAY.rimStrokeColor),
    rimPaint: r.rimPaint === 'fixed' ? 'fixed' : 'error',
    rimColor: hex(r.rimColor, ERROR_DISPLAY.rimColor),
    smallColor: hex(r.smallColor, ERROR_DISPLAY.smallColor),
    agreeColor: hex(r.agreeColor, ERROR_DISPLAY.agreeColor),
    bigColor: hex(r.bigColor, ERROR_DISPLAY.bigColor),
    opacity: displayNumber('opacity', r.opacity),
    fill: FILLS.includes(r.fill) ? r.fill : 'solid',
    lighting: r.lighting === 'flat' ? 'flat' : 'lit',
    ribbon: bool(r.ribbon, false),
    ribbonWidth: displayNumber('ribbonWidth', r.ribbonWidth),
    ribbonStat: r.ribbonStat === 'worst' ? 'worst' : 'mean',
    quiet: bool(r.quiet, false),
    whiskers: bool(r.whiskers, false),
    whiskerGain: displayNumber('whiskerGain', r.whiskerGain),
    measure: r.measure === 'radius' ? 'radius' : 'um',
    spans: r.spans === 'error' || r.spans === 'plain' ? r.spans : 'mark',
    spanColor: hex(r.spanColor, ERROR_DISPLAY.spanColor),
  });
}

/** Whether two looks are the same, key by key. */
export function sameLook(a, b) {
  return Object.keys(ERROR_DISPLAY).every((k) => a?.[k] === b?.[k]);
}

/** Whether a change from `was` to `next` changes what the rims are drawn as, not only their colors. */
export function rimsRedrawn(was, next) {
  return ['rims', 'rimSize', 'rimStyle', 'rimStroke', 'rimStrokeColor'].some((k) => was[k] !== next[k]);
}

/** Whether a change from `was` to `next` changes how the surface is drawn (filled or not, lit or not), not its colors. */
export function surfaceRedrawn(was, next) {
  return ['fill', 'lighting'].some((k) => was[k] !== next[k]);
}

/** Whether the surface is drawn filled under this look, and whether its wireframe is, given the layer's own two. */
export function surfaceParts(look, { surface = true, wire = false } = {}) {
  const fill = look?.fill ?? 'solid';
  return { surface: !!surface && fill !== 'wire', wire: !!wire || fill !== 'solid' };
}

/** The finish an error map's surface is drawn with: Unlit when the look is flat, else `own`. */
export function lookFinish(look, own = null) {
  return look?.lighting === 'flat' ? 'Unlit' : own;
}

/** Where the look is kept in the browser. */
export const LOOK_KEY = 'sbfsem:error-display';

/**
 * The page's one look, kept in `storage` (a Storage, or null: in memory only) under `key`.
 * `get` answers the same frozen object until the look changes, so a caller can tell a change by
 * identity; `subscribe(fn)` calls `fn(next, was)` after each change and returns the unsubscribe.
 */
export class LookStore {
  constructor(storage = null, key = LOOK_KEY) {
    this._storage = storage;
    this._key = key;
    this._subscribers = new Set();
    let raw = null;
    try { raw = storage?.getItem(key) ?? null; } catch { raw = null; }
    let parsed = null;
    try { parsed = raw ? JSON.parse(raw) : null; } catch { parsed = null; }
    // Whether this browser has a look of its own yet (a kept one, or one set since).
    this.owned = isObject(parsed);
    this._look = normalizeErrorDisplay(parsed);
  }

  get() { return this._look; }

  /** Change any keys of the look; false (and nothing told) when nothing changed. */
  set(patch) {
    const next = normalizeErrorDisplay({ ...this._look, ...(isObject(patch) ? patch : {}) });
    this.owned = true;
    if (sameLook(next, this._look)) return false;
    const was = this._look;
    this._look = next;
    try { this._storage?.setItem(this._key, JSON.stringify(next)); } catch { /* full or refused: kept in memory */ }
    for (const fn of [...this._subscribers]) fn(next, was);
    return true;
  }

  /** Take a look kept elsewhere (Render compare's settings) only while this browser has none of its own. */
  adopt(raw) {
    if (this.owned || !isObject(raw)) return false;
    return this.set(raw);
  }

  subscribe(fn) {
    this._subscribers.add(fn);
    return () => this._subscribers.delete(fn);
  }
}

let shared = null;
/** The page's look, kept in its localStorage (in memory where there is none). */
export function errorLook() {
  if (!shared) {
    let storage = null;
    try { storage = globalThis.localStorage ?? null; } catch { storage = null; }
    shared = new LookStore(storage);
  }
  return shared;
}

// -- the rims ------------------------------------------------------------------------------

/** A CSS hex color as the GPU's linear light: [r, g, b], each 0..1. */
export function hexToLinear(color) {
  const m = HEX.exec(String(color || '')) ? String(color) : '#ffffff';
  return [1, 3, 5].map((i) => {
    const c = parseInt(m.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
}

/**
 * A map's colors for `values` (signed µm): four numbers each, by side or by size as the look says,
 * with `opts` (`tolerance`, `threshold` and the look's opacities); written into `out` when it fits.
 */
export function lookPaint(values, scale, out, opts, look) {
  return (look.colors === 'size' ? sizeErrorPaint : signedErrorPaint)(values, scale, out, { ...opts, ...paintOf(look) });
}

/** The legend bar of a map drawn with this look: its paint exactly (errorpaint.js `faintGradient`). */
export function lookGradient(scale, opts, look) {
  return (look.colors === 'size' ? sizeFaintGradient : signedFaintGradient)(scale, { ...opts, ...paintOf(look) });
}

/** A hex color as the paint's stops hold one: 0..1 a channel, as the legend bar draws it. */
function stopOf(color, fallback, otherwise) {
  if (color === fallback.hex) return fallback.stop;
  const m = HEX.exec(String(color || '')) ? String(color) : otherwise;
  return [1, 3, 5].map((i) => parseInt(m.slice(i, i + 2), 16) / 255);
}

const AMBER = ERROR_STOPS[1];

/**
 * What the paint takes from the look: the stops by side (too small, agreeing, too big), the ramp by
 * size (agreeing, half way, too big: amber half way while too big is the default red, else the two
 * mixed) and the surface's opacity.  The default colors are the paint's own stops, to the bit.
 */
export function paintOf(look) {
  const neg = stopOf(look.smallColor, { hex: ERROR_DISPLAY.smallColor, stop: DIVERGING_NEGATIVE }, ERROR_DISPLAY.smallColor);
  const mid = stopOf(look.agreeColor, { hex: ERROR_DISPLAY.agreeColor, stop: SIGNED_STOPS[1] }, ERROR_DISPLAY.agreeColor);
  const pos = stopOf(look.bigColor, { hex: ERROR_DISPLAY.bigColor, stop: DIVERGING_POSITIVE }, ERROR_DISPLAY.bigColor);
  const half = look.bigColor === ERROR_DISPLAY.bigColor ? AMBER : mid.map((m, c) => (m + pos[c]) / 2);
  const sizeEnd = look.bigColor === ERROR_DISPLAY.bigColor ? ERROR_STOPS[2] : pos;
  const sizeStart = look.agreeColor === ERROR_DISPLAY.agreeColor ? ERROR_STOPS[0] : mid;
  return { stops: [neg, mid, pos], ramp: [sizeStart, half, sizeEnd], opacity: look.opacity ?? 1 };
}

/**
 * The rims' colors: their error's (`lookPaint`) or, when the look picks one color, that color solid.
 * Four numbers a rim point, written into `out` when it fits.
 */
export function rimPaint(values, scale, out, opts, look) {
  if (look.rimPaint !== 'fixed') return lookPaint(values, scale, out, opts, look);
  const n = values.length;
  const rgba = out && out.length === n * 4 ? out : new Float32Array(n * 4);
  const [r, g, b] = hexToLinear(look.rimColor);
  for (let i = 0; i < n; i += 1) {
    rgba[4 * i] = r; rgba[4 * i + 1] = g; rgba[4 * i + 2] = b; rgba[4 * i + 3] = 1;
  }
  return rgba;
}

/**
 * The rims as a line: each annotation's displayed rim points joined in order and closed, from
 * `ring` (the server's `rim_ring`: which annotation each point is on; one annotation's points
 * are consecutive and run around it).  `positions` is LineSegments' layout, six numbers a
 * segment; `ends` the two rim points each segment runs between, so the colors follow the points.
 * An annotation with one point shown draws nothing; with two, one segment.
 */
export function rimSegments(xyz, ring) {
  const n = Math.min(Math.floor((xyz?.length ?? 0) / 3), ring?.length ?? 0);
  const pairs = [];
  let start = 0;
  for (let i = 1; i <= n; i += 1) {
    if (i < n && ring[i] === ring[start]) continue;
    const count = i - start;
    for (let k = start; k < i - 1; k += 1) pairs.push(k, k + 1);
    if (count >= 3) pairs.push(i - 1, start);
    start = i;
  }
  const m = pairs.length / 2;
  const positions = new Float32Array(m * 6);
  for (let s = 0; s < m; s += 1) {
    for (let e = 0; e < 2; e += 1) {
      const p = pairs[2 * s + e];
      positions[6 * s + 3 * e] = xyz[3 * p];
      positions[6 * s + 3 * e + 1] = xyz[3 * p + 1];
      positions[6 * s + 3 * e + 2] = xyz[3 * p + 2];
    }
  }
  return { positions, ends: Int32Array.from(pairs), count: m };
}

/** What `Renderer3D.setRims` takes from a look: the style, the size or width, the stroke. */
export function rimStyleOf(look) {
  return {
    style: look.rimStyle, size: look.rimSize, stroke: look.rimStroke, strokeColor: look.rimStrokeColor,
  };
}

// -- the legend's words ----------------------------------------------------------------------

/** A share as the legend writes it: one decimal under 1 %, else whole. */
export function percentText(share) {
  const p = 100 * (share || 0);
  return `${p > 0 && p < 1 ? p.toFixed(1) : Math.round(p)} %`;
}

/** The words in the middle under an error map's bar: what its two ends mean, and in what `unit`. */
export function legendMiddle({ sides, look, unit = 'µm' }) {
  return !sides ? `render ↔ annotations, ${unit}`
    : look.colors === 'size' ? `off by, either side, ${unit}` : `too small · 0 · too big, ${unit}`;
}

/** How much of the surface lies between annotated sections (errorvalues.js `betweenShares`), as the legend says it. */
export function betweenText(between) {
  return `between annotations ${percentText(between.share)} of the surface · ${percentText(between.ofBig)} of too big`;
}

/**
 * An error map's numbers under its bar (`text`, two lines for a map by side) and their hover help
 * (`help`), from a measurement result `dev` (`DeviationResultDTO`): the area on each side past the
 * tolerance and the distances without their sides.  Empty without the result's `deviation`.
 */
export function legendStats(dev, { sides, look, between = null }) {
  const d = dev.deviation;
  const side = sides ? dev.signed : null;
  const sideText = side
    ? `too big ${percentText(side.too_big_share)}`
      + (side.too_big_mean_um != null ? ` (mean ${side.too_big_mean_um.toFixed(3)})` : '')
      + ` · too small ${percentText(side.too_small_share)}`
      + (side.too_small_mean_um != null ? ` (mean ${side.too_small_mean_um.toFixed(3)})` : '')
      + ` · within ±${side.tolerance_um.toFixed(3)} µm`
      + ` ${percentText(Math.max(0, 1 - side.too_big_share - side.too_small_share))}`
      + (side.hidden_share > 0 ? ` · buried ${percentText(side.hidden_share)} (faint, not scored)` : '')
    : '';
  const statsText = d
    ? (sideText ? `${sideText}\n` : '')
      + (side && between ? `${betweenText(between)}\n` : '')
      + `surface→annotation ${d.surface_um.toFixed(3)}`
      + ` · annotation→surface ${d.annotation_um.toFixed(3)} · mean ${d.mean_um.toFixed(3)}`
      + ` · p95 ${d.p95_um.toFixed(2)} · max ${d.max_um.toFixed(2)} µm`
    : '';
  const rims = d
    ? (dev.rim_stride > 1
      ? `Every ${dev.rim_stride}th of ${dev.n_rims.toLocaleString()} rim points is drawn; the numbers use all of them. `
      : `${dev.n_rims.toLocaleString()} rim points. `)
      + `Against ${d.n_discs} discs` + (d.n_curves ? ` + ${d.n_curves} outlines.` : '.')
    : '';
  const statsHelp = !d ? '' : sides
    ? 'Red is where the render is too big: the surface lies outside the annotations. '
      + 'Blue is where it is too small: the surface lies inside them, short of their rims. '
      + `Where they agree it is gray and faint (${look.agree} opacity), so the red and the blue read `
      + 'through it' + (side && look.tolerance !== 'off' ? `; within ±${side.tolerance_um.toFixed(3)} µm, the error every render `
        + 'has between sections, counts as agreeing, and the color starts past it' : '')
      + `, solid from ${look.solidAt === 0.5 ? 'half way' : `${Math.round(look.solidAt * 100)} % of the way`} to the scale`
      + (look.colors === 'size' ? ' (Display → By size: gray, amber half way and red at the scale, whichever side)' : '')
      + '. The annotations are taken as a solid: every disc and traced '
      + 'outline filled, and as thick as half the gap between annotated sections above and below '
      + 'its plane, so a stack of them is one body. A vertex outside that solid is too big by its '
      + 'distance to it; one inside is too small by how far it is from the solid\'s nearest open '
      + 'face (its rim, or its top or bottom where the next section has no annotation over it). '
      + 'Surface buried inside the render itself (a tube inside the soma, one piece inside '
      + 'another) cannot be seen and is drawn as where they agree, faint, and not scored. '
      + 'The points are samples along every annotation\'s rim: red where the render encloses the '
      + 'rim (the surface passes outside it), blue where it does not (the surface stops short), '
      + 'by their distance to the surface. '
      + (side ? `The first line is the area of the surface that can be seen on each side, past `
        + `±${side.tolerance_um.toFixed(3)} µm (half the gap between annotated sections: the error a `
        + 'perfect render still shows between sections), the mean distance on each side, and the '
        + 'share of the whole surface that is buried. ' : '')
      + (side && between ? 'Between annotations is the surface that reads too big whose nearest annotation lies on '
        + 'another section, more than the tolerance away along Z: nothing on its own section holds it to '
        + 'anything, so its distance is mostly how far the next annotation is (Display → Between draws it apart). ' : '')
      + 'The last line is the distances without their sides: surface→annotation is the area '
      + 'average from the surface, annotation→surface the average from the rims. '
      + rims
    : 'The surface is colored by each vertex\'s distance to the nearest annotation '
      + '(a disc in its section plane, or a traced outline); its area average is surface→annotation. '
      + 'The points are samples along every annotation\'s rim, colored by their distance to the '
      + 'surface; their average is annotation→surface. '
      + rims + ' All distances are absolute.';
  return { text: statsText, help: statsHelp };
}

// -- the Display panel -----------------------------------------------------------------------

const el = (tag, className = '', text = undefined) => {
  const node = globalThis.document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/**
 * The Display panel: a button that opens it and the panel itself, built hidden.  `kind` 'error'
 * has every setting; 'diff' (a Difference's legend) the two it follows.  `onChange(patch)` is
 * called with what was set, `onToggle()` when the button is pressed; `help(node, text)` gives a
 * control its hover help.  `syncDisplayPanel` shows it and its values.
 */
export function displayPanel({ kind = 'error', onChange, onToggle, help = (node) => node, overview = false } = {}) {
  const ui = { kind, root: el('div', 'error-display'), values: {}, names: {} };
  ui.root.hidden = true;
  ui.button = el('button', 'display-toggle');
  ui.button.type = 'button';
  help(ui.button, kind === 'error'
    ? 'How the error is drawn, in every error map: by side or by size, how faint the surface that '
      + 'agrees is, where the color turns solid, how faint Hide within leaves what it hides, the '
      + 'tolerance band, and how the annotations\' rims are drawn. Kept in this browser, for Render '
      + 'compare and the 3D render alike.'
    : 'How the Difference is drawn: its three colors, how faint the surface is where the two renderings '
      + 'agree, where the color turns solid, and how the surface is drawn (filled or its wireframe, its '
      + 'opacity, lit or flat). The same settings as the error map\'s Display: set in either, both follow.');
  ui.button.addEventListener('click', (e) => {
    e?.stopPropagation?.();
    onToggle?.();
  });
  const row = (label, tip, ...controls) => {
    const name = el('span', 'name', label);
    help(name, tip);
    const cell = el('span', 'controls');
    cell.append(...controls);
    ui.root.append(name, cell);
    ui.names[label] = name;
    return cell;
  };
  const choice = (key, options, tip) => {
    const buttons = options.map(([value, text]) => {
      const b = el('button', 'choice', text);
      b.type = 'button';
      b.dataset.value = value;
      help(b, tip);
      b.addEventListener('click', (e) => {
        e?.stopPropagation?.();
        onChange?.({ [key]: value });
      });
      return b;
    });
    ui.values[key] = { buttons };
    return buttons;
  };
  const slider = (key, scale, format, tip) => {
    const [low, high, step] = ERROR_DISPLAY_RANGES[key];
    const input = el('input');
    input.type = 'range';
    input.min = String(low * scale); input.max = String(high * scale); input.step = String(step * scale);
    input.setAttribute('aria-label', tip);
    const out = el('output');
    input.addEventListener('input', () => onChange?.({ [key]: displayNumber(key, Number(input.value) / scale) }));
    ui.values[key] = { input, out, scale, format };
    return [input, out];
  };
  const swatch = (key, tip, extra = {}) => {
    const input = el('input');
    input.type = 'color';
    input.className = 'swatch';
    input.setAttribute('aria-label', tip);
    help(input, tip);
    input.addEventListener('input', () => onChange?.({ ...extra, [key]: input.value }));
    ui.values[key] = { color: input };
    return input;
  };
  const pct = (v) => `${Number((v * 100).toFixed(1))} %`;
  if (kind === 'error') {
    row('Colors', 'By side: blue too small, red too big. By size: gray, amber half way and red at the scale, '
      + 'whichever side; the Worst spots list and the By section strip keep their sides.',
    ...choice('colors', [['side', 'By side'], ['size', 'By size']],
      'Color the error by its side (blue too small, red too big) or by its size alone'));
  }
  // The palette and the surface's rows (2.82.0; in a Difference's panel too since 2.83.0): one set of
  // keys for every map, so a Difference and the error maps follow each other.
  if (kind === 'error') {
    row('Palette', 'The three colors the error runs between: too small, where it agrees, and too big. By size runs '
      + 'from the middle one to the last (through amber while the last is the default red). A Difference '
      + 'uses the same three.',
    swatch('smallColor', 'The color of too small (the surface inside the annotations)'),
    swatch('agreeColor', 'The color where the render and the annotations agree'),
    swatch('bigColor', 'The color of too big (the surface outside the annotations)'));
  } else {
    row('Palette', 'The three colors the Difference runs between: A inside B, where the two agree, and A outside B. '
      + 'The error maps use the same three (too small, agreeing, too big).',
    swatch('smallColor', 'The color of A inside B'),
    swatch('agreeColor', 'The color where the two renderings agree'),
    swatch('bigColor', 'The color of A outside B'));
  }
  const what = kind === 'error' ? 'error' : 'Difference';
  const surfaceRows = () => {
    row('Surface', `Filled: the ${what} painted on the surface. Wire: on its wireframe only, so what lies behind it `
      + 'shows through. Both: the two together. The layer\'s own Surface and Wire boxes still apply.',
    ...choice('fill', [['solid', 'Filled'], ['wire', 'Wire'], ['both', 'Both']],
      `Draw the ${what} on the filled surface, on its wireframe, or both`));
    row('Opacity', `How opaque the whole ${what} surface is, on top of the opacities above: lower it to see `
      + (kind === 'error' ? 'the annotations and the rims' : 'what lies behind it') + ' through it. The default is 100 %.',
    ...slider('opacity', 100, (v) => `${Math.round(v * 100)} %`, `Opacity of the whole ${what} surface`));
    row('Lighting', 'Lit: shaded by the scene\'s lights, so the shape reads. Flat: every color as it is on the '
      + `bar, with no light or shade, so the ${what} reads the same all over.`,
    ...choice('lighting', [['lit', 'Lit'], ['flat', 'Flat']],
      `Shade the ${what} surface by the lights, or draw its colors flat`));
  };
  row('Agreeing', 'How opaque the surface is where it agrees: 0 % leaves only the error, 100 % draws it solid. '
    + 'The default is 12.5 %.', ...slider('agree', 100, pct, 'Opacity of the surface where it agrees'));
  row('Solid from', 'How far toward the scale the color turns solid, as a share of the scale: the opacity '
    + 'rises evenly from the Agreeing value to solid there. The default is 50 %.',
  ...slider('solidAt', 100, (v) => `${Math.round(v * 100)} %`, 'Where the color turns solid, as a share of the scale'));
  if (kind !== 'error') surfaceRows();
  if (kind === 'error') {
    row('Hidden', 'How opaque Hide within leaves what it hides: 0 % takes it away, the default 4 % leaves a '
      + 'ghost so the worst spots keep their place on the cell.',
    ...slider('ghost', 200, pct, 'Opacity of what Hide within hides'));
    row('Tolerance', '±: within half the gap between annotated sections, the error every render '
      + 'has, the surface counts as agreeing and the color starts past it. None: the color starts at 0. '
      + 'The numbers, the Worst spots list and the By section strip stay measured past the section gap.',
    ...choice('tolerance', [['auto', 'Gap'], ['off', 'None']],
      'Where the color starts: past half the gap between annotated sections, or at 0'));
    surfaceRows();
    const rims = el('input');
    rims.type = 'checkbox';
    rims.setAttribute('aria-label', 'Draw the annotations\' rims');
    rims.addEventListener('change', () => onChange?.({ rims: rims.checked }));
    ui.values.rims = { input: rims };
    row('Rims', 'Every annotation\'s rim, sampled and colored by how far the render is from it: shown or not, '
      + 'as dots or as a line around each annotation.', rims,
    ...choice('rimStyle', [['dots', 'Dots'], ['line', 'Line']],
      'Draw the rims as dots, or join each annotation\'s rim points into a line around it'));
    row('Size', 'A dot\'s size, or the line\'s width, in screen pixels: the same at every zoom. The default is 3 px.',
      ...slider('rimSize', 1, (v) => `${v} px`, 'Size of the rim dots, or width of the rim line, in pixels'));
    row('Stroke', 'An outline around every dot, or along both sides of the line, this many pixels wide, in its '
      + 'own color: dark to set light rims off a light surface, light on a dark one. 0 draws none.',
    ...slider('rimStroke', 2, (v) => (v ? `${v} px` : 'none'), 'Width of the outline around the rims, in pixels'),
    swatch('rimStrokeColor', 'Color of the outline around the rims'));
    row('Rim color', 'By error: each rim point in the map\'s color for how far the render is from it there. '
      + 'One color: every rim in the color you pick, solid, to see where the annotations are.',
    ...choice('rimPaint', [['error', 'By error'], ['fixed', 'One color']],
      'Color the rims by their error, or all in one color'),
    swatch('rimColor', 'The rims\' one color', { rimPaint: 'fixed' }));
  }
  if (kind === 'error' && overview) {
    const check = (key, label) => {
      const input = el('input');
      input.type = 'checkbox';
      input.setAttribute('aria-label', label);
      input.addEventListener('change', () => onChange?.({ [key]: input.checked }));
      ui.values[key] = { input };
      return input;
    };
    row('Ribbon', 'The error along the cell\'s skeleton, this many screen pixels wide at every zoom: each link in '
      + 'the color of the error measured beside it, on the surface or at the annotations\' rims, too big or '
      + 'too small, whichever is farther off. It shows where a whole cell is wrong when its dendrites are too thin '
      + 'on the screen for the painted surface to read. A link that agrees stays a faint line.',
    check('ribbon', 'Draw the error along the skeleton'),
    ...slider('ribbonWidth', 1, (v) => `${v} px`, 'Width of the error ribbon, in pixels'));
    row('Ribbon by', 'Mean: each link by the mean error beside it on its farther side, what the surface there is '
      + 'like. Worst: by the single farthest point beside it, which finds every bad spot but colors most of a '
      + 'cell (on Inferior Monkey c1178, over a third of the links solid).',
    ...choice('ribbonStat', [['mean', 'Mean'], ['worst', 'Worst']],
      'Color each link by the mean error beside it, or by the worst'));
    row('Quiet', 'While a cell shows its error map, put its annotation rings and annotation wireframe away, so '
      + 'their color is not read as error. The cell\'s own settings are left as they are.',
    check('quiet', 'Put the rings and the annotation wireframe away while the error map shows'));
    row('Whiskers', 'A line from every rim point that is past the tolerance, in its annotation\'s section plane and '
      + 'square to its rim: outward where the surface is too big there, inward where it is too small, this many '
      + 'times as long as the error, so a miss too small to see reads as a length. Hide within leaves out the '
      + 'whiskers of what it hides. The direction is the rim\'s own, not the line to the nearest surface, which '
      + 'under a cap lies above or below the section.',
    check('whiskers', 'Draw the rims\' error as lines'),
    ...slider('whiskerGain', 1, (v) => `×${v}`, 'How many times its error a whisker is drawn long'));
    row('Error in', 'µm: the distance itself. × radius: the distance as a share of the radius of the annotation '
      + 'nearest each point, so 0.1 µm on a dendrite 0.2 µm across (half its radius) reads stronger than 0.1 µm '
      + 'on a soma. The scale and Hide within are then shares of the radius; the tolerance stays a distance, '
      + 'and the numbers under the bar stay in µm. A traced outline\'s radius is that of the circle with its area.',
    ...choice('measure', [['um', 'µm'], ['radius', '× radius']],
      'Color the error by its distance, or by its share of the local radius'));
    row('Between', 'The surface between annotated sections: it reads too big, and its nearest annotation lies '
      + 'on another section, more than the tolerance away along Z. Nothing on its own section holds it to anything, '
      + 'so its distance is mostly how far the next annotation is, not how wrong the surface is. Own color (the '
      + 'default): in the color beside, as strong as its error would have been, so what is unsupported and what '
      + 'is wrong read apart. As error: colored like the rest, as every map was before 2.134.0. Agreeing: drawn as where they agree. The ribbon follows. '
      + 'The numbers under the bar count it either way and say how much of the surface it is.',
    ...choice('spans', [['mark', 'Own color'], ['error', 'As error'], ['plain', 'Agreeing']],
      'How the surface between annotated sections is drawn'),
    swatch('spanColor', 'The color of the surface between annotated sections', { spans: 'mark' }));
    const preset = el('button', 'choice', 'Overview look');
    preset.type = 'button';
    help(preset, 'Set the map for a whole-cell view: the ribbon on, the rings, annotation wireframe and rims put '
      + 'away, the agreeing surface a neutral gray, and orange (too big) against cyan (too small). Reset goes back.');
    preset.addEventListener('click', (e) => {
      e?.stopPropagation?.();
      onChange?.({ ...OVERVIEW_LOOK });
    });
    row('Preset', 'A look set in one press.', preset);
  }
  const reset = el('button', 'reset', 'Reset');
  reset.type = 'button';
  help(reset, 'Back to the look the error map starts with.');
  reset.addEventListener('click', (e) => {
    e?.stopPropagation?.();
    onChange?.(kind === 'error' ? { ...ERROR_DISPLAY }
      : Object.fromEntries(DIFF_KEYS.map((k) => [k, ERROR_DISPLAY[k]])));
  });
  const foot = el('span', 'foot');
  foot.append(reset);
  ui.root.append(foot);
  ui.reset = reset;
  return ui;
}

const fmtTol = (v) => {
  if (!(v > 0)) return '';
  return v < 0.1 ? v.toFixed(3) : v < 10 ? v.toFixed(2) : v.toFixed(1);
};

/**
 * Show a Display panel as `look` and its legend say: open or not (`open`), every value, the
 * tolerance the legend's map has (µm, for the button that keeps it), and Reset only when there is
 * something to reset.
 */
export function syncDisplayPanel(ui, look, { open = false, tolerance = null } = {}) {
  if (!ui) return;
  ui.root.hidden = !open;
  ui.button.textContent = open ? 'Display ▾' : 'Display ▸';
  ui.button.setAttribute('aria-pressed', String(!!open));
  if (!open) return;
  const active = globalThis.document?.activeElement ?? null;
  for (const [key, v] of Object.entries(ui.values)) {
    if (v.buttons) {
      for (const b of v.buttons) {
        const on = b.dataset.value === String(look[key]);
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      }
    } else if (v.input && v.out) {
      if (active !== v.input) v.input.value = String(look[key] * v.scale);
      v.out.textContent = v.format(look[key]);
    } else if (v.color) {
      if (active !== v.color) v.color.value = look[key];
    } else if (v.input) {
      v.input.checked = !!look[key];
    }
  }
  const gap = ui.values.tolerance?.buttons.find((b) => b.dataset.value === 'auto');
  if (gap) gap.textContent = tolerance > 0 ? `±${fmtTol(tolerance)} µm` : 'Gap';
  for (const key of ['rimSize', 'rimStroke']) if (ui.values[key]) ui.values[key].input.disabled = !look.rims;
  if (ui.values.ribbonWidth) ui.values.ribbonWidth.input.disabled = !look.ribbon;
  for (const b of ui.values.ribbonStat?.buttons ?? []) b.disabled = !look.ribbon;
  if (ui.values.whiskerGain) ui.values.whiskerGain.input.disabled = !look.whiskers;
  if (ui.values.spanColor) ui.values.spanColor.color.disabled = look.spans !== 'mark';
  // A dot has a size, a line a width.
  if (ui.names?.Size) ui.names.Size.textContent = look.rimStyle === 'line' ? 'Width' : 'Size';
  for (const b of ui.values.rimStyle?.buttons ?? []) b.disabled = !look.rims;
  if (ui.values.rimStrokeColor) ui.values.rimStrokeColor.color.disabled = !look.rims || !(look.rimStroke > 0);
  for (const b of ui.values.rimPaint?.buttons ?? []) b.disabled = !look.rims;
  if (ui.values.rimColor) ui.values.rimColor.color.disabled = !look.rims;
  // An error map by size has no too-small color; a Difference always has its two sides.
  if (ui.values.smallColor) ui.values.smallColor.color.disabled = ui.kind === 'error' && look.colors === 'size';
  const keys = ui.kind === 'error' ? Object.keys(ERROR_DISPLAY) : DIFF_KEYS;
  ui.reset.disabled = keys.every((k) => look[k] === ERROR_DISPLAY[k]);
}

// -- the legend's three stages (2.82.0) --------------------------------------------------------

/**
 * How much of an error legend shows, from least to most: `hidden` (only a chip with the overall
 * error, at the bottom left, its arrow to open it), `brief` (a line or two: the error) and `full`
 * (the bar, its settings and the Display panel).
 */
export const LEGEND_STAGES = Object.freeze(['hidden', 'brief', 'full']);

/** A kept stage made safe. */
export function legendStage(value, otherwise = 'brief') {
  return LEGEND_STAGES.includes(value) ? value : otherwise;
}

/** The stage one step up (`+1`) or down (`-1`) from `stage`, held to the ends. */
export function stepStage(stage, by) {
  const i = LEGEND_STAGES.indexOf(legendStage(stage));
  return LEGEND_STAGES[Math.min(LEGEND_STAGES.length - 1, Math.max(0, i + by))];
}

/** The overall error the chip shows: the mean distance both ways (`deviation.mean_um`), or null. */
export function overallError(dev) {
  const v = Number(dev?.deviation?.mean_um);
  return Number.isFinite(v) ? v : null;
}

/**
 * An error map's brief stage: one or two lines, the error and nothing to set.  By side, the area too
 * big and too small past the tolerance (their means) and how much agrees; then the distance both ways.
 */
export function legendBrief(dev, { sides, between = null }) {
  const d = dev?.deviation;
  const side = sides ? dev?.signed : null;
  const lines = [];
  if (side) {
    lines.push(`too big ${percentText(side.too_big_share)}`
      + (side.too_big_mean_um != null ? ` (${side.too_big_mean_um.toFixed(3)})` : '')
      + ` · too small ${percentText(side.too_small_share)}`
      + (side.too_small_mean_um != null ? ` (${side.too_small_mean_um.toFixed(3)})` : '')
      + ` · within ±${side.tolerance_um.toFixed(3)} ${percentText(Math.max(0, 1 - side.too_big_share - side.too_small_share))}`);
  }
  if (side && between) lines.push(betweenText(between));
  if (d) lines.push(`error ${d.mean_um.toFixed(3)} µm mean · p95 ${d.p95_um.toFixed(2)} · max ${d.max_um.toFixed(2)} µm`);
  return lines;
}

/**
 * The stage controls of one legend: `tab`, two arrows on the legend's top edge (▴ shows more, ▾
 * less), and `chip`, what the hidden stage leaves at the bottom left (▴ and the overall error).
 * `onStage(stage)` is called with the stage asked for.  Built with the page's `document`.
 */
export function stageControls({ onStage, help = (node, text) => { node.dataset.help = text; return node; } } = {}) {
  const ui = { stage: 'brief' };
  ui.tab = el('div', 'legend-stage');
  ui.more = el('button', 'stage-more', '▴');
  ui.less = el('button', 'stage-less', '▾');
  for (const [b, by, label] of [[ui.more, 1, 'Show more of the error legend'], [ui.less, -1, 'Show less of the error legend']]) {
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.addEventListener('click', (e) => {
      e?.stopPropagation?.();
      onStage?.(stepStage(ui.stage, by));
    });
  }
  help(ui.more, 'Show more: from the error alone to the bar and its settings.');
  help(ui.less, 'Show less: from the settings to the error alone, then to the overall error only, at the bottom left.');
  ui.tab.append(ui.more, ui.less);
  ui.chip = el('button', 'legend-chip');
  ui.chip.type = 'button';
  ui.chip.hidden = true;
  ui.chip.setAttribute('aria-label', 'Show the error legend');
  help(ui.chip, 'The overall error: the mean distance between the render and its annotations, both ways. '
    + 'Click to show the error legend again.');
  ui.chip.addEventListener('click', (e) => {
    e?.stopPropagation?.();
    onStage?.('brief');
  });
  return ui;
}

/**
 * The stage controls as `stage` is, for a legend `root` (classes `stage-<name>`) that has something
 * to show (`shown`); `chip` is the chip's words (the overall error).  The root itself stays as the
 * caller leaves it, but hidden in the hidden stage.
 */
export function syncStage(ui, root, stage, { shown = true, chip = '' } = {}) {
  ui.stage = legendStage(stage);
  for (const name of LEGEND_STAGES) root.classList.toggle(`stage-${name}`, ui.stage === name);
  ui.more.disabled = ui.stage === 'full';
  ui.less.disabled = ui.stage === 'hidden';
  ui.chip.hidden = !shown || ui.stage !== 'hidden';
  ui.chip.textContent = `▴ ${chip || 'error'}`;
}
