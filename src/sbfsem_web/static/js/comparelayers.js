// The layer model of Render compare, without a page: nothing here reads
// `document`, `window` or three.js, so tests/js/test_comparelayers.mjs runs it
// under node.
//
// A pane draws up to four surface layers of one cell in one renderer.  What a
// layer is (a technique's options, a color, an opacity), which colors the
// layers get, what request a layer makes (the snapshot rule), how the work of
// many panes is scheduled and how a downloaded mesh is shared between layers
// are decided here; compare.js draws them.
//
// Three rules the rest depends on:
//   * A layer's request comes from its built snapshot: `pickOptions` of the
//     options the surface was built with, never of the options it shows now
//     (see compare.js, "A pane measures the surface it HOLDS").
//   * Colors are by slot, not by technique, so two layers of one technique
//     (a before and an after) get two hues.  Slot 0 is the yellow every pane
//     has always had and keeps the near-black wireframe, so a one-layer pane is
//     what it was.
//   * One serial queue per pane, and at most MAX_WORKING_PANES panes working at
//     once: the server has four build workers shared with everyone, and its
//     memory gate protects the box.

import { MESH_OPTION_KEYS } from './renderoptions.js';

/** A pane holds one to four surface layers: no fifth color cleared the others. */
export const MAX_LAYERS = 4;
export const MIN_PANES = 1;
export const MAX_PANES = 6;
/** Panes with a job in the air at once (their layers run one after another). */
export const MAX_WORKING_PANES = 3;
/** Meshes kept in the browser, most recently used: the server's own cache size. */
export const MESH_CACHE_LIMIT = 12;

/**
 * Surface layer colors by slot: #ffd400, #56B4E9, #CC79A7 and #009E73, in the lower case
 * a color input reports.  Minimum pairwise CIEDE2000 against the dark viewport under
 * normal, protan, deutan and tritan vision: 43.9 for two layers, 14.0 for three,
 * 12.1 for four (D7 spec, section 2).
 */
export const LAYER_PALETTE = Object.freeze(['#ffd400', '#56b4e9', '#cc79a7', '#009e73']);
export const SURFACE_COLOR = LAYER_PALETTE[0];     // yellow
export const WIREFRAME_COLOR = '#202020';          // near-black (32, 32, 32)
/** A layer's annotations (2.63.0; a layer's own box since 2.66.0): black lines one
 * pixel wide at any zoom, almost opaque, so they mark where every annotation is
 * without covering the surface or the error map's blue and red (which they were,
 * as blue bands, until then). */
export const DISC_COLOR = '#000000';               // black
export const DISC_OPACITY = 0.95;
/** The opacity of a layer added after the first: translucent, so the one under it shows. */
export const LATER_OPACITY = 0.45;
/** The Ghost preset: the layer is a faint shape to read the others through. */
export const GHOST_OPACITY = 0.15;
export const MIN_OPACITY = 0.05;

const HEX = /^#?([0-9a-f]{6})$/i;

/** `#rrggbb` in lower case, or null for anything else. */
export function normalizeHex(color) {
  const match = HEX.exec(String(color ?? '').trim());
  return match ? `#${match[1].toLowerCase()}` : null;
}

/** `color` with every channel multiplied by `factor` (0 to 1), as `#rrggbb`. */
export function darken(color, factor) {
  const hex = normalizeHex(color) ?? '#808080';
  const channel = (i) => Math.round(parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) * factor);
  return `#${[0, 1, 2].map((i) => channel(i).toString(16).padStart(2, '0')).join('')}`;
}

/** What a layer starts as in slot `slot`: color, opacity, visibility, surface and wire. */
export function newLayerStyle(slot, color = null) {
  return {
    color: normalizeHex(color) ?? LAYER_PALETTE[slot % LAYER_PALETTE.length],
    opacity: slot === 0 ? 1 : LATER_OPACITY,
    visible: true,
    surface: true,
    wire: false,
  };
}

/** The first palette color none of `used` has: the color of a layer added next. */
export function nextColor(used) {
  const taken = new Set(used.map((c) => normalizeHex(c)).filter(Boolean));
  return LAYER_PALETTE.find((c) => !taken.has(c)) ?? LAYER_PALETTE[used.length % LAYER_PALETTE.length];
}

/** A layer opacity inside the range the renderer takes; blank or nonsense is opaque. */
export function clampOpacity(value) {
  if (value === '' || value === null || value === undefined) return 1;
  const v = Number(value);
  return Number.isFinite(v) ? Math.min(1, Math.max(MIN_OPACITY, v)) : 1;
}

/**
 * The wireframe color of a layer.  The yellow of slot 0 keeps the near-black
 * wire every pane has always had; any other color's wire is its own hue at
 * 45 % brightness, so a wire reads on its surface and tells whose it is.
 */
export function wireColorFor(color) {
  const hex = normalizeHex(color);
  return hex === null || hex === SURFACE_COLOR ? WIREFRAME_COLOR : darken(hex, 0.45);
}

/** "Original (MATLAB)" -> "Original", "Voxel remesh + MeshLab isotropic" -> "Voxel remesh + ML isotropic". */
export function shortName(label) {
  return String(label ?? '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/MeshLab/g, 'ML').trim();
}

// -- the snapshot rule ---------------------------------------------------------

/** The options a measurement is requested from, in a fixed key order. */
export function pickOptions(options) {
  return Object.fromEntries(
    MESH_OPTION_KEYS.filter((k) => options[k] !== undefined).map((k) => [k, options[k]]));
}

/** A stable text for a set of picked options: equal settings, equal key. */
export const stableKey = (picked) => JSON.stringify(picked);

/**
 * What a downloaded mesh is filed under: the cell, which load of it, the copy it
 * was built from (`copy`, a registration's tag; none for the cell as loaded) and
 * the options.
 */
export const meshKey = (record, picked, copy = null) =>
  `${record.key}#${record.loadGen}${copy ? `@${copy}` : ''}|${stableKey(picked)}`;

// -- states --------------------------------------------------------------------

// The worst of a pane's layer states, first match: work in progress, then
// waiting, then a failure, a stop and a layer that no longer matches.
const STATE_PRIORITY = ['building', 'measuring', 'queued', 'error-build', 'error-measure',
  'stopped', 'stale'];

/**
 * The state of a pane from the states of its layers.  A layer never built next
 * to ones that were (a layer just added) makes the pane out of date: what it
 * shows does not hold every layer yet.
 */
export function worstState(states) {
  for (const state of STATE_PRIORITY) if (states.includes(state)) return state;
  if (states.length && states.every((s) => s === 'ready')) return 'ready';
  return states.includes('ready') ? 'stale' : 'idle';
}

// -- order -----------------------------------------------------------------------
// A layer's place in the draw order is its index in the list: the first draws first and wins ties.

/** `list` with the item at `from` moved to `to` (both clamped); a new array. */
export function moveItem(list, from, to) {
  const next = [...list];
  if (from < 0 || from >= next.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(Math.min(next.length, Math.max(0, to)), 0, item);
  return next;
}

// -- a pane's Z range ---------------------------------------------------------

/**
 * A Z range from two text or number fields: `{ min, max }` in microns with a
 * blank side open, the two put in order, or null when both are blank.
 */
export function normalizeZRange(min, max) {
  const side = (value) => {
    if (value === '' || value === null || value === undefined) return null;
    const v = Number(value);
    return Number.isFinite(v) ? v : null;
  };
  let lo = side(min);
  let hi = side(max);
  if (lo === null && hi === null) return null;
  if (lo !== null && hi !== null && lo > hi) [lo, hi] = [hi, lo];
  return { min: lo, max: hi };
}

// -- sharing downloaded meshes ----------------------------------------------------

/** What a waiter that left (or never joined) rejects with: the shape pollJob's own aborts have. */
export function abortedError() {
  return Object.assign(new Error('aborted'), { aborted: true });
}

/**
 * Meshes already downloaded, most recently used last, and the downloads in the
 * air.  A technique in three panes is downloaded and parsed once: the second
 * layer to ask finds it, or joins the download under way.  A download is
 * abandoned only when every layer waiting for it has left (Stop on one pane
 * does not take the mesh away from another).
 */
export class MeshCache {
  constructor(limit = MESH_CACHE_LIMIT) {
    this.limit = limit;
    this._meshes = new Map();
    this._flights = new Map();
  }

  get size() { return this._meshes.size; }

  /** The filed keys, least recently used first. */
  keys() { return [...this._meshes.keys()]; }

  has(key) { return this._meshes.has(key); }

  /** The filed mesh (it becomes the most recently used), or undefined. */
  get(key) {
    if (!this._meshes.has(key)) return undefined;
    const mesh = this._meshes.get(key);
    this._meshes.delete(key);
    this._meshes.set(key, mesh);
    return mesh;
  }

  set(key, mesh) {
    this._meshes.delete(key);
    this._meshes.set(key, mesh);
    while (this._meshes.size > this.limit) this._meshes.delete(this._meshes.keys().next().value);
  }

  /** Forget every filed mesh (downloads in the air are not touched). */
  clear() { this._meshes.clear(); }

  /** How many layers are waiting for the download of `key` (0 when none is under way). */
  waiting(key) { return this._flights.get(key)?.waiters.size ?? 0; }

  /**
   * The mesh for `key`: filed, or the download under way, or `start(...)`.
   * `start({ signal, onStatus })` does the download and resolves with the mesh;
   * `signal` ends it when the last waiter has left and `onStatus` reaches every
   * waiter's own.  `fresh` skips what is filed and what is under way (the
   * server's copy changed: ask again) and files the new answer.  `signal` is
   * this caller's own Stop; leaving rejects with an `aborted` error.
   */
  fetch(key, start, { signal = null, onStatus = null, fresh = false, cacheable = (m) => !!m?.n_faces } = {}) {
    if (!fresh) {
      if (this._meshes.has(key)) return Promise.resolve(this.get(key));
      const flight = this._flights.get(key);
      if (flight) return this._join(key, flight, { signal, onStatus });
    }
    // A caller that has already left starts nothing: there is no one for the download to serve.
    if (signal?.aborted) return Promise.reject(abortedError());
    const flight = { controller: new AbortController(), waiters: new Set(), promise: null };
    flight.promise = Promise.resolve().then(() => start({
      signal: flight.controller.signal,
      onStatus: (job) => { for (const waiter of [...flight.waiters]) waiter.onStatus?.(job); },
    })).then((mesh) => {
      if (this._flights.get(key) === flight) this._flights.delete(key);
      if (cacheable(mesh) && !flight.controller.signal.aborted) this.set(key, mesh);
      return mesh;
    }, (error) => {
      if (this._flights.get(key) === flight) this._flights.delete(key);
      throw error;
    });
    // Nobody may be left to hear this one (every waiter stopped): not an unhandled rejection.
    flight.promise.catch(() => {});
    this._flights.set(key, flight);
    return this._join(key, flight, { signal, onStatus });
  }

  _join(key, flight, { signal, onStatus }) {
    return new Promise((resolve, reject) => {
      const waiter = { onStatus };
      flight.waiters.add(waiter);
      let done = false;
      const leave = () => {
        if (done) return;
        done = true;
        flight.waiters.delete(waiter);
        signal?.removeEventListener?.('abort', leave);
        if (!flight.waiters.size) {
          // Nobody wants it: a new caller must not join a download that is being abandoned.
          if (this._flights.get(key) === flight) this._flights.delete(key);
          flight.controller.abort();
        }
        reject(abortedError());
      };
      if (signal) {
        if (signal.aborted) { leave(); return; }
        signal.addEventListener('abort', leave, { once: true });
      }
      flight.promise.then((mesh) => {
        if (done) return;
        done = true;
        signal?.removeEventListener?.('abort', leave);
        flight.waiters.delete(waiter);
        resolve(mesh);
      }, (error) => {
        if (done) return;
        done = true;
        signal?.removeEventListener?.('abort', leave);
        flight.waiters.delete(waiter);
        reject(error);
      });
    });
  }
}

// -- scheduling ----------------------------------------------------------------------

/**
 * One serial queue per key (a pane) with at most `limit` keys running at once.
 * The jobs of one key run in the order they were queued; keys start in the
 * order they first had work.  A job may wait for promises (`after`) before it
 * takes a place: a Difference waits for the surfaces it measures, and meanwhile
 * the places go to other panes.  `enqueue` resolves when its job has run (or
 * has thrown: the error is the job's to report, not the queue's), and never
 * rejects.
 */
export class WorkQueues {
  constructor({ limit = MAX_WORKING_PANES } = {}) {
    this.limit = limit;
    this._queues = new Map();
    this._active = new Set();
  }

  /** The keys with a job running. */
  get working() { return [...this._active]; }

  /** The jobs waiting (not running), over all keys. */
  get waiting() {
    let n = 0;
    for (const queue of this._queues.values()) n += queue.length;
    return n;
  }

  enqueue(key, job, { after = [] } = {}) {
    return new Promise((resolve) => {
      const item = { job, resolve, ready: !after.length };
      let queue = this._queues.get(key);
      if (!queue) { queue = []; this._queues.set(key, queue); }
      queue.push(item);
      if (after.length) {
        Promise.allSettled(after).then(() => { item.ready = true; this._pump(); });
      }
      this._pump();
    });
  }

  _pump() {
    for (const [key, queue] of this._queues) {
      if (this._active.size >= this.limit) return;
      if (this._active.has(key)) continue;
      const item = queue[0];
      if (!item || !item.ready) continue;
      queue.shift();
      this._active.add(key);
      Promise.resolve().then(item.job).catch(() => {}).then(() => {
        this._active.delete(key);
        if (!queue.length && this._queues.get(key) === queue) this._queues.delete(key);
        item.resolve();
        this._pump();
      });
    }
  }
}

// -- a Difference between any two layers (2.173.0) ---------------------------------

/**
 * One side of a Difference, `{ pane, layer }` (indexes from 0), from a Difference layer's config:
 * `a` and `b` name the panes, as they always have, and `aLayer` and `bLayer` the layer in each
 * (missing in what was kept before 2.173.0: the pane's first layer, which is what a Difference
 * measured then).  Two layers of one pane are two sides like any other.
 */
export function diffSide(config, key) {
  const pane = Number.isInteger(config?.[key]) && config[key] >= 0 ? config[key] : 0;
  const raw = config?.[`${key}Layer`];
  const layer = Number.isInteger(raw) && raw >= 0 && raw < MAX_LAYERS ? raw : 0;
  return { pane, layer };
}

/** A side as an option's value in the Difference editor ("2:1"), and back (null for anything else). */
export function diffSideValue(side) {
  return `${side.pane}:${side.layer}`;
}
export function parseDiffSide(value) {
  const match = /^(\d+):(\d+)$/.exec(String(value ?? ''));
  if (!match) return null;
  const side = { pane: Number(match[1]), layer: Number(match[2]) };
  return side.pane < MAX_PANES && side.layer < MAX_LAYERS ? side : null;
}

/** How a side is named: "pane 2" when its pane has one layer, "pane 2 layer 3" when it has several. */
export function diffSideName(side, layersInPane) {
  return layersInPane > 1 ? `pane ${side.pane + 1} layer ${side.layer + 1}` : `pane ${side.pane + 1}`;
}

/** numpy's default (linear) percentile of an ascending array. */
function percentileSorted(sorted, q) {
  if (!sorted.length) return Number.NaN;
  const at = (q / 100) * (sorted.length - 1);
  const lo = Math.floor(at);
  const hi = Math.min(lo + 1, sorted.length - 1);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}

/**
 * A signed field's per-vertex figures, as `meshdiff.mesh_difference` makes them for mesh A:
 * mean |d|, RMS, 95th percentile and maximum of |d|, the signed mean and the color scale
 * (the 98th percentile of |d|, at least 1e-6).  Microns.
 */
export function vertexStats(distances) {
  const n = distances?.length ?? 0;
  if (!n) return null;
  const magnitude = new Float64Array(n);
  let sum = 0; let squares = 0; let signed = 0;
  for (let i = 0; i < n; i += 1) {
    const d = Number(distances[i]);
    magnitude[i] = Math.abs(d);
    sum += magnitude[i];
    squares += d * d;
    signed += d;
  }
  magnitude.sort();
  return {
    mean_abs_um: sum / n,
    rms_um: Math.sqrt(squares / n),
    p95_abs_um: percentileSorted(magnitude, 95),
    max_abs_um: magnitude[n - 1],
    mean_signed_um: signed / n,
    scale_um: Math.max(percentileSorted(magnitude, 98), 1e-6),
  };
}

/**
 * The same measurement seen from the other side: B's vertices against A, from a result asked for
 * both ways (`distance_b_um`, `mesh_id_b`, `n_vertices_b`).  Its per-vertex figures are made here
 * from B's field as the server makes A's; what names a mesh, a copy or a deviation trades places.
 * Null when the result has no reverse field.
 */
export function reversedDiff(diff) {
  const back = diff?.distance_b_um;
  if (!back || typeof back.length !== 'number' || !back.length) return null;
  if (diff.n_vertices_b != null && back.length !== diff.n_vertices_b) return null;
  return {
    ...diff,
    ...vertexStats(back),
    distance_um: back,
    distance_b_um: diff.distance_um,
    mesh_id: diff.mesh_id_b ?? null,
    n_vertices: back.length,
    mesh_id_b: diff.mesh_id ?? null,
    n_vertices_b: diff.n_vertices,
    n_faces: undefined,
    stats_area: diff.stats_area_b ?? null,
    stats_area_b: diff.stats_area ?? null,
    deviation_a: diff.deviation_b ?? null,
    deviation_b: diff.deviation_a ?? null,
    sign_overruled: diff.sign_overruled_b ?? 0,
    sign_overruled_b: diff.sign_overruled ?? 0,
    copy_a: diff.copy_b ?? null,
    copy_b: diff.copy_a ?? null,
  };
}

/** Vertex i of a mesh whose vertices are flat (x, y, z, ...) or one array per vertex. */
function vertexReader(vertices) {
  if (vertices.length && typeof vertices[0] === 'number') {
    return (i, out) => { out[0] = vertices[3 * i]; out[1] = vertices[3 * i + 1]; out[2] = vertices[3 * i + 2]; return out; };
  }
  return (i, out) => { const v = vertices[i]; out[0] = v[0]; out[1] = v[1]; out[2] = v[2]; return out; };
}

/** The faces of a mesh as a reader of triangle t's three vertex indexes (flat or one array each). */
function faceReader(faces) {
  if (faces.length && typeof faces[0] === 'number') {
    return { count: Math.floor(faces.length / 3), at: (t, k) => faces[3 * t + k] };
  }
  return { count: faces.length, at: (t, k) => faces[t][k] };
}

/** The enclosed volume of a mesh (µm³), the divergence theorem's sum: exact for a closed surface. */
export function meshVolume(mesh) {
  if (!mesh?.vertices?.length || !mesh?.faces?.length) return Number.NaN;
  const read = vertexReader(mesh.vertices);
  const { count, at } = faceReader(mesh.faces);
  const p = [0, 0, 0]; const q = [0, 0, 0]; const r = [0, 0, 0];
  let six = 0;
  for (let t = 0; t < count; t += 1) {
    read(at(t, 0), p); read(at(t, 1), q); read(at(t, 2), r);
    six += p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0]);
  }
  return Math.abs(six) / 6;
}

/**
 * What a Difference adds to its numbers, from the mesh it colors and its signed field: the
 * surface's area, the area farther than `threshold` µm from the other surface (each vertex
 * standing for a third of its faces, as the server's area-weighted figures count it), its share,
 * the area outside and inside the other surface by more than the threshold, and the two
 * surfaces' enclosed volumes and their difference (A − B, µm³; `meshB` may be null).
 */
export function diffSummary(meshA, distances, threshold, meshB = null) {
  const out = {
    threshold_um: threshold, area_um2: 0, over_um2: 0, outside_um2: 0, inside_um2: 0, over_share: 0,
    volume_a_um3: meshVolume(meshA), volume_b_um3: meshB ? meshVolume(meshB) : Number.NaN,
  };
  out.volume_diff_um3 = out.volume_a_um3 - out.volume_b_um3;
  if (!meshA?.vertices?.length || !meshA?.faces?.length || !distances?.length) return out;
  const read = vertexReader(meshA.vertices);
  const { count, at } = faceReader(meshA.faces);
  const p = [0, 0, 0]; const q = [0, 0, 0]; const r = [0, 0, 0];
  const limit = Number.isFinite(threshold) && threshold >= 0 ? threshold : 0;
  for (let t = 0; t < count; t += 1) {
    const i = at(t, 0); const j = at(t, 1); const k = at(t, 2);
    read(i, p); read(j, q); read(k, r);
    const ux = q[0] - p[0]; const uy = q[1] - p[1]; const uz = q[2] - p[2];
    const vx = r[0] - p[0]; const vy = r[1] - p[1]; const vz = r[2] - p[2];
    const cx = uy * vz - uz * vy; const cy = uz * vx - ux * vz; const cz = ux * vy - uy * vx;
    const third = Math.sqrt(cx * cx + cy * cy + cz * cz) / 6;
    out.area_um2 += 3 * third;
    for (const v of [i, j, k]) {
      const d = Number(distances[v]);
      if (d > limit) { out.over_um2 += third; out.outside_um2 += third; }
      else if (d < -limit) { out.over_um2 += third; out.inside_um2 += third; }
    }
  }
  out.over_share = out.area_um2 > 0 ? out.over_um2 / out.area_um2 : 0;
  return out;
}
