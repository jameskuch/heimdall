// The Find table: what a label search matched, as rows of ID, label and type.
// Plain functions, so node can run them (tests/js/test_searchtable.mjs); app.js
// draws the table and acts on the answers.
//
// Asked in #ai-requests (2026-12-10): "ON BP" in Temporal Monkey matched 583
// structures, and the reader wanted their IDs and types in a table and a .csv.
// Viking's match ignores case and finds the term anywhere in the label, so what
// lengthens the list is the labels that contain it (36 of them: "ON BP" 483,
// "ON BP S4/5" 15, "S-ON BP" 4, ...), not child structures (5 of the 583). The
// Label menu picks one of those labels.
//
// A row is the server's SearchResultDTO: { id, label, type_id, type_name, parent_id }.

/** Every label the matches carry, with how many: most common first, then A to Z. */
export function labelVariants(rows) {
  const counts = new Map();
  for (const r of rows) counts.set(r.label, (counts.get(r.label) ?? 0) + 1);
  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** The rows with exactly `label`; every row when `label` is null. */
export function withLabel(rows, label) {
  return label === null || label === undefined ? rows : rows.filter((r) => r.label === label);
}

/**
 * What the Type cell says: the volume's name for the type, and for a child
 * structure (a synapse, say) the structure it belongs to: "Postsynapse in 3134".
 */
export function typeText(row) {
  const name = row.type_name || (row.type_id !== null && row.type_id !== undefined ? `Type ${row.type_id}` : '');
  return row.parent_id !== null && row.parent_id !== undefined ? `${name} in ${row.parent_id}`.trim() : name;
}

/** The table's columns: `key` sorts by `value`. */
export const COLUMNS = [
  { key: 'id', label: 'ID', numeric: true, value: (r) => r.id },
  { key: 'label', label: 'Label', value: (r) => r.label },
  { key: 'type', label: 'Type', value: (r) => typeText(r) },
];

/** The rows in `sort` order ({ key, dir: 1 | -1 }); equal values keep ID order. */
export function sortMatches(rows, sort = { key: 'id', dir: 1 }) {
  const column = COLUMNS.find((c) => c.key === sort.key) ?? COLUMNS[0];
  const dir = sort.dir < 0 ? -1 : 1;
  return [...rows].sort((a, b) => {
    const va = column.value(a);
    const vb = column.value(b);
    const cmp = column.numeric ? va - vb
      : String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: 'base' });
    return cmp * dir || a.id - b.id;
  });
}

/** A click on a column heading: the same column reverses, another sorts ascending. */
export function nextSort(sort, key) {
  return sort.key === key ? { key, dir: -sort.dir } : { key, dir: 1 };
}

/**
 * The cells to load for `rows`: a child structure loads the cell it belongs to,
 * each cell once, in the rows' order.
 */
export function cellsToLoad(rows) {
  const ids = [];
  const seen = new Set();
  for (const r of rows) {
    const id = r.parent_id ?? r.id;
    if (!seen.has(id)) { seen.add(id); ids.push(id); }
  }
  return ids;
}

/**
 * One CSV field: quoted when it holds a comma, quote or line break, and a text
 * that a spreadsheet would read as a formula (=, +, -, @ first) led by a '.
 */
export function csvField(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const CSV_HEADER = ['Volume', 'StructureID', 'Label', 'Type', 'TypeID', 'ParentID'];

/** The rows as CSV text, each ID with its volume (IDs are numbered per volume). */
export function matchesCsv(rows, volume) {
  const lines = [CSV_HEADER.join(',')];
  for (const r of rows) {
    lines.push([volume, r.id, r.label, r.type_name, r.type_id, r.parent_id].map(csvField).join(','));
  }
  return `${lines.join('\n')}\n`;
}

/** The .csv's name: the volume, the term searched and, when one is picked, the label. */
export function csvFilename(volume, term, label = null) {
  const slug = (text) => String(text).trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'blank';
  const parts = [slug(volume), 'label', slug(term)];
  if (label !== null && label !== undefined) parts.push(slug(label));
  return `${parts.join('-')}.csv`;
}

/** The Label menu's entries: every label first, then each with its count. */
export function labelOptions(rows) {
  const variants = labelVariants(rows);
  const all = {
    value: '',
    text: `All ${variants.length} label${variants.length === 1 ? '' : 's'} (${rows.length})`,
  };
  return [all, ...variants.map((v) => ({ value: v.label, text: `${v.label || '(no label)'} (${v.count})` }))];
}

// -- every label in the volume (2.118.0) ----------------------------------------------------
// Find pressed with nothing typed lists every label the volume's structures carry, from
// `GET /api/volumes/{source}/labels`: a row is { label, structures, cells, types }, `types`
// [[name, count], ...] most first.  The server keeps the list and reads only what changed
// in Viking since it last looked; a click on a row finds that label's structures.

/** The label table's columns: `key` sorts by `value`. */
export const LABEL_COLUMNS = [
  { key: 'label', label: 'Label', value: (r) => r.label },
  { key: 'structures', label: 'Structures', numeric: true, value: (r) => r.structures },
  { key: 'cells', label: 'Cells', numeric: true, value: (r) => r.cells },
];

/** The labels in `sort` order; equal values keep A to Z. */
export function sortLabels(rows, sort = { key: 'label', dir: 1 }) {
  const column = LABEL_COLUMNS.find((c) => c.key === sort.key) ?? LABEL_COLUMNS[0];
  const dir = sort.dir < 0 ? -1 : 1;
  const byName = (a, b) => String(a.label).localeCompare(String(b.label), undefined, { numeric: true, sensitivity: 'base' })
    || String(a.label).localeCompare(String(b.label));
  return [...rows].sort((a, b) => {
    const va = column.value(a);
    const vb = column.value(b);
    const cmp = column.numeric ? va - vb : 0;
    return (column.numeric ? cmp * dir || byName(a, b) : byName(a, b) * dir);
  });
}

/** "Cell 480 · Postsynapse 2": a label's structures by type, most first. */
export function typesText(row) {
  return (row.types || []).map(([name, count]) => `${name || 'Untyped'} ${count}`).join(' · ');
}

/** The labels as CSV text, with their volume. */
export function labelsCsv(rows, volume) {
  const lines = [['Volume', 'Label', 'Structures', 'Cells', 'Types'].join(',')];
  for (const r of rows) lines.push([volume, r.label, r.structures, r.cells, typesText(r)].map(csvField).join(','));
  return `${lines.join('\n')}\n`;
}

/** "3 min ago", "2 h ago", "4 days ago": how long ago `at` (ms) was at `now` (ms). */
export function agoText(at, now = Date.now()) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const days = Math.round(s / 86400);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

/**
 * What the list's foot says about how it was read: the answer's `read` (`full`, `changes`
 * or `kept`) and `why`, `rows_read`, `note`, and its times in POSIX seconds.
 */
export function labelsReadText(answer, now = Date.now()) {
  const whole = agoText(answer.full_at * 1000, now);
  if (answer.read === 'kept') {
    return `Viking did not answer, so this is the list as of ${agoText(answer.checked_at * 1000, now)}`;
  }
  if (answer.read === 'full') {
    const why = {
      first: 'read from Viking for the first time and kept on the server',
      asked: 'read whole from Viking again',
      count: 'read whole again: a labeled structure was deleted in Viking',
    }[answer.why] || 'read whole from Viking';
    return `${why}; from now on only what changes in Viking is read`;
  }
  const n = answer.rows_read || 0;
  return `Kept on the server and brought up to date: ${n.toLocaleString('en-US')} structure${n === 1 ? '' : 's'} `
    + `changed in Viking since the last look (the whole list was read ${whole})`;
}
