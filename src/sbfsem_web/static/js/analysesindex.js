// The Analyses tab's index, its two sections and its Cell box (2.108.0).  Asked for on
// 2026-12-16, after a walk through the tab found that six of the seven analyses added
// since 2.91.0 start folded below the first screen at 1440 x 900, that cards about the
// focused cell and cards about every loaded cell look alike, and that nothing on the tab
// says which cell it describes or how to pick another.
//
// The index is a row of buttons over the cards, one per analysis, in two groups: "This
// cell" and "Loaded cells".  A button opens its card and scrolls to it, even while the
// card is still waiting for the cards above it to fill.  The cards are in the same two
// groups under a heading each.  The Cell box picks the cell the first group describes;
// it moves the focus in the cell list too, as a click on the cell's row does.
//
// Pure but `fillAnalysesHead`, which takes the page's elements.

import { helpOn } from './helphover.js';

/**
 * Every card of the Analyses tab, in the tab's order, with its group.  `name` is the
 * card's fold name (drawer.js foldCard, kept per browser); `min` is how many loaded cells
 * it needs; `within` names the card an entry is a part of (Compare groups is a drawer of
 * Loaded cells); `short` is the button's word where the card's name is long (the button's
 * hover gives the whole name).  `tests/js/test_analysesindex.mjs` checks that app.js makes a card for
 * every entry here and that every card it makes has one.
 */
export const ANALYSES = [
  { name: 'an-summary', label: 'Summary', group: 'cell',
    help: 'The cell\'s annotations, links and synapses, by Viking type' },
  { name: 'an-export', label: 'Export', group: 'cell',
    help: 'The cell as a skeleton (.swc, .json) or a surface (.dae, .stl, .obj, .ply, .glb)' },
  { name: 'an-morphology', label: 'Morphology', group: 'cell',
    help: 'Field area, cable and dendritic length, branch points, the soma, Sholl peak, synapses per 100 µm, I:E ratio' },
  { name: 'an-diameter', label: 'Dendrite diameter', short: 'Diameter', group: 'cell',
    help: 'Mean dendrite diameter by distance from the soma' },
  { name: 'an-branches', label: 'Branches and field shape', short: 'Branches', group: 'cell',
    help: 'Segments, branch and Strahler order, Sholl, the soma and primary dendrites, the field\'s shape; where the axon starts' },
  { name: 'an-links', label: 'Linked neurons', group: 'cell',
    help: 'Every synapse with its partner, type and IPL depth (MATLAB\'s getAllLinkedNeurons)' },
  { name: 'an-distance', label: 'Synapse distance', group: 'cell',
    help: 'How far each synapse is from the soma, the first branch point or an annotation you pick, by type and partner' },
  { name: 'an-density', label: 'Synapse density and direction', short: 'Density', group: 'cell',
    help: 'Synapses per µm of dendrite by distance and IPL depth, top-down maps, and the synapses\' direction from a soma' },
  { name: 'an-composition', label: 'Input composition', short: 'Composition', group: 'cell',
    help: 'What the inputs, outputs and other contacts come from, by partner class, label, cell, type or stratum' },
  { name: 'an-reciprocal', label: 'Reciprocal synapses', short: 'Reciprocal', group: 'cell',
    help: 'Outputs onto a partner with an input back onto the cell close by' },
  { name: 'an-completeness', label: 'Completeness', group: 'cell',
    help: 'How the cell\'s tips end (Terminal, OffEdge or open), and what its synapses attach to: a partner '
      + 'with its soma in the volume, one without, or nothing' },
  { name: 'an-synapsecheck', label: 'Synapse check', group: 'cell',
    help: 'Synapses to look at again: drawn in one section, far from the cell, duplicated, or unlinked' },
  { name: 'an-loaded', label: 'Loaded cells', group: 'loaded', min: 2,
    help: 'Every loaded cell\'s morphology side by side, from any volume' },
  { name: 'an-compare', label: 'Compare groups', group: 'loaded', min: 2, within: 'an-loaded',
    help: 'Groups of loaded cells tested against each other, the cell the unit (a drawer of Loaded cells)' },
  { name: 'an-network', label: 'Network of the loaded cells', short: 'Network', group: 'loaded',
    help: 'The loaded cells\' network in numbers: degrees, synapses each way, and its files' },
  { name: 'an-types', label: 'Connectivity by type', group: 'loaded',
    help: 'Which types connect to which and how strongly, convergence and divergence, and the partners the loaded cells share' },
  { name: 'an-coupling', label: 'Gap-junction coupling', short: 'Coupling', group: 'loaded',
    help: 'The cells each loaded cell is coupled to by gap junctions, by type, and the coupled clusters' },
  { name: 'an-motifs', label: 'Motifs', group: 'loaded',
    help: 'Reciprocal pairs and triads among the loaded cells against random networks, feed-forward triads, '
      + 'and each output synapse\'s partners' },
  { name: 'an-mosaic', label: 'Mosaic', group: 'loaded',
    help: 'How one type tiles the retina: density, nearest neighbors and regularity, Voronoi domains, the density '
      + 'recovery profile and coverage, for the loaded cells or a label search' },
];

/** The index's two groups, in order, and what each is called there. */
export const GROUPS = [
  { key: 'cell', label: 'This cell' },
  { key: 'loaded', label: 'Loaded cells' },
];

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The index's entries for `count` loaded cells: each of ANALYSES with `ready` (it has a
 * card now) and, when not, `why`.
 */
export function indexEntries(count) {
  return ANALYSES.map((entry) => {
    if (!count) return { ...entry, ready: false, why: 'Load a cell first' };
    if (entry.min && count < entry.min) {
      return { ...entry, ready: false, why: `Needs ${entry.min} or more loaded cells` };
    }
    return { ...entry, ready: true, why: '' };
  });
}

/**
 * The headings over the two groups of cards.  `focused` is the cell the tab describes
 * (`{ id, volume }`, volume as the page names it); `count` how many cells are loaded and
 * `sameVolume` how many of them are of the focused cell's volume.  Network of the loaded
 * cells and Connectivity by type take the loaded cells of that volume; Loaded cells takes
 * every one.
 */
export function groupHeadings({ focused, count, sameVolume }) {
  const cell = {
    title: `This cell: c${focused.id} (${focused.volume})`,
    help: 'Pick another in the Cell box above, or click it in the cell list.',
  };
  let help;
  let note = '';   // on the page only when there is something to do
  if (count < 2) {
    note = 'Load more cells to compare them: Loaded cells and Compare groups need two or more.';
  } else if (sameVolume === count) {
    help = `About all ${count} loaded cells, not only c${focused.id}.`;
  } else {
    help = `Loaded cells compares all ${count}, from every volume. Network of the loaded cells and `
      + `Connectivity by type take the ${plural(sameVolume, 'loaded cell')} of ${focused.volume}.`;
  }
  return { cell, loaded: { title: `Loaded cells: ${count}`, note, help } };
}

/**
 * The Cell box's choices: one per loaded cell, in the list's order, its ID with its
 * volume (ground rule 11: an ID always travels with its volume).
 */
export function cellChoices(records, volumeName = (source) => source) {
  return records.map((r) => {
    const label = (r.label || '').trim();
    return {
      value: r.key,
      text: `c${r.id}${label ? ` — ${label}` : ''} · ${volumeName(r.source)}`,
    };
  });
}

/**
 * Fill the tab's head: the Cell box `select` and the index `nav`, for the loaded cells
 * `records` and the focused cell's `key`.  `onPick(key)` when another cell is chosen;
 * `onGo(name)` when an index button is pressed.
 */
export function fillAnalysesHead({ select, nav }, { records, key, volumeName, onPick, onGo }) {
  const doc = select.ownerDocument;
  const choices = cellChoices(records, volumeName);
  select.replaceChildren(...(choices.length ? choices : [{ value: '', text: 'No cell loaded' }]).map((c) => {
    const option = doc.createElement('option');
    option.value = c.value;
    option.textContent = c.text;
    return option;
  }));
  select.value = key && records.some((r) => r.key === key) ? key : (choices[0]?.value ?? '');
  select.disabled = choices.length < 2;
  helpOn(select, choices.length < 2
    ? 'The cell the Analyses describe. Load another to choose between them.'
    : 'The cell the Analyses describe. Choosing one here also focuses it in the cell list.');
  select.onchange = () => { if (select.value) onPick(select.value); };

  const entries = indexEntries(records.length);
  nav.replaceChildren(...GROUPS.map(({ key: group, label }) => {
    const line = doc.createElement('div');
    line.className = 'analyses-index-group';
    const name = doc.createElement('span');
    name.className = 'analyses-index-label';
    name.textContent = label;
    // The buttons wrap within their own box, so a second line starts under the first
    // button, not under the group's name.
    const items = doc.createElement('div');
    items.className = 'analyses-index-items';
    line.append(name, items);
    for (const entry of entries.filter((e) => e.group === group)) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'analyses-index-item';
      button.dataset.card = entry.name;
      button.textContent = entry.short ?? entry.label;
      button.disabled = !entry.ready;
      const about = `${entry.label}: ${entry.help}.`;
      button.dataset.help = entry.ready ? about : `${about} ${entry.why}.`;
      button.addEventListener('click', () => onGo(entry.name));
      items.append(button);
    }
    return line;
  }));
}
