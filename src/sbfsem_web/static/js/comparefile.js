/**
 * A saved Render compare (2.84.0): Render compare's Save… writes one file holding everything the
 * tab holds (every setting, the panes and their layers, each layer's built surface, its error map
 * and a Difference's map, the cameras, the error look), and Open… reads it back.  The file is the
 * person's own, on their computer: the renders it holds run to megabytes (a cell of a few
 * thousand triangles) or to a hundred and more (millions), past what the server keeps for a
 * saved workspace (saves.py: 5 MB a document).
 *
 * The file: gzip around
 *
 *   "SBFCMP01" | u32 header length (little-endian) | header (UTF-8 JSON) | the arrays, each on an
 *   8-byte boundary
 *
 * The header is `{ doc, arrays }`: `doc` is the document with each large array replaced by
 * `{ $array: i }` (a typed array, as it was) or `{ $array: i, $plain: true }` (an Array of
 * numbers from a server answer, given back as an Array: the code that reads it checks
 * `Array.isArray`), and `arrays[i]` says where it is: `[type, byte offset, byte length]`.  An
 * array the document holds twice (a Difference shows the surface of the pane it measures) is
 * kept once and comes back as one array.  Numbers are as they were, bit for bit: an Array of
 * numbers is kept as float64 (int32 when every number is one), a typed array in its own type.
 *
 * Pure: no page, so node can test it (tests/js/test_comparefile.mjs).  It needs `Blob`,
 * `Response` and `CompressionStream`, which browsers and node 18 and up have.
 */

export const FILE_FORMAT = 'sbfsem-render-compare';
export const FILE_VERSION = 1;
export const FILE_EXTENSION = '.sbfcompare';
const MAGIC = 'SBFCMP01';
// An Array shorter than this stays in the header as JSON: not worth a slot of its own.
const MIN_PACKED = 32;
const TYPES = {
  Float32Array, Float64Array, Int8Array, Int16Array, Int32Array, Uint8Array, Uint16Array, Uint32Array,
};
const LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

const isNumbers = (value) => {
  if (value.length < MIN_PACKED) return false;
  for (let i = 0; i < value.length; i += 1) if (typeof value[i] !== 'number') return false;
  return true;
};
const isInt32 = (value) => {
  for (let i = 0; i < value.length; i += 1) {
    const v = value[i];
    if (!Number.isInteger(v) || v < -2147483648 || v > 2147483647 || Object.is(v, -0)) return false;
  }
  return true;
};

/**
 * The document as JSON with its large arrays taken out: `{ doc, arrays }`, `arrays` the typed
 * arrays in order.  A value that is not plain data (a function, a class instance other than a
 * typed array) is refused: what is saved must read back as it was.
 *
 * With `slotOf` (comparekeep.js, 2.100.0) each array is named by what `slotOf(array)` answers, and
 * `arrays` is a Map of name to typed array.  A short list (a camera's position, made anew at each
 * call) stays in the JSON either way.
 */
export function pack(document, { slotOf = null } = {}) {
  const arrays = slotOf ? new Map() : [];
  const seen = new Map();   // an array already taken out -> its slot
  const slot = (key, make) => {
    if (slotOf) {
      const name = slotOf(key);
      if (!arrays.has(name)) arrays.set(name, make());
      return name;
    }
    let i = seen.get(key);
    if (i === undefined) {
      i = arrays.length;
      arrays.push(make());
      seen.set(key, i);
    }
    return i;
  };
  const walk = (value, path) => {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) throw new Error(`${path} is ${value}, which JSON cannot hold`);
      return value;
    }
    if (value === undefined) return undefined;
    if (ArrayBuffer.isView(value)) {
      const name = value.constructor?.name;
      if (!TYPES[name]) throw new Error(`${path} is a ${name}, which is not saved`);
      return { $array: slot(value, () => value) };
    }
    if (Array.isArray(value)) {
      if (isNumbers(value)) {
        return { $array: slot(value, () => (isInt32(value) ? Int32Array.from(value) : Float64Array.from(value))), $plain: true };
      }
      return value.map((v, i) => {
        const out = walk(v, `${path}[${i}]`);
        return out === undefined ? null : out;
      });
    }
    if (typeof value === 'object') {
      const proto = Object.getPrototypeOf(value);
      if (proto !== Object.prototype && proto !== null) {
        throw new Error(`${path} is a ${value.constructor?.name ?? 'value'}, which is not saved`);
      }
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        const w = walk(v, `${path}.${k}`);
        if (w !== undefined) out[k] = w;
      }
      return out;
    }
    throw new Error(`${path} is a ${typeof value}, which is not saved`);
  };
  return { doc: walk(document, 'document'), arrays };
}

/** `pack` undone: the document with its arrays put back (`arrays[i]` for `{ $array: i }`; with
 *  named arrays, `arrays` is a Map and `$array` a name). */
export function unpack(doc, arrays) {
  const plain = new Map();   // one Array per slot, so an array saved once is one array again
  const named = arrays instanceof Map;
  const walk = (value) => {
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(walk);
    if ((named ? typeof value.$array === 'string' : Number.isInteger(value.$array))
        && Object.keys(value).every((k) => k === '$array' || k === '$plain')) {
      const typed = named ? arrays.get(value.$array) : arrays[value.$array];
      if (!typed) throw new Error(`the file names array ${value.$array}, which it does not hold`);
      if (!value.$plain) return typed;
      if (!plain.has(value.$array)) plain.set(value.$array, Array.from(typed));
      return plain.get(value.$array);
    }
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = walk(v);
    return out;
  };
  return walk(doc);
}

const align = (n) => (n + 7) & ~7;

/** The document as the file's bytes, gzipped. */
export async function encodeCompareFile(document) {
  if (!LITTLE_ENDIAN) throw new Error('This computer stores numbers big-endian; the file is little-endian');
  const { doc, arrays } = pack(document);
  const where = [];
  let offset = 0;
  for (const typed of arrays) {
    where.push([typed.constructor.name, offset, typed.byteLength]);
    offset = align(offset + typed.byteLength);
  }
  const header = new TextEncoder().encode(JSON.stringify({ doc, arrays: where }));
  const start = align(MAGIC.length + 4 + header.length);
  const bytes = new Uint8Array(start + offset);
  bytes.set(new TextEncoder().encode(MAGIC), 0);
  new DataView(bytes.buffer).setUint32(MAGIC.length, header.length, true);
  bytes.set(header, MAGIC.length + 4);
  arrays.forEach((typed, i) => {
    bytes.set(new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength), start + where[i][1]);
  });
  const zipped = new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip')));
  return new Uint8Array(await zipped.arrayBuffer());
}

/** A file's bytes (gzipped or not) as the document it holds; throws, in words, on anything else. */
export async function decodeCompareFile(input) {
  let bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const out = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
    bytes = new Uint8Array(await out.arrayBuffer());
  }
  const magic = new TextDecoder().decode(bytes.subarray(0, MAGIC.length));
  if (magic !== MAGIC) throw new Error('it is not a saved Render compare');
  if (!LITTLE_ENDIAN) throw new Error('this computer stores numbers big-endian; the file is little-endian');
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(MAGIC.length, true);
  const headerEnd = MAGIC.length + 4 + length;
  if (headerEnd > bytes.length) throw new Error('the file is cut short');
  let header;
  try {
    header = JSON.parse(new TextDecoder().decode(bytes.subarray(MAGIC.length + 4, headerEnd)));
  } catch {
    throw new Error('its header cannot be read');
  }
  const start = align(headerEnd);
  const arrays = (header.arrays || []).map(([type, offset, byteLength]) => {
    const Type = TYPES[type];
    if (!Type) throw new Error(`it holds an array of type ${type}`);
    const from = start + offset;
    if (from + byteLength > bytes.length || byteLength % Type.BYTES_PER_ELEMENT) throw new Error('the file is cut short');
    // A copy of its own: each array can go when what holds it goes.
    return new Type(bytes.buffer.slice(bytes.byteOffset + from, bytes.byteOffset + from + byteLength));
  });
  const doc = unpack(header.doc, arrays);
  checkCompareDocument(doc);
  return doc;
}

/** Throws, in words, when `doc` is not a saved Render compare this page can open. */
export function checkCompareDocument(doc) {
  if (!doc || typeof doc !== 'object' || doc.format !== FILE_FORMAT) throw new Error('it is not a saved Render compare');
  if (!Number.isInteger(doc.version) || doc.version < 1) throw new Error('it has no version this page reads');
  if (doc.version > FILE_VERSION) {
    throw new Error(`it was saved by a newer build (file version ${doc.version}; this page reads ${FILE_VERSION}): reload the page`);
  }
  if (!doc.state || typeof doc.state !== 'object' || !doc.state.settings) throw new Error('it holds no Render compare settings');
}

/** The document Save writes: what Render compare holds (`CompareView.savedState`), and when and by which build. */
export function compareDocument(state, { savedAt = new Date(), build = null } = {}) {
  return { format: FILE_FORMAT, version: FILE_VERSION, saved_at: savedAt.toISOString(), build, state };
}

// Where Save… puts the file: 'download' once the browser has refused to write where the person
// picked (2.84.1), so the next Save… downloads rather than ask for a place it cannot write.
export const SAVE_WAY_KEY = 'sbfsem:compare-save';

/**
 * Save the file: in the place the person picks where the browser has a Save dialog
 * (`showSaveFilePicker`: Chrome, Edge), else, or when the browser will not write there, as a
 * download.  Chrome shows the dialog and then refuses the write (a SecurityError from
 * `createWritable`) when File editing is blocked for the site, by the person's site settings or
 * by their organization's policy (Chrome on a managed Windows computer, 2026-12-12): the file is
 * then downloaded, and this browser downloads from then on (`SAVE_WAY_KEY`).  The file is opened
 * for writing before it is made, so a refusal costs no time.
 *
 * `encode()` makes the bytes; `download(blob, name)` hands them to the browser's downloads.
 * Answers `{ saved: false }` when the person closed the dialog, else `{ saved: true, how:
 * 'picked' | 'download', name, bytes, refused }`, `refused` the browser's reason in words ('' when
 * nothing was refused).
 */
export async function saveCompareFile({ name, encode, download, picker = null, storage = null, type = 'application/octet-stream' }) {
  let refused = '';
  let handle = null;
  let writable = null;
  let way = null;
  try { way = storage?.getItem(SAVE_WAY_KEY) ?? null; } catch { way = null; }
  if (typeof picker === 'function' && way !== 'download') {
    try {
      handle = await picker({
        suggestedName: name,
        types: [{ description: 'Render compare', accept: { [type]: [FILE_EXTENSION] } }],
      });
    } catch (error) {
      if (error?.name === 'AbortError') return { saved: false };
      // The dialog itself refused (a frame, a policy): downloaded.
      refused = reason(error);
    }
    if (handle) {
      try {
        writable = await handle.createWritable();
      } catch (error) {
        refused = reason(error);
        try { storage?.setItem(SAVE_WAY_KEY, 'download'); } catch { /* not kept: asked again next time */ }
        // Chrome made the file when the place was picked: an empty one is not left there.
        try { await handle.remove?.(); } catch { /* no right to remove it either */ }
      }
    }
  }
  let bytes;
  try {
    bytes = await encode();
  } catch (error) {
    try { await writable?.abort(); } catch { /* already closed */ }
    throw error;
  }
  const blob = new Blob([bytes], { type });
  if (writable) {
    try {
      await writable.write(blob);
      await writable.close();
      return { saved: true, how: 'picked', name: handle.name ?? name, bytes, refused: '' };
    } catch (error) {
      try { await writable.abort(); } catch { /* already closed */ }
      refused = reason(error);
    }
  }
  download(blob, name);
  return { saved: true, how: 'download', name, bytes, refused };
}

/** A browser's refusal in words: its message, or what its kind means. */
function reason(error) {
  if (error?.name === 'SecurityError' || error?.name === 'NotAllowedError') {
    return 'it does not let this site edit files on this computer (Chrome: Site settings → File editing, '
      + 'or a policy set by your organization)';
  }
  return error?.message || String(error);
}

const two = (n) => String(n).padStart(2, '0');

/** The name Save suggests: the cell, its volume, the panes and the time (`c943 INF compare 4 panes 2026-12-12 1405.sbfcompare`). */
export function compareFileName(cell, panes, when = new Date(), abbrev = (s) => s) {
  const stamp = `${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())} ${two(when.getHours())}${two(when.getMinutes())}`;
  const who = cell ? `c${cell.id} ${abbrev(cell.source)} ` : '';
  const safe = `${who}compare ${panes} pane${panes === 1 ? '' : 's'} ${stamp}`.replace(/[\\/:*?"<>|]+/g, '-');
  return `${safe}${FILE_EXTENSION}`;
}

/** What a saved state holds, counted for the status line: panes, surfaces, error maps, Differences. */
export function savedCounts(state) {
  let surfaces = 0;
  let maps = 0;
  let diffs = 0;
  for (const pane of state?.panes || []) {
    for (const layer of pane.layers || []) {
      if (!layer) continue;
      if (layer.diff) diffs += 1;
      else if (layer.mesh) surfaces += 1;
      if (layer.deviation) maps += 1;
    }
  }
  return { panes: state?.panes?.length ?? state?.settings?.panes?.length ?? 0, surfaces, maps, diffs };
}

/** `savedCounts` in words: "4 panes, 3 renders, 2 error maps, 1 Difference". */
export function countsText({ panes, surfaces, maps, diffs }) {
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  const parts = [n(panes, 'pane', 'panes'), n(surfaces, 'render', 'renders')];
  if (maps) parts.push(n(maps, 'error map', 'error maps'));
  if (diffs) parts.push(n(diffs, 'Difference', 'Differences'));
  return parts.join(', ');
}

/** Bytes in words: 812 kB, 4.3 MB. */
export function sizeText(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} kB`;
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}
