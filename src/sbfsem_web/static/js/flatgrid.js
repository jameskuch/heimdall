// A grid of control points on a flattened IPL's two sheets (the volume-alignment plan's stage 3):
// the twin of src/sbfsem/core/flatgrid.py, held to it by tests/fixtures/flatgrid_cases.json.
// Pure, so node can test it.
//
// A site admin finishes a volume's flattening by hand where its Viking markers are sparse or wrong:
// an nx × ny lattice over the markers' X/Y extent in the flattened frame, each point with an offset
// (µm, + along the flattened Z) on the INL sheet and one on the GCL sheet.  A flattened point moves
// only along Z:
//
//     d_inl, d_gcl = the offsets at (x, y), bilinear (the lattice's edge outside it)
//     f  = clamp((z − h_inl) / (h_gcl − h_inl), 0, 1)
//     z' = z + d_inl + (d_gcl − d_inl) · f
//
// h_inl is 0, h_gcl the GCL sheet's height (the median thickness under warp, the GCL plane under
// tilt).  The server draws a saved grid (facade.flatten); this twin draws a draft on Settings →
// Volume alignment's view while the admin drags a point, before it is saved.  Display only: no
// statistic reads it.

export const GRID_MIN = 2;
export const GRID_MAX = 20;
/** The lattice the utility makes first. */
export const GRID_DEFAULT = 8;
export const OFFSET_MAX_UM = 100;
export const MIN_GAP_FRACTION = 0.1;
export const GRID_WAYS = Object.freeze(['tilt', 'warp']);
const EXTENT_MAX_UM = 1e6;

/** `v` to 0.01 µm, as the server keeps it (-0 as 0). */
export function roundUm(v) {
  const out = Math.round(Number(v) * 100) / 100;
  return out === 0 ? 0 : out;
}

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

function span(value) {
  if (!Array.isArray(value) || value.length !== 2 || !value.every(finite)) return null;
  const [lo, hi] = value;
  if (!(lo < hi) || Math.max(Math.abs(lo), Math.abs(hi)) > EXTENT_MAX_UM) return null;
  return [roundUm(lo), roundUm(hi)];
}

function count(value) {
  return Number.isInteger(value) && value >= GRID_MIN && value <= GRID_MAX ? value : null;
}

function offsets(value, nx, ny) {
  if (!Array.isArray(value) || value.length !== ny) return null;
  const rows = [];
  for (const row of value) {
    if (!Array.isArray(row) || row.length !== nx || !row.every(finite)) return null;
    const clean = row.map(roundUm);
    if (clean.some((v) => Math.abs(v) > OFFSET_MAX_UM)) return null;
    rows.push(clean);
  }
  return rows;
}

/**
 * `raw` as a grid (`{ nx, ny, x_um, y_um, inl_um, gcl_um }`, offsets to 0.01 µm), or null when it
 * is not one the server would keep (flatgrid.py FlatGrid.from_dict).
 */
export function normalizeGrid(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const nx = count(raw.nx);
  const ny = count(raw.ny);
  const x = span(raw.x_um);
  const y = span(raw.y_um);
  if (!nx || !ny || !x || !y) return null;
  const inl = offsets(raw.inl_um, nx, ny);
  const gcl = offsets(raw.gcl_um, nx, ny);
  if (!inl || !gcl) return null;
  return { nx, ny, x_um: x, y_um: y, inl_um: inl, gcl_um: gcl };
}

/** A grid of `nx × ny` points over `x_um` and `y_um` (µm, [low, high]) with every offset 0. */
export function blankGrid(nx, ny, x_um, y_um) {
  const zeros = () => Array.from({ length: ny }, () => new Array(nx).fill(0));
  return normalizeGrid({ nx, ny, x_um, y_um, inl_um: zeros(), gcl_um: zeros() });
}

/** Whether every offset is 0. */
export function isZeroGrid(grid) {
  return !grid || [...grid.inl_um, ...grid.gcl_um].every((row) => row.every((v) => v === 0));
}

/** Where (x, y) lies on the lattice: its cell (`i`, `j`) and where in it (`tx`, `ty`), clamped. */
function cellOf(grid, x, y) {
  const clamp = (v, hi) => (Number.isFinite(v) ? Math.min(Math.max(v, 0), hi) : 0);
  const u = clamp((x - grid.x_um[0]) / (grid.x_um[1] - grid.x_um[0]) * (grid.nx - 1), grid.nx - 1);
  const v = clamp((y - grid.y_um[0]) / (grid.y_um[1] - grid.y_um[0]) * (grid.ny - 1), grid.ny - 1);
  const i = Math.min(Math.floor(u), grid.nx - 2);
  const j = Math.min(Math.floor(v), grid.ny - 2);
  return { i, j, tx: u - i, ty: v - j };
}

function bilinear(g, { i, j, tx, ty }) {
  return (1 - tx) * (1 - ty) * g[j][i] + tx * (1 - ty) * g[j][i + 1]
    + (1 - tx) * ty * g[j + 1][i] + tx * ty * g[j + 1][i + 1];
}

/** The INL and GCL offsets (µm) at (x, y): `[d_inl, d_gcl]`. */
export function gridOffsets(grid, x, y) {
  const at = cellOf(grid, x, y);
  return [bilinear(grid.inl_um, at), bilinear(grid.gcl_um, at)];
}

/**
 * `xyz` (flat: x, y, z, x, y, z, …, µm, flattened) with each Z moved by `grid`, the INL sheet at
 * `inlZ`, the GCL sheet at `gclZ`: into `out` (a new Float32Array when none is given, which may be
 * `xyz` itself).  X and Y are kept; a NaN Z stays NaN.  No grid copies `xyz` as it is.  It runs
 * on every frame of a drag over every vertex of the volumes in view, so it allocates nothing per
 * point (gridOffsets is the same sum, one point at a time).
 */
export function applyGrid(grid, xyz, gclZ, inlZ = 0, out = null) {
  const n = Math.floor((xyz?.length || 0) / 3) * 3;
  const into = out || new Float32Array(n);
  if (into !== xyz) for (let k = 0; k < n; k += 1) into[k] = xyz[k];
  const gap = Number(gclZ) - Number(inlZ);
  if (!grid || !Number.isFinite(gap) || gap === 0) return into;
  const { nx, ny } = grid;
  const [x0, x1] = grid.x_um;
  const [y0, y1] = grid.y_um;
  const inl = grid.inl_um;
  const gcl = grid.gcl_um;
  for (let k = 0; k < n; k += 3) {
    let u = ((xyz[k] - x0) / (x1 - x0)) * (nx - 1);
    let v = ((xyz[k + 1] - y0) / (y1 - y0)) * (ny - 1);
    u = Number.isFinite(u) ? Math.min(Math.max(u, 0), nx - 1) : 0;
    v = Number.isFinite(v) ? Math.min(Math.max(v, 0), ny - 1) : 0;
    const i = Math.min(Math.floor(u), nx - 2);
    const j = Math.min(Math.floor(v), ny - 2);
    const tx = u - i;
    const ty = v - j;
    const a = inl[j];
    const b = inl[j + 1];
    const c = gcl[j];
    const d = gcl[j + 1];
    const dInl = (1 - tx) * (1 - ty) * a[i] + tx * (1 - ty) * a[i + 1] + (1 - tx) * ty * b[i] + tx * ty * b[i + 1];
    const dGcl = (1 - tx) * (1 - ty) * c[i] + tx * (1 - ty) * c[i + 1] + (1 - tx) * ty * d[i] + tx * ty * d[i + 1];
    const z = xyz[k + 2];
    const f = Math.min(Math.max((z - inlZ) / gap, 0), 1);
    into[k + 2] = z + dInl + (dGcl - dInl) * f;
  }
  return into;
}

/**
 * Where the moved sheets come closer than MIN_GAP_FRACTION of the flat gap (`gclZ − inlZ`), or
 * cross: `{ i, j, fraction }` of the worst control point, or null when every point keeps its gap.
 */
export function closedGap(grid, gclZ, inlZ = 0) {
  const gap = Number(gclZ) - Number(inlZ);
  if (!grid || !Number.isFinite(gap) || gap === 0) return null;
  let worst = null;
  for (let j = 0; j < grid.ny; j += 1) {
    for (let i = 0; i < grid.nx; i += 1) {
      const fraction = (gap + grid.gcl_um[j][i] - grid.inl_um[j][i]) / gap;
      if (fraction < MIN_GAP_FRACTION && (!worst || fraction < worst.fraction)) worst = { i, j, fraction };
    }
  }
  return worst;
}

/** The control point (i, j)'s place in the flattened frame's X and Y (µm). */
export function latticeXY(grid, i, j) {
  const at = (s, k, n) => s[0] + (s[1] - s[0]) * (k / (n - 1));
  return [at(grid.x_um, i, grid.nx), at(grid.y_um, j, grid.ny)];
}

/**
 * Every control point on one sheet, where the grid draws it: flat, x, y, z a point, row by row
 * (`j` outer, `i` inner), the sheet at `z0` (0 for the INL, the GCL's height for the GCL) moved by
 * its offset.  `layer`: 'inl' or 'gcl'.
 */
export function sheetPoints(grid, layer, z0) {
  const g = layer === 'gcl' ? grid.gcl_um : grid.inl_um;
  const out = [];
  for (let j = 0; j < grid.ny; j += 1) {
    for (let i = 0; i < grid.nx; i += 1) {
      const [x, y] = latticeXY(grid, i, j);
      out.push(x, y, Number(z0) + g[j][i]);
    }
  }
  return out;
}

/** The lattice's lines on one sheet, as segments (flat, six numbers a segment): rows, then columns. */
export function sheetSegments(grid, layer, z0) {
  const p = sheetPoints(grid, layer, z0);
  const at = (i, j) => p.slice((j * grid.nx + i) * 3, (j * grid.nx + i) * 3 + 3);
  const out = [];
  for (let j = 0; j < grid.ny; j += 1) {
    for (let i = 0; i + 1 < grid.nx; i += 1) out.push(...at(i, j), ...at(i + 1, j));
  }
  for (let i = 0; i < grid.nx; i += 1) {
    for (let j = 0; j + 1 < grid.ny; j += 1) out.push(...at(i, j), ...at(i, j + 1));
  }
  return out;
}

/** `grid` with point (i, j)'s offset on `layer` ('inl' or 'gcl') set to `um`, clamped to ±OFFSET_MAX_UM. */
export function withOffset(grid, i, j, layer, um) {
  const key = layer === 'gcl' ? 'gcl_um' : 'inl_um';
  const value = roundUm(Math.min(Math.max(Number(um) || 0, -OFFSET_MAX_UM), OFFSET_MAX_UM));
  const rows = grid[key].map((row, r) => (r === j ? row.map((v, c) => (c === i ? value : v)) : row));
  return { ...grid, [key]: rows };
}

/**
 * `grid` on another lattice, `nx × ny` over the same extent: each new point's offsets read from
 * the old grid where it lies, so the shape it gave the sheets is kept as nearly as the new lattice
 * can hold it.
 */
export function resampleGrid(grid, nx, ny) {
  const blank = blankGrid(nx, ny, grid.x_um, grid.y_um);
  if (!blank) return null;
  for (let j = 0; j < ny; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const [x, y] = latticeXY(blank, i, j);
      const [dInl, dGcl] = gridOffsets(grid, x, y);
      blank.inl_um[j][i] = roundUm(dInl);
      blank.gcl_um[j][i] = roundUm(dGcl);
    }
  }
  return blank;
}

/** A volume's kept `flatten_grid` read back: `{ tilt?, warp? }`, each a clean grid (none: `{}`). */
export function readGrids(value) {
  const out = {};
  if (!value || typeof value !== 'object') return out;
  for (const way of GRID_WAYS) {
    const grid = normalizeGrid(value[way]);
    if (grid) out[way] = grid;
  }
  return out;
}

/** `grids` with `way`'s grid set (null takes it away): what Save sends, null when none is left. */
export function withGrid(grids, way, grid) {
  const out = { ...readGrids(grids) };
  if (grid) out[way] = grid;
  else delete out[way];
  return Object.keys(out).length ? out : null;
}

/** Whether two `flatten_grid` values draw the same. */
export function sameGrids(a, b) {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

function canonical(value) {
  const grids = readGrids(value);
  return GRID_WAYS.filter((w) => grids[w]).map((w) => [w, grids[w].nx, grids[w].ny, grids[w].x_um, grids[w].y_um,
    grids[w].inl_um, grids[w].gcl_um]);
}

/**
 * A short name for one grid as it stands (8 hex digits; '' for none): what a flattened request
 * names in `ipl_grid`, so the page's cache and the server's jobs tell a changed grid's surfaces
 * from the last one's.  The server reads only whether it is `none`.
 */
export function gridToken(grid) {
  const clean = normalizeGrid(grid);
  if (!clean) return '';
  const text = JSON.stringify([clean.nx, clean.ny, clean.x_um, clean.y_um, clean.inl_um, clean.gcl_um]);
  // FNV-1a, 32 bits.
  let h = 0x811c9dc5;
  for (let k = 0; k < text.length; k += 1) {
    h ^= text.charCodeAt(k);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `g${h.toString(16).padStart(8, '0')}`;
}

/** The grid a volume draws by `way`: its kept grid for that way, only while `way` is its own Flatten. */
export function gridInForce(volume, way) {
  if (!volume || !way || volume.flatten !== way) return null;
  return readGrids(volume.flatten_grid)[way] || null;
}
