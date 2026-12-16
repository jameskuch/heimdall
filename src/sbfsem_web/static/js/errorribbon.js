// The error ribbon: an error map read at any zoom.
//
// A painted surface shows its error only where it is wide enough on the screen, and at a
// whole-cell zoom a dendrite is a few pixels wide.  The ribbon draws the same measurement along
// the cell's skeleton instead, a set number of screen pixels wide: every link of the skeleton in
// the color of the error measured beside it (the surface's vertices and the annotations' rim
// points nearest that link), too big or too small, whichever is farther off: its mean on that
// side, or its worst.  Measured on Inferior Monkey c1178 (Hybrid, 2,218 links with points): the
// worst of a link is 0.35 µm at the median against the vertices' own 0.11 µm, so by the worst 37 %
// of the links are drawn solid and the ribbon is one color; the mean is the default.
//
// Pure: `skeletonLinks` flattens the skeleton, `linkErrors` gives each link its worst error on
// each side, `ribbonOf` puts the two together in the order they are drawn (the worst last, so on
// top), and `ribbonValues` is what the page's paint colors.  Distances in µm, in the cell's frame.

/** The grid's cell, in µm: a point is given to a link at most `RINGS` cells away. */
export const CELL_UM = 2;
/** How many cells around its own a point looks for a link. */
export const RINGS = 2;
/** The most points read from one set (the surface's vertices, taken evenly when there are more). */
export const MAX_POINTS = 400_000;
/** The least opacity a link is drawn at, so the ribbon stays a line where the surface agrees. */
export const RIBBON_FLOOR = 0.3;

/** A skeleton's links as LineSegments' layout: six numbers a link (x0 y0 z0 x1 y1 z1). */
export function skeletonLinks(skeleton) {
  const out = [];
  for (const segment of skeleton?.segments ?? []) {
    const pts = segment.points_um ?? [];
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      if (![...a, ...b].every(Number.isFinite)) continue;
      out.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    }
  }
  return Float32Array.from(out);
}

/**
 * Each link's error on each side: `big[i]` the largest signed distance among the points
 * nearest link i (0 when none is positive), `small[i]` the most negative (0 when none), `count[i]`
 * how many points it was given, and `meanBig[i]` and `meanSmall[i]` the mean over all of them of
 * the distance on that side (a point on the other side counting 0; `meanSmall` is negative).  `sets` is `[{ xyz, values }]`: flat points and a signed distance
 * each.  A point farther than `rings` cells of `cell` µm from every link is left out.
 */
export function linkErrors(links, sets, { cell = CELL_UM, rings = RINGS, maxPoints = MAX_POINTS } = {}) {
  const n = Math.floor((links?.length ?? 0) / 6);
  const big = new Float32Array(n);
  const small = new Float32Array(n);
  const count = new Int32Array(n);
  const sumBig = new Float64Array(n);
  const sumSmall = new Float64Array(n);
  const answer = () => ({
    big, small, count,
    meanBig: Float32Array.from(sumBig, (v, i) => (count[i] ? v / count[i] : 0)),
    meanSmall: Float32Array.from(sumSmall, (v, i) => (count[i] ? v / count[i] : 0)),
  });
  if (!n) return answer();
  // Samples along every link, no farther apart than half a cell.
  const sx = []; const sy = []; const sz = []; const owner = [];
  let lo = [Infinity, Infinity, Infinity];
  for (let i = 0; i < n; i += 1) {
    const o = 6 * i;
    const dx = links[o + 3] - links[o]; const dy = links[o + 4] - links[o + 1]; const dz = links[o + 5] - links[o + 2];
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / (cell / 2)));
    for (let k = 0; k <= steps; k += 1) {
      const t = k / steps;
      const x = links[o] + dx * t; const y = links[o + 1] + dy * t; const z = links[o + 2] + dz * t;
      sx.push(x); sy.push(y); sz.push(z); owner.push(i);
      lo = [Math.min(lo[0], x), Math.min(lo[1], y), Math.min(lo[2], z)];
    }
  }
  // The samples by grid cell.  Cells are numbered from `rings` below the lowest sample, so a
  // point's neighbors never go negative on an axis that holds samples.
  const at = (v, axis) => Math.floor((v - lo[axis]) / cell) + rings;
  let nx = 0; let ny = 0;
  for (let s = 0; s < sx.length; s += 1) {
    nx = Math.max(nx, at(sx[s], 0)); ny = Math.max(ny, at(sy[s], 1));
  }
  nx += rings + 2; ny += rings + 2;
  const keyOf = (ix, iy, iz) => ix + nx * (iy + ny * iz);
  const grid = new Map();
  for (let s = 0; s < sx.length; s += 1) {
    const key = keyOf(at(sx[s], 0), at(sy[s], 1), at(sz[s], 2));
    const list = grid.get(key);
    if (list) list.push(s); else grid.set(key, [s]);
  }
  for (const { xyz, values } of sets ?? []) {
    const m = Math.min(Math.floor((xyz?.length ?? 0) / 3), values?.length ?? 0);
    const stride = Math.max(1, Math.ceil(m / maxPoints));
    for (let p = 0; p < m; p += stride) {
      const v = values[p];
      const x = xyz[3 * p]; const y = xyz[3 * p + 1]; const z = xyz[3 * p + 2];
      if (!Number.isFinite(v) || !Number.isFinite(x + y + z)) continue;
      const ix = at(x, 0); const iy = at(y, 1); const iz = at(z, 2);
      if (ix < 0 || iy < 0 || iz < 0 || ix >= nx || iy >= ny) continue;
      let best = -1; let bestD = Infinity;
      for (let r = 1; r <= rings && best < 0; r += 1) {
        for (let a = -r; a <= r; a += 1) {
          for (let b = -r; b <= r; b += 1) {
            for (let c = -r; c <= r; c += 1) {
              const list = grid.get(keyOf(ix + a, iy + b, iz + c));
              if (!list) continue;
              for (const s of list) {
                const d = (sx[s] - x) ** 2 + (sy[s] - y) ** 2 + (sz[s] - z) ** 2;
                if (d < bestD) { bestD = d; best = s; }
              }
            }
          }
        }
      }
      if (best < 0) continue;
      const i = owner[best];
      count[i] += 1;
      if (v > big[i]) big[i] = v;
      if (v < small[i]) small[i] = v;
      if (v > 0) sumBig[i] += v; else sumSmall[i] += v;
    }
  }
  return answer();
}

/**
 * The ribbon of a measurement: the links in the order they are drawn, the one farthest off last
 * (so on top), with each side's worst and mean beside it.
 * `{ positions, big, small, meanBig, meanSmall, count, n }`.
 */
export function ribbonOf(links, sets, options = {}) {
  const found = linkErrors(links, sets, options);
  const n = found.big.length;
  const order = Array.from({ length: n }, (_, i) => i);
  const worst = (i) => Math.max(found.big[i], -found.small[i]);
  order.sort((a, b) => worst(a) - worst(b) || a - b);
  const positions = new Float32Array(n * 6);
  const big = new Float32Array(n);
  const small = new Float32Array(n);
  const meanBig = new Float32Array(n);
  const meanSmall = new Float32Array(n);
  const count = new Int32Array(n);
  order.forEach((i, k) => {
    positions.set(links.subarray(6 * i, 6 * i + 6), 6 * k);
    big[k] = found.big[i]; small[k] = found.small[i]; count[k] = found.count[i];
    meanBig[k] = found.meanBig[i]; meanSmall[k] = found.meanSmall[i];
  });
  return { positions, big, small, meanBig, meanSmall, count, n };
}

/**
 * One signed distance a link, for the map's paint: the side farther off, too big when they tie,
 * by each side's mean (`stat` 'mean') or its worst ('worst').  Written into `out` when it fits.
 */
export function ribbonValues(ribbon, out = null, stat = 'mean') {
  const values = out && out.length === ribbon.n ? out : new Float32Array(ribbon.n);
  const up = stat === 'worst' ? ribbon.big : ribbon.meanBig;
  const down = stat === 'worst' ? ribbon.small : ribbon.meanSmall;
  for (let i = 0; i < ribbon.n; i += 1) values[i] = up[i] >= -down[i] ? up[i] : down[i];
  return values;
}

/** The paint's colors with the ribbon's least opacity: a link that agrees stays a line. Changes `rgba`. */
export function ribbonAlpha(rgba, floor = RIBBON_FLOOR) {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < floor) rgba[i] = floor;
  return rgba;
}
