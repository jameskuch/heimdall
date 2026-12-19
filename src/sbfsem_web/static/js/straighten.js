// Straighten (2.204.0, James, 2026-12-18, on Nasal Monkey c8's zigzag: "Build Straighten"):
// the picked annotations of a jagged stretch moved in X and Y toward a smooth curve through
// their neighbors along the skeleton, as ordinary manual moves.  The twin of
// sbfsem/core/straighten.py, whose docstring states the rule; both are held to
// tests/fixtures/straighten_cases.json.  Pure: no DOM, no three.js.
//
// In short: a picked branch point (3+ links), an unlinked annotation and a run's end at a tip
// stay put; the rest fall into runs of linked picks, each between two anchors (the unpicked or
// held annotations linked to its ends, never moved; the curve all but runs through them) and up
// to CONTEXT annotations beyond each, along the unbranched skeleton (context: data, never moved).  The run's X and Y minimize a penalized second
// difference along the chain with a reach of REACH_LINKS median links: a zigzag (two links)
// goes, a dendrite's own curve stays; a link longer than JUMP_LINKS median links counts as that
// long, and Tukey's weights let an annotation far off the curve (a misregistered section) move
// back alone.  Z never changes: an annotation is a disc on its section.
//
// Intensity (James, 2026-12-18): how far each annotation goes toward its target, 0 none, 1 all
// the way; the target is the curve, or the straight line through the run's anchors in X and Y
// (`target: 'line'`).  A drawn guide (an arrow or a curve, `guidePath`) is the third target:
// `ontoGuide` puts the picks' centers or edges on it as seen along the view it was drawn in.

export const REACH_LINKS = 2.0;
export const INTENSITY_DEFAULT = 1.0;
export const TARGETS = Object.freeze(['curve', 'line']);
export const ALIGNS = Object.freeze(['center', 'facing', 'left', 'right']);
export const GUIDE_SAMPLES = 16;
export const EDGE_ON = 0.2;
export const MIN_LINK_UM = 1e-3;
export const JUMP_LINKS = 2.0;
export const PASSES = 4;
export const TUKEY = 4.685;
export const ANCHOR_WEIGHT = 10.0;
export const CONTEXT = 3;

/** Why a picked annotation stayed put, in words: [one, many]. */
export const HELD_WORDS = Object.freeze({
  branch: ['branch point', 'branch points'], unlinked: ['unlinked', 'unlinked'], tip: ['tip', 'tips'],
  loop: ['in a loop', 'in a loop'], unknown: ['not in the cell', 'not in the cell'],
  'no line': ['with no line (its two neighbors at one place)', 'with no line (their neighbors at one place)'],
  'edge-on': ['seen edge-on: turn the view toward Z (the view cube\'s +Z) and draw again',
    'seen edge-on: turn the view toward Z (the view cube\'s +Z) and draw again'],
});

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function median(values) {
  const s = [...values].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : 0.5 * (s[n / 2 - 1] + s[n / 2]);
}

/** A x = rhs, A symmetric positive definite of bandwidth 2 (banded Cholesky, as the Python twin). */
function solveBanded(d0, d1, d2, rhs) {
  const n = d0.length;
  const low = Array.from({ length: n }, () => [0, 0, 0]);
  for (let i = 0; i < n; i += 1) {
    for (let j = Math.max(0, i - 2); j <= i; j += 1) {
      let s = j === i ? d0[i] : j === i - 1 ? d1[j] : d2[j];
      for (let k = Math.max(0, i - 2); k < j; k += 1) s -= low[i][k - i + 2] * low[j][k - j + 2];
      if (j === i) low[i][2] = Math.sqrt(Math.max(s, 1e-300));
      else low[i][j - i + 2] = s / low[j][2];
    }
  }
  const y = new Array(n).fill(0);
  for (let i = 0; i < n; i += 1) {
    let s = rhs[i];
    for (let k = Math.max(0, i - 2); k < i; k += 1) s -= low[i][k - i + 2] * y[k];
    y[i] = s / low[i][2];
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i -= 1) {
    let s = y[i];
    for (let k = i + 1; k < Math.min(n, i + 3); k += 1) s -= low[k][i - k + 2] * x[k];
    x[i] = s / low[i][2];
  }
  return x;
}

/**
 * The chain's points on the curve, X and Y; every Z kept.  Every point is an unknown, pulled back
 * with its `prior` weight (1, or ANCHOR_WEIGHT for an anchor or a held end from the second solve
 * on) times Tukey's, which leaves out a point far off the last curve.
 */
function smoothChain(points, prior, reachLinks) {
  const n = points.length;
  // The first curve to judge by: the running median of three (the three nearest at the ends).
  let current = points.map((p, i) => {
    const from = Math.min(Math.max(i - 1, 0), Math.max(n - 3, 0));
    const w = points.slice(from, from + 3);
    return [median(w.map((q) => q[0])), median(w.map((q) => q[1])), p[2]];
  });
  for (let pass = 0; pass < PASSES; pass += 1) {
    const at = pass ? current : points;
    const raw = [];
    for (let i = 0; i < n - 1; i += 1) raw.push(Math.max(dist(at[i], at[i + 1]), MIN_LINK_UM));
    const cap = JUMP_LINKS * median(raw);
    const h = raw.map((v) => Math.min(v, cap));
    const mu = 1 / (reachLinks * median(h)) ** 4;
    // Tukey's weights: a point far off the last curve stops pulling it (a jump, not a zigzag).
    const r = current.map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
    const sigma = Math.max(1.4826 * median(r), 0.5 * median(h));
    const believe = r.map((v) => (v < TUKEY * sigma ? Math.max((1 - (v / (TUKEY * sigma)) ** 2) ** 2, 1e-6) : 1e-6));
    const d0 = new Array(n).fill(0);
    const d1 = new Array(n).fill(0);
    const d2 = new Array(n).fill(0);
    const bx = new Array(n).fill(0);
    const by = new Array(n).fill(0);
    for (let i = 0; i < n; i += 1) {
      const s = 0.5 * ((i > 0 ? h[i - 1] : 0) + (i < n - 1 ? h[i] : 0));
      const c = mu * s * (pass ? prior[i] : 1) * believe[i];
      d0[i] += c;
      bx[i] += c * points[i][0];
      by[i] += c * points[i][1];
    }
    for (let i = 1; i < n - 1; i += 1) {
      const h1 = h[i - 1];
      const h2 = h[i];
      const w = 0.5 * (h1 + h2);
      const k = 2 / (h1 + h2);
      const coef = [k / h1, -k * (1 / h1 + 1 / h2), k / h2];
      for (let a = 0; a < 3; a += 1) {
        for (let b = a; b < 3; b += 1) {
          const v = w * coef[a] * coef[b];
          const j = i - 1 + a;
          if (b === a) d0[j] += v;
          else if (b === a + 1) d1[j] += v;
          else d2[j] += v;
        }
      }
    }
    const xs = solveBanded(d0, d1, d2, bx);
    const ys = solveBanded(d0, d1, d2, by);
    current = points.map((p, i) => [xs[i], ys[i], p[2]]);
  }
  return current;
}

/** Up to CONTEXT annotations beyond `anchor`, away from `came`, while the skeleton does not branch. */
function context(adj, anchor, came, taken) {
  const out = [];
  let prev = came;
  let at = anchor;
  while (out.length < CONTEXT) {
    const next = [...adj.get(at)].filter((u) => u !== prev).sort((a, b) => a - b);
    if (next.length !== 1 || taken.has(next[0]) || out.includes(next[0])) break;
    prev = at;
    at = next[0];
    out.push(at);
  }
  return out;
}

/**
 * Moves that take the picked annotations toward a smooth curve.  `xyz`: Map(id -> [x, y, z])
 * um, every annotation of the cell where it is drawn now (its moves included); `links`:
 * [[a, b]] or [{ a, b }], the cell's links; `picked`: IDs; `intensity` 0 to 1; `target` 'curve' or 'line'.
 *
 * Returns `{ moves: Map(id -> [dx, dy]), runs: [{ ids, free, anchors }],
 * held: Map(id -> reason) }` (HELD_WORDS).
 */
const unit = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

export function straighten(xyz, links, picked, intensity = INTENSITY_DEFAULT, { reachLinks = REACH_LINKS, target = 'curve' } = {}) {
  if (!(reachLinks > 0)) throw new RangeError(`reachLinks must be more than 0, not ${reachLinks}`);
  if (!TARGETS.includes(target)) throw new RangeError(`target must be one of ${TARGETS}, not ${target}`);
  const s = unit(intensity);
  const adj = new Map();
  for (const id of xyz.keys()) adj.set(id, new Set());
  for (const link of links || []) {
    const [a, b] = Array.isArray(link) ? link : [link.a, link.b];
    if (a !== b && adj.has(a) && adj.has(b)) { adj.get(a).add(b); adj.get(b).add(a); }
  }
  const out = { moves: new Map(), runs: [], held: new Map() };
  const picks = [...new Set([...(picked || [])].map(Number))].sort((a, b) => a - b);
  const movable = new Set();
  for (const i of picks) {
    if (!adj.has(i)) out.held.set(i, 'unknown');
    else if (adj.get(i).size >= 3) out.held.set(i, 'branch');
    else if (!adj.get(i).size) out.held.set(i, 'unlinked');
    else movable.add(i);
  }
  const seen = new Set();
  for (const start of [...movable].sort((a, b) => a - b)) {
    if (seen.has(start)) continue;
    const comp = [];
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const v = stack.pop();
      comp.push(v);
      for (const u of adj.get(v)) if (movable.has(u) && !seen.has(u)) { seen.add(u); stack.push(u); }
    }
    const inside = new Map(comp.map((v) => [v, [...adj.get(v)].filter((u) => movable.has(u))]));
    const ends = comp.filter((v) => inside.get(v).length <= 1).sort((a, b) => a - b);
    if (!ends.length) {
      for (const v of comp) out.held.set(v, 'loop');
      continue;
    }
    const order = [ends[0]];
    let prev = null;
    for (;;) {
      const next = inside.get(order[order.length - 1]).filter((u) => u !== prev);
      if (!next.length) break;
      prev = order[order.length - 1];
      order.push(next[0]);
    }
    const first = order[0];
    const last = order[order.length - 1];
    const outside = (v) => [...adj.get(v)].filter((u) => !movable.has(u)).sort((a, b) => a - b);
    let left;
    let right;
    if (order.length === 1) {
      const o = outside(first);
      left = o[0] ?? null;
      right = o[1] ?? null;
    } else {
      left = outside(first)[0] ?? null;
      right = outside(last)[0] ?? null;
    }
    let chain = [...order];
    let lo = 0;
    let hi = chain.length;
    let weight = chain.map(() => 1);
    if (left === null) { out.held.set(first, 'tip'); lo = 1; weight[0] = ANCHOR_WEIGHT; }
    if (right === null) { out.held.set(last, 'tip'); hi = chain.length - 1; weight[weight.length - 1] = ANCHOR_WEIGHT; }
    if (left !== null) {
      const ctx = context(adj, left, first, new Set(chain));
      chain = [...[...ctx].reverse(), left, ...chain];
      weight = [...ctx.map(() => 1), ANCHOR_WEIGHT, ...weight];
      lo += ctx.length + 1; hi += ctx.length + 1;
    }
    if (right !== null) {
      const ctx = context(adj, right, last, new Set(chain));
      chain = [...chain, right, ...ctx];
      weight = [...weight, ANCHOR_WEIGHT, ...ctx.map(() => 1)];
    }
    const run = { ids: order, free: [], anchors: [left, right] };
    out.runs.push(run);
    if (hi <= lo) continue;
    const points = chain.map((i) => xyz.get(i).slice(0, 3).map(Number));
    let goal;
    if (target === 'line') {
      // The straight line through the run's two ends beyond it: the anchors, or a held tip.
      const a = xyz.get(left ?? first);
      const b = xyz.get(right ?? last);
      // The run's sections, anchor to anchor: climbing one way, each annotation goes where the line
      // crosses its section (on it exactly); else onto the line seen from above.
      const u = [0, 1, 2].map((k) => b[k] - a[k]);
      const zs = [a[2], ...points.slice(lo, hi).map((p) => p[2]), b[2]];
      const steps = zs.slice(1).map((z, k) => z - zs[k]);
      const crossing = steps.every((d) => d > 0) || steps.every((d) => d < 0);
      const flat = u[0] * u[0] + u[1] * u[1];
      if (!crossing && flat < MIN_LINK_UM * MIN_LINK_UM) {
        for (let j = lo; j < hi; j += 1) out.held.set(chain[j], 'no line');
        continue;
      }
      goal = points.map((p) => {
        const t = crossing ? (p[2] - a[2]) / u[2] : ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / flat;
        return [a[0] + t * u[0], a[1] + t * u[1]];
      });
    } else {
      goal = smoothChain(points, weight, reachLinks);
    }
    for (let j = lo; j < hi; j += 1) {
      run.free.push(chain[j]);
      out.moves.set(chain[j], [s * (goal[j][0] - points[j][0]) + 0, s * (goal[j][1] - points[j][1]) + 0]);
    }
  }
  return out;
}

/**
 * The guide's line through the points clicked (um), as the Python twin's `guide_path`: an arrow
 * (`curved` false) its two ends; a curve a centripetal Catmull-Rom spline through every point,
 * `perSpan` points to a span.
 */
export function guidePath(points, curved, perSpan = GUIDE_SAMPLES) {
  const pts = [];
  for (const p of points || []) {
    const q = [Number(p[0]), Number(p[1]), Number(p[2])];
    if (!pts.length || dist(pts[pts.length - 1], q) >= MIN_LINK_UM) pts.push(q);
  }
  if (!curved || pts.length < 3) return pts.length >= 2 ? [pts[0], pts[pts.length - 1]] : pts;
  const mirror = (a, b) => [0, 1, 2].map((k) => 2 * a[k] - b[k]);
  const ext = [mirror(pts[0], pts[1]), ...pts, mirror(pts[pts.length - 1], pts[pts.length - 2])];
  const out = [pts[0]];
  for (let i = 1; i < ext.length - 2; i += 1) {
    const [p0, p1, p2, p3] = [ext[i - 1], ext[i], ext[i + 1], ext[i + 2]];
    const t0 = 0;
    const t1 = t0 + Math.max(dist(p0, p1), MIN_LINK_UM) ** 0.5;
    const t2 = t1 + Math.max(dist(p1, p2), MIN_LINK_UM) ** 0.5;
    const t3 = t2 + Math.max(dist(p2, p3), MIN_LINK_UM) ** 0.5;
    for (let k = 1; k <= perSpan; k += 1) {
      const t = t1 + ((t2 - t1) * k) / perSpan;
      const lerp = (a, b, ta, tb) => [0, 1, 2].map((m) => ((tb - t) * a[m] + (t - ta) * b[m]) / (tb - ta));
      const a1 = lerp(p0, p1, t0, t1);
      const a2 = lerp(p1, p2, t1, t2);
      const a3 = lerp(p2, p3, t2, t3);
      out.push(lerp(lerp(a1, a2, t0, t2), lerp(a2, a3, t1, t3), t1, t2));
    }
  }
  out[out.length - 1] = pts[pts.length - 1];
  return out;
}

const dot = (a, b) => Number(a[0]) * Number(b[0]) + Number(a[1]) * Number(b[1]) + Number(a[2]) * Number(b[2]);

/** The nearest point of a 2-D polyline (its end spans going on) to (x, y), and its direction there. */
function nearestOn(path2, x, y) {
  let best = null;
  const n = path2.length;
  for (let i = 0; i < n - 1; i += 1) {
    const [ax, ay] = path2[i];
    const [bx, by] = path2[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const ll = dx * dx + dy * dy;
    if (ll <= 0) continue;
    let t = ((x - ax) * dx + (y - ay) * dy) / ll;
    if (i > 0) t = Math.max(t, 0);
    if (i < n - 2) t = Math.min(t, 1);
    const qx = ax + t * dx;
    const qy = ay + t * dy;
    const d2 = (x - qx) ** 2 + (y - qy) ** 2;
    if (!best || d2 < best[0]) {
      const ln = Math.sqrt(ll);
      best = [d2, qx, qy, dx / ln, dy / ln];
    }
  }
  if (!best) throw new RangeError('a guide needs two points apart');
  return best.slice(1);
}

/**
 * The picks put on a drawn guide, as the Python twin's `onto_guide` (its docstring has the rule):
 * `xyz` Map(id -> xyz) um, `radii` Map(id -> um), `path` from `guidePath`, `right` and `up` the
 * screen's directions in the volume's frame when the guide was drawn.  Returns
 * `{ moves: Map(id -> [dx, dy]), runs: [], held: Map(id -> 'edge-on' | 'unknown') }`.
 */
export function ontoGuide(xyz, radii, picked, path, right, up, align = 'center', intensity = INTENSITY_DEFAULT) {
  if (!ALIGNS.includes(align)) throw new RangeError(`align must be one of ${ALIGNS}, not ${align}`);
  const s = unit(intensity);
  const path2 = path.map((p) => [dot(p, right), dot(p, up)]);
  const out = { moves: new Map(), runs: [], held: new Map() };
  const picks = [...new Set([...(picked || [])].map(Number))].sort((a, b) => a - b);
  for (const i of picks) {
    if (!xyz.has(i)) { out.held.set(i, 'unknown'); continue; }
    const p0 = xyz.get(i).slice(0, 3).map(Number);
    const r = Math.max(Number(radii?.get(i)) || 0, 0);
    const p = [...p0];
    let held = false;
    for (let it = 0; it < 3; it += 1) {
      const x = dot(p, right);
      const y = dot(p, up);
      const [qx, qy, tx, ty] = nearestOn(path2, x, y);
      const nx2 = -ty;
      const ny2 = tx;
      const n = [0, 1, 2].map((k) => nx2 * right[k] + ny2 * up[k]);
      const g2 = n[0] * n[0] + n[1] * n[1];
      if (g2 < EDGE_ON * EDGE_ON) { held = true; break; }
      const sd = (x - qx) * nx2 + (y - qy) * ny2;
      const e = r * Math.sqrt(g2);
      const goal = { center: 0, left: -e, right: e, facing: sd ? Math.sign(sd) * e : 0 }[align];
      const step = (goal - sd) / g2;
      p[0] += step * n[0];
      p[1] += step * n[1];
    }
    if (held) { out.held.set(i, 'edge-on'); continue; }
    out.moves.set(i, [s * (p[0] - p0[0]) + 0, s * (p[1] - p0[1]) + 0]);
  }
  return out;
}

/**
 * The store with a result's moves (`straighten` or `ontoGuide`) made on top of `base` under
 * `tag`: each annotation's earlier move carried by its new one, its dz kept.  Returns
 * `{ store, over }`; `over` the IDs a move past `maxUm` would need (the store is then `base`).
 */
export function movedStore(base, tag, result, { setMoves, maxUm = 100 } = {}) {
  const set = base?.[tag] || {};
  const entries = [];
  const over = [];
  for (const [id, [dx, dy]] of result.moves) {
    const had = set[String(id)] ?? { dx: 0, dy: 0, dz: 0 };
    const move = { dx: had.dx + dx, dy: had.dy + dy, dz: had.dz };
    if (Math.abs(move.dx) > maxUm || Math.abs(move.dy) > maxUm) over.push(id);
    entries.push([id, move]);
  }
  if (over.length || !entries.length) return { store: base, over };
  return { store: setMoves(base, tag, entries), over };
}

/**
 * The store with the picked annotations straightened: each free annotation's move under `tag`
 * (from `base`, the store as Straighten began) carried by its straightening.  `positions`:
 * Map(id -> xyz) where `base` draws them.  Returns `{ store, result, over }`; `over` the IDs a
 * move past `maxUm` would need (the store is then `base`).
 */
export function straightenSet(base, tag, positions, links, ids, intensity, { setMoves, maxUm = 100, target = 'curve' } = {}) {
  const result = straighten(positions, links, ids, intensity, { target });
  return { ...movedStore(base, tag, result, { setMoves, maxUm }), result };
}

/** What a straightening did, in words for the status line; `guide` for a drawn guide's. */
export function straightenWords(result, { guide = false } = {}) {
  const moved = [...result.moves.values()].map(([dx, dy]) => Math.hypot(dx, dy));
  const runs = result.runs.filter((r) => r.free.length).length;
  const held = new Map();
  for (const why of result.held.values()) held.set(why, (held.get(why) ?? 0) + 1);
  const heldText = [...held].map(([why, n]) => `${n} ${HELD_WORDS[why]?.[n === 1 ? 0 : 1] ?? why}`).join(', ');
  if (!moved.length) {
    if (guide) return `Nothing to put on the guide${heldText ? ` (held: ${heldText})` : ''}: pick the annotations first`;
    return `Nothing to straighten${heldText ? ` (held: ${heldText})` : ''}: pick a run of linked annotations `
      + 'between two others';
  }
  const mean = moved.reduce((a, b) => a + b, 0) / moved.length;
  const most = Math.max(...moved);
  if (guide) {
    return `Put ${moved.length} annotation${moved.length === 1 ? '' : 's'} on the guide: `
      + `${mean.toFixed(3)} µm on average, ${most.toFixed(3)} µm at most${heldText ? ` · held: ${heldText}` : ''}`;
  }
  return `Straightened ${moved.length} annotation${moved.length === 1 ? '' : 's'} in ${runs} run${runs === 1 ? '' : 's'}: `
    + `${mean.toFixed(3)} µm on average, ${most.toFixed(3)} µm at most${heldText ? ` · held: ${heldText}` : ''}`;
}
