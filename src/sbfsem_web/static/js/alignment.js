// Volume alignment (2.113.0): a site admin's utility in Settings that places each volume for
// everyone (docs/context/volume-alignment-plan-2026-12-16.md, stage 1).  This module is its pure
// half, so node can test it: the quarter turns, Invert Z, whether a draft differs from what is
// saved, the colors the bare-bones view gives each volume, and the cells that view keeps in this
// browser.  The view itself, with its Renderer3D, is alignview.js.
//
// A placement is placement.js's: x_world = R · (S · (x − a)) + a + t, nine degrees of freedom
// (Move, Turn, Scale along X, Y and Z) about an anchor.  Display only: no mesh is built again and
// every measurement stays in the volume's own µm.

import { IDENTITY, linearMatrix, normalizePlacement, rotationMatrix, samePlacement } from './placement.js';

/** Where this browser keeps the bare-bones view's cells: `[{ source, id }]`. */
export const CELLS_KEY = 'sbfsem:alignment-cells';

/** The most cells the bare-bones view holds at once. */
export const MAX_CELLS = 24;

/**
 * One color per volume: its place in the list of volumes a site admin may align, so a volume has
 * the same color in the picker, its button, the table, its cells and sheets on the view, its axes
 * and the cube, whether or not any of its cells is in view.  Distinct on the light and the dark
 * background; twelve before one comes round again.
 */
export const VOLUME_COLORS = Object.freeze([
  '#2f6fed', '#e0702b', '#2a9d5c', '#c2338a', '#8a5cd6', '#b8901c', '#1f9bb5', '#d04545',
  '#6f8f1f', '#e0559a', '#56708f', '#a0522d',
]);

/** A volume's color: its place among the volumes (`volumeColorOf` for one named). */
export function volumeColor(index) {
  const n = VOLUME_COLORS.length;
  return VOLUME_COLORS[((Math.trunc(index) % n) + n) % n];
}

/** The color of `source` among `names` (the alignable volumes' names, in order), or null. */
export function volumeColorOf(names, source) {
  const index = (names || []).indexOf(source);
  return index < 0 ? null : volumeColor(index);
}

/**
 * Cells the bare-bones view starts with, per volume (its API name): each volume's most complete
 * cells, those with the most annotations of their own (Viking's Locations of the cell, not its
 * child structures), counted on 2026-12-16 with one OData query a volume
 * (`Structures?$filter=TypeID eq 1&$expand=Locations($count=true;$top=0)`).  Three a volume,
 * labeled ones first where the counts are close; the first is the one a first open adds.  Skipped:
 * cells labeled as sparsely annotated or waiting for children.  A volume not named here
 * (webKnossos's) starts with none.  `DEFAULT_CELL_NOTES` holds each one's label and count.
 */
export const DEFAULT_CELLS = Object.freeze({
  NeitzInferiorMonkey: Object.freeze([10912, 2974, 322]),
  NeitzNasalMonkey: Object.freeze([8, 12868, 11345]),
  NeitzTemporalMonkey: Object.freeze([121, 2775, 103]),
  NeitzCped: Object.freeze([4115, 4010, 5214]),
  RC1: Object.freeze([606, 8575, 3679]),
  RC2: Object.freeze([74420, 6171, 1606]),
  RPC1: Object.freeze([2628, 1161, 265]),
  RPC2: Object.freeze([2, 9, 782]),
});

/** Each default cell's label in Viking and its annotations, as counted on 2026-12-16. */
export const DEFAULT_CELL_NOTES = Object.freeze({
  NeitzInferiorMonkey: { 10912: ['rmGC (SSP)', 10951], 2974: ['Stellate Varicose AC', 10317], 322: ['btRGC', 8303] },
  NeitzNasalMonkey: { 8: ['SSP', 6233], 12868: ['no label', 4052], 11345: ['no label', 3933] },
  NeitzTemporalMonkey: { 121: ['ON parasol GC', 10269], 2775: ['SSP A1', 11178], 103: ['Broad thorny GC', 34368] },
  NeitzCped: { 4115: ['H2', 10605], 4010: ['H2', 8983], 5214: ['IRW', 7010] },
  RC1: { 606: ['GC ON', 8273], 8575: ['GC', 6240], 3679: ['GAC Aii', 4837] },
  RC2: { 74420: ['GC?', 10518], 6171: ['GAC Aii', 6467], 1606: ['GC ON/OFF', 6013] },
  RPC1: { 2628: ['MC', 4029], 1161: ['HC', 3746], 265: ['GAC Aii', 3651] },
  RPC2: { 2: ['GAC Aii', 3168], 9: ['GAC Aii', 2554], 782: ['HC', 1626] },
});

/** "c606, GC ON, 8,273 annotations" for a default cell, or "" for any other. */
export function defaultCellNote(source, id) {
  const note = DEFAULT_CELL_NOTES[source]?.[id];
  return note ? `${note[0]}, ${note[1].toLocaleString('en-US')} annotations` : '';
}

/**
 * What the add row's ID box is filled with when `source` is chosen there: its default cells not
 * in view yet (`cells`), as "606, 8575, 3679", or "" when it has none left.
 */
export function defaultIdsText(cells, source) {
  const have = new Set(cleanCells(cells).filter((c) => c.source === source).map((c) => c.id));
  return (DEFAULT_CELLS[source] ?? []).filter((id) => !have.has(id)).join(', ');
}

/**
 * The default cells of `sources` that `cells` lacks, as `[{ source, id }]`: every default (`first`
 * false) or only each volume's first, and only for a volume none of whose cells is in `cells`
 * when `empty` is set.  Never past MAX_CELLS with what is there.
 */
export function defaultCells(cells, sources, { first = false, empty = false } = {}) {
  const have = cleanCells(cells);
  const out = [];
  for (const source of sources || []) {
    const ids = DEFAULT_CELLS[source];
    if (!ids) continue;
    if (empty && have.some((c) => c.source === source)) continue;
    for (const id of first ? ids.slice(0, 1) : ids) {
      if (have.length + out.length >= MAX_CELLS) return out;
      if (!have.some((c) => c.source === source && c.id === id)) out.push({ source, id });
    }
  }
  return out;
}

/**
 * How the view cube shows a volume's own axes under its placement `p` (placement.js's): the cube is
 * drawn in a frame `rotation` (rows: the world's components of the cube's X, Y and Z columns) turns
 * into the world, and `flip` says the volume is mirrored, so the cube's +Z is the volume's −Z, as
 * the 3D render's Flip Z labels it.  A scale's size is no turn and is left out; an odd count of
 * negative scales is one mirror (along Z), an even count a half turn.
 */
export function cubeFrame(p) {
  const placement = normalizePlacement(p) || IDENTITY;
  const r = rotationMatrix(placement.r);
  const s = placement.s.map((v) => (v < 0 ? -1 : 1));
  const flip = s[0] * s[1] * s[2] < 0;
  // R · diag(s) = (R · diag(d)) · diag(1, 1, −1) with d = (s0, s1, −s2) when mirrored: a rotation.
  const d = flip ? [s[0], s[1], -s[2]] : s;
  return { rotation: r.map((row) => row.map((v, j) => v * d[j])), flip };
}

/** A direction in the cube's frame as the world sees it (`cubeFrame`'s rotation times `v`). */
export function rotateOut(frame, v) {
  const m = frame.rotation;
  return [0, 1, 2].map((i) => m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2] + 0);
}

/** A world direction in the cube's frame: `rotateOut` undone (the rotation's transpose). */
export function rotateIn(frame, v) {
  const m = frame.rotation;
  return [0, 1, 2].map((j) => m[0][j] * v[0] + m[1][j] * v[1] + m[2][j] * v[2] + 0);
}

/** A volume's own axes on the view are this share of its cells' largest extent, at least 5 µm. */
export const OWN_AXES_SHARE = 0.35;

/** How long a volume's own axes are drawn for cells spanning `box` (`{ min, max }`, µm). */
export function ownAxesLength(box) {
  const extent = Math.max(...[0, 1, 2].map((i) => box.max[i] - box.min[i]));
  return Math.max(5, OWN_AXES_SHARE * (Number.isFinite(extent) ? extent : 0));
}

/**
 * A volume's own X, Y and Z from `origin`, each `length` long with an arrowhead, as line segments
 * in the volume's own frame (flat, six numbers each: Renderer3D.setLines'), and where each axis
 * ends (`tips`, for its letter).  Drawn under the volume's placement, they turn, scale and mirror
 * with it: the arrow named Z points where the volume's +Z is now.
 */
export function ownAxesSegments(origin, length) {
  const head = 0.14 * length;
  const segments = [];
  const tips = [];
  for (let axis = 0; axis < 3; axis += 1) {
    const tip = origin.map((v, i) => v + (i === axis ? length : 0));
    segments.push(...origin, ...tip);
    // The head in the plane of this axis and the next.
    const across = (axis + 1) % 3;
    for (const side of [-1, 1]) {
      const end = tip.map((v, i) => v - (i === axis ? head : 0) + (i === across ? side * head * 0.5 : 0));
      segments.push(...tip, ...end);
    }
    tips.push(origin.map((v, i) => v + (i === axis ? length * 1.12 : 0)));
  }
  return { segments, tips };
}

/** An angle in degrees brought into (−180, 180]. */
export function wrapDegrees(deg) {
  const v = ((((Number(deg) + 180) % 360) + 360) % 360) - 180;
  const out = v === -180 ? 180 : v;
  return Math.abs(out) < 1e-12 ? 0 : Number(out.toFixed(10));
}

/**
 * `placement` with its Turn about `axis` (0 X, 1 Y, 2 Z) moved by a quarter turn, `sign` +1 or
 * −1, wrapped into (−180°, 180°].  The turns are about X, then Y, then Z (fixed axes), so a
 * quarter turn about Z turns the volume as it already lies; about X or Y it is the volume's own
 * axis before the later turns, as the boxes read.
 */
export function quarterTurn(placement, axis, sign = 1) {
  const p = normalizePlacement(placement ?? {}) ?? normalizePlacement({});
  const r = p.r.map((v, i) => (i === axis ? wrapDegrees(v + 90 * Math.sign(sign || 1)) : v));
  return { ...p, r };
}

/** Whether the volume is drawn mirrored along its own Z (a negative Scale Z). */
export function isInverted(placement) {
  return !!placement && placement.s?.[2] < 0;
}

/** `placement` with Invert Z set to `on`: Scale Z's sign, its size kept. */
export function withInvertZ(placement, on) {
  const p = normalizePlacement(placement ?? {}) ?? normalizePlacement({});
  const size = Math.abs(p.s[2]);
  return { ...p, s: [p.s[0], p.s[1], on ? -size : size] };
}

/**
 * `placement` about another anchor, drawing every point where it drew it: the anchor becomes
 * `anchor` (the volume's own µm) and Move takes up the difference.  With M = R · S,
 * M (x − a') + a' + t' = M (x − a) + a + t for every x when t' = t + (M − I)(a' − a).
 * Both are rounded to 0.001 µm (1 nm, far below any annotation's precision), so the boxes
 * read short; a point moves by about that much at most.
 */
export function anchoredAt(placement, anchor) {
  const p = normalizePlacement(placement ?? {}) ?? normalizePlacement({});
  const m = linearMatrix(p);
  const delta = anchor.map((v, i) => Number(v) - p.anchor[i]);
  const moved = [0, 1, 2].map((i) => m[i][0] * delta[0] + m[i][1] * delta[1] + m[i][2] * delta[2]);
  const round = (v) => Number(Number(v).toFixed(3));
  return { ...p, anchor: anchor.map(round), t: p.t.map((v, i) => round(v + moved[i] - delta[i])) };
}

/** Whether a volume's draft differs from what everyone sees now (null is the volume's own frame). */
export function draftChanged(saved, draft) {
  const a = saved ? normalizePlacement(saved) : null;
  const b = draft ? normalizePlacement(draft) : null;
  return !samePlacement(a ?? IDENTITY, b ?? IDENTITY);
}

/**
 * The volumes a site admin may align: those the page lists, Viking's and the other sources'
 * (webKnossos), not the bundled demo.
 */
export function alignableVolumes(volumes) {
  return (volumes || []).filter((v) => v && v.name && (v.is_odata || (v.kind && v.kind !== 'viking')));
}

/**
 * Cell IDs typed in one box: "943, 410 c1178" gives [943, 410, 1178]; anything that is not a
 * positive whole number is named in `bad`.
 */
export function parseIds(text) {
  const ids = [];
  const bad = [];
  for (const word of String(text ?? '').split(/[\s,;]+/).filter(Boolean)) {
    const digits = word.replace(/^c/i, '');
    const id = /^\d+$/.test(digits) ? Number(digits) : NaN;
    if (Number.isSafeInteger(id) && id > 0) {
      if (!ids.includes(id)) ids.push(id);
    } else {
      bad.push(word);
    }
  }
  return { ids, bad };
}

/** A kept list read back: `{ source, id }` each, once, at most MAX_CELLS. */
export function cleanCells(raw) {
  const out = [];
  for (const c of Array.isArray(raw) ? raw : []) {
    const id = Number(c?.id);
    if (!c || typeof c.source !== 'string' || !c.source || !Number.isSafeInteger(id) || id <= 0) continue;
    if (out.some((o) => o.source === c.source && o.id === id)) continue;
    out.push({ source: c.source, id });
    if (out.length >= MAX_CELLS) break;
  }
  return out;
}

/** This browser's list, or [] (none kept, or a store that refuses). */
export function readCells(storage) {
  try {
    return cleanCells(JSON.parse(storage?.getItem(CELLS_KEY) || '[]'));
  } catch {
    return [];
  }
}

/** Keep the list in this browser; false where the store refuses. */
export function writeCells(storage, cells) {
  try {
    const clean = cleanCells(cells);
    if (clean.length) storage.setItem(CELLS_KEY, JSON.stringify(clean));
    else storage.removeItem(CELLS_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * `ids` of `source` added to `cells`: `{ cells, added, already, full }`, the cells already there
 * and those past MAX_CELLS left out and named.
 */
export function addCells(cells, source, ids) {
  const out = cleanCells(cells);
  const added = [];
  const already = [];
  const full = [];
  for (const id of ids) {
    if (out.some((c) => c.source === source && c.id === id)) already.push(id);
    else if (out.length >= MAX_CELLS) full.push(id);
    else {
      out.push({ source, id });
      added.push(id);
    }
  }
  return { cells: out, added, already, full };
}

/** `cells` without `source`'s `id`. */
export function removeCell(cells, source, id) {
  return cleanCells(cells).filter((c) => !(c.source === source && c.id === id));
}

/**
 * The folded section's line: how many volumes are placed for everyone, the drafts not saved and
 * the cells on the view ("2 of 9 volumes placed for everyone · 1 draft not saved · 3 cells on
 * its view").
 */
export function alignmentSummary(volumes, drafts = 0, cells = 0) {
  const list = alignableVolumes(volumes);
  const placed = list.filter((v) => v.placement && draftChanged(null, v.placement)).length;
  const flattened = list.filter((v) => FLATTEN_WAYS.includes(v.flatten)).length;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  return [
    list.length ? `${placed ? `${placed} of ${list.length}` : 'no'} volume${placed && list.length === 1 ? '' : 's'} `
      + 'placed for everyone' : 'no volume to place',
    flattened ? `${plural(flattened, 'volume', 'volumes')} flattened` : '',
    drafts ? `${plural(drafts, 'draft', 'drafts')} not saved` : '',
    cells ? `${plural(cells, 'cell', 'cells')} on its view` : '',
  ].filter(Boolean).join(' · ');
}

// -- flattening (2.124.0, the plan's stage 2) ------------------------------------------------

/** How a site admin may set a volume's IPL to be laid flat; null is Off (warp, off until turned on). */
export const FLATTEN_WAYS = Object.freeze(['tilt', 'warp']);

/** A volume's Flatten in words: `Off`, `Warp`, or `Tilt` with the angle it turns (`deg`, if known). */
export function flattenText(way, deg = null) {
  if (way === 'tilt') return Number.isFinite(deg) ? `Tilt ${deg.toFixed(2)}°` : 'Tilt';
  if (way === 'warp') return 'Warp';
  return 'Off';
}

/** `way` as a volume keeps it: `'tilt'`, `'warp'` or null. */
export function cleanFlatten(way) {
  return FLATTEN_WAYS.includes(way) ? way : null;
}

/** The volumes the cells are in, in the order they first appear. */
export function sourcesOf(cells) {
  const out = [];
  for (const c of cleanCells(cells)) if (!out.includes(c.source)) out.push(c.source);
  return out;
}

// -- seeing many volumes at once (2.147.0) --------------------------------------------------------

/**
 * The box's twelve edges as the renderer's line segments (six numbers each, end to end, as
 * ownAxesSegments'): a volume's extent drawn as a wire box.  Empty for a box that is not one.
 */
export function extentSegments(box) {
  if (!box?.min || !box?.max) return [];
  const lo = box.min.map(Number);
  const hi = box.max.map(Number);
  if (![...lo, ...hi].every(Number.isFinite)) return [];
  const corner = (i) => [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]];
  const out = [];
  for (let i = 0; i < 8; i += 1) {
    for (const bit of [1, 2, 4]) if (!(i & bit)) out.push(...corner(i), ...corner(i | bit));
  }
  return out;
}

/** How strongly the volumes not in the boxes are drawn while Fade others is on. */
export const FADED = 0.25;

/**
 * The opacity `source` is drawn at: its own (Opacity in its row, 1 unless set), times FADED
 * while Fade others is on and another volume is in the boxes.
 */
export function volumeOpacity(view, source, editing) {
  const own = Number(view?.opacity?.[source]);
  const base = Number.isFinite(own) ? Math.min(1, Math.max(0.05, own)) : 1;
  return view?.fade && editing && source !== editing ? base * FADED : base;
}

/**
 * Side by side: how far along X to draw each volume so their boxes stand in a row, in the order
 * given, the first where it is, a gap between them (a tenth of the widest, at least 10 µm).
 * `boxes`: `[{ source, min, max }]` as each is placed now (µm, the shared frame).  Display only:
 * the boxes' Move is unchanged, and Y and Z are left alone so depths still compare.
 */
export function spreadOffsets(boxes) {
  const usable = (boxes || []).filter((b) => b?.min && b?.max && Number.isFinite(b.min[0]) && Number.isFinite(b.max[0]));
  const out = {};
  if (!usable.length) return out;
  const gap = Math.max(10, 0.1 * Math.max(...usable.map((b) => b.max[0] - b.min[0])));
  let next = usable[0].min[0];
  for (const b of usable) {
    out[b.source] = next - b.min[0];
    next += (b.max[0] - b.min[0]) + gap;
  }
  return out;
}

/** A view cube's own size in px, unscaled: its root as viewcube.js draws it, to the top of its caption. */
export const CUBE_SIZE = Object.freeze({ width: 144, height: 146 });

/**
 * The column of view cubes beside the drawing, one for each volume (2.155.0): how much to scale them and
 * in how many columns, for `count` cubes in a view `height` px tall, each with a name `name` px under it.
 * As large as one column holds, from half size down to a third; when one column cannot hold them all
 * (six or more in the 440 px view), two or more columns at 0.4, so a face is still easy to hit.
 */
export function cubeRail(count, height, { name = 24, gap = 4 } = {}) {
  const n = Math.max(0, Math.floor(Number(count)) || 0);
  if (!n) return { scale: 0, cols: 0, rows: 0 };
  const h = Number.isFinite(height) && height > 0 ? height : 440;
  const fits = (scale) => Math.max(1, Math.floor((h - gap) / (CUBE_SIZE.height * scale + name + gap)));
  for (const scale of [0.5, 0.45, 0.4, 0.34]) {
    if (fits(scale) >= n) return { scale, cols: 1, rows: n };
  }
  const rows = fits(0.4);
  return { scale: 0.4, cols: Math.ceil(n / rows), rows: Math.min(n, rows) };
}

/** Where this browser keeps the view's switches and each volume's shown and opacity. */
export const VIEW_KEY = 'sbfsem:alignment-view';

/** The view cube choices: none, the edited volume's, or one for each volume in view. */
export const CUBE_MODES = Object.freeze(['off', 'edited', 'each']);

export const VIEW_DEFAULTS = Object.freeze({
  axes: true, cubes: 'each', ortho: false, bounds: true, fade: false, spread: false, hidden: [], opacity: {},
});

/** A kept view as it may be used: unknown keys dropped, each value checked, defaults for the rest. */
export function cleanView(raw) {
  const v = raw && typeof raw === 'object' ? raw : {};
  const bool = (key) => (typeof v[key] === 'boolean' ? v[key] : VIEW_DEFAULTS[key]);
  const hidden = Array.isArray(v.hidden) ? [...new Set(v.hidden.filter((s) => typeof s === 'string' && s))] : [];
  const opacity = {};
  for (const [source, value] of Object.entries(v.opacity && typeof v.opacity === 'object' ? v.opacity : {})) {
    const n = Number(value);
    if (source && Number.isFinite(n) && n < 1) opacity[source] = Math.round(Math.min(1, Math.max(0.05, n)) * 100) / 100;
  }
  return {
    axes: bool('axes'), cubes: CUBE_MODES.includes(v.cubes) ? v.cubes : VIEW_DEFAULTS.cubes, ortho: bool('ortho'),
    bounds: bool('bounds'), fade: bool('fade'), spread: bool('spread'), hidden, opacity,
  };
}

export function readView(storage) {
  try {
    return cleanView(JSON.parse(storage?.getItem?.(VIEW_KEY) || 'null'));
  } catch {
    return cleanView(null);
  }
}

export function writeView(storage, view) {
  try {
    storage?.setItem?.(VIEW_KEY, JSON.stringify(cleanView(view)));
  } catch {
    // A full or refused store keeps the view for this visit only.
  }
}

// -- a site admin's own placement (Save for me only, 2.188.0) ---------------------------------
// The server keeps it under the admin's sign-in and answers them with it: `/api/volumes` gives
// their own placement, Flatten and grid in the volume's usual fields, with `private_at` (when it
// was saved) and `published` (everyone's).  Everyone else gets everyone's, with neither.

/** What the page says beside a volume this person keeps their own placement of. */
export const PRIVATE_TAG = 'Only you see this';

/** Whether this person keeps their own placement of `volume` (a `/api/volumes` entry). */
export function isPrivate(volume) {
  return typeof volume?.private_at === 'string' && volume.private_at !== '';
}

/** Everyone's `{ placement, flatten, flatten_grid }` of `volume`: `published` while it is private. */
export function publishedOf(volume) {
  const from = isPrivate(volume) && volume.published && typeof volume.published === 'object'
    ? volume.published : volume || {};
  return { placement: from.placement ?? null, flatten: from.flatten ?? null, flatten_grid: from.flatten_grid ?? null };
}

/**
 * The 3D render's chip while a volume with cells in view is drawn with this person's own
 * placement: '' when none is.  `sources` are the volumes in view.
 */
export function privateChipText(volumes, sources) {
  const named = [...new Set(sources || [])]
    .map((source) => (volumes || []).find((v) => v.name === source))
    .filter(isPrivate)
    .map((v) => v.display_name || v.name);
  if (!named.length) return '';
  return `Only you see ${named.length === 1 ? `${named[0]}’s placement` : `the placement of ${named.join(', ')}`}`
    + ' (Settings → Volume alignment)';
}
