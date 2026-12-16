// Finding an element by id when its panel may be in a window of its own (2.110.0).  A
// panel moved into a window (popout.js) takes its elements out of the page's document,
// so `document.getElementById` no longer sees them; a module whose controls may be in
// such a window looks them up here instead.  popout.js adds the panels' windows as a
// finder; the page's own document is asked first.
//
// Dependency free, so a module node loads for its tests can import it.

const finders = new Set();

/** Ask `find(id)` too, after the page's document: it returns an element or null. */
export function addFinder(find) {
  finders.add(find);
  return () => finders.delete(find);
}

/** The element with `id`, in the page or in one of the panels' windows; null when none has it. */
export function byId(id) {
  const here = globalThis.document?.getElementById?.(id) ?? null;
  if (here) return here;
  for (const find of finders) {
    const there = find(id);
    if (there) return there;
  }
  return null;
}
