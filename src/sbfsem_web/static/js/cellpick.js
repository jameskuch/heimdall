// Quick picks for the cell list (2.166.0): many cells shown or hidden, selected or not, at once.
//
// The list has two states per cell, and the picks never tie them together:
//   Shown      the row's eye: drawn in the render (`record.visible`).
//   Selected   the row's box: the cells Apply and the other many-cell actions act on
//              (`state.selection`; the target's code name stays 'selected').  Shown to the
//              person as "Selected" since 2.199.0 ("Enabled" 2.170.0 to 2.198.0), the user's word.
// A pick acts on the one the person chose with the Visible | Selected switch beside the
// picks (kept in `sbfsem:cell-pick`), and the right-click menu offers Isolate for each.
//
// The picks:
//   Invert            every cell on goes off and every cell off goes on.
//   Volume  …         the cells of one volume (a cell is always its volume and ID: IDs are
//                     numbered per volume, CLAUDE.md ground rule 11).
//   Label  …          the cells whose label matches: anywhere in the label, ignoring case, as
//                     Find and Load match it; `*` and `?` match the whole label instead;
//                     several terms separated by commas or semicolons match any of them.
//   Isolate           this one cell on, every other off.
// Volume and Label each answer Only (those on, the rest off), Add (those on too) and
// Remove (those off).
//
// Pure: node tests it (tests/js/test_cellpick.mjs); app.js applies what it answers.

export const PICK_KEY = 'sbfsem:cell-pick';
export const TARGETS = Object.freeze(['shown', 'selected']);
export const TARGET_LABELS = Object.freeze({ shown: 'Visible', selected: 'Selected' });
export const HOWS = Object.freeze(['only', 'add', 'remove']);

/** What this browser keeps: `{ open, target }`; closed and Visible by default. */
export function keptPick(store) {
  let raw = null;
  try { raw = JSON.parse(store?.getItem(PICK_KEY) ?? 'null'); } catch { /* storage refused or bad */ }
  return {
    open: raw?.open === true,
    target: TARGETS.includes(raw?.target) ? raw.target : 'shown',
  };
}

export function keepPick(store, pick) {
  try {
    store.setItem(PICK_KEY, JSON.stringify({ open: !!pick.open, target: TARGETS.includes(pick.target) ? pick.target : 'shown' }));
  } catch { /* not kept: fine */ }
}

/** The keys that are on now for a target: `records` the loaded cells, `selection` a Set of keys. */
export function onKeys(records, target, selection) {
  const keys = [...records].map((r) => r.key);
  return new Set(target === 'shown'
    ? [...records].filter((r) => r.visible).map((r) => r.key)
    : keys.filter((k) => selection?.has(k)));
}

/** Every loaded cell's volume once, in the list's order, with how many cells it has. */
export function volumesOf(records) {
  const counts = new Map();
  for (const r of records) counts.set(r.source, (counts.get(r.source) ?? 0) + 1);
  return [...counts].map(([source, count]) => ({ source, count }));
}

function wildcard(term) {
  const body = term.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${body}$`, 'i');
}

/**
 * A label test from what the person typed: `(label) => boolean`, or null when nothing was
 * typed.  "CBb3" matches CBb3, CBb3n and cbb3w; "CBb3*" those too, "CBb?" CBb3 and CBb4 but
 * not CBb3n; "CBb3, CBb4" either.
 */
export function labelMatcher(pattern) {
  const terms = String(pattern ?? '').split(/[,;]/).map((t) => t.trim()).filter(Boolean);
  if (!terms.length) return null;
  const tests = terms.map((term) => {
    if (/[*?]/.test(term)) {
      const re = wildcard(term);
      return (label) => re.test(label);
    }
    const lower = term.toLowerCase();
    return (label) => label.toLowerCase().includes(lower);
  });
  return (label) => {
    const text = String(label ?? '').trim();
    return !!text && tests.some((t) => t(text));
  };
}

/** A record's label, where the loaded cell keeps it. */
export const labelOf = (r) => r.summary?.label ?? r.label ?? '';

/** The keys of the cells a pick names: `{ volume }` or `{ pattern }`. */
export function pickedKeys(records, { volume = null, pattern = null } = {}) {
  if (volume != null) return new Set([...records].filter((r) => r.source === volume).map((r) => r.key));
  const match = labelMatcher(pattern);
  if (!match) return new Set();
  return new Set([...records].filter((r) => match(labelOf(r))).map((r) => r.key));
}

/** Every cell off that was on and on that was off. */
export function inverted(allKeys, on) {
  return new Set([...allKeys].filter((k) => !on.has(k)));
}

/** What is on after a pick: `how` is 'only', 'add' or 'remove'. */
export function applied(on, picked, how) {
  if (how === 'only') return new Set(picked);
  const next = new Set(on);
  for (const k of picked) {
    if (how === 'remove') next.delete(k);
    else next.add(k);
  }
  return next;
}

/** One cell on, the rest off; nothing when the cell is not loaded. */
export function isolated(allKeys, key) {
  return new Set([...allKeys].includes(key) ? [key] : []);
}

/** The keys whose state differs between two sets: what to change, so nothing else is touched. */
export function changes(allKeys, before, after) {
  return [...allKeys].filter((k) => before.has(k) !== after.has(k));
}

/** The line the picks leave on the status line: "12 of 145 shown" or "3 of 145 selected". */
export function pickText(target, on, total) {
  return `${on} of ${total} ${target === 'shown' ? 'shown' : 'selected'}`;
}

/** What a pick button's hover says, for the target in effect. */
export function pickTitle(what, how, target) {
  const state = target === 'shown' ? 'shown in the render' : 'selected for Apply';
  if (how === 'only') return `Only the cells ${what} ${state}; every other cell not`;
  if (how === 'add') return `The cells ${what} ${state} too; the others as they are`;
  return `The cells ${what} no longer ${state}; the others as they are`;
}
