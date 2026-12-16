// The parts of a cell (the render audit's §1f, option 1, 2.129.0): its soma, its thick
// processes and its thin ones, as `sbfsem.analysis.parts` finds them (GET
// .../parts), drawn as the annotations' colors.  The cell panel's Annotations → Color by
// part.  Nothing renders differently by part; it shows what a setting per part would act
// on.  Pure: node tests it (tests/js/test_cellparts.mjs).

/** The parts, in the order they are listed. */
export const PART_NAMES = Object.freeze(['soma', 'thick', 'thin']);

/** Their names on screen. */
export const PART_LABELS = Object.freeze({ soma: 'Soma', thick: 'Thick', thin: 'Thin' });

/**
 * Their colors: none of the markers' yellow, red and blue, nor the error map's red and
 * blue, and each apart from the others in lightness as well as hue.
 */
export const PART_COLORS = Object.freeze({ soma: '#c77dff', thick: '#ff9f1c', thin: '#2ec4b6' });

/** The thick threshold's range on the slider, µm. */
export const THICK_MIN_UM = 0.05;
export const THICK_MAX_UM = 5;

/** The threshold a display asks for: null for the cell's automatic one, else µm in range. */
export function thickAsked(display) {
  const v = display?.partsThickUm;
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.min(THICK_MAX_UM, Math.max(THICK_MIN_UM, Math.round(n * 100) / 100));
}

/**
 * Each annotation's color by its part, as `Renderer3D.setDiscs` takes `ringColors` and
 * `outlineColors`: a Map from Location ID.  `parts` is the server's answer.
 */
export function partColors(parts, colors = PART_COLORS) {
  const out = new Map();
  for (const name of PART_NAMES) {
    for (const id of parts?.[name] ?? []) out.set(Number(id), colors[name]);
  }
  return out;
}

/** The legend's rows: `{ name, label, color, count }`, every part, in order. */
export function partsLegend(parts, colors = PART_COLORS) {
  return PART_NAMES.map((name) => ({
    name, label: PART_LABELS[name], color: colors[name], count: (parts?.[name] ?? []).length,
  }));
}

/** One line under the legend: where thick begins, and whether it is the cell's own. */
export function thickNote(parts, asked) {
  if (!parts) return '';
  const um = Number(parts.thick_um).toFixed(2);
  const soma = parts.soma_radius_um == null
    ? 'No soma: no annotation is 1.5 µm or more in radius.'
    : `Soma: the stack of its widest annotation, ${Number(parts.soma_radius_um).toFixed(1)} µm in radius.`;
  const thick = asked === null
    ? `Thick from ${um} µm in radius, twice the median of the rest (automatic).`
    : `Thick from ${um} µm in radius (the cell's automatic is ${Number(parts.auto_thick_um).toFixed(2)} µm).`;
  return `${soma} ${thick}`;
}
