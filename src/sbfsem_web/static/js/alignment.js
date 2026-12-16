// Volume alignment (2.113.0): a site admin's utility in Settings that places each volume for
// everyone (docs/context/volume-alignment-plan-2026-12-16.md, stage 1).  This module is its pure
// half, so node can test it: the quarter turns, Invert Z, whether a draft differs from what is
// saved, the colors the bare-bones view gives each volume, and the cells that view keeps in this
// browser.  The view itself, with its Renderer3D, is alignview.js.
//
// A placement is placement.js's: x_world = R · (S · (x − a)) + a + t, nine degrees of freedom
// (Move, Turn, Scale along X, Y and Z) about an anchor.  Display only: no mesh is built again and
// every measurement stays in the volume's own µm.

import { IDENTITY, linearMatrix, normalizePlacement, samePlacement } from './placement.js';

/** Where this browser keeps the bare-bones view's cells: `[{ source, id }]`. */
export const CELLS_KEY = 'sbfsem:alignment-cells';

/** The most cells the bare-bones view holds at once. */
export const MAX_CELLS = 24;

/**
 * One color per volume in the bare-bones view, in the order volumes first appear in it: distinct
 * on the light and the dark background.
 */
export const VOLUME_COLORS = Object.freeze([
  '#2f6fed', '#e0702b', '#2a9d5c', '#c2338a', '#8a5cd6', '#b8901c', '#1f9bb5', '#d04545',
]);

/** A volume's color: its place among the volumes in view. */
export function volumeColor(index) {
  const n = VOLUME_COLORS.length;
  return VOLUME_COLORS[((Math.trunc(index) % n) + n) % n];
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
