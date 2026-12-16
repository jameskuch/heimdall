// Show presets (the render audit's §2c, 2.126.0): keys 1 to 5 in the 3D render switch
// what every loaded cell shows among its surface, its annotations and its skeleton,
// from the skeleton alone up to all three and back to the surface.  Every other layer
// (wireframe, annotation wireframe, synapses, Position shift), each cell's colors and
// widths, and whether a cell is shown at all stay as they are.  The layers they show are
// fetched ahead once a cell is drawn (app.js `fetchLayersAhead`), so a preset draws at
// once.  Pure: node tests it (tests/js/test_showpresets.mjs).

/** The presets, by key: what each shows of the three layers it switches. */
export const SHOW_PRESETS = Object.freeze([
  { key: '1', label: 'Skeleton', showSurface: false, showDiscs: false, showSkeleton: true },
  { key: '2', label: 'Skeleton and annotations', showSurface: false, showDiscs: true, showSkeleton: true },
  { key: '3', label: 'Surface, annotations and skeleton', showSurface: true, showDiscs: true, showSkeleton: true },
  { key: '4', label: 'Surface and annotations', showSurface: true, showDiscs: true, showSkeleton: false },
  { key: '5', label: 'Surface', showSurface: true, showDiscs: false, showSkeleton: false },
].map(Object.freeze));

/** The layers a preset switches, by their display keys. */
export const PRESET_LAYERS = Object.freeze(['showSurface', 'showDiscs', 'showSkeleton']);

/** The preset a key press names: '1' to '5' with no modifier, or null. */
export function presetForKey(event) {
  if (!event || event.metaKey || event.ctrlKey || event.altKey) return null;
  return SHOW_PRESETS.find((p) => p.key === event.key) ?? null;
}

/** What a preset sets on a cell's display: the three layers' keys only. */
export function presetChanges(preset) {
  return Object.fromEntries(PRESET_LAYERS.map((k) => [k, preset[k]]));
}

/**
 * The preset every one of `displays` (cells' display settings) shows, or null when
 * they differ or there are none.  A missing layer key reads as state.js's
 * DEFAULT_DISPLAY has it: the surface on, the annotations and the skeleton off.
 */
export function presetShown(displays) {
  const list = [...(displays ?? [])];
  if (!list.length) return null;
  const read = (d, k) => (d?.[k] ?? (k === 'showSurface'));
  return SHOW_PRESETS.find((p) => list.every((d) => PRESET_LAYERS.every((k) => read(d, k) === p[k]))) ?? null;
}

/** The status line after a preset: what is shown, on how many cells. */
export function presetStatus(preset, cells) {
  const n = cells === 1 ? '1 cell' : `${cells} cells`;
  return `${preset.key} · ${preset.label}, on ${n} (Undo: ⌘Z)`;
}
