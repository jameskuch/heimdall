// The Settings tab's layout as a person arranges it (2.147.0, asked for 2026-12-16): which of the
// three regions each section is in (the left column, the right column, or the full width under
// both), in what order, how wide the left column is, and how tall a section's body is where the
// person has set it.  Kept in this browser between visits.  This module is the pure half, so node
// can test it; settings.js draws it and takes the drags and keys.
//
// A section is named by its drawer's name in settings.js (`you`, `server`, ...).  A section the
// layout does not name (one added in a later release, or Activity and Volume alignment for a site
// admin whose layout was made before) goes where the default puts it.

/** Where this browser keeps the layout. */
export const LAYOUT_KEY = 'sbfsem:settings-layout';

/** The regions, in the order ← and → step through them. */
export const REGIONS = Object.freeze(['left', 'right', 'wide']);

/** The left column's share of the width the two columns have: its default, least and most. */
export const SPLIT = Object.freeze({ default: 0.62, min: 0.3, max: 0.8 });

/** A section's body is never set shorter than this, nor taller than this, px. */
export const HEIGHT = Object.freeze({ min: 80, max: 4000 });

/** Every section, in the order they are made. */
export const SECTIONS = Object.freeze(['you', 'browser', 'server', 'activity', 'volumes', 'alignment', 'speeds',
  'correction-log', 'query']);

/**
 * The layout the tab starts with: as it was before it could be arranged (2.99.1).  A site admin's
 * (`admin`): This server with Activity under it on the right, every other section on the left.
 * Everyone else's: Your settings and This browser on the left, This server on the right, the rest
 * under both at the full width.
 */
export function defaultLayout(admin = false) {
  return admin
    ? { left: ['you', 'browser', 'volumes', 'alignment', 'speeds', 'correction-log', 'query'], right: ['server', 'activity'],
      wide: [], split: SPLIT.default, heights: {} }
    : { left: ['you', 'browser'], right: ['server', 'activity'],
      wide: ['volumes', 'alignment', 'speeds', 'correction-log', 'query'], split: SPLIT.default, heights: {} };
}

const clampSplit = (v) => {
  const x = Number(v);
  return Number.isFinite(x) ? Math.min(SPLIT.max, Math.max(SPLIT.min, Math.round(x * 1000) / 1000)) : SPLIT.default;
};

const cleanHeight = (v) => {
  const x = Math.round(Number(v));
  return Number.isFinite(x) && x > 0 ? Math.min(HEIGHT.max, Math.max(HEIGHT.min, x)) : null;
};

/**
 * `raw` made a layout of `sections` (default SECTIONS): each named once (its first place wins),
 * names not among them dropped, the ones it leaves out put where `defaultLayout(admin)` has them
 * (after the section the default puts before them in that region, else first), the split held to
 * SPLIT, heights to HEIGHT.  Anything that is not a layout is the default.
 */
export function cleanLayout(raw, { admin = false, sections = SECTIONS } = {}) {
  const fallback = defaultLayout(admin);
  if (!raw || typeof raw !== 'object') return fallback;
  const known = new Set(sections);
  const seen = new Set();
  const out = { left: [], right: [], wide: [], split: clampSplit(raw.split ?? SPLIT.default), heights: {} };
  for (const region of REGIONS) {
    for (const name of Array.isArray(raw[region]) ? raw[region] : []) {
      if (typeof name !== 'string' || !known.has(name) || seen.has(name)) continue;
      seen.add(name);
      out[region].push(name);
    }
  }
  for (const region of REGIONS) {
    fallback[region].forEach((name, i) => {
      if (seen.has(name) || !known.has(name)) return;
      seen.add(name);
      const before = fallback[region].slice(0, i).reverse().find((n) => out[region].includes(n));
      out[region].splice(before ? out[region].indexOf(before) + 1 : 0, 0, name);
    });
  }
  for (const name of sections) {
    if (!seen.has(name)) out.left.push(name);
  }
  if (raw.heights && typeof raw.heights === 'object') {
    for (const [name, value] of Object.entries(raw.heights)) {
      const h = cleanHeight(value);
      if (known.has(name) && h) out.heights[name] = h;
    }
  }
  return out;
}

/** The layout kept in `storage`, cleaned, or null when none is (the person never arranged one). */
export function readLayout(storage, options = {}) {
  let text = null;
  try { text = storage?.getItem(LAYOUT_KEY) ?? null; } catch { /* storage refused */ }
  if (text == null) return null;
  try { return cleanLayout(JSON.parse(text), options); } catch { return null; }
}

/** Keep `layout` (null: forget it, so the default is used again). */
export function writeLayout(storage, layout) {
  try {
    if (layout) storage?.setItem(LAYOUT_KEY, JSON.stringify(layout));
    else storage?.removeItem(LAYOUT_KEY);
  } catch { /* storage refused or full */ }
}

/** Where `name` is: `{ region, index }`, or null. */
export function placeOf(layout, name) {
  for (const region of REGIONS) {
    const index = layout[region].indexOf(name);
    if (index >= 0) return { region, index };
  }
  return null;
}

const copy = (layout) => ({ left: [...layout.left], right: [...layout.right], wide: [...layout.wide],
  split: layout.split, heights: { ...layout.heights } });

/**
 * `layout` with `name` moved to `region` at `index` (counted among the region's sections without
 * it; past the end is the end).
 */
export function moveSection(layout, name, region, index) {
  if (!REGIONS.includes(region) || !placeOf(layout, name)) return layout;
  const out = copy(layout);
  for (const r of REGIONS) out[r] = out[r].filter((n) => n !== name);
  const at = Math.max(0, Math.min(out[region].length, Math.trunc(Number(index) || 0)));
  out[region].splice(at, 0, name);
  return out;
}

/**
 * A key on a section's grip: ↑ and ↓ move it one place among the sections shown in its region
 * (`shown`, the names on screen: a hidden one is stepped over), ← and → to the region before or
 * after (at the same place, or the end), Home and End to its region's top and bottom.  The same
 * layout when the key moves nothing.
 */
export function stepSection(layout, name, key, shown = null) {
  const at = placeOf(layout, name);
  if (!at) return layout;
  const visible = (n) => !shown || shown.includes(n) || n === name;
  const list = layout[at.region].filter(visible);
  const i = list.indexOf(name);
  if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'Home' || key === 'End') {
    let to = key === 'ArrowUp' ? i - 1 : key === 'ArrowDown' ? i + 1 : key === 'Home' ? 0 : list.length - 1;
    to = Math.max(0, Math.min(list.length - 1, to));
    if (to === i) return layout;
    // Before the section now at `to` (after it, going down), as it is placed among them all.
    const rest = layout[at.region].filter((n) => n !== name);
    const neighbor = list[to];
    const index = rest.indexOf(neighbor) + (to > i ? 1 : 0);
    return moveSection(layout, name, at.region, index);
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const r = REGIONS.indexOf(at.region) + (key === 'ArrowLeft' ? -1 : 1);
    if (r < 0 || r >= REGIONS.length) return layout;
    const region = REGIONS[r];
    const there = layout[region].filter(visible);
    const index = i < there.length ? layout[region].indexOf(there[i]) : layout[region].length;
    return moveSection(layout, name, region, index);
  }
  return layout;
}

/**
 * Where a section dropped at height `y` goes in a region whose other sections shown span `rects`
 * (`[{ name, top, bottom }]`, top to bottom, the dragged one left out): before the first whose
 * middle is below `y`, as an index among `all` (the region's names without the dragged one).
 */
export function dropIndex(rects, y, all) {
  const next = rects.find((r) => y < (r.top + r.bottom) / 2);
  return next ? all.indexOf(next.name) : all.length;
}

/** `layout` with the left column's share `split` (held to SPLIT). */
export function withSplit(layout, split) {
  return { ...copy(layout), split: clampSplit(split) };
}

/** `layout` with `name`'s body `px` tall (held to HEIGHT), or as tall as it is (null). */
export function withHeight(layout, name, px) {
  const out = copy(layout);
  const h = px == null ? null : cleanHeight(px);
  if (h) out.heights[name] = h;
  else delete out.heights[name];
  return out;
}

/** Whether two layouts place and size everything alike. */
export function sameLayout(a, b) {
  if (!a || !b) return a === b;
  return REGIONS.every((r) => a[r].join('|') === b[r].join('|')) && a.split === b.split
    && JSON.stringify(Object.entries(a.heights).sort()) === JSON.stringify(Object.entries(b.heights).sort());
}
