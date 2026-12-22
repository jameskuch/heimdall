// Thin fetch wrapper over the SBFSEM-pytools HTTP API.
// Every backend call in the app goes through here, so error handling and the
// busy indicator are in one place.

const listeners = new Set();
let pending = 0;

export function onBusy(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify(message, kind) {
  for (const fn of listeners) fn({ pending, message, kind });
}

/*
 * Which copy of each cell this tab loaded.  The server holds one copy of a
 * cell per setting in use (Viking's correction mode, current section
 * transforms or not), because those settings are per tab: two tabs looking at
 * one cell with different settings must not change each other's cell.  A load
 * answers with its copy's `copy_tag`; every later request for the cell, and
 * every download link, names it back as `?copy=`.
 */
const copies = new Map();
const cellKey = (source, id) => `${source}:${id}`;
const CELL_PATH = /^\/api\/neurons\/([^/?]+)\/(\d+)(?=[/?.]|$)/;

function remember(detail) {
  const summary = detail?.summary;
  if (summary?.copy_tag) copies.set(cellKey(summary.source, summary.id), summary.copy_tag);
  return detail;
}

/*
 * How many loads of each cell this tab has begun, and how many are still under
 * way.  A load can change what the copy it names holds (Update from Viking keeps
 * the copy's name), so an answer asked of a cell while one was under way, or
 * across one, may be of either state: app.js keeps an extra for later loads only
 * when neither happened (`loadsOf`, appcore `keptAnswer`).
 */
const loads = new Map();

/** `{ begun, running }`: this tab's loads of the cell (see `loads`). */
export function loadsOf(source, id) {
  const entry = loads.get(cellKey(source, id));
  return { begun: entry?.begun ?? 0, running: entry?.running ?? 0 };
}

function counted(source, id, send) {
  const key = cellKey(source, id);
  const entry = loads.get(key) ?? { begun: 0, running: 0 };
  entry.begun += 1;
  entry.running += 1;
  loads.set(key, entry);
  const done = () => { entry.running -= 1; };
  // A `send` that throws is a rejected promise like any other failure, and still ends.
  const out = (async () => send())();
  out.then(done, done);
  return out;
}

function withCopy(path) {
  const match = CELL_PATH.exec(path);
  if (!match || /[?&]copy=/.test(path)) return path;
  const copy = copies.get(cellKey(decodeURIComponent(match[1]), match[2]));
  if (!copy) return path;
  return `${path}${path.includes('?') ? '&' : '?'}copy=${encodeURIComponent(copy)}`;
}

/** A body listing cells (`{ cells: [{ source, id }] }`), each cell given the copy this tab holds. */
function withCopies(body) {
  return {
    ...body,
    cells: body.cells.map((c) => ({ ...c, copy: copies.get(cellKey(c.source, c.id)) || undefined })),
  };
}

/** `?copy=TAG` for a call that names its copy itself (a layer on another copy than the tab's), else nothing. */
function copyQuery(copy) {
  return copy ? `?copy=${encodeURIComponent(copy)}` : '';
}

/**
 * Where a load finds a cell's manual moves (manualmoves.js): `(source, id)` gives
 * the `manual_moves` body, `{ [tag]: [moves] }`, or null.  app.js sets it, so every
 * load of a cell carries the person's moves -- a Registration switch, an update
 * from Viking, an undo -- without each caller knowing.  A body that names its own
 * `manual_moves` (a restore, whose cell is not listed yet) is sent as it is.
 */
let movesFor = null;
export function setMovesProvider(fn) { movesFor = typeof fn === 'function' ? fn : null; }

function withMoves(body) {
  if (!movesFor || !body || body.manual_moves !== undefined) return body;
  const moves = movesFor(body.source, body.id);
  return moves ? { ...body, manual_moves: moves } : body;
}

/*
 * A cell the server forgot (2.203.0).  The server holds its loaded cells in memory only,
 * so a restart (every deploy) empties its table while the page still shows them, and
 * every later request about one answers 404 "cN is not loaded" (James's report of
 * 2026-12-18: no NeitzNasalMonkey cell would render, under any technique, and "try again"
 * never helped).  Each load's body is kept under the copy it made, so such an answer
 * loads that very copy again -- the same volume, correction and registration setting and
 * manual moves -- and the request is asked once more, with nothing for the person to do.
 * Only when that load fails does the request fail, as a LostCellError saying so.
 */
const loadBodies = new Map();
const copyKey = (source, id, tag) => `${source}:${id}:${tag || ''}`;

/** Keep the body that loaded the copy `detail` names, for loading it again (`own`: the tab's copy). */
function rememberLoad(body, detail, { own = true } = {}) {
  const summary = detail?.summary;
  if (!summary || !body) return;
  // A load again reads what the server's disk cache holds: no freshness check, no refresh.
  const again = { ...body, check_fresh: false };
  delete again.refresh;
  const source = summary.source ?? body.source;
  const id = summary.id ?? body.id;
  loadBodies.set(copyKey(source, id, summary.copy_tag), again);
  // The tab's newest load of the cell also stands for a request that names no copy.
  if (own) loadBodies.set(copyKey(source, id, ''), again);
}

/** The server's words for a cell it does not hold ("'c12868 is not loaded with the setting off.1 for NeitzNasalMonkey'"). */
const NOT_LOADED = /c(\d+) is not loaded(?: with the setting (\S+))? for ([A-Za-z0-9_.-]+)/;

/**
 * Which copy of which cell a 404 says the server does not hold, or null when the answer
 * is about something else.  The copy is the one the request named (`?copy=` in `path`),
 * else the one the answer names, else the copy this tab holds.
 */
export function notLoadedOf(status, detail, path = '') {
  if (status !== 404) return null;
  const match = NOT_LOADED.exec(String(detail ?? ''));
  if (!match) return null;
  const id = Number(match[1]);
  const source = match[3];
  const asked = /[?&]copy=([^&#]+)/.exec(String(path));
  const copy = asked ? decodeURIComponent(asked[1]) : (match[2] || copies.get(cellKey(source, id)) || '');
  return { source, id, copy };
}

/** A cell the tab let go of is never loaded again by a late request about it. */
function forgetLoad(source, id) {
  loadBodies.delete(copyKey(source, id, copies.get(cellKey(source, id))));
  loadBodies.delete(copyKey(source, id, ''));
  copies.delete(cellKey(source, id));
}

const reloadListeners = new Set();
/** `fn({ source, id, copy })` after a forgotten cell was loaded again (the status line says so). */
export function onCellReloaded(fn) {
  reloadListeners.add(fn);
  return () => reloadListeners.delete(fn);
}

/** Loads again under way, one per copy, so the many requests a restart fails share one. */
const reloading = new Map();

/** Load the copy `lost` names again, as it was loaded; resolves with its (perhaps new) tag. */
function reloadCell(lost) {
  const key = copyKey(lost.source, lost.id, lost.copy);
  const underway = reloading.get(key);
  if (underway) return underway;
  const body = loadBodies.get(key) ?? (lost.copy ? null : loadBodies.get(copyKey(lost.source, lost.id, '')));
  if (!body) return Promise.reject(new LostCellError(lost, ''));
  // The tab's own copy is a load of the tab's cell (loadsOf); another copy (a Render
  // compare layer's) is not, and must not become the tab's.
  const own = !lost.copy || copies.get(cellKey(lost.source, lost.id)) === lost.copy;
  const send = () => postLoad(body, `c${lost.id}: the server restarted, loading it again…`);
  const out = (own ? counted(lost.source, lost.id, send).then(remember) : send())
    .then((detail) => {
      const tag = detail?.summary?.copy_tag || lost.copy;
      rememberLoad(body, detail, { own });
      for (const fn of reloadListeners) fn({ ...lost, copy: tag });
      return tag;
    }, (error) => { throw new LostCellError(lost, error?.detail || error?.message || String(error)); })
    .finally(() => reloading.delete(key));
  reloading.set(key, out);
  return out;
}

export class ApiError extends Error {
  constructor(status, detail) {
    super(detail || `Request failed with ${status}`);
    this.status = status;
    this.detail = detail;
  }
}

/** A request about a cell the server forgot, which loading it again did not bring back. */
export class LostCellError extends ApiError {
  constructor(lost, reason) {
    const why = reason ? `loading it again failed (${String(reason).replace(/\.$/, '')})`
      : 'this page has no record of how it was loaded, so it cannot load it again by itself';
    super(404, `the server no longer holds c${lost.id} (it restarted since this page loaded it), and ${why}`);
    this.lost = lost;
  }
}

/**
 * A FastAPI 422 body is a list of {loc, msg, ...} objects; raw JSON in the
 * render-error banner reads as line noise. "wrap_spacing_um: Input should be
 * greater than or equal to 0.15" names the knob to walk back.
 */
function formatValidationDetail(detail) {
  if (!Array.isArray(detail)) return JSON.stringify(detail);
  const parts = detail.map((d) => {
    const where = Array.isArray(d?.loc) ? d.loc[d.loc.length - 1] : '';
    return d?.msg ? (where ? `${where}: ${d.msg}` : d.msg) : JSON.stringify(d);
  });
  return parts.join('; ');
}

/** The freshness batch's request: each cell sent with the copy of it this tab holds. */
function freshnessBody(cells) {
  return {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cells: cells.map(({ source, id }) => ({
        source, id, copy: copies.get(cellKey(source, id)) || undefined,
      })),
    }),
  };
}

/**
 * Fetch `path`; a non-2xx answer rejects with an ApiError in the server's words.  An answer
 * that the server does not hold the cell (a restart forgot it) loads the cell's copy again
 * and asks once more (`reloadCell`); a DELETE is not asked again (there is nothing to let go).
 */
async function request(path, options = {}, label = '') {
  try {
    return await send(path, options, label);
  } catch (error) {
    const lost = error instanceof ApiError && (options.method || 'GET') !== 'DELETE'
      ? notLoadedOf(error.status, error.detail, path) : null;
    if (!lost) throw error;
    const tag = await reloadCell(lost);
    // The copy named in the path is the one loaded again, under the tag it has now.
    const again = lost.copy && tag && tag !== lost.copy
      ? path.replace(`copy=${encodeURIComponent(lost.copy)}`, `copy=${encodeURIComponent(tag)}`) : path;
    return send(again, options, label);
  }
}

async function send(path, options = {}, label = '') {
  pending += 1;
  notify(label || 'working…', 'busy');
  try {
    const response = await fetch(withCopy(path), options);
    if (!response.ok) {
      // Over HTTP/2 statusText is empty, so a proxy error with an HTML body
      // used to surface as a bare number ("— 504 ."). Name the ones nginx
      // actually produces here.
      let detail = {
        502: '502 — the render service is not responding (it may be restarting)',
        504: '504 — the server took too long to build this; the gateway gave up'
          + ' after 5 minutes. A smaller cell, a coarser setting, or the'
          + ' closed-curve technique for vessels may fit within it',
      }[response.status] || `${response.status} ${response.statusText}`.trim();
      try {
        const body = await response.json();
        if (body && body.detail) detail = typeof body.detail === 'string'
          ? body.detail
          : formatValidationDetail(body.detail);
      } catch { /* response was not JSON */ }
      throw new ApiError(response.status, detail);
    }
    return response;
  } finally {
    pending -= 1;
    notify(pending ? 'working…' : 'ready', pending ? 'busy' : '');
  }
}

async function getJSON(path, label) {
  const response = await request(path, {}, label);
  return response.json();
}

/**
 * Hand a finished download to the browser: the blob behind a temporary link, as
 * a click on `<a download>` would.  The browser does this part; it is a
 * parameter of `downloadFile` so the tests can watch it.
 */
function saveBlob(blob, filename) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  // After the browser has taken it (Safari reads the link a moment later).
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}

/**
 * Fetch a file the server builds (an export) and save it as `filename`.
 *
 * A bare `<a download>` click navigates to the file, and a failed export (the
 * server answers JSON with the reason: a Closed curve raster over its voxel
 * limit, an empty mesh, a format it does not write) was then saved as the
 * "file" or, in browsers that skip it, did nothing at all.  Fetching it first
 * means the answer is read: on success the bytes are saved, on failure this
 * rejects with the server's own words (an ApiError) for the caller to show.
 * Resolves with `{ filename, bytes }`, and, for a bulk archive, `archive`: how
 * many skeletons it holds (see `archiveReport`).
 */
export async function downloadFile(path, filename, { label = '', save = saveBlob } = {}) {
  const response = await request(path, {}, label || `preparing ${filename}…`);
  const blob = await response.blob();
  save(blob, filename);
  const archive = archiveReport(response.headers);
  return archive ? { filename, bytes: blob.size, archive } : { filename, bytes: blob.size };
}

/**
 * What the bulk SWC route says about the archive it sent, read from its headers
 * (`X-Archive-Asked`, `-Written`, `-Failed`, `-Not-Attempted`): the counts, or
 * `null` when the response carries none (every other download).  An archive cut
 * short by the time budget is a 200 and a zip like a whole one, so the headers
 * are the only place the viewer can learn it is short.  Counts that are not
 * whole non-negative numbers are not believed.
 */
export function archiveReport(headers) {
  const count = (name) => {
    const text = headers?.get?.(name);
    const n = text === null || text === undefined ? NaN : Number(text);
    return Number.isInteger(n) && n >= 0 ? n : null;
  };
  const asked = count('X-Archive-Asked');
  if (asked === null) return null;
  return {
    asked,
    written: count('X-Archive-Written') ?? 0,
    failed: count('X-Archive-Failed') ?? 0,
    notAttempted: count('X-Archive-Not-Attempted') ?? 0,
  };
}

const q = (params) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
};

// -- background jobs ---------------------------------------------------------
// A mesh build, an error-map measurement and a mesh difference all run as
// server jobs, so no request outlives the proxy's 300 s: one call starts (or
// joins) a job, cheap polls follow it.  `pollJob` is the one loop all three
// share.

/** What can decide which side of mesh B a vertex of mesh A is on (`diffJob`). */
const DIFF_SIGNS = ['normal', 'enclosure'];

/**
 * How long a poll asks the server to wait for its job to end (`?wait=`, seconds), for a
 * page that came over `protocol` (the navigation's `nextHopProtocol`): 1 over HTTP/2 or
 * HTTP/3, 0 (no wait) otherwise.  A waiting poll holds its connection for up to that
 * long, and over HTTP/1.1 the browser has six per server: a restore follows six builds
 * at once, and every other request of the page would queue behind them.  Over HTTP/2
 * (production, through nginx) they share one connection.
 */
export function pollWaitFor(protocol) {
  return /^h[23]/.test(String(protocol || '')) ? 1 : 0;
}

function pageProtocol() {
  try {
    return globalThis.performance?.getEntriesByType?.('navigation')?.[0]?.nextHopProtocol || '';
  } catch {
    return '';
  }
}

/** Poll timing (ms).  `wait` (seconds) is how long each poll asks the server to
 * hold it until the job ends (`pollWaitFor`): the server answers the moment the
 * build is done, so the next poll is sent at once, the first one too.  Without it
 * (`wait` 0) the first look comes after `first` (a cached render is done before
 * the browser has finished asking, and waiting a full interval for it was most of
 * a session restore's time) and the rest every `every`, which showed a finished
 * build up to `every` late (0.5 s on average, measured 0 to 0.7 s on production,
 * 2026-10-20).  A poll the server answered at once although it was asked to wait
 * (one that predates `wait`) is followed after the rest of `every`.
 * `requestTimeout` bounds the wait for a poll's answer to begin (its headers), so
 * a hung connection counts as a failed poll after that long instead of holding
 * the follow (and `alive`/Stop) until the proxy's 300 s.  Its body is then read
 * for as long as it keeps arriving, and given up only after `stallTimeout` with
 * no bytes: a finished surface of 8.5 M triangles is 154 MB, 50 MB on the wire,
 * and a limit on the whole poll cut it off at 12 to 15 MB every 20 s and began
 * it again from nothing until the follow gave up (RC1 c9025, 2026-10-27, on a
 * link carrying 0.7 MB/s).  A finished product whose download breaks off
 * `downloadTries` times ends the follow with a DownloadFailedError.  `now` is
 * the clock the give-up window and a poll's time are measured on.  Overridable
 * for tests. */
export const POLL_TIMING = {
  first: 150,
  every: 1000,
  wait: pollWaitFor(pageProtocol()),
  giveUp: 60000,
  requestTimeout: 20000,
  stallTimeout: 20000,
  downloadTries: 3,
  now: () => Date.now(),
};

/** "860 kB", "4.3 MB", "154 MB": a size in decimal units, as nginx's log counts bytes. */
export function sizeText(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1e6) return `${Math.max(1, Math.round(n / 1e3))} kB`;
  return n < 1e7 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e6).toLocaleString('en-US')} MB`;
}

/** "23 of 154 MB", or "23 MB" when the whole is not known.  The part is rounded
 * down, so a download one byte short of its end never reads as the whole. */
export function progressText(received, total) {
  if (!(total > 0)) return sizeText(received);
  if (received >= total) return `${sizeText(total).split(' ')[0]} of ${sizeText(total)}`;
  const unit = sizeText(total).split(' ')[1];
  const tenths = total < 1e7 && unit === 'MB';
  const scaled = received / (unit === 'kB' ? 1e3 : 1e6) * (tenths ? 10 : 1);
  const part = Math.floor(scaled + 1e-9) / (tenths ? 10 : 1);
  return `${tenths ? part.toFixed(1) : part.toLocaleString('en-US')} of ${sizeText(total)}`;
}

/** The viewer stopped hearing from the server while a job ran.  Not a
 * statement about the job: it may well finish there. */
export class ConnectionLostError extends ApiError {
  constructor(what, seconds) {
    super(0, `lost contact with the server for ${seconds} s while ${what} was running. `
      + 'It may still finish there: ask for it again in a moment.');
    this.lostSeconds = seconds;
  }
}

/**
 * The job finished on the server, and its product would not come down: the
 * download broke off `tries` times, or the server went quiet after part of it
 * had arrived (`lostSeconds`).  `mesh` says the product was a surface (a binary
 * reply always is), with `faces` triangles and `total` bytes when the reply's
 * header said so; `received` is the most of it any try got.  The server keeps a
 * finished build, so asking again downloads it without building it again.
 */
export class DownloadFailedError extends ApiError {
  constructor(what, {
    mesh = false, faces = null, total = null, received = 0, tries = 0, lostSeconds = 0,
  } = {}) {
    const size = [faces > 0 ? `${faces.toLocaleString('en-US')} triangles` : '', total > 0 ? sizeText(total) : '']
      .filter(Boolean).join(', ');
    const got = received > 0 ? progressText(received, total) : '';
    const how = lostSeconds
      ? `the server stopped answering for ${lostSeconds} s` + (got ? ` after ${got} had arrived` : '')
      : `it broke off ${tries === 1 ? 'once' : `${tries} times`}` + (got ? `, at most ${got} in` : '');
    super(0, mesh
      ? `${what} finished on the server${size ? ` (${size})` : ''}, but downloading the surface failed: ${how}. `
        + 'The server keeps it, so asking for it again downloads it without building it again; '
        + 'a coarser setting makes a smaller surface.'
      : `${what}: the server answered, but downloading its answer failed: ${how}. `
        + 'Ask for it again in a moment.');
    Object.assign(this, { faces, total, received, tries, lostSeconds, mesh });
  }
}

/** The binary form of a finished mesh (`sbfsem_web/mesh_binary.py`, docs/api.md). */
export const MESH_MEDIA_TYPE = 'application/x-sbfsem-mesh';
/** int32's lowest value: the binary's -0.0, which no coordinate takes. */
const NEGATIVE_ZERO = -(2 ** 31);
/** The binary is little-endian and is read through typed arrays, which take the
 * machine's own order: a big-endian machine asks for JSON. */
const LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

/**
 * A finished mesh job's binary reply as the job `JSON.parse` would give of its
 * JSON: the same keys and numbers, with `mesh.vertices` a Float32Array, `faces`
 * a Uint32Array and `vertex_data` a Float64Array or null.  A vertex travels as
 * int32 steps of 1e-4 µm, the JSON's own fourth decimal, and `k / 1e4` in
 * float64 is exactly the number the JSON text parses to (a division: `k * 1e-4`
 * is not always).  The vertices are kept as float32, that number narrowed as
 * the GPU's buffer narrows it, because the GPU buffer is all the page makes of
 * them: the drawn surface takes this array as its positions (render3d.js
 * `meshPositions`), so the page holds a surface's vertices once, at 4 bytes a
 * number, where it held them twice, at 8 in the mesh cache and 4 in the
 * geometry (RC1 c9025 at 0.0125 µm, 18.9 million triangles: 216 MiB less,
 * 2026-12-12).  Picking reads the geometry's float32 positions, and the
 * Section view and the level sets are not given a cell's surface.
 */
export function decodeMeshReply(buffer) {
  const headerLength = new DataView(buffer).getUint32(0, true);
  const { arrays, ...job } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength)),
  );
  const start = 4 + headerLength;
  // Copied out of the reply, so the int32 steps can go once the vertices are made.
  const view = (Type, name) => {
    const where = arrays[name];
    return where ? new Type(buffer, start + where[0], where[1]).slice() : null;
  };
  const [at, count] = arrays.vertices;
  const steps = new Int32Array(buffer, start + at, count);
  const vertices = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const k = steps[i];
    vertices[i] = k === NEGATIVE_ZERO ? -0 : k / 1e4;
  }
  // The header's mesh has null where each array goes, so the keys keep the JSON's order.
  job.mesh.vertices = vertices;
  job.mesh.faces = view(Uint32Array, 'faces');
  job.mesh.vertex_data = view(Float64Array, 'vertex_data');
  return job;
}

/** The bytes each array of the binary takes per number (mesh_binary.py `_ARRAYS`). */
const ARRAY_BYTES = { vertices: 4, faces: 4, vertex_data: 8 };

/**
 * What the first bytes of a binary reply say about all of it: `{ total, faces }`,
 * its length in bytes and the surface's triangles, or null while its header is
 * still on the way (or is not one).  From the header's `arrays`, because
 * through production's nginx the reply is compressed and has no Content-Length.
 */
export function meshReplySize(bytes) {
  if (bytes.byteLength < 4) return null;
  const length = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true);
  if (bytes.byteLength < 4 + length) return null;
  let head;
  try {
    head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length)));
  } catch {
    return null;
  }
  let end = 0;
  for (const [name, where] of Object.entries(head?.arrays || {})) {
    if (where) end = Math.max(end, where[0] + where[1] * (ARRAY_BYTES[name] || 1));
  }
  const faces = Number(head?.mesh?.n_faces);
  return { total: 4 + length + end, faces: Number.isFinite(faces) ? faces : null };
}

/** `chunks` (Uint8Arrays) as one, `bytes` long. */
function joined(chunks, bytes) {
  if (chunks.length === 1) return chunks[0];
  const out = new Uint8Array(bytes);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

function stopError(message, flags) {
  return Object.assign(new Error(message), flags);
}

/**
 * One poll of a job.  Asks for a finished mesh as binary: 7.2 MB instead of
 * 12.7 MB of JSON for c1178, which production's nginx compressed for 0.6 s of
 * every finished poll, and no JSON.parse.  `wait` (seconds) asks the server to
 * hold the poll until the job ends.
 *
 * The answer must begin (its headers) within `timeout` ms.  Its body is then
 * read as it arrives, however long that takes, and given up only when nothing
 * arrives for `stall` ms (POLL_TIMING).  `signal` aborts the request itself, so
 * Stop ends a download rather than leave it running behind the page.
 * `progress(received, total)` follows a body; when it answers false (the cell
 * is no longer wanted) the download is dropped with an error marked
 * `abandoned`.  `seen` is filled as the poll goes, for the caller to read when
 * it fails: `heard` (the clock's time of the headers or of the last bytes),
 * `answered` (the headers came, status 2xx), `mesh` (a binary, so a finished
 * surface), `received`, `total` and `faces` (from the binary's header, else
 * an uncompressed Content-Length; null when not known).
 */
async function pollOnce(jobId, label, {
  timeout = 0, stall = 0, wait = 0, signal = null, progress = null, seen = {}, clock = Date.now,
} = {}) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const options = controller ? { signal: controller.signal } : {};
  if (LITTLE_ENDIAN) options.headers = { Accept: `${MESH_MEDIA_TYPE}, application/json` };
  let timer = null;
  let failure = null;
  const abort = (error) => {
    failure ??= error;
    controller?.abort(error);
  };
  // The limit on the next sign of life: first the headers, then each piece of the body.
  const arm = (ms, message) => {
    clearTimeout(timer);
    if (ms > 0 && controller) timer = setTimeout(() => abort(stopError(message, { timedOut: true })), ms);
  };
  const stop = () => abort(stopError('stopped', { stopped: true }));
  if (signal?.aborted) stop();
  signal?.addEventListener('abort', stop, { once: true });
  Object.assign(seen, { heard: 0, answered: false, mesh: false, received: 0, total: null, faces: null });
  try {
    arm(timeout, `no answer in ${Math.round(timeout / 1000)} s`);
    const query = wait > 0 ? `?wait=${wait}` : '';
    const response = await request(`/api/mesh-jobs/${jobId}${query}`, options, label);
    seen.heard = clock();
    seen.answered = true;
    const type = (response.headers?.get?.('content-type') || '').split(';')[0].trim();
    seen.mesh = type === MESH_MEDIA_TYPE;
    const reader = response.body?.getReader?.();
    arm(stall, `the download stopped for ${Math.round(stall / 1000)} s`);
    if (!reader) {
      // No stream to follow (an old browser, a test's reply): read whole.
      return seen.mesh ? decodeMeshReply(await response.arrayBuffer()) : await response.json();
    }
    if (!response.headers.get('content-encoding')) {
      const length = Number(response.headers.get('content-length'));
      if (length > 0) seen.total = length;
    }
    const chunks = [];
    let sized = null;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      arm(stall, `the download stopped for ${Math.round(stall / 1000)} s`);
      chunks.push(value);
      seen.received += value.byteLength;
      seen.heard = clock();
      if (seen.mesh && !sized && seen.received < 1 << 20) {
        sized = meshReplySize(joined(chunks, seen.received));
        if (sized) Object.assign(seen, sized);
      }
      if (progress && progress(seen.received, seen.total) === false) {
        const dropped = stopError('no longer wanted', { abandoned: true });
        abort(dropped);
        throw dropped;
      }
    }
    clearTimeout(timer);
    const body = joined(chunks, seen.received);
    chunks.length = 0;
    if (seen.mesh) {
      // A typed array's own buffer: a lone chunk may be a view into a larger one.
      const exact = body.byteOffset === 0 && body.byteLength === body.buffer.byteLength
        ? body.buffer : body.slice().buffer;
      return decodeMeshReply(exact);
    }
    return JSON.parse(new TextDecoder().decode(body));
  } catch (error) {
    // What this poll's own limits or Stop did, in place of the bare AbortError a browser may give.
    throw failure || error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

/** Statuses a proxy answers while the service restarts or is busy: the job
 * may well be alive behind them, so the poll tries again. */
const TRANSIENT_STATUSES = new Set([502, 503, 504]);
const ABORT = Symbol('aborted');

function abortedError(message) {
  const error = new Error(message);
  error.aborted = true;
  return error;
}

/** Settle with `promise`, or with the ABORT sentinel the moment `signal`
 * fires, so Stop does not wait for a request that is in the air. */
function abortable(signal, promise) {
  if (!signal) return promise;
  return new Promise((resolve, reject) => {
    const stop = () => reject(ABORT);
    if (signal.aborted) { stop(); return; }
    signal.addEventListener('abort', stop, { once: true });
    promise.then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', stop));
  });
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The server's words for a failed job, naming the stage it was in. */
function jobFailure(job, what) {
  const detail = job.detail || `${what} failed`;
  const stage = job.failed_stage || '';
  const error = new ApiError(400, stage ? `failed during ${stage}: ${detail}` : detail);
  error.failedStage = stage;
  error.serverDetail = detail;
  return error;
}

/**
 * Follow one server job to its end.
 *
 * `start` is a function returning a promise of the start answer
 * (`{ job_id }`), or such a promise.  A function can be called again: when a
 * poll answers 404 (the job expired after ten minutes, or the server
 * restarted and lost it) the job is submitted once more and followed; a
 * promise cannot, so there a 404 is an error.
 *
 * `label` is the busy line's text; `what` names the work in messages
 * ("c1178 build").  `onStatus(job)` gets every poll's answer for progress
 * displays, and while polls fail `onStatus({ ...lastJob, reconnecting: true,
 * reconnectSeconds, error })`.  `onSubmitted(jobId)` is called once, when the
 * server has taken the job (its start answered), before the first poll.  A
 * network failure, a poll whose answer does not begin within
 * `POLL_TIMING.requestTimeout`, or a 502/503/504 is tolerated until the server
 * has been silent for `POLL_TIMING.giveUp` ms; after that a ConnectionLostError
 * says so (and the job is released, as it is before any other error ends the
 * follow).  The silence is counted from the last bytes heard, so a long
 * download is never counted in it.  While a finished product downloads,
 * `onStatus({ ...lastJob, downloading: { received, total, faces } })` follows
 * it (about four times a second, from half a second in).  A download that
 * breaks off is asked for again; after `POLL_TIMING.downloadTries` of them, or
 * the give-up window after one, a DownloadFailedError says the product was made
 * and would not come down.
 * `signal` (an AbortSignal) and `alive` (a function, consulted between
 * polls, before a resubmit and while a download arrives) both stop the follow,
 * and end a download in progress: a DELETE lets go of the job (the server stops
 * it, queued or running, once no other request waits on it) and the rejection carries
 * `aborted: true`, so callers go quiet rather than announce an error the
 * user caused on purpose.  A signal that is already aborted sends nothing.
 *
 * Resolves with the final `done` job (`job.mesh` or `job.result` holds the
 * product).  Rejects with an ApiError for a failed job; `error.failedStage`
 * and `error.serverDetail` carry the parts of its message.
 */
export async function pollJob(start, {
  label = 'working…', what = 'job', signal, alive, onStatus, onSubmitted, timing, page,
} = {}) {
  const {
    first, every, wait, giveUp, requestTimeout, stallTimeout, downloadTries, now: clock,
  } = { ...POLL_TIMING, ...timing };
  // A poll that waits on the server is sent at once; the server answers when there is news.
  const firstDelay = wait > 0 ? 0 : first;
  const begin = typeof start === 'function' ? start : () => start;
  // `page` (2.169.0): the job was asked for as this page's (`?page=`), and is let go of
  // as the page's, so a cancel the server has already done for it is not done twice.
  const cancel = (jobId) => {
    const own = page ? `?page=${encodeURIComponent(page)}` : '';
    fetch(`/api/mesh-jobs/${jobId}${own}`, { method: 'DELETE' }).catch(() => {});
  };
  const stopped = (jobId, message) => {
    if (jobId) cancel(jobId);
    notify('ready', '');
    return abortedError(message);
  };
  // Submit, and if Stop wins while the request is in the air, cancel the job
  // it eventually starts rather than leave it queued for nobody.
  const submit = async () => {
    if (signal?.aborted) throw ABORT;
    const started = begin();
    try {
      return (await abortable(signal, started)).job_id;
    } catch (error) {
      if (error === ABORT) started.then((answer) => cancel(answer?.job_id), () => {});
      throw error;
    }
  };
  // A progress display that throws must not end the follow: the job is still
  // running on the server.  Said in the console, then carried on.
  const report = (job) => {
    try {
      onStatus?.(job);
    } catch (error) {
      console.error('job status callback failed', error);
    }
  };
  const t0 = clock();
  let resubmitted = false;
  let jobId = null;
  let lastJob = null;
  // While polls fail: since when the server has been silent, and the downloads
  // that broke off (`broken`: how many; `product`: what they said of it).
  let silentSince = 0;
  let broken = 0;
  let product = null;
  const downloadFailed = (extra) => new DownloadFailedError(what, { ...product, tries: broken, ...extra });
  try {
    if (alive && !alive()) throw stopped(null, `${what} abandoned`);
    jobId = await submit();
    if (signal?.aborted) throw ABORT;
    try {
      onSubmitted?.(jobId);
    } catch (error) {
      console.error('job submitted callback failed', error);
    }
    let delay = firstDelay;
    for (;;) {
      notify(label, 'busy');
      await abortable(signal, pause(delay));
      delay = every;
      if (alive && !alive()) throw stopped(jobId, `${what} abandoned`);
      const asked = clock();
      const seconds = Math.round((asked - t0) / 1000);
      const seen = {};
      let began = 0;
      let shown = 0;
      // A body on its way (a finished product): said once it has taken half a
      // second, and given up when the cell is no longer wanted.
      const progress = (received, total) => {
        if (alive && !alive()) return false;
        const at = clock();
        began ||= at;
        if (at - began < 500 || at - shown < 250) return true;
        shown = at;
        notify(`${what}: downloading ${progressText(received, total)}`, 'busy');
        report({
          ...(lastJob || { status: 'running' }), progress: null,
          kind: seen.mesh ? 'mesh' : lastJob?.kind,
          downloading: { received, total, faces: seen.faces },
        });
        return true;
      };
      let job;
      try {
        job = await abortable(signal, pollOnce(jobId, `${label} ${seconds}s`, {
          timeout: requestTimeout, stall: stallTimeout, wait, signal, progress, seen, clock,
        }));
      } catch (error) {
        if (error === ABORT) throw error;
        if (error?.abandoned) throw stopped(jobId, `${what} abandoned`);
        if (error instanceof ApiError && error.status === 404) {
          // Nobody wants the job any more: do not start another for them.
          if (alive && !alive()) throw stopped(null, `${what} abandoned`);
          if (signal?.aborted) throw ABORT;
          if (resubmitted || typeof start !== 'function') {
            throw new ApiError(404, `${what}: the server no longer has this job`
              + (resubmitted ? ' (it lost it twice)' : '')
              + '. It expired, or the server restarted. Ask for it again.');
          }
          // Expired or lost in a restart: ask again, once.  The server's
          // cache answers at once if the work had finished.
          resubmitted = true;
          jobId = await submit();
          delay = firstDelay;
          continue;
        }
        const transient = !(error instanceof ApiError) || TRANSIENT_STATUSES.has(error.status);
        if (!transient) {
          cancel(jobId);
          throw error;
        }
        const now = clock();
        if (seen.answered) {
          // The server answered and its answer broke off part way: a download
          // that failed, not a server that went away.
          broken += 1;
          product = {
            mesh: seen.mesh || !!product?.mesh,
            faces: seen.faces ?? product?.faces ?? null,
            total: seen.total ?? product?.total ?? null,
            received: Math.max(seen.received, product?.received || 0),
          };
          if (broken >= downloadTries) {
            cancel(jobId);
            throw downloadFailed();
          }
        }
        silentSince = seen.heard ? Math.max(silentSince, seen.heard) : (silentSince || now);
        const silent = Math.round((now - silentSince) / 1000);
        if (now - silentSince > giveUp) {
          // The poll's own error ("504 ... the gateway gave up") describes a
          // build request, not this follow: say what happened to it instead.
          cancel(jobId);
          throw product ? downloadFailed({ lostSeconds: silent }) : new ConnectionLostError(what, silent);
        }
        report({
          ...(lastJob || { status: 'unknown' }), reconnecting: true,
          reconnectSeconds: silent,
          ...(seen.answered ? {
            progress: null,
            kind: seen.mesh ? 'mesh' : lastJob?.kind,
            downloading: { received: seen.received, total: seen.total, faces: seen.faces, broke: true },
          } : {}),
          error: seen.answered
            ? `the download broke off at ${progressText(seen.received, seen.total)}: ${error?.message || error}`
            : String(error?.detail || error?.message || error),
        });
        continue;
      } finally {
        // The busy line said the download: give it back to whatever else is in the air.
        if (shown) notify(pending ? 'working…' : 'ready', pending ? 'busy' : '');
      }
      silentSince = 0;
      broken = 0;
      product = null;
      lastJob = job;
      report(job);
      if (job.status === 'done') return job;
      if (job.status === 'error') throw jobFailure(job, what);
      if (job.status === 'cancelled') throw abortedError(`${what} cancelled`);
      // Held by the server until it had news: ask again at once.  Answered at once:
      // after the rest of the interval, as without `wait`.
      if (wait > 0) delay = Math.max(0, every - (clock() - asked));
    }
  } catch (error) {
    if (error === ABORT) throw stopped(jobId, `${what} stopped`);
    throw error;
  }
}

/**
 * POST /api/neurons.  A cell of a volume outside Viking read from its source for
 * the first time is a job (the server answers 202, 2.102.0), which a proxy's limit
 * on one request cannot cut off: followed by pollJob, its stage given to `onStatus`
 * (loadprogress.js `stageText`), and the cell asked for again once it is done,
 * which the server answers from the copy it now holds.  A load no longer wanted
 * (`alive` false, the load strip's Stop) stops the job.
 */
async function postLoad(body, label, { onStatus, alive } = {}) {
  const post = (b) => request('/api/neurons', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b),
  }, label);
  const first = await post(body);
  if (first.status !== 202) return first.json();
  const started = await first.json();
  await pollJob(Promise.resolve(started), {
    label: `reading c${body.id}…`, what: `reading c${body.id}`, onStatus, alive,
  });
  // Read and held now: the same load, without the refresh that asked for the read.
  const again = await post({ ...body, refresh: false });
  if (again.status === 202) {
    throw new ApiError(500, `c${body.id}: the server read the cell but no longer holds it; load it again`);
  }
  return again.json();
}

const postJSON = (path, body, label) => request(path, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
}, label).then((r) => r.json());

/**
 * POST `body` as JSON and save the file the server answers, named as its
 * Content-Disposition says (else `fallback`); rejects with the server's reason.
 */
async function postDownload(path, body, fallback, label = '') {
  const response = await request(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }, label || `preparing ${fallback}…`);
  const blob = await response.blob();
  const named = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') || '');
  const filename = named ? named[1] : fallback;
  saveBlob(blob, filename);
  return { filename, bytes: blob.size };
}

export const api = {
  health: () => getJSON('/api/health'),

  // Documents saved on the server, under user-named folders.
  // The saves in folders that nest, Render compares among them (2.98.0; api/store.py).
  storeList: (path) => getJSON(`/api/store?${new URLSearchParams({ path: path || '' })}`),
  storeCreateFolder: (path, name) =>
    request('/api/store/folders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: path || '', name }),
    }, 'creating folder…').then((r) => r.json()),
  storeDeleteFolder: (path) =>
    request(`/api/store/folders?${new URLSearchParams({ path })}`, { method: 'DELETE' }, 'deleting folder…'),
  storeRead: (path, name) =>
    getJSON(`/api/store/file?${new URLSearchParams({ path, name, kind: 'workspace' })}`, 'opening…'),
  storeReadBytes: (path, name, kind = 'compare') =>
    request(`/api/store/file?${new URLSearchParams({ path, name, kind })}`, {}, 'opening…')
      .then((r) => r.arrayBuffer()),
  storeWrite: (path, name, document) =>
    request(`/api/store/file?${new URLSearchParams({ path, name, kind: 'workspace' })}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(document),
    }, 'saving…').then((r) => r.json()),
  storeWriteBytes: (path, name, bytes, kind = 'compare') =>
    request(`/api/store/file?${new URLSearchParams({ path, name, kind })}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' },
      body: bytes,
    }, 'saving…').then((r) => r.json()),
  storeDelete: (path, name, kind) =>
    request(`/api/store/file?${new URLSearchParams({ path, name, kind })}`, { method: 'DELETE' }, 'deleting…'),
  // What one person sends another from those saves (2.98.0; api/inbox.py).  The page's
  // first look is quiet: it must not announce itself in the status line.
  inbox: () => fetch('/api/inbox').then((r) => (r.ok ? r.json() : { me: null, items: [] })),
  inboxPeople: () => getJSON('/api/inbox/people'),
  inboxSend: (body) =>
    request('/api/inbox/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }, 'sending…').then((r) => r.json()),
  inboxFile: (id) => request(`/api/inbox/${encodeURIComponent(id)}/file`, {}, 'opening…'),
  // Quiet too: it follows the item's opening, whose words the status line keeps.
  inboxOpened: (id) =>
    fetch(`/api/inbox/${encodeURIComponent(id)}/opened`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    }).then((r) => (r.ok ? r.json() : null)),
  inboxDismiss: (id) => request(`/api/inbox/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  saveFolders: () => getJSON('/api/saves'),
  saveCreateFolder: (name) =>
    request('/api/saves', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }, 'creating folder…').then((r) => r.json()),
  saveList: (folder) => getJSON(`/api/saves/${encodeURIComponent(folder)}`),
  saveDeleteFolder: (folder) =>
    request(`/api/saves/${encodeURIComponent(folder)}`, { method: 'DELETE' }, 'deleting folder…'),
  saveWrite: (folder, name, document) =>
    request(`/api/saves/${encodeURIComponent(folder)}/${encodeURIComponent(name)}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(document),
    }, 'saving…').then((r) => r.json()),
  saveRead: (folder, name) =>
    getJSON(`/api/saves/${encodeURIComponent(folder)}/${encodeURIComponent(name)}`, 'opening…'),
  saveDelete: (folder, name) =>
    request(`/api/saves/${encodeURIComponent(folder)}/${encodeURIComponent(name)}`,
      { method: 'DELETE' }, 'deleting…'),
  // Polled on a timer, so it must not announce itself in the status line.
  build: () => fetch('/api/build', { cache: 'no-store' }).then((r) => {
    if (!r.ok) throw new Error(`build check failed: ${r.status}`);
    return r.json();
  }),
  // The Settings tab: this browser's cached files, and the server's tools (an admin's).
  clearBrowserCache: () =>
    request('/api/browser/clear-cache', { method: 'POST' }, 'clearing cached files…').then((r) => r.json()),
  // The annotations Viking's curve fit pulled toward a much wider linked one, in every
  // loaded cell this account may see (the Settings tab's Correction log).
  correctionLog: (ratio) => getJSON(`/api/correction-log${q({ ratio })}`),
  adminWhoami: () => getJSON('/api/admin/whoami'),
  adminStatus: () => getJSON('/api/admin/status', 'server status…'),
  // The Settings tab's Activity (2.94.0): asked every 2 s, so no status line of its own.
  adminActivity: ({ polls = false, user = null, limit = null } = {}) =>
    getJSON(`/api/admin/activity${q({ polls: polls ? 'true' : null, user, limit })}`),
  // A past day of it (2.96.0), and the same as a download, polls included.
  adminActivityHistory: ({ start, end, polls = false, user = null, limit = null }) =>
    getJSON(`/api/admin/activity/history${q({ start, end, polls: polls ? 'true' : null, user, limit })}`,
      'reading the activity…'),
  adminActivityExportUrl: ({ start, end, user = null }) => `/api/admin/activity/export${q({ start, end, user })}`,
  adminClearRenders: (disk) =>
    postJSON('/api/admin/clear-renders', { confirm: 'clear', disk: Boolean(disk) }, 'clearing cached renders…'),
  adminRecycleWorkers: () =>
    postJSON('/api/admin/recycle-workers', { confirm: 'recycle' }, 'replacing the build processes…'),
  adminRestart: () => postJSON('/api/admin/restart', { confirm: 'restart' }, 'restarting the server…'),
  volumes: () => getJSON('/api/volumes', 'volumes…'),
  // Volume context: the fitted IPL boundary sheets and the vasculature; `flat`
  // is renderoptions.flatQuery's, {} for the volume's own Z.
  boundaryMesh: (source, layer, decimate = 2, flat = {}) =>
    getJSON(`/api/volumes/${source}/boundary/${layer}/mesh${q({ decimate, ...flat })}`,
      `${layer} boundary…`),
  vesselMesh: (source, flat = {}) =>
    getJSON(`/api/volumes/${source}/vessels/mesh${q(flat)}`, 'blood vessels…'),
  search: (source, label, exact = false) =>
    getJSON(`/api/volumes/${source}/search${q({ label, exact })}`, 'searching…'),
  // Every label in the volume (2.118.0): Find with nothing typed.  Kept on the server and
  // brought up to date there; `full` reads it whole again.
  labels: (source, full = false) =>
    getJSON(`/api/volumes/${source}/labels${q(full ? { full } : {})}`, 'listing labels…'),
  // The Viking ExportPortal grammar: IDs, ranges, and label terms. The server
  // parses and resolves labels against this volume, so the dialog and a
  // posted .txt file understand exactly the same strings.
  resolveStructures: (source, text) =>
    request(`/api/volumes/${source}/resolve-structures`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    }, 'resolving structures…').then((r) => r.json()),

  loaded: () => getJSON('/api/neurons'),
  /**
   * Load a cell (`postLoad`: a first read from a source outside Viking is a job
   * the page follows, `onStatus` its stage and `alive` false stopping it).
   */
  load: (body, { onStatus, alive } = {}) => counted(body.source, body.id, () => {
    const sent = withMoves(body);
    return postLoad(sent, `loading c${body.id}…`, { onStatus, alive })
      .then((detail) => { rememberLoad(sent, detail); return remember(detail); });
  }),
  /**
   * Load another copy of a cell -- the cell under another registration setting
   * (`live_registration`, `section_corrections`) -- without making it this tab's:
   * Render compare builds a layer from it by naming its `copy_tag` (registrations.js).
   * Not counted as a load of the tab's cell, and the person's own moves are not
   * sent, so the copy is the setting's plain one.
   */
  loadCopy: (body) => postLoad(body, `loading c${body.id} under another registration…`)
    .then((detail) => { rememberLoad(body, detail, { own: false }); return detail; }),
  importFile: (file) => {
    const form = new FormData();
    form.append('file', file);
    return request('/api/neurons/import', { method: 'POST', body: form }, 'importing…')
      .then((r) => r.json()).then(remember);
  },
  renderPrefs: (source, id) =>
    getJSON(`/api/neurons/${source}/${id}/render-prefs`),
  attachRender: (source, id, render) =>
    request(`/api/neurons/${source}/${id}/render-prefs`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(render),
    }, `attaching render to c${id}…`).then((r) => r.json()),
  detachRender: (source, id) =>
    request(`/api/neurons/${source}/${id}/render-prefs`, { method: 'DELETE' },
      `detaching render from c${id}…`).then((r) => r.json()),
  unload: (source, id) =>
    request(`/api/neurons/${source}/${id}`, { method: 'DELETE' }).then((r) => r.json())
      .finally(() => forgetLoad(source, id)),

  detail: (source, id) => getJSON(`/api/neurons/${source}/${id}`).then(remember),
  /** The cell's annotations; `copy` names another copy of it than the tab's (a Render compare layer's). */
  nodes: (source, id, cellOnly = true, { copy } = {}) =>
    getJSON(`/api/neurons/${source}/${id}/nodes${q({ cell_only: cellOnly, copy })}`, 'annotations…'),
  /** The links between annotations: `{ structure_id, a, b }` Location ID pairs. */
  edges: (source, id) => getJSON(`/api/neurons/${source}/${id}/edges`, 'annotation links…'),
  /** Splined closed-curve outlines (TypeCode 6), in microns, in the cell's frame. */
  closedCurves: (source, id, { copy } = {}) =>
    getJSON(`/api/neurons/${source}/${id}/closed-curves${copyQuery(copy)}`, 'outlines…'),
  /** The cell's segments; `flat` as boundaryMesh's (the flattened view's skeleton). */
  skeleton: (source, id, flat = {}) =>
    getJSON(`/api/neurons/${source}/${id}/skeleton${q(flat)}`, 'skeleton…'),
  /** The cell's soma, thick and thin annotations by Location ID (2.129.0). */
  parts: (source, id, params = {}) =>
    getJSON(`/api/neurons/${source}/${id}/parts${q(params)}`, 'parts…'),
  /** The annotations as an averaged wireframe: rings, lines along, ties. */
  annotationWire: (source, id, params = {}) =>
    getJSON(`/api/neurons/${source}/${id}/annotation-wire${q(params)}`, 'annotation wireframe…'),
  /** Where one Viking Location is: a loaded cell answers, else Viking (404 if unknown). */
  locate: (source, locationId) =>
    getJSON(`/api/volumes/${source}/locations/${locationId}`, `locating ${locationId}…`),
  freshness: (source, id) => getJSON(`/api/neurons/${source}/${id}/freshness`),
  /** Many cells' freshness in one request per volume: `[{ source, id }]`, each
   * sent with the copy of the cell this tab holds. */
  freshnessBatch: (cells) =>
    request('/api/neurons/freshness', freshnessBody(cells), 'checking Viking for updates…').then((r) => r.json()),
  /** The same, asked on a visible tab's minute timer (2.158.0): quiet, so the status line
   * does not say "checking…" and "ready" every minute, and `timer=1` so the admin's
   * Activity counts it as a poll. */
  freshnessPoll: async (cells) => {
    const r = await fetch('/api/neurons/freshness?timer=1', freshnessBody(cells));
    if (!r.ok) throw new ApiError(r.status, `${r.status} ${r.statusText}`.trim());
    return r.json();
  },
  // Shared libraries (materials, gradients): what one user saves, all see.
  library: (kind) => getJSON(`/api/library/${kind}`),
  librarySave: (kind, name, doc) =>
    request(`/api/library/${kind}/${encodeURIComponent(name)}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(doc),
    }, `saving ${name}…`).then((r) => r.json()),
  libraryDelete: (kind, name) =>
    request(`/api/library/${kind}/${encodeURIComponent(name)}`, { method: 'DELETE' },
      `deleting ${name}…`).then((r) => r.json()),
  lastModified: (source, id) =>
    getJSON(`/api/neurons/${source}/${id}/last-modified`, 'checking history…'),
  /** Who Viking attributes each of the cell's annotations to, live. */
  annotators: (source, id, opts = {}) =>
    getJSON(`/api/neurons/${source}/${id}/annotators${q(opts)}`, `annotators of c${id}…`),
  /**
   * Build a mesh through a background job, so no build can outlive an HTTP
   * request. One call starts (or joins) the job; cheap polls follow it, with
   * the elapsed time in the busy line so a long build reads as working, not
   * hung. `alive` (optional) is consulted between polls — when it returns
   * false the poll stops, a cancel is sent for a still-queued job, and the
   * rejection carries `aborted: true` so callers can go quiet instead of
   * announcing an error the user caused on purpose (by unloading the cell).
   * `signal` (optional AbortSignal) does the same on demand (a Stop button).
   * `onStatus` (optional) gets each poll's answer, for the load strip, and
   * `onSubmitted` (optional) is called once the server has taken the build.
   */
  /**
   * What a render with `opts` would cost on this tab's copy of the cell,
   * before it is built (`GET .../render-estimate`): for Closed curve and Hybrid
   * the raster's voxels and faces, triangles, the server's memory, seconds,
   * the page's JSON, the limits and the finest Voxel size that fits.  Quiet:
   * it is asked while a size is typed, so it never touches the busy line.
   * Rejects with an ApiError, or an AbortError when `signal` fires.
   */
  renderEstimate: async (source, id, opts = {}, { signal } = {}) => {
    const response = await fetch(withCopy(`/api/neurons/${source}/${id}/render-estimate${q(opts)}`),
      signal ? { signal } : {});
    if (!response.ok) {
      let detail = `${response.status} ${response.statusText}`.trim();
      try {
        const body = await response.json();
        if (body?.detail) detail = typeof body.detail === 'string'
          ? body.detail : formatValidationDetail(body.detail);
      } catch { /* not JSON */ }
      throw new ApiError(response.status, detail);
    }
    return response.json();
  },
  /**
   * `page` (2.169.0, the page's own id): the build is this page's 3D render of the cell,
   * and the server lets go of the page's earlier builds of it the moment it is asked for.
   * `order`, the draw's number (larger for a later one): a request that arrives after a
   * later one of the cell, both in the air at once, does not replace it on the server.
   */
  mesh: async (source, id, opts = {}, { alive, signal, onStatus, onSubmitted, page, order } = {}) => {
    const own = page ? { ...opts, page, ...(order != null ? { order } : {}) } : opts;
    const job = await pollJob(
      () => getJSON(`/api/neurons/${source}/${id}/mesh-job${q(own)}`, `meshing c${id}…`),
      { label: `meshing c${id}…`, what: `c${id} build`, alive, signal, onStatus, onSubmitted, page });
    return job.mesh;
  },
  /**
   * The page's Stop (2.169.0): the server lets go of every build the page asked for as
   * its own (`page`), each stopped unless another tab or person waits on it.  Resolves
   * with how many it stopped, or null when the server could not be asked.
   */
  releasePage: (page) => fetch(`/api/mesh-jobs?page=${encodeURIComponent(page)}`, { method: 'DELETE' })
    .then((r) => (r.ok ? r.json() : null)).then((b) => (b ? b.stopped : null)).catch(() => null),
  /**
   * Have the server keep the whole-cell grid of the render `opts` describes, built
   * in the background when it has none (`GET .../grid-job`): asked when move mode
   * starts, so the first Apply contours only the blocks its moves touched.  Quiet
   * and not followed: nothing waits on it, and a failure costs only that speed.
   */
  gridJob: (source, id, opts = {}) => fetch(withCopy(`/api/neurons/${source}/${id}/grid-job${q(opts)}`))
    .then((r) => (r.ok ? r.json() : null)).catch(() => null),
  /**
   * Hold one rendering to the cell's own annotations, point by point, as a
   * server job (the work can take minutes on a big cell).  Resolves with the
   * result, which carries no geometry: `{ mesh_id, n_vertices, vertex_um,
   * rim_xyz, rim_um, rim_stride, n_rims, scale_um, deviation }`.  The caller
   * attaches it to the mesh it holds after checking `mesh_id`.  `copy` names the
   * copy of the cell (a summary's `copy_tag`) to build and measure when a layer
   * is not on the copy this tab loaded last; it goes as `?copy=`, in place of the
   * automatic one.  Left out, it is this tab's copy, as before.
   */
  deviationJob: async (source, id, options, { signal, alive, onStatus, copy } = {}) => {
    const job = await pollJob(
      () => postJSON(`/api/neurons/${source}/${id}/mesh-deviation-job${copyQuery(copy)}`, options,
        `measuring c${id} against its annotations…`),
      { label: `measuring c${id}…`, what: `c${id} measurement`, signal, alive, onStatus });
    if (!job.result) throw new ApiError(500, `c${id} measurement finished without a result`);
    return job.result;
  },
  /** Mesh A's signed distance to mesh B, as a server job: `{ a, b, samples?,
   * sign?, both? }` in, `{ mesh_id, n_vertices, distance_um, ... }` out.
   * `sign` is what decides which side of B a vertex is on: 'normal' (B's
   * outward normal at the nearest surface sample: the server's default, and
   * wrong where that sample is on a piece buried inside B) or 'enclosure'
   * (whether B's solid encloses the vertex: a ray count over B with its round open
   * ends closed, and B's winding number where a closing fan would be a sheet that is
   * not there; the same from every ray direction except for a vertex on B's surface,
   * where B is open (the Original pathway); tens of seconds on a large cell, and
   * only ever a job: the blocking `mesh-diff` route answers a 400).  It is sent
   * as given and left out when not given, so a caller that never heard of it
   * measures what it always did.  `both` also returns B's field against A
   * (`distance_b_um`, with `mesh_id_b` and `n_vertices_b`); the server keeps one
   * cached measurement per sign, so asking for it after the one-way answer costs
   * the reverse pass alone, and dropping it costs nothing.
   *
   * `copy` and `copyB` name the copy of the cell (a summary's `copy_tag`) that
   * mesh A and mesh B are built from and held to, when a layer is not on the
   * copy this tab loaded last (a surface before and after a setting that moves
   * the annotations).  `copy` goes as `?copy=`, in place of the automatic one,
   * as for every request for the cell; `copyB` as the body's `copy_b`.  Left
   * out, both meshes are of this tab's copy, as before. */
  diffJob: async (source, id, body, { signal, alive, onStatus, copy, copyB } = {}) => {
    if (body && body.sign !== undefined && !DIFF_SIGNS.includes(body.sign)) {
      throw new ApiError(400, `the sign of a difference is one of ${DIFF_SIGNS.join(' or ')}, not ${body.sign}`);
    }
    const sent = copyB ? { ...body, copy_b: copyB } : body;
    const job = await pollJob(
      () => postJSON(`/api/neurons/${source}/${id}/mesh-diff-job${copyQuery(copy)}`, sent,
        `measuring c${id} difference…`),
      { label: `measuring c${id} difference…`, what: `c${id} difference`, signal, alive, onStatus });
    if (!job.result) throw new ApiError(500, `c${id} difference finished without a result`);
    return job.result;
  },
  /**
   * Render compare's report (comparereport.js `reportBody` in), as a server job:
   * resolves with what the PDF is, `{ filename, bytes, pages, seconds, notes, jobId }`;
   * `compareReportPath(jobId)` is where it is fetched from (for the ten minutes a
   * finished job is kept).  Stop (`signal`) cancels the job, and the server stops
   * it at its next step.
   */
  compareReportJob: async (source, id, body, { signal, onStatus } = {}) => {
    const job = await pollJob(
      () => postJSON(`/api/neurons/${source}/${id}/compare-report-job`, body, `starting the c${id} report…`),
      { label: `c${id} report…`, what: `c${id} report`, signal, onStatus });
    if (!job.result) throw new ApiError(500, `c${id} report finished without a file`);
    return { ...job.result, jobId: job.job_id };
  },
  compareReportPath: (jobId) => `/api/compare-reports/${encodeURIComponent(jobId)}`,
  synapseMesh: (source, id, type, opts = {}) =>
    getJSON(`/api/neurons/${source}/${id}/synapses/${encodeURIComponent(type)}/mesh`
      + q({ radius_um: opts.radius_um ?? 0.5, shape: opts.shape ?? 'circle', ...(opts.flat || {}) })),

  /** How thick a volume's IPL is, along the layers' normals and along Z, and where it thins. */
  iplThickness: (source) => getJSON(`/api/volumes/${source}/ipl-thickness`, 'IPL thickness…'),
  /**
   * Where the volume's IPL lies laid flat `by` a way ('tilt' or 'warp'): the X and Y its markers
   * span in that frame, the flat sheets' Z (`inl_z_um` 0, `gcl_z_um`) and, under tilt, the angle.
   * Settings → Volume alignment spreads a new grid's lattice over it.
   */
  flattenFrame: (source, by) => getJSON(`/api/volumes/${source}/flatten-frame${q({ by })}`, 'flattened IPL…'),
  /** What Viking says of a volume beyond /api/volumes: the scale a load uses, its damaged sections. */
  volumeFacts: (source) => getJSON(`/api/volumes/${source}/facts`),
  // Settings → Volume alignment's Bounds (2.147.0): the box every annotation of a Viking volume lies in.
  volumeExtent: (source) => getJSON(`/api/volumes/${source}/extent`),
  /** Each volume's defaults as they stand, which were changed and by whom, and what this account may change. */
  volumeSettings: () => getJSON('/api/volumes/settings'),
  /**
   * Change a volume's defaults for everyone (a Reviewer on it in Viking, or a site admin):
   * `{ flip_z: true, note: '…' }`, null puts the built-in value back.
   */
  changeVolumeSettings: (source, changes) =>
    request(`/api/volumes/${encodeURIComponent(source)}/settings`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ changes }),
    }, 'saving…').then((r) => r.json()),
  /**
   * Keep a volume's placement, Flatten IPL and grid for this site admin alone (Settings → Volume
   * alignment's Save for me only, 2.188.0): `values` `{ placement, flatten, flatten_grid }`.
   */
  keepPrivatePlacement: (source, values) =>
    request(`/api/volumes/${encodeURIComponent(source)}/private`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values }),
    }, 'saving…').then((r) => r.json()),
  /** Drop this person's own placement of a volume (Back to everyone's). */
  dropPrivatePlacement: (source) =>
    request(`/api/volumes/${encodeURIComponent(source)}/private`, { method: 'DELETE' }, 'saving…')
      .then((r) => r.json()),
  /** Fast, Recommended and Best for each kind of cell as they stand, and whether this account may change them. */
  renderSpeeds: () => getJSON('/api/render-speeds'),
  /** Set one speed for one kind of cell, for everyone (a site admin's); `set` null puts the tier's own back. */
  changeRenderSpeed: (kind, tier, set) =>
    request(`/api/render-speeds/${encodeURIComponent(kind)}/${encodeURIComponent(tier)}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ set }),
    }, 'saving…').then((r) => r.json()),
  stratification: (source, id, opts = {}) =>
    getJSON(`/api/neurons/${source}/${id}/stratification${q(opts)}`, 'stratification…'),
  synapseStratification: (source, id, type, opts = {}) =>
    getJSON(`/api/neurons/${source}/${id}/synapse-stratification/${encodeURIComponent(type)}${q(opts)}`),
  /** The dendritic field's hull; `opts.axon` (Location IDs, comma separated) leaves the axon out. */
  hull: (source, id, opts = {}) => getJSON(`/api/neurons/${source}/${id}/hull${q(opts)}`),
  /** Segments, orders, Sholl, the soma, primary dendrites and the field's shape (branches.js). */
  branches: (source, id, opts = {}) =>
    getJSON(`/api/neurons/${source}/${id}/branches${q(opts)}`, `branches of c${id}…`),
  branchesFile: (source, id, fmt, opts, filename) =>
    downloadFile(`/api/neurons/${source}/${id}/branches.${fmt}${q(opts)}`, filename),
  ieRatio: (source, id) => getJSON(`/api/neurons/${source}/${id}/ie-ratio`),
  /** Cable length, longest path, branch points and tips of the traced skeleton. */
  morphometrics: (source, id, opts = {}) =>
    getJSON(`/api/neurons/${source}/${id}/morphometrics${q(opts)}`),
  /** Loops, unlinked pieces, jumps, hairpins, spikes, spokes and stubs, by Location ID. */
  skeletonCheck: (source, id) =>
    getJSON(`/api/neurons/${source}/${id}/skeleton/check`, 'checking the skeleton…'),
  /**
   * How far the section correction and the current transforms moved the cell,
   * and whether the links across sections agree better after (`pair`:
   * correction, transforms or both).  Milliseconds, so a plain GET; it is
   * answered from the copy the page loaded, like every request for the cell.
   */
  shiftSummary: (source, id, pair = 'correction') =>
    getJSON(`/api/neurons/${source}/${id}/shift-summary${q({ pair })}`),
  /**
   * The damaged sections of the cell's volume, the ones the cell crosses and a disc at
   * each crossing (`marks`), for Display → Mark damaged sections; `copy` names another
   * copy than the tab's (a Render compare layer's).
   */
  damagedSections: (source, id, { copy } = {}) =>
    getJSON(`/api/neurons/${source}/${id}/damaged-sections${copyQuery(copy)}`, 'damaged sections…'),
  /** The cell's own rows of the Correction log at `ratio`, from the copy the page loaded. */
  correctionPulls: (source, id, ratio) =>
    getJSON(`/api/neurons/${source}/${id}/correction-pulls${q({ ratio })}`),
  surfaceArea: (source, id) => getJSON(`/api/neurons/${source}/${id}/surface-area`),
  dendriteDiameter: (source, id, binWidth = 5) =>
    getJSON(`/api/neurons/${source}/${id}/dendrite-diameter${q({ bin_width: binWidth })}`),
  openEnded: (source, id) => getJSON(`/api/neurons/${source}/${id}/open-ended`),
  tortuosity: (source, id, a, b, dim = 2) =>
    getJSON(`/api/neurons/${source}/${id}/tortuosity${q({ location_a: a, location_b: b, dim })}`),

  network: (source, ids) =>
    getJSON(`/api/network${q({ source, ids: ids.join(',') })}`, 'network…'),
  /** The getAllLinkedNeurons table: every synapse, its partner and position. */
  linkedNeurons: (source, id, opts = {}) =>
    getJSON(`/api/neurons/${source}/${id}/linked-neurons${q(opts)}`, `linked neurons of c${id}…`),
  linkedNeuronsUrl: (source, id, fmt, opts = {}) =>
    withCopy(`/api/neurons/${source}/${id}/linked-neurons.${fmt}${q(opts)}`),
  /**
   * How far each synapse is from the soma, the first branch point or a Location ID,
   * by POST: the body carries a person's pasted groups and colors (synapsedistance.js
   * `distanceBody`), too long for a link.
   */
  synapseDistances: (source, id, body) =>
    postJSON(`/api/neurons/${source}/${id}/synapse-distances`, body, `synapse distances of c${id}…`),
  /** The table (csv, xlsx) or a figure (box.png, topdown.svg, ...), saved as a download. */
  synapseDistancesFile: (source, id, fmt, body, filename) =>
    postDownload(`/api/neurons/${source}/${id}/synapse-distances.${fmt}`, body, filename),
  /**
   * What the cell's inputs, outputs and other contacts connect to, by POST: the body
   * carries the label map, the grouping and the colors (composition.js `compositionBody`).
   */
  composition: (source, id, body) =>
    postJSON(`/api/neurons/${source}/${id}/composition`, body, `composition of c${id}…`),
  /** The tables (csv, xlsx) or a side's figure (bar.png, pie.svg, ...), saved as a download. */
  compositionFile: (source, id, fmt, body, filename) =>
    postDownload(`/api/neurons/${source}/${id}/composition.${fmt}`, body, filename),
  /** Several loaded cells' compositions side by side, each cell sent with the copy this tab holds. */
  compositionCells: (body) => postJSON('/api/composition/cells', withCopies(body), 'comparing cells…'),
  /**
   * Connectivity by type among a volume's loaded cells `ids` (typeconnectivity.js, 2.107.0):
   * every connection that touches one, and the tables at the body's threshold.
   */
  typeConnectivity: (source, ids, body) => postJSON('/api/connectivity/types', {
    ...body, source, cells: ids.map((id) => ({ id, copy: copies.get(cellKey(source, id)) || undefined })),
  }, 'connectivity by type…'),
  /**
   * Gap-junction coupling among a volume's loaded cells `ids` (coupling.js, 2.112.0): each
   * cell's gap junctions and partners, the pairs, partners by group and the clusters.
   */
  coupling: (source, ids, body) => postJSON('/api/connectivity/coupling', {
    ...body, source, cells: ids.map((id) => ({ id, copy: copies.get(cellKey(source, id)) || undefined })),
  }, 'gap-junction coupling…'),
  /** The coupling as `xlsx` or `net` (Pajek), saved as a download. */
  couplingFile: (source, ids, fmt, body, filename) => postDownload(`/api/connectivity/coupling.${fmt}`, {
    ...body, source, cells: ids.map((id) => ({ id, copy: copies.get(cellKey(source, id)) || undefined })),
  }, filename),
  /**
   * Motifs among a volume's loaded cells `ids` (motifs.js, 2.115.0): the triad census and
   * reciprocal pairs against random networks, the feed-forward triads, the reciprocal
   * pairs with any partner, the output synapses by partners, and every connection.
   */
  motifs: (source, ids, body) => postJSON('/api/connectivity/motifs', {
    ...body, source, cells: ids.map((id) => ({ id, copy: copies.get(cellKey(source, id)) || undefined })),
  }, 'motifs…'),
  /**
   * The mosaic of a volume's cells (mosaic.js, 2.128.0): `body` names the cells or a label
   * to search for, the window and the profile's bins.  A server job, as the cells of a
   * label search are loaded for it: followed by pollJob, its stage given to `onStatus`.
   * Resolves with `{ report, jobId }`; the job's files are `mosaicFile`'s for ten minutes.
   */
  mosaic: async (body, { signal, onStatus } = {}) => {
    let jobId = null;
    const job = await pollJob(() => postJSON('/api/mosaic-job', body, 'mosaic…'), {
      label: 'mosaic…', what: 'the mosaic', signal, onStatus, onSubmitted: (id) => { jobId = id; },
    });
    return { report: job.result, jobId: jobId ?? job.job_id };
  },
  /** A finished mosaic's file (`cells.csv`, `profile.csv`, `xlsx`, `map.svg`, `profile.svg`), saved. */
  mosaicFile: (jobId, name, filename) => downloadFile(`/api/mosaic-files/${jobId}/${name}`, filename),
  /** Settings → Volume Query's columns, score formula and text modes (volumequery.js, 2.183.0). */
  volumeQueryColumns: () => getJSON('/api/volume-query/columns', 'volume query columns'),
  /**
   * A Volume Query (volumequery.js): `body` is `{ sources, query, columns, rebuild }`.  A server
   * job, as a volume's table may have to be built from Viking: followed by pollJob, its stage
   * given to `onStatus`.  Resolves with `{ answer, jobId }`; the files are `volumeQueryFile`'s
   * for ten minutes.
   */
  volumeQuery: async (body, { signal, onStatus } = {}) => {
    let jobId = null;
    const job = await pollJob(() => postJSON('/api/volume-query-job', body, 'volume query…'), {
      label: 'volume query…', what: 'the volume query', signal, onStatus, onSubmitted: (id) => { jobId = id; },
    });
    return { answer: job.result, jobId: jobId ?? job.job_id };
  },
  /**
   * Make a webKnossos volume's cell survey again (Advanced Find's Mostly complete cells): a server job of
   * minutes, its readers only.  Resolves with what was made (`{ source, volume, mag, rows, seconds, … }`).
   */
  cellSurvey: async (source, { signal, onStatus } = {}) => {
    const job = await pollJob(() => postJSON('/api/volume-query/survey-job', { source }, 'cell survey…'), {
      label: 'cell survey…', what: 'the cell survey', signal, onStatus,
    });
    return job.result;
  },
  /**
   * Mark a cell Complete or Incomplete for everyone who may read its volume, or clear the mark (`mark`
   * null): Advanced Find's Confidence is learned from these (2.213.0).  Resolves with
   * `{ source, volume, id, mark: { mark, by, at } | null, changed }`.
   */
  setCellMark: (source, id, mark) =>
    request(`/api/cell-marks/${encodeURIComponent(source)}/${Number(id)}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mark: mark ?? null }),
    }, `marking c${id}…`).then((r) => r.json()),
  /** The marks of `source`'s cells (`ids`, else all): `{ source, volume, marks: [{ id, mark, by, at }] }`. */
  cellMarks: (source, ids = null) =>
    getJSON(`/api/cell-marks/${encodeURIComponent(source)}${ids?.length ? `?ids=${ids.map(Number).join(',')}` : ''}`,
      'marks…'),
  /** A finished Advanced Find search's marks and Confidence again, as the marks stand now. */
  volumeQueryRescore: (jobId) => postJSON(`/api/volume-query-jobs/${encodeURIComponent(jobId)}/rescore`, {},
    'refitting Confidence…'),
  /** A finished Volume Query's file (`cells.csv`, `labels.csv`, `xlsx`), saved. */
  volumeQueryFile: (jobId, name, filename) => downloadFile(`/api/volume-query-files/${jobId}/${name}`, filename),
  /** How the cell's tips end and what its synapses are attached to (completeness.js, 2.136.0). */
  completeness: (source, id) =>
    getJSON(`/api/neurons/${source}/${id}/completeness`, `completeness of c${id}…`),
  completenessFile: (source, id, name, filename) =>
    downloadFile(`/api/neurons/${source}/${id}/completeness/${name}`, filename),
  /** The synapses to look at again; `opts` the thresholds (completeness.js). */
  synapseCheck: (source, id, opts = {}) =>
    getJSON(`/api/neurons/${source}/${id}/synapse-check${q(opts)}`, `checking the synapses of c${id}…`),
  synapseCheckFile: (source, id, opts, filename) =>
    downloadFile(`/api/neurons/${source}/${id}/synapse-check.csv${q(opts)}`, filename),
  /** The cell as NEURON's .hoc (`name` 'hoc') or its synapses by section ('synapses.csv'). */
  hocFile: (source, id, name, opts, filename) =>
    downloadFile(`/api/neurons/${source}/${id}/hoc/${name}${q(opts)}`, filename),
  /** The cells' data frozen in one zip, each read from the copy this tab holds. */
  snapshot: (cells, note, filename) =>
    postDownload('/api/snapshot', withCopies({ cells, note }), filename, 'making the snapshot…'),
  /** The motifs again from the cells and connections the page holds: nothing asked of Viking. */
  motifTables: (body) => postJSON('/api/connectivity/motifs/tables', body, 'motifs at these settings…'),
  motifTablesFile: (fmt, body, filename) => postDownload(`/api/connectivity/motifs/tables.${fmt}`, body, filename),
  /** The tables again from the cells and connections the page holds: nothing asked of Viking. */
  typeTables: (body) => postJSON('/api/connectivity/types/tables', body, 'tables at the threshold…'),
  typeTablesFile: (fmt, body, filename) => postDownload(`/api/connectivity/types/tables.${fmt}`, body, filename),
  compositionCellsFile: (fmt, body, filename) =>
    postDownload(`/api/composition/cells.${fmt}`, withCopies(body), filename),
  /**
   * Synapse density along the dendrites and each synapse's direction (density.js), by
   * POST: the body carries the grouping, label map, groups, colors and the axon.
   */
  density: (source, id, body) =>
    postJSON(`/api/neurons/${source}/${id}/density`, body, `synapse density of c${id}…`),
  /** The tables (csv, synapses.csv, xlsx) or a figure (distance.svg, map.png, ...), saved as a download. */
  densityFile: (source, id, fmt, body, filename) =>
    postDownload(`/api/neurons/${source}/${id}/density.${fmt}`, body, filename),

  /**
   * Numbers the page measured, compared across its groups: each pair's tests, effect
   * sizes with bootstrapped intervals, Holm across the table (comparegroups.js, 2.104.0).
   */
  compareGroups: (body) => postJSON('/api/stats/compare', body, 'comparing the groups…'),
  /** The comparison as `csv` (`table`: `tests` or `summary`) or `xlsx`. */
  compareGroupsFile: (fmt, body, table, filename) =>
    postDownload(`/api/stats/compare.${fmt}${fmt === 'csv' ? `?table=${table}` : ''}`, body, filename),
  /**
   * Every measure per group (2.117.0): `xlsx` (by group, summary, cells, About) or `csv`
   * (`table`: `by_group`, `summary` or `cells`).
   */
  groupSummaryFile: (fmt, body, table, filename) =>
    postDownload(`/api/stats/summary.${fmt}${fmt === 'csv' ? `?table=${table}` : ''}`, body, filename),
  /** Each label's class per volume, through each volume's label map (2.117.0). */
  labelClasses: (body) => postJSON('/api/labels/classes', body, 'reading the cells\' classes…'),
  /** The cell's outputs onto a partner with an input from it nearby. */
  reciprocal: (source, id, radiusUm) =>
    getJSON(`/api/neurons/${source}/${id}/reciprocal-synapses${q({ search_radius_um: radiusUm })}`,
      `reciprocal synapses of c${id}…`),
  /** The loaded cells' network in numbers, and as files (degrees.csv, adjacency.csv, edges.csv, net). */
  networkNumbers: (source, ids) =>
    getJSON(`/api/network/numbers${q({ source, ids: ids.join(',') })}`, 'network numbers…'),
  networkFile: (source, ids, fmt, filename) =>
    downloadFile(`/api/network.${fmt}${q({ source, ids: ids.join(',') })}`, filename),
  /** A Graffinity path query: the paths plus both overviews of them. */
  connectivity: (body) =>
    request('/api/connectivity/query', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }, 'connectivity…').then((r) => r.json()),
  connectivityGraph: (source) => getJSON(`/api/connectivity/${source}/graph`),

  exportUrl: (source, id, fmt, opts = {}) =>
    withCopy(`/api/neurons/${source}/${id}/export/${fmt}${q(opts)}`),
  /** Fetch a file by its URL and save it (see downloadFile); rejects with the server's reason. */
  download: downloadFile,
  /** The Stratification chart as `pdf` or its data as `xlsx` (routes.StrataExportBody), saved. */
  stratificationExport: (format, body) => postDownload(`/api/stratification/export.${format}`, body,
    `stratification.${format}`, format === 'pdf' ? 'drawing the PDF…' : 'writing the workbook…'),
  /** The annotation wireframe as a file; `params` are the ones it is drawn with. */
  annotationWireExportUrl: (source, id, fmt, params = {}) =>
    withCopy(`/api/neurons/${source}/${id}/annotation-wire/export/${fmt}${q(params)}`),

  /** A zip of one SWC per structure plus manifest.csv; `pattern` names the files ({id}, {volume}, {label}). */
  bulkSwcUrl: (source, ids, opts = {}) =>
    `/api/neurons/${source}/export-bulk/swc${q({ ids: ids.join(','), ...opts })}`,

  /**
   * Our bounce to the identity server's launch page; `location` is a Location
   * ID or "x,y,z,downsample".  `page=1` asks for the launch page rather than
   * the bare redirect: it is the only place that can say "Viking runs on
   * Windows only" and notice a hand-off nothing answered (viking-launch.html).
   * `client` is `viking` (the signed program, the default) or `test` (the
   * unsigned "Viking Test"); `then` is the other one, for the page to try when
   * nothing answers the first.
   */
  openInVikingUrl: (source, location, { client, then } = {}) =>
    `/open-in-viking${q({
      volume: source, location: location ?? undefined, page: 1, client, then,
    })}`,
};
