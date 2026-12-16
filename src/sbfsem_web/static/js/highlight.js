// How a selection ring looks as it is chosen and as it settles (render3d.js draws it).
// Plain functions, so node can run them (tests/js/test_highlight.mjs).
//
// A selected ring is a solid tube along the annotation inside a wider, additive glow.
// It was drawn at one strength, and that strength was a lot: three times the tube's
// radius at 30 % opacity, which dozens of rings side by side only added up (the report
// of 2026-10-16: "overly large / emphasized").  It is now drawn at that strength when
// it is chosen, which is what says "this is the one", and settles within a second and
// a half to a calmer one: the tube four fifths as thick, the glow two thirds as wide
// and as bright.  A ring that is only redrawn (the zoom changed, a menu row was
// previewed) is drawn settled at once, and so is every ring for someone who asks
// their system for less motion.

/** How long a chosen ring is held at full strength, and how long it then takes to settle. */
export const HOLD_MS = 350;
export const SETTLE_MS = 900;

/** The tube's radius, the glow's radius (both in units of the tube's base radius) and the glow's opacity. */
const CHOSEN = Object.freeze({ core: 1, glow: 3, alpha: 0.3 });
const SETTLED = Object.freeze({ core: 0.8, glow: 2, alpha: 0.2 });
/** Dozens of rings at a time (the skeleton check's) each get a fainter glow: 0.12 where a ring has 0.3. */
const NODES_ALPHA = 0.4;

/** 0 while a ring is held at full strength, then an ease-out up to 1 (settled). */
export function settleProgress(elapsedMs, hold = HOLD_MS, settle = SETTLE_MS) {
  if (!(elapsedMs > hold)) return 0;
  const t = Math.min(1, (elapsedMs - hold) / settle);
  return 1 - (1 - t) ** 3;
}

/**
 * The look at `progress` (0 chosen .. 1 settled): `core` is the tube's radius and `glow` the
 * glow's, both as multiples of the base radius the caller works out from the zoom and the
 * ring's stroke; `alpha` is the glow's opacity.
 */
export function highlightLook(progress, kind = 'annotation') {
  const p = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 1));
  const mix = (from, to) => from + (to - from) * p;
  return {
    core: mix(CHOSEN.core, SETTLED.core),
    glow: mix(CHOSEN.glow, SETTLED.glow),
    alpha: mix(CHOSEN.alpha, SETTLED.alpha) * (kind === 'nodes' ? NODES_ALPHA : 1),
  };
}

/** Does this kind of highlight pulse when chosen?  The skeleton check's rings come dozens at a time. */
export function pulses(kind) {
  return kind !== 'nodes';
}

// Over an opaque surface (2.160.0, the user's ask of 2026-12-16: "When the opacity of a
// surface is 1.0, only show the back side of annotations (even selected ones) as dashed
// lines").  A chosen ring was drawn over everything, so at opacity 1 its far half lay
// on the surface as brightly as its near half, and turning the view could not tell them
// apart.  Over an opaque surface the part in front of it is drawn solid, with its glow,
// and the part behind it dashed, without one.  Behind is decided by depth: a ring under
// an overhang of its own cell, or behind another cell, is dashed too.

/**
 * Whether a highlight of this kind is drawn solid in front of an opaque surface and dashed
 * behind it: an annotation's ring or outline.  Not a skeleton branch, which lies inside its
 * cell and would be dashed from end to end, nor the skeleton check's rings and links,
 * drawn over everything to be found.
 */
export function splitsAtSurface(kind) {
  return kind !== 'skeleton' && kind !== 'nodes';
}

/** The most, in microns, a ring may lie under the surface and still count as in front. */
export const SIDE_LIFT_MAX_UM = 1;

/**
 * How far toward the viewer, in microns, a ring is moved before its depth is tested
 * against the surface.  A ring lies on the annotated rim, which the surface encloses
 * by tens of nanometres (more where it is smoothed), so tested where it is, its near
 * half sank into the surface.  Half the ring's own radius: a side view then keeps it
 * solid to a little past each side (|cos θ| < 1/4, where the surface in front of the
 * far half is 2r|cos θ| away), and dashes the rest of the far half.  Never under
 * twice the tube's radius (`coreUm`), never over `SIDE_LIFT_MAX_UM`.
 */
export function sideLiftUm(radiusUm, coreUm = 0) {
  const r = Number.isFinite(radiusUm) && radiusUm > 0 ? radiusUm : 0;
  const least = Number.isFinite(coreUm) && coreUm > 0 ? 2 * coreUm : 0;
  return Math.min(SIDE_LIFT_MAX_UM, Math.max(0.5 * r, least));
}

/**
 * A dash and its gap, in screen pixels, and the dash's share of them: at least
 * `DASH_PERIOD_PX`, and `DASH_WIDTHS` times the tube's width, so a thick tube's dashes read as
 * dashes and not as beads (12 px on c943's ring at 10 px wide was a row of ticks).
 */
export const DASH_PERIOD_PX = 16;
export const DASH_WIDTHS = 4;
export const DASH_ON = 0.6;
/** The dashed part is this share of the solid tube's radius: a lighter line than the near half. */
export const BEHIND_RADIUS = 0.7;

/**
 * How many dashes a tube `lengthUm` long and `widthPx` wide on the screen is cut into, at
 * `umPerPixel` microns a screen pixel (the zoom the ring is drawn for; it is drawn again when
 * the zoom changes much).  At least 4, so a ring smaller than a few periods still reads as dashed.
 */
export function dashCount(lengthUm, umPerPixel, widthPx = 0) {
  if (!(lengthUm > 0) || !(umPerPixel > 0)) return 0;
  const period = Math.max(DASH_PERIOD_PX, DASH_WIDTHS * (Number.isFinite(widthPx) && widthPx > 0 ? widthPx : 0));
  return Math.max(4, Math.round(lengthUm / (period * umPerPixel)));
}

/** The mean distance, in the points' units, of a closed path's points from their centroid. */
export function ringRadius(points) {
  const n = points?.length || 0;
  if (n < 3) return 0;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const p of points) { cx += p.x; cy += p.y; cz += p.z; }
  cx /= n; cy /= n; cz /= n;
  let sum = 0;
  for (const p of points) sum += Math.hypot(p.x - cx, p.y - cy, p.z - cz);
  return sum / n;
}
