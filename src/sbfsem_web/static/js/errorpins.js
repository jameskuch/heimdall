// The 3D render's error map: its worst spots as a numbered list (2.139.0; drawn as pins on the cell
// as well until 2.157.0).  Pure: no page, no renderer.
//
// The spots are the server's `signed_spots` (the places that carry the most error past the
// tolerance on each side, no two of a side within 2 µm).  A too-big spot is read from the surface,
// and most of the surface that reads too big lies between annotated sections (errorvalues.js), so
// each such spot is told apart: `between` when the surface vertex it stands on is.  Drawn as the
// map's Between choice says: as error, in that surface's own color, or left out.  The names keep
// the word pin from when they were drawn.

import { worstSpots } from './errorpaint.js';

/** Most rows listed. */
export const PIN_COUNT = 10;

/** The index of the vertex of `vertices` (flat x, y, z) nearest `xyz`, or -1 with none. */
export function nearestVertex(vertices, xyz) {
  const n = Math.floor((vertices?.length ?? 0) / 3);
  let best = -1;
  let least = Infinity;
  for (let i = 0; i < n; i += 1) {
    const dx = vertices[3 * i] - xyz[0];
    const dy = vertices[3 * i + 1] - xyz[1];
    const dz = vertices[3 * i + 2] - xyz[2];
    const d = dx * dx + dy * dy + dz * dz;
    if (d < least) { least = d; best = i; }
  }
  return best;
}

/**
 * Each of a result's spots with whether it lies between annotated sections: the server's spots in
 * their order (errorpaint.js `worstSpots`, every one of them), a too-big one `between` when `mask`
 * (errorvalues.js `betweenMask`) marks the vertex of `vertices` it stands on.  Made once a result:
 * the search is every vertex for every too-big spot.
 */
export function classifySpots(dev, vertices, mask) {
  const { rows } = worstSpots(dev?.signed_spots, { count: Infinity });
  return rows.map((row) => {
    let between = false;
    if (row.side > 0 && mask && vertices?.length === 3 * mask.length) {
      const at = nearestVertex(vertices, row.xyz);
      between = at >= 0 && mask[at] === 1;
    }
    return { ...row, between };
  });
}

/**
 * The pins to draw from classified spots: those whose worst is under `threshold` (Hide within, µm;
 * 0 for none) left out, as the map ghosts all of such a spot.  How the map draws the surface between
 * annotations (`spans`) decides the rest.  'error': the server's order, largest first.  'mark': the
 * spots on annotated sections first, then those between annotations, each in the server's order,
 * since a spot between annotations says how far the next annotation is and would otherwise fill the
 * list (on Inferior Monkey c1178 all twelve too-big spots are).  'plain': those between annotations
 * left out, as the map draws that surface as agreeing.  At most `count`, numbered 1 up.
 * `hidden` counts what Hide within left out, `between` the spots between annotations not drawn.
 */
export function errorPins(spots, { spans = 'error', threshold = 0, count = PIN_COUNT } = {}) {
  const shown = [];
  let hidden = 0;
  for (const spot of spots ?? []) {
    if (threshold > 0 && !(spot.max >= threshold)) hidden += 1;
    else shown.push(spot);
  }
  const on = spans === 'error' ? shown : shown.filter((s) => !s.between);
  const off = spans === 'mark' ? shown.filter((s) => s.between) : [];
  const ordered = [...on, ...off].slice(0, count);
  const pins = ordered.map((spot, k) => ({ ...spot, n: k + 1 }));
  const between = spans === 'error' ? 0 : shown.filter((s) => s.between).length - pins.filter((p) => p.between).length;
  return { pins, hidden, between };
}

/** The color of a pin under a look: its side's, or the between surface's own where the map draws that. */
export function pinColor(pin, look, spans = look.spans) {
  if (pin.between && spans === 'mark') return look.spanColor;
  return pin.side > 0 ? look.bigColor : look.smallColor;
}

const um = (v) => (Number.isFinite(v) ? v.toFixed(v < 0.1 ? 3 : 2) : '—');

/** A pin's row in the legend's list. */
export function pinText(pin) {
  return `${pin.n}. ${pin.side > 0 ? 'too big' : 'too small'} · to ${um(pin.max)} µm`
    + (pin.section !== null ? ` · section ${pin.section}` : '')
    + (pin.between ? ' · between annotations' : '');
}

/** A pin's hover help: what the spot is, with its annotation named with its volume. */
export function pinHelp(pin, { volume = '', tolerance = null } = {}) {
  const tol = tolerance > 0 ? `±${um(tolerance)} µm` : 'the tolerance';
  return 'Fly here; the Section view, when open, goes to this section. Within 2 µm of this point '
    + (pin.side > 0 ? 'the render is too big: its surface lies outside the annotations'
      : 'the render is too small: it stops short of the annotations\' rims')
    + `, by ${um(pin.mean)} µm on average where it is past ${tol} and ${um(pin.max)} µm at worst. `
    + (pin.between ? 'The surface here lies between annotated sections: its nearest annotation is on another '
      + 'section, so this is mostly how far that annotation is, not how wrong the surface is. ' : '')
    + (pin.annotationId !== null
      ? `Annotation ${volume} ${pin.annotationId}${pin.section !== null ? `, section ${pin.section},` : ''} `
        + 'accounts for most of it.' : '');
}
