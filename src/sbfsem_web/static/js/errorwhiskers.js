// Error whiskers: an error map's rim error drawn as geometry.
//
// A color says a rim is off; a whisker says which way and by how much.  From every displayed rim
// point whose error is past the tolerance, a line runs in the annotation's own section plane,
// square to its rim: outward where the render encloses the point (the surface is too big there),
// inward where it does not (too small), `gain` times as long as the error, so a 0.1 µm miss reads
// at a zoom where 0.1 µm is under a pixel.
//
// The direction is the rim's normal in its section plane, not the line to the nearest surface
// point: the server sends each rim point's distance, not where the surface is.  Under a cap, where
// the nearest surface lies above or below the section, the whisker still lies in the plane.
//
// Pure.  Distances in µm, in the cell's frame; X and Y span the section plane, Z is across it.

/** How many times its error a whisker is drawn long, to start. */
export const WHISKER_GAIN = 5;

/**
 * Each rim point's outward direction in its section plane: two numbers a point (0, 0 where there
 * is none).  `ring` says which annotation a point is on; one annotation's points are consecutive
 * and run around it, either way round.  With three or more points the direction is square to the
 * line between the point's two neighbors, turned away from the inside (by the way the points
 * run); with two, away from the other; one point has none.
 */
export function rimNormals(xyz, ring) {
  const n = Math.min(Math.floor((xyz?.length ?? 0) / 3), ring?.length ?? 0);
  const out = new Float32Array(n * 2);
  let start = 0;
  for (let i = 1; i <= n; i += 1) {
    if (i < n && ring[i] === ring[start]) continue;
    const m = i - start;
    const X = (k) => xyz[3 * (start + ((k % m) + m) % m)];
    const Y = (k) => xyz[3 * (start + ((k % m) + m) % m) + 1];
    if (m >= 3) {
      let area = 0;
      for (let k = 0; k < m; k += 1) area += X(k) * Y(k + 1) - X(k + 1) * Y(k);
      const turn = area >= 0 ? 1 : -1;   // counter-clockwise: the outside is to the right of the way round
      for (let k = 0; k < m; k += 1) {
        const tx = X(k + 1) - X(k - 1);
        const ty = Y(k + 1) - Y(k - 1);
        const len = Math.hypot(tx, ty);
        if (!(len > 0)) continue;
        out[2 * (start + k)] = (turn * ty) / len;
        out[2 * (start + k) + 1] = (-turn * tx) / len;
      }
    } else if (m === 2) {
      const dx = X(1) - X(0);
      const dy = Y(1) - Y(0);
      const len = Math.hypot(dx, dy);
      if (len > 0) {
        out[2 * start] = -dx / len; out[2 * start + 1] = -dy / len;
        out[2 * start + 2] = dx / len; out[2 * start + 3] = dy / len;
      }
    }
    start = i;
  }
  return out;
}

/**
 * The whiskers of a measurement: `{ positions, source, n }`, six numbers a whisker (from the rim
 * point to `gain` times its error along its normal: outward when `signed` is positive, inward
 * when negative) and `source`, the rim point each is of, so the colors follow the rims'.  A point
 * within `tolerance` of the surface, or nearer than `threshold` (Hide within), has none.
 */
export function rimWhiskers(xyz, signed, ring, { gain = WHISKER_GAIN, tolerance = 0, threshold = 0 } = {}) {
  const n = Math.min(Math.floor((xyz?.length ?? 0) / 3), signed?.length ?? 0, ring?.length ?? 0);
  const normals = rimNormals(xyz, ring);
  const least = Math.max(tolerance, threshold, 0);
  const keep = [];
  for (let i = 0; i < n; i += 1) {
    const d = signed[i];
    if (!Number.isFinite(d) || !(Math.abs(d) > least)) continue;
    if (normals[2 * i] === 0 && normals[2 * i + 1] === 0) continue;
    keep.push(i);
  }
  const positions = new Float32Array(keep.length * 6);
  keep.forEach((i, k) => {
    const reach = signed[i] * gain;
    positions[6 * k] = xyz[3 * i]; positions[6 * k + 1] = xyz[3 * i + 1]; positions[6 * k + 2] = xyz[3 * i + 2];
    positions[6 * k + 3] = xyz[3 * i] + normals[2 * i] * reach;
    positions[6 * k + 4] = xyz[3 * i + 1] + normals[2 * i + 1] * reach;
    positions[6 * k + 5] = xyz[3 * i + 2];
  });
  return { positions, source: Int32Array.from(keep), n: keep.length };
}

/**
 * The whiskers' colors: each solid in its side's color, `big` (three numbers) where its rim
 * point's error is positive and `small` where negative.  The length says how far; a color faded by
 * the size too would leave the short ones unseen.  Written into `out` when it fits.
 */
export function whiskerColors(whiskers, signed, { big, small }, out = null) {
  const colors = out && out.length === whiskers.n * 4 ? out : new Float32Array(whiskers.n * 4);
  for (let k = 0; k < whiskers.n; k += 1) {
    const c = signed[whiskers.source[k]] >= 0 ? big : small;
    colors[4 * k] = c[0]; colors[4 * k + 1] = c[1]; colors[4 * k + 2] = c[2]; colors[4 * k + 3] = 1;
  }
  return colors;
}
