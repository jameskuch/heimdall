// What the 3D render's error map paints, from a measurement and the look (2.130.0): the error in
// µm or as a share of the local radius, and the surface that lies between annotated sections told
// apart from the surface that is wrong.  Pure: no page, no renderer.
//
// A vertex is "between annotations" when it reads too big and its gap along Z to its nearest
// annotation is past the tolerance (half the gap between annotated sections): it lies outside
// that annotation's slab, on a section no annotation of this stretch holds.  Its distance is then
// mostly how far the next annotation is, not how wrong the surface is.  On Inferior Monkey c1178
// (Hybrid) that is 53 % of the surface and 89 % of the area that reads too big.

import { signedErrorAlpha } from './errorpaint.js';

/** A radius under this (µm) divides as this: an annotation a few pixels across is not a divisor. */
export const MIN_RADIUS_UM = 0.02;
export const MEASURES = Object.freeze(['um', 'radius']);
export const SPANS = Object.freeze(['error', 'mark', 'plain']);
/** Most values looked at for a scale; more are thinned evenly. */
const SCALE_SAMPLE = 200000;

/** The radius of each vertex's nearest annotation (the server's `vertex_radius_um`), or null. */
export function vertexRadii(dev) {
  const r = dev?.vertex_radius_um;
  return r?.length && r.length === dev.vertex_signed_um?.length ? r : null;
}

/** The radius of each displayed rim point's own annotation, or null where the result cannot say. */
export function rimRadii(dev) {
  const n = dev?.rim_signed_um?.length ?? 0;
  const ring = dev?.rim_ring;
  const radius = dev?.annotations?.radius;
  if (!n || ring?.length !== n || !radius?.length) return null;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const r = radius[ring[i]];
    if (!(r >= 0)) return null;
    out[i] = r;
  }
  return out;
}

/**
 * Signed distances (µm) as shares of a radius: each over its own radius (at least `MIN_RADIUS_UM`).
 * One within ±`tolerance` µm is 0: the tolerance is a distance, and stays one.  NaN stays NaN.
 */
export function relativeValues(signed, radii, tolerance = 0, out = null) {
  const n = signed.length;
  const values = out && out.length === n ? out : new Float32Array(n);
  const tol = tolerance > 0 ? tolerance : 0;
  for (let i = 0; i < n; i += 1) {
    const v = signed[i];
    values[i] = Math.abs(v) <= tol ? 0 : v / Math.max(radii[i], MIN_RADIUS_UM);
  }
  return values;
}

/** The 98th percentile of the sizes of every finite value in `sets`, pooled: a map's own scale. */
export function ownScale(sets, q = 0.98) {
  let total = 0;
  for (const set of sets) total += set?.length ?? 0;
  if (!total) return 1;
  const stride = Math.max(1, Math.ceil(total / SCALE_SAMPLE));
  const sizes = [];
  for (const set of sets) {
    for (let i = 0; i < (set?.length ?? 0); i += stride) {
      const a = Math.abs(set[i]);
      if (Number.isFinite(a)) sizes.push(a);
    }
  }
  if (!sizes.length) return 1;
  const sorted = Float64Array.from(sizes).sort();
  return Math.max(sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))], 1e-6);
}

/**
 * Which vertices lie between annotations: 1 where the vertex reads too big past `tolerance` (µm)
 * and its gap along Z to its nearest annotation (`axial_um`) is past it too.  Null where the result
 * has no `axial_um` for every vertex, or no tolerance.
 */
export function betweenMask(dev, tolerance) {
  const signed = dev?.vertex_signed_um;
  const axial = dev?.axial_um;
  const n = signed?.length ?? 0;
  if (!n || axial?.length !== n || !(tolerance > 0)) return null;
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) mask[i] = signed[i] > tolerance && axial[i] > tolerance ? 1 : 0;
  return mask;
}

/**
 * How much of the surface lies between annotations: `share` of the area (`areas`, one a vertex),
 * and `ofBig`, of the area that reads too big past `tolerance`.  Null without a mask.
 */
export function betweenShares(mask, signed, areas, tolerance) {
  if (!mask || areas?.length !== mask.length) return null;
  let all = 0;
  let big = 0;
  let between = 0;
  for (let i = 0; i < mask.length; i += 1) {
    const a = areas[i];
    all += a;
    if (signed[i] > tolerance) big += a;
    if (mask[i]) between += a;
  }
  return { share: all > 0 ? between / all : 0, ofBig: big > 0 ? between / big : 0 };
}

/** `values` with every masked one 0 (drawn as agreeing). */
export function maskedValues(values, mask, out = null) {
  const n = values.length;
  const kept = out && out.length === n ? out : new Float32Array(n);
  for (let i = 0; i < n; i += 1) kept[i] = mask[i] ? 0 : values[i];
  return kept;
}

/**
 * The masked vertices of a painted map (`rgba`, four numbers a vertex) in one color: `hex`, as
 * opaque as their own value (`values`, unmasked) would have been under the map's rule, so a span
 * far from every annotation is solid and one just past a slab faint.
 */
export function paintBetween(rgba, values, mask, scale, opts, hex, opacity = 1) {
  const m = /^#[0-9a-f]{6}$/i.test(String(hex)) ? String(hex) : '#3fae7a';
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(m.slice(i, i + 2), 16) / 255);
  for (let i = 0; i < mask.length; i += 1) {
    if (!mask[i]) continue;
    rgba[4 * i] = r;
    rgba[4 * i + 1] = g;
    rgba[4 * i + 2] = b;
    rgba[4 * i + 3] = signedErrorAlpha(values[i], scale, opts) * opacity;
  }
  return rgba;
}

/**
 * What a map paints from its result under a look: `surface` and `rims` (the values the colors are
 * made from, in `unit`: 'um' or 'r', shares of the local radius), `raw` (the surface's values
 * before any span was taken out), `mask` (the vertices between annotations, or null), `spans` (how
 * they are drawn: 'error', 'mark' or 'plain'), `tolerance` (what the paint is given: 0 for shares,
 * which are 0 within it already) and `scale` (the map's own, in `unit`).
 * `relative` asks for shares; a result without the radii stays in µm.
 */
export function mapValues(dev, { relative = false, spans = 'error', tolerance = 0 } = {}) {
  const radii = relative ? vertexRadii(dev) : null;
  const rimSigned = dev.rim_signed_um?.length ? dev.rim_signed_um : null;
  const rimR = radii && rimSigned ? rimRadii(dev) : null;
  const unit = radii && (!rimSigned || rimR) ? 'r' : 'um';
  const raw = unit === 'r' ? relativeValues(dev.vertex_signed_um, radii, tolerance) : dev.vertex_signed_um;
  const rims = unit === 'r' && rimSigned ? relativeValues(rimSigned, rimR, tolerance) : rimSigned;
  const mask = betweenMask(dev, Number(dev.signed?.tolerance_um));
  const how = mask && SPANS.includes(spans) ? spans : 'error';
  const surface = how === 'error' ? raw : maskedValues(raw, mask);
  const own = unit === 'r' ? ownScale([surface, rims])
    : Number(dev.signed_scale_um ?? dev.scale_um) > 0 ? Number(dev.signed_scale_um ?? dev.scale_um) : 1;
  return { unit, raw, surface, rims, mask, spans: how, tolerance: unit === 'r' ? 0 : tolerance, scale: own };
}
